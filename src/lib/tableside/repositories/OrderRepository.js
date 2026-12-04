import Order from '../models/Order';
import OrderItem from '../models/OrderItem';
import LocalStateStore from './LocalStateStore';

// tbl_InventoryTransaction.adjustment_type is limited by a CHECK constraint to 'Add' / 'Deduct'.
const DEDUCT_REASON = 'Deduct';
const MAX_DEDUCT_RETRIES = 3;

const round = (n) => Math.round(Number(n) * 1000) / 1000;

function getInventoryStatus(qty, threshold) {
  const q = Number(qty);
  if (q <= 0) return 'Out of Stock';
  if (q <= Number(threshold)) return 'Low Stock';
  return 'In Stock';
}

/**
 * Data Access Repository: OrderRepository
 * Encapsulates all database interactions for orders and order items,
 * binding every order to both table_id and the active table session_id.
 */
export default class OrderRepository {
  #supabase;

  constructor(supabase) {
    if (!supabase) {
      throw new Error('OrderRepository requires a Supabase client.');
    }
    this.#supabase = supabase;
  }

  /**
   * Saves a new order for an OCCUPIED table and its current session.
   *
   * @param {Object} params
   * @param {number} params.tableId
   * @param {string} params.sessionId
   * @param {Array<{menu_item_id: number, quantity: number, price: number, item_name?: string}>} params.items
   * @param {string} [params.orderType]
   * @returns {Promise<Order>}
   */
  async createOrder({ tableId, sessionId, items, orderType = null }) {
    if (!tableId) {
      throw new Error('Cannot create order: missing table_id.');
    }
    if (!sessionId) {
      throw new Error('Cannot create order: missing active session_id.');
    }
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Cannot create order: no items provided.');
    }

    // 0. Validate menu items, quantities, authoritative DB prices, and stock availability
    const normalizedItems = items.map((item) => {
      const menuItemId = Number(item.menu_item_id);
      const quantity = Number(item.quantity);
      if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
        throw new Error('Invalid menu item in order.');
      }
      if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 99) {
        throw new Error('Item quantity must be a whole number between 1 and 99.');
      }
      return { menu_item_id: menuItemId, quantity };
    });

    const requestedIds = [...new Set(normalizedItems.map((i) => i.menu_item_id))];
    let menuQuery = await this.#supabase
      .from('tbl_MenuItem')
      .select('menu_item_id, item_name, price, is_available, inventory_id')
      .in('menu_item_id', requestedIds)
      .is('deleted_at', null);

    if (
      menuQuery.error &&
      (menuQuery.error.code === '42703' || String(menuQuery.error.message || '').includes('deleted_at'))
    ) {
      menuQuery = await this.#supabase
        .from('tbl_MenuItem')
        .select('menu_item_id, item_name, price, is_available, inventory_id')
        .in('menu_item_id', requestedIds);
    }

    if (menuQuery.error) {
      throw new Error('Unable to validate menu items right now.');
    }

    const menuById = new Map((menuQuery.data || []).map((row) => [Number(row.menu_item_id), row]));
    const neededByInventory = new Map();
    const itemNameByInventory = new Map();

    const verifiedItems = normalizedItems.map((item) => {
      const dbMenu = menuById.get(item.menu_item_id);
      if (!dbMenu) {
        throw new Error(`Menu item #${item.menu_item_id} is no longer on the menu.`);
      }
      if (dbMenu.is_available === false) {
        throw new Error(`${dbMenu.item_name} is currently unavailable.`);
      }
      if (dbMenu.inventory_id) {
        const invId = Number(dbMenu.inventory_id);
        neededByInventory.set(invId, (neededByInventory.get(invId) || 0) + item.quantity);
        itemNameByInventory.set(invId, dbMenu.item_name);
      }
      return {
        menu_item_id: dbMenu.menu_item_id,
        item_name: dbMenu.item_name,
        quantity: item.quantity,
        price: Number(dbMenu.price) || 0,
      };
    });

    // Check live stock levels before accepting the order
    if (neededByInventory.size > 0) {
      const { data: invRows, error: invCheckErr } = await this.#supabase
        .from('tbl_Inventory')
        .select('inventory_id, item_name, quantity')
        .in('inventory_id', [...neededByInventory.keys()]);

      if (invCheckErr) {
        throw new Error('Unable to verify item stock availability.');
      }

      const invById = new Map((invRows || []).map((r) => [Number(r.inventory_id), r]));
      for (const [invId, needed] of neededByInventory.entries()) {
        const inv = invById.get(invId);
        const available = inv ? Number(inv.quantity) || 0 : 0;
        if (available < needed) {
          const label = itemNameByInventory.get(invId) || inv?.item_name || `Item #${invId}`;
          throw new Error(
            available <= 0
              ? `${label} is currently out of stock.`
              : `Not enough stock for ${label} (only ${available} left).`
          );
        }
      }
    }

    // Tableside orders are 'Add-on'; 'Initial' is reserved for the initial 199 queue order
    const resolvedOrderType = orderType === 'Initial' ? 'Initial' : 'Add-on';

    const createdOn = new Date().toISOString();
    const initialStatus =
      resolvedOrderType === 'Initial' && Number(tableId) ? 'Completed' : 'Pending';

    // 1. Insert into tbl_Order with table_id (and session_id if column exists)
    let orderInsert = await this.#supabase
      .from('tbl_Order')
      .insert({
        table_id: Number(tableId),
        session_id: String(sessionId),
        order_type: resolvedOrderType,
        status: initialStatus,
        created_on: createdOn,
      })
      .select()
      .single();

    if (orderInsert.error) {
      orderInsert = await this.#supabase
        .from('tbl_Order')
        .insert({
          table_id: Number(tableId),
          order_type: resolvedOrderType,
          status: initialStatus,
          created_on: createdOn,
        })
        .select()
        .single();
    }

    if (orderInsert.error || !orderInsert.data) {
      console.error('OrderRepository.createOrder failed:', orderInsert.error);
      throw new Error(
        orderInsert.error?.message || 'Failed to create order record in database.'
      );
    }

    const orderData = orderInsert.data;
    const orderId = orderData.order_id;
    LocalStateStore.setOrderSession(orderId, sessionId);

    // 2. Insert into tbl_OrderItem using authoritative server-side prices
    const itemsToInsert = verifiedItems.map((item) => ({
      order_id: orderId,
      menu_item_id: item.menu_item_id,
      quantity: item.quantity,
      price_at_order: item.price,
    }));

    const { data: insertedItems, error: itemsError } = await this.#supabase
      .from('tbl_OrderItem')
      .insert(itemsToInsert)
      .select();

    if (itemsError) {
      console.error('OrderRepository.createOrder failed to insert items:', itemsError);
      throw new Error(itemsError.message || 'Failed to record order items in database.');
    }

    // 3. Inventory is deducted when the Waiter marks the order as Completed
    //    (see completeOrderAndDeductInventory).

    // 4. Assemble and return Order domain entity
    const orderItems = (insertedItems || []).map((row, idx) => {
      const original = verifiedItems[idx] || {};
      return new OrderItem({
        id: row.order_item_id,
        orderId: row.order_id,
        menuItemId: row.menu_item_id,
        name: original.item_name || `Item #${row.menu_item_id}`,
        quantity: row.quantity,
        price: row.price_at_order,
      });
    });

    return new Order({
      id: orderId,
      tableId: Number(tableId),
      sessionId: String(sessionId),
      status: orderData.status,
      orderType: orderData.order_type,
      createdOn: orderData.created_on,
      items: orderItems,
    });
  }

  /**
   * Cancels all Pending orders for the given table and active session.
   *
   * @param {number} tableId
   * @param {string} sessionId
   * @returns {Promise<number[]>} Cancelled order IDs
   */
  async cancelPendingOrdersForSession(tableId, sessionId) {
    if (!tableId || !sessionId) return [];

    const sessionOrders = await this.getOrdersBySession(tableId, sessionId);
    const pendingOrderIds = sessionOrders
      .filter((order) => String(order.getStatus() || '').trim().toLowerCase() === 'pending')
      .map((order) => order.getId())
      .filter(Boolean);

    if (pendingOrderIds.length === 0) return [];

    const { error } = await this.#supabase
      .from('tbl_Order')
      .update({ status: 'Cancelled' })
      .in('order_id', pendingOrderIds)
      .eq('status', 'Pending');

    if (error) {
      throw new Error(error.message || 'Failed to cancel pending orders on bill out.');
    }

    return pendingOrderIds;
  }

  /**
   * Assigns transaction_id to all orders made by the given tables during their active session.
   *
   * @param {Array<{ table_id: number, current_session_id?: string|null, start_time?: string|null }>} tables
   * @param {number} transactionId
   * @returns {Promise<number[]>} Updated order IDs
   */
  async assignTransactionToSessionOrders(tables, transactionId) {
    const numTxId = Number(transactionId);
    if (!Number.isInteger(numTxId) || numTxId <= 0) {
      throw new Error('Invalid transaction ID.');
    }
    if (!Array.isArray(tables) || tables.length === 0) return [];

    const tableIds = [...new Set(tables.map((t) => Number(t.table_id)).filter(Boolean))];
    if (tableIds.length === 0) return [];

    const { data: orderRows, error: fetchErr } = await this.#supabase
      .from('tbl_Order')
      .select('order_id, table_id, session_id, created_on, transaction_id')
      .in('table_id', tableIds)
      .is('transaction_id', null);

    if (fetchErr) {
      throw new Error(fetchErr.message || 'Failed to load session orders.');
    }

    const tableMap = new Map(tables.map((t) => [Number(t.table_id), t]));
    const matchingOrderIds = [];

    for (const ord of orderRows || []) {
      const t = tableMap.get(Number(ord.table_id));
      if (!t) continue;

      if (t.current_session_id && ord.session_id) {
        if (String(ord.session_id) !== String(t.current_session_id)) continue;
      } else {
        const tableStartMs = t.start_time ? new Date(t.start_time).getTime() : 0;
        const ordMs = ord.created_on ? new Date(ord.created_on).getTime() : 0;
        if (tableStartMs && ordMs && ordMs < tableStartMs - 5000) continue;
      }

      matchingOrderIds.push(ord.order_id);
    }

    if (matchingOrderIds.length === 0) return [];

    const { error: updateErr } = await this.#supabase
      .from('tbl_Order')
      .update({ transaction_id: numTxId })
      .in('order_id', matchingOrderIds)
      .is('transaction_id', null);

    if (updateErr) {
      throw new Error(updateErr.message || 'Failed to assign transaction_id to orders.');
    }

    return matchingOrderIds;
  }

  /**
   * Marks a Pending order as Completed and deducts inventory + FEFO batches once.
   */
  async completeOrderAndDeductInventory(orderId, completedByUserId = null) {
    const numOrderId = Number(orderId);
    if (!Number.isInteger(numOrderId) || numOrderId <= 0) {
      throw new Error('Invalid order ID.');
    }

    const { data: updatedRows, error: updateErr } = await this.#supabase
      .from('tbl_Order')
      .update({
        status: 'Completed',
        staff_id: completedByUserId,
      })
      .eq('order_id', numOrderId)
      .eq('status', 'Pending')
      .select('order_id, status, staff_id');

    if (updateErr) {
      throw new Error(updateErr.message || 'Failed to mark order as completed.');
    }

    if (!updatedRows || updatedRows.length === 0) {
      const { data: existingOrder } = await this.#supabase
        .from('tbl_Order')
        .select('order_id, status')
        .eq('order_id', numOrderId)
        .maybeSingle();

      if (!existingOrder) {
        throw new Error('Order not found.');
      }
      // Already completed: do not deduct inventory twice
      return { order: existingOrder, alreadyCompleted: true };
    }

    const { data: orderItems, error: itemsErr } = await this.#supabase
      .from('tbl_OrderItem')
      .select('menu_item_id, quantity')
      .eq('order_id', numOrderId);

    if (itemsErr) {
      console.error('OrderRepository: failed to load items for deduction:', itemsErr.message);
    } else if (Array.isArray(orderItems) && orderItems.length > 0) {
      try {
        await this.#deductInventory(orderItems, completedByUserId);
      } catch (err) {
        console.error('OrderRepository: inventory deduction on completion failed:', err);
      }
    }

    return { order: updatedRows[0], alreadyCompleted: false };
  }

  /**
   * Deducts stock for the ordered menu items. Quantities are merged per menu item
   * and per inventory record first, so duplicates are handled in one update.
   */
  async #deductInventory(items, staffId = null) {
    const perMenuItem = new Map();
    for (const item of items) {
      const id = Number(item.menu_item_id);
      perMenuItem.set(id, (perMenuItem.get(id) || 0) + (Number(item.quantity) || 1));
    }

    const { data: menuRows, error } = await this.#supabase
      .from('tbl_MenuItem')
      .select('menu_item_id, inventory_id')
      .in('menu_item_id', [...perMenuItem.keys()]);

    if (error) {
      console.error('Inventory deduction: could not load menu items:', error.message);
      return;
    }

    // Several menu items may share one inventory record
    const perInventory = new Map();
    for (const row of menuRows || []) {
      if (!row.inventory_id) continue;
      const qty = perMenuItem.get(row.menu_item_id) || 0;
      perInventory.set(row.inventory_id, (perInventory.get(row.inventory_id) || 0) + qty);
    }

    for (const [inventoryId, needed] of perInventory) {
      await this.#deductOne(inventoryId, needed, 0, staffId);
    }
  }

  /**
   * Compare-and-swap deduction: the update only applies if the quantity is still the
   * value we read, otherwise it re-reads and retries, so concurrent orders can't
   * overwrite each other. Stock is clamped at 0 and the history logs what was
   * actually deducted. Also deducts tbl_InventoryBatch in FEFO order.
   */
  async #deductOne(inventoryId, needed, attempt = 0, staffId = null) {
    const { data: inv, error } = await this.#supabase
      .from('tbl_Inventory')
      .select('*')
      .eq('inventory_id', inventoryId)
      .single();

    if (error || !inv) {
      console.error('Inventory deduction: inventory not found:', inventoryId, error?.message);
      return;
    }

    const oldQty = Number(inv.quantity);
    const deducted = Math.min(oldQty, needed);
    if (deducted <= 0) return; // already out of stock

    const newQty = round(oldQty - deducted);

    const { data: updated, error: updateError } = await this.#supabase
      .from('tbl_Inventory')
      .update({
        quantity: newQty,
        status: getInventoryStatus(newQty, inv.low_stock_threshold),
        last_updated_at: new Date().toISOString(),
      })
      .eq('inventory_id', inventoryId)
      .eq('quantity', inv.quantity)
      .select('inventory_id');

    if (updateError) {
      console.error('Inventory deduction: update failed:', updateError.message);
      return;
    }

    if (!updated || updated.length === 0) {
      if (attempt < MAX_DEDUCT_RETRIES) {
        return this.#deductOne(inventoryId, needed, attempt + 1, staffId);
      }
      console.error('Inventory deduction: gave up after repeated conflicts for', inventoryId);
      return;
    }

    // Deduct from tbl_InventoryBatch using FEFO (earliest expiration_date first)
    const { data: rawBatchRows } = await this.#supabase
      .from('tbl_InventoryBatch')
      .select('*')
      .eq('inventory_id', inventoryId);

    if (Array.isArray(rawBatchRows) && rawBatchRows.length > 0) {
      const sortedBatches = [...rawBatchRows].sort((a, b) => {
        const aExp = a.expiration_date ? String(a.expiration_date).slice(0, 10) : '';
        const bExp = b.expiration_date ? String(b.expiration_date).slice(0, 10) : '';
        if (aExp && bExp && aExp !== bExp) return aExp.localeCompare(bExp);
        if (aExp && !bExp) return -1;
        if (!aExp && bExp) return 1;
        const aRec = a.received_at ? new Date(a.received_at).getTime() : 0;
        const bRec = b.received_at ? new Date(b.received_at).getTime() : 0;
        if (aRec !== bRec) return aRec - bRec;
        return (Number(a.batch_id) || 0) - (Number(b.batch_id) || 0);
      });

      let remainingToDeduct = deducted;
      for (const b of sortedBatches) {
        if (remainingToDeduct <= 0) break;
        const batchRem = Number(b.remaining_quantity) || 0;
        if (batchRem <= 0) continue;
        const take = Math.min(batchRem, remainingToDeduct);
        const nextBatchQty = round(batchRem - take);
        remainingToDeduct = round(remainingToDeduct - take);
        b.remaining_quantity = nextBatchQty;
        await this.#supabase
          .from('tbl_InventoryBatch')
          .update({
            remaining_quantity: nextBatchQty,
            status: nextBatchQty <= 0 ? 'depleted' : 'active',
          })
          .eq('batch_id', b.batch_id);
      }

      const activeExpiries = sortedBatches
        .filter((b) => Number(b.remaining_quantity) > 0 && b.expiration_date)
        .map((b) => String(b.expiration_date).slice(0, 10))
        .sort((a, b) => a.localeCompare(b));
      const earliestExpiry = activeExpiries.length > 0 ? activeExpiries[0] : null;
      await this.#supabase
        .from('tbl_Inventory')
        .update({ expiration: earliestExpiry })
        .eq('inventory_id', inventoryId);
    }

    const { error: txError } = await this.#supabase.from('tbl_InventoryTransaction').insert({
      inventory_id: inventoryId,
      staff_id: staffId,
      adjustment_type: DEDUCT_REASON,
      quantity_change: -deducted,
    });

    if (txError) {
      console.error('Inventory deduction: history insert failed:', txError.message, txError.code);
    }
  }

  /**
   * Retrieves orders belonging exclusively to the given table AND active session.
   * Previous sessions' orders are excluded once Front Desk closes/reopens a table.
   *
   * @param {number} tableId
   * @param {string} sessionId
   * @returns {Promise<Order[]>}
   */
  async getOrdersBySession(tableId, sessionId) {
    if (!tableId || !sessionId) return [];
    const allForTable = await this.getOrdersByTableId(tableId);
    return allForTable.filter((order) => order.getSessionId() === String(sessionId));
  }

  /**
   * Retrieves orders for a specific table.
   *
   * @param {number} tableId
   * @returns {Promise<Order[]>}
   */
  async getOrdersByTableId(tableId) {
    if (!tableId) return [];

    try {
      const { data: ordersData, error: ordersError } = await this.#supabase
        .from('tbl_Order')
        .select(`
          *,
          tbl_OrderItem (
            order_item_id,
            order_id,
            menu_item_id,
            quantity,
            price_at_order,
            tbl_MenuItem (
              item_name
            )
          )
        `)
        .eq('table_id', Number(tableId))
        .order('created_on', { ascending: false });

      if (ordersError || !ordersData) {
        const { data: fallbackOrders } = await this.#supabase
          .from('tbl_Order')
          .select('*')
          .eq('table_id', Number(tableId))
          .order('created_on', { ascending: false });

        if (!fallbackOrders || fallbackOrders.length === 0) return [];

        const orderIds = fallbackOrders.map((o) => o.order_id);
        const { data: fallbackItems } = await this.#supabase
          .from('tbl_OrderItem')
          .select('*')
          .in('order_id', orderIds);

        const itemsByOrderId = {};
        (fallbackItems || []).forEach((item) => {
          if (!itemsByOrderId[item.order_id]) itemsByOrderId[item.order_id] = [];
          itemsByOrderId[item.order_id].push(
            new OrderItem({
              id: item.order_item_id,
              orderId: item.order_id,
              menuItemId: item.menu_item_id,
              name: `Item #${item.menu_item_id}`,
              quantity: item.quantity,
              price: item.price_at_order,
            })
          );
        });

        return fallbackOrders.map((o) => {
          const resolvedSession =
            o.session_id || LocalStateStore.getOrderSession(o.order_id) || null;
          return new Order({
            id: o.order_id,
            tableId: o.table_id,
            sessionId: resolvedSession,
            status: o.status,
            orderType: o.order_type,
            createdOn: o.created_on,
            items: itemsByOrderId[o.order_id] || [],
          });
        });
      }

      return ordersData.map((o) => {
        const resolvedSession =
          o.session_id || LocalStateStore.getOrderSession(o.order_id) || null;
        const items = (o.tbl_OrderItem || []).map(
          (i) =>
            new OrderItem({
              id: i.order_item_id,
              orderId: i.order_id,
              menuItemId: i.menu_item_id,
              name: i.tbl_MenuItem?.item_name || `Item #${i.menu_item_id}`,
              quantity: i.quantity,
              price: i.price_at_order,
            })
        );
        return new Order({
          id: o.order_id,
          tableId: o.table_id,
          sessionId: resolvedSession,
          status: o.status,
          orderType: o.order_type,
          createdOn: o.created_on,
          items,
        });
      });
    } catch (err) {
      console.error('OrderRepository.getOrdersByTableId exception:', err);
      return [];
    }
  }
}
