import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../lib/supabase/server';
import { createTableManagementContext, STAFF_ROLES } from '../../../lib/tableside';
import { getManilaTodayStr } from '../../../lib/manilaDate';

const LOW_STOCK_RATIO = 0.25;
const HISTORY_LIMIT = 200;

function getManilaDatePrefix(todayStr) {
  // todayStr is YYYY-MM-DD -> MMDDYYYY
  const [yyyy, mm, dd] = String(todayStr || '').split('-');
  if (yyyy && mm && dd) {
    return `${mm}${dd}${yyyy}`;
  }
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const y = now.getFullYear();
  return `${m}${d}${y}`;
}

async function generateNextBatchCode(supabase, todayStr) {
  const prefix = getManilaDatePrefix(todayStr);
  const { data } = await supabase
    .from('tbl_InventoryBatch')
    .select('batch_code')
    .like('batch_code', `${prefix}-%`);

  let maxSeq = 0;
  for (const row of data || []) {
    const code = String(row.batch_code || '');
    const match = code.match(new RegExp(`^${prefix}-(\\d+)$`));
    if (match) {
      const seq = Number(match[1]);
      if (Number.isInteger(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `${prefix}-${maxSeq + 1}`;
}

function computeStatus(qty, threshold) {
  const q = Number(qty);
  if (q <= 0) return 'Out of Stock';
  if (q <= Number(threshold)) return 'Low Stock';
  return 'In Stock';
}

function canManageInventory(actor) {
  if (!actor) return false;
  return (
    actor.roleKey === STAFF_ROLES.INVENTORY ||
    actor.roleKey === STAFF_ROLES.OWNER ||
    actor.roleKey === STAFF_ROLES.ADMIN
  );
}

/**
 * GET /api/inventory - Returns inventory items, stock transaction history, and active menu items.
 */
export async function GET() {
  try {
    const supabase = createServerSupabase();

    const selectMenuWithCategory = `
      *,
      tbl_MenuCategory (
        category_id,
        category_type
      )
    `;

    let invRes = await supabase
      .from('tbl_Inventory')
      .select('*')
      .is('deleted_at', null)
      .order('item_name');

    if (
      invRes.error &&
      (invRes.error.code === '42703' || String(invRes.error.message || '').includes('deleted_at'))
    ) {
      invRes = await supabase.from('tbl_Inventory').select('*').order('item_name');
    }

    const txRes = await supabase
      .from('tbl_InventoryTransaction')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(HISTORY_LIMIT);

    const batchRes = await supabase
      .from('tbl_InventoryBatch')
      .select('*')
      .order('expiration_date', { ascending: true, nullsFirst: false })
      .order('received_at', { ascending: true })
      .order('batch_id', { ascending: true });

    if (invRes.error) {
      return NextResponse.json(
        { message: invRes.error.message || 'Failed to load inventory.' },
        { status: 500 }
      );
    }

    let menuRes = await supabase
      .from('tbl_MenuItem')
      .select(selectMenuWithCategory)
      .is('deleted_at', null)
      .order('item_name');

    if (
      menuRes.error &&
      (menuRes.error.code === '42703' || String(menuRes.error.message || '').includes('deleted_at'))
    ) {
      menuRes = await supabase
        .from('tbl_MenuItem')
        .select(selectMenuWithCategory)
        .order('item_name');
    }

    if (menuRes.error) {
      menuRes = await supabase.from('tbl_MenuItem').select('*').order('item_name');
    }

    return NextResponse.json({
      inventory: invRes.data || [],
      history: txRes.error ? [] : txRes.data || [],
      menuItems: menuRes.error ? [] : menuRes.data || [],
      batches: batchRes.error ? [] : batchRes.data || [],
    });
  } catch (err) {
    console.error('Error in GET /api/inventory:', err);
    return NextResponse.json(
      { message: 'Unable to load inventory data.', error: err.message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/inventory - Supports:
 *  - action: 'add_batch' -> adds a batch in tbl_InventoryBatch for an existing tbl_Inventory item
 *  - action: 'new_item'  -> creates a new tbl_Inventory item + initial batch in tbl_InventoryBatch
 */
export async function POST(request) {
  try {
    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    if (!canManageInventory(actor)) {
      return NextResponse.json(
        { message: 'Permission denied: Inventory Staff access required.' },
        { status: actor ? 403 : 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const action = body.action || (body.inventoryId ? 'add_batch' : body.itemName ? 'new_item' : 'add_batch');
    const qty = Number(body.quantity ?? body.qty);
    const expiry = body.expiry ? String(body.expiry).trim() : null;
    const today = getManilaTodayStr();

    if (!Number.isFinite(qty) || qty <= 0) {
      return NextResponse.json({ message: 'Initial stock must be greater than 0.' }, { status: 400 });
    }
    if (expiry && expiry < today) {
      return NextResponse.json({ message: 'Expiry date cannot be in the past.' }, { status: 400 });
    }

    const supabase = createServerSupabase();
    const nowIso = new Date().toISOString();
    const batchCode = await generateNextBatchCode(supabase, today);

    if (action === 'add_batch') {
      const inventoryId = Number(body.inventoryId);
      const menuItemId = Number(body.menuItemId);
      let existing = null;

      if (Number.isInteger(inventoryId) && inventoryId > 0) {
        const { data, error: invLookupErr } = await supabase
          .from('tbl_Inventory')
          .select('*')
          .eq('inventory_id', inventoryId)
          .maybeSingle();

        if (invLookupErr || !data) {
          return NextResponse.json({ message: 'Selected inventory item was not found.' }, { status: 404 });
        }
        existing = data;
      } else if (Number.isInteger(menuItemId) && menuItemId > 0) {
        const { data: menuItem, error: menuErr } = await supabase
          .from('tbl_MenuItem')
          .select('*, tbl_MenuCategory ( category_type )')
          .eq('menu_item_id', menuItemId)
          .maybeSingle();

        if (menuErr || !menuItem) {
          return NextResponse.json({ message: 'Selected menu item was not found.' }, { status: 404 });
        }

        if (menuItem.inventory_id) {
          const { data: linkedInv } = await supabase
            .from('tbl_Inventory')
            .select('*')
            .eq('inventory_id', menuItem.inventory_id)
            .maybeSingle();
          existing = linkedInv || null;
        }

        if (!existing) {
          let dupInv = await supabase
            .from('tbl_Inventory')
            .select('*')
            .ilike('item_name', menuItem.item_name)
            .is('deleted_at', null)
            .maybeSingle();

          if (
            dupInv.error &&
            (dupInv.error.code === '42703' || String(dupInv.error.message || '').includes('deleted_at'))
          ) {
            dupInv = await supabase
              .from('tbl_Inventory')
              .select('*')
              .ilike('item_name', menuItem.item_name)
              .maybeSingle();
          }

          if (dupInv.data) {
            existing = dupInv.data;
          } else {
            const category = menuItem.tbl_MenuCategory?.category_type || 'Uncategorized';
            const unit = String(menuItem.unit || '').trim() || 'pcs';
            let invInsert = await supabase
              .from('tbl_Inventory')
              .insert({
                item_name: menuItem.item_name,
                category,
                quantity: 0,
                unit,
                expiration: expiry,
                low_stock_threshold: 0,
                status: 'Out of Stock',
                last_updated_at: nowIso,
              })
              .select()
              .single();

            if (
              invInsert.error &&
              (invInsert.error.code === '42703' || String(invInsert.error.message || '').includes('category'))
            ) {
              invInsert = await supabase
                .from('tbl_Inventory')
                .insert({
                  item_name: menuItem.item_name,
                  quantity: 0,
                  unit,
                  expiration: expiry,
                  low_stock_threshold: 0,
                  status: 'Out of Stock',
                  last_updated_at: nowIso,
                })
                .select()
                .single();
            }

            if (invInsert.error || !invInsert.data) {
              return NextResponse.json(
                { message: invInsert.error?.message || 'Failed to create inventory record for menu item.' },
                { status: 500 }
              );
            }
            existing = invInsert.data;
          }
        }

        if (existing && Number(menuItem.inventory_id) !== Number(existing.inventory_id)) {
          await supabase
            .from('tbl_MenuItem')
            .update({ inventory_id: existing.inventory_id })
            .eq('menu_item_id', menuItem.menu_item_id);
        }
      } else {
        return NextResponse.json({ message: 'Please select an existing inventory or menu item.' }, { status: 400 });
      }

      const { data: createdBatch, error: batchErr } = await supabase
        .from('tbl_InventoryBatch')
        .insert({
          inventory_id: existing.inventory_id,
          batch_code: batchCode,
          received_quantity: qty,
          remaining_quantity: qty,
          expiration_date: expiry,
          received_at: nowIso,
          status: 'active',
        })
        .select()
        .single();

      if (batchErr) {
        return NextResponse.json(
          { message: batchErr.message || 'Failed to create inventory batch.' },
          { status: 500 }
        );
      }

      const currentQty = Number(existing.quantity) || 0;
      const newQty = Number((currentQty + qty).toFixed(2));
      const threshold = Math.max(
        Number(existing.low_stock_threshold) || 0,
        Number((newQty * LOW_STOCK_RATIO).toFixed(2))
      );
      const nextStatus = computeStatus(newQty, threshold);
      let nextExpiration = existing.expiration || null;
      if (expiry && (!nextExpiration || expiry < String(nextExpiration).slice(0, 10))) {
        nextExpiration = expiry;
      }

      const { data: updatedInv, error: updateErr } = await supabase
        .from('tbl_Inventory')
        .update({
          quantity: newQty,
          low_stock_threshold: threshold,
          status: nextStatus,
          expiration: nextExpiration,
          last_updated_at: nowIso,
        })
        .eq('inventory_id', existing.inventory_id)
        .select()
        .single();

      if (updateErr) {
        return NextResponse.json(
          { message: updateErr.message || 'Batch created, but failed to update inventory total.' },
          { status: 500 }
        );
      }

      await supabase.from('tbl_InventoryTransaction').insert({
        inventory_id: existing.inventory_id,
        staff_id: actor.staffId || null,
        adjustment_type: 'Restock',
        quantity_change: qty,
      });

      return NextResponse.json({ item: updatedInv, batch: createdBatch }, { status: 201 });
    }

    // action === 'new_item'
    const itemName = String(body.itemName || '').trim();
    const category = String(body.category || '').trim();
    const unit = String(body.unit || '').trim();

    if (!itemName) {
      return NextResponse.json({ message: 'Item name is required.' }, { status: 400 });
    }
    if (!category) {
      return NextResponse.json({ message: 'Please select a category.' }, { status: 400 });
    }
    if (!unit) {
      return NextResponse.json({ message: 'Please select a unit.' }, { status: 400 });
    }

    let dupQuery = await supabase
      .from('tbl_Inventory')
      .select('inventory_id')
      .ilike('item_name', itemName)
      .is('deleted_at', null)
      .maybeSingle();

    if (
      dupQuery.error &&
      (dupQuery.error.code === '42703' || String(dupQuery.error.message || '').includes('deleted_at'))
    ) {
      dupQuery = await supabase
        .from('tbl_Inventory')
        .select('inventory_id')
        .ilike('item_name', itemName)
        .maybeSingle();
    }

    if (dupQuery.data) {
      return NextResponse.json(
        { message: `${itemName} already exists in inventory. Use Add Batch instead.` },
        { status: 409 }
      );
    }

    const threshold = Number((qty * LOW_STOCK_RATIO).toFixed(2));
    const status = computeStatus(qty, threshold);

    let invInsert = await supabase
      .from('tbl_Inventory')
      .insert({
        item_name: itemName,
        category,
        quantity: qty,
        unit,
        expiration: expiry,
        low_stock_threshold: threshold,
        status,
        last_updated_at: nowIso,
      })
      .select()
      .single();

    if (
      invInsert.error &&
      (invInsert.error.code === '42703' || String(invInsert.error.message || '').includes('category'))
    ) {
      invInsert = await supabase
        .from('tbl_Inventory')
        .insert({
          item_name: itemName,
          quantity: qty,
          unit,
          expiration: expiry,
          low_stock_threshold: threshold,
          status,
          last_updated_at: nowIso,
        })
        .select()
        .single();
    }

    if (invInsert.error || !invInsert.data) {
      return NextResponse.json(
        { message: invInsert.error?.message || 'Failed to create inventory item.' },
        { status: 500 }
      );
    }

    const created = invInsert.data;

    const { data: createdBatch, error: batchErr } = await supabase
      .from('tbl_InventoryBatch')
      .insert({
        inventory_id: created.inventory_id,
        batch_code: batchCode,
        received_quantity: qty,
        remaining_quantity: qty,
        expiration_date: expiry,
        received_at: nowIso,
        status: 'active',
      })
      .select()
      .single();

    if (batchErr) {
      console.error('Initial batch insert warning:', batchErr);
    }

    const txRes = await supabase.from('tbl_InventoryTransaction').insert({
      inventory_id: created.inventory_id,
      staff_id: actor.staffId || null,
      adjustment_type: 'Initial Stock',
      quantity_change: qty,
    });

    if (txRes.error) {
      await supabase.from('tbl_InventoryTransaction').insert({
        inventory_id: created.inventory_id,
        staff_id: actor.staffId || null,
        adjustment_type: 'Restock',
        quantity_change: qty,
      });
    }

    return NextResponse.json({ item: created, batch: createdBatch || null }, { status: 201 });
  } catch (err) {
    console.error('Error in POST /api/inventory:', err);
    return NextResponse.json(
      { message: 'Unable to save inventory item.', error: err.message },
      { status: 500 }
    );
  }
}
