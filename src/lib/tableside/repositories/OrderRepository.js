import Order from '../models/Order';
import OrderItem from '../models/OrderItem';
import LocalStateStore from './LocalStateStore';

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

    // First order in the current sitting is 'Initial'; subsequent orders in this sitting are 'Add-on'
    let resolvedOrderType = orderType;
    if (!resolvedOrderType || (resolvedOrderType !== 'Initial' && resolvedOrderType !== 'Add-on')) {
      const existingInSession = await this.getOrdersBySession(tableId, sessionId);
      resolvedOrderType = existingInSession.length === 0 ? 'Initial' : 'Add-on';
    }

    const createdOn = new Date().toISOString();

    // 1. Insert into tbl_Order with table_id (and session_id if column exists)
    let orderInsert = await this.#supabase
      .from('tbl_Order')
      .insert({
        table_id: Number(tableId),
        session_id: String(sessionId),
        order_type: resolvedOrderType,
        status: 'Pending',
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
          status: 'Pending',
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

    // 2. Insert into tbl_OrderItem
    const itemsToInsert = items.map((item) => ({
      order_id: orderId,
      menu_item_id: Number(item.menu_item_id),
      quantity: Number(item.quantity) || 1,
      price_at_order: Number(item.price) || 0,
    }));

    const { data: insertedItems, error: itemsError } = await this.#supabase
      .from('tbl_OrderItem')
      .insert(itemsToInsert)
      .select();

    if (itemsError) {
      console.error('OrderRepository.createOrder failed to insert items:', itemsError);
      throw new Error(itemsError.message || 'Failed to record order items in database.');
    }

    // 3. Assemble and return Order domain entity
    const orderItems = (insertedItems || []).map((row, idx) => {
      const original = items[idx] || {};
      return new OrderItem({
        id: row.order_item_id,
        orderId: row.order_id,
        menuItemId: row.menu_item_id,
        name: original.item_name || original.name || `Item #${row.menu_item_id}`,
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
