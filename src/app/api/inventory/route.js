import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../lib/supabase/server';
import { createTableManagementContext, STAFF_ROLES } from '../../../lib/tableside';
import { getManilaTodayStr } from '../../../lib/manilaDate';

const LOW_STOCK_RATIO = 0.25;
const HISTORY_LIMIT = 200;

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
 * POST /api/inventory - Creates a new inventory item linked to an existing tbl_MenuItem.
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
    const menuItemId = Number(body.menuItemId);
    const qty = Number(body.quantity ?? body.qty);
    const unit = String(body.unit || 'pcs').trim() || 'pcs';
    const expiry = body.expiry ? String(body.expiry).trim() : null;

    if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
      return NextResponse.json({ message: 'Please select a valid menu item.' }, { status: 400 });
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      return NextResponse.json({ message: 'Initial stock must be greater than 0.' }, { status: 400 });
    }
    if (expiry) {
      const today = getManilaTodayStr();
      if (expiry < today) {
        return NextResponse.json({ message: 'Expiry date cannot be in the past.' }, { status: 400 });
      }
    }

    const supabase = createServerSupabase();

    const { data: menuItem, error: menuErr } = await supabase
      .from('tbl_MenuItem')
      .select('menu_item_id, item_name, inventory_id')
      .eq('menu_item_id', menuItemId)
      .maybeSingle();

    if (menuErr || !menuItem) {
      return NextResponse.json({ message: 'Selected menu item was not found.' }, { status: 404 });
    }
    if (menuItem.inventory_id) {
      return NextResponse.json(
        { message: `${menuItem.item_name} is already tracked in inventory.` },
        { status: 409 }
      );
    }

    const threshold = Number((qty * LOW_STOCK_RATIO).toFixed(2));
    const status = computeStatus(qty, threshold);

    const { data: created, error: invError } = await supabase
      .from('tbl_Inventory')
      .insert({
        item_name: menuItem.item_name,
        quantity: qty,
        unit,
        expiration: expiry,
        low_stock_threshold: threshold,
        status,
        last_updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (invError || !created) {
      return NextResponse.json(
        { message: invError?.message || 'Failed to add inventory item.' },
        { status: 500 }
      );
    }

    const { error: linkError } = await supabase
      .from('tbl_MenuItem')
      .update({ inventory_id: created.inventory_id, is_available: true })
      .eq('menu_item_id', menuItem.menu_item_id);

    if (linkError) {
      await supabase.from('tbl_Inventory').delete().eq('inventory_id', created.inventory_id);
      return NextResponse.json(
        { message: linkError.message || 'Failed to link menu item to inventory.' },
        { status: 500 }
      );
    }

    let txRes = await supabase.from('tbl_InventoryTransaction').insert({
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

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error('Error in POST /api/inventory:', err);
    return NextResponse.json(
      { message: 'Unable to add inventory item.', error: err.message },
      { status: 500 }
    );
  }
}
