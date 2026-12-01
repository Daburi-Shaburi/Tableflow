import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { createTableManagementContext, STAFF_ROLES } from '../../../../lib/tableside';

const LOW_STOCK_RATIO = 0.25;
const MAX_CAS_RETRIES = 3;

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
 * PATCH /api/inventory/[id] - Adjusts stock via 'in' (Stock in), 'out' (Stock out), or 'set' (Set count).
 * Uses compare-and-swap (CAS) retry so manual adjustments never overwrite concurrent order deductions.
 */
export async function PATCH(request, { params }) {
  try {
    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    if (!canManageInventory(actor)) {
      return NextResponse.json(
        { message: 'Permission denied: Inventory Staff access required.' },
        { status: actor ? 403 : 401 }
      );
    }

    const { id } = await params;
    const inventoryId = Number(id);
    if (!Number.isInteger(inventoryId) || inventoryId <= 0) {
      return NextResponse.json({ message: 'Invalid inventory item ID.' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const mode = String(body.mode || '').trim().toLowerCase();
    const amount = Number(body.quantity ?? body.amount);
    const reason = String(body.reason || '').trim();
    const note = String(body.note || '').trim();

    if (!['in', 'out', 'set'].includes(mode)) {
      return NextResponse.json(
        { message: 'Invalid stock update mode. Choose Stock in, Stock out, or Set count.' },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount)) {
      return NextResponse.json({ message: 'Please enter a valid quantity.' }, { status: 400 });
    }

    if ((mode === 'in' || mode === 'out') && amount <= 0) {
      return NextResponse.json({ message: 'Quantity must be greater than 0.' }, { status: 400 });
    }

    if (mode === 'set' && amount < 0) {
      return NextResponse.json({ message: 'Stock count cannot be negative.' }, { status: 400 });
    }

    if (!reason) {
      return NextResponse.json({ message: 'Please select a reason for this update.' }, { status: 400 });
    }

    if (reason === 'Other' && !note) {
      return NextResponse.json({ message: 'Please enter a note for "Other" reason.' }, { status: 400 });
    }

    const supabase = createServerSupabase();
    let updated = null;
    let quantityChange = 0;

    for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt++) {
      const { data: existing, error: fetchError } = await supabase
        .from('tbl_Inventory')
        .select('*')
        .eq('inventory_id', inventoryId)
        .maybeSingle();

      if (fetchError || !existing) {
        return NextResponse.json({ message: 'Inventory item not found.' }, { status: 404 });
      }

      const currentQty = Number(existing.quantity) || 0;
      let newQty = currentQty;

      if (mode === 'in') {
        newQty = Number((currentQty + amount).toFixed(4));
      } else if (mode === 'out') {
        newQty = Number((currentQty - amount).toFixed(4));
        if (newQty < 0) {
          return NextResponse.json(
            {
              message: `Cannot remove more than current stock (${currentQty} ${existing.unit || ''}).`.trim(),
            },
            { status: 400 }
          );
        }
      } else if (mode === 'set') {
        newQty = Number(amount.toFixed(4));
      }

      quantityChange = Number((newQty - currentQty).toFixed(4));

      // Keep low_stock_threshold (25% of full stock) updated when restocking above previous full level
      const existingThreshold = Number(existing.low_stock_threshold) || 0;
      const existingFullStock =
        existingThreshold > 0 ? existingThreshold / LOW_STOCK_RATIO : 0;
      const nextThreshold =
        newQty > existingFullStock
          ? Number((newQty * LOW_STOCK_RATIO).toFixed(2))
          : existingThreshold;

      const status = computeStatus(newQty, nextThreshold);

      const { data: rows, error: updateError } = await supabase
        .from('tbl_Inventory')
        .update({
          quantity: newQty,
          low_stock_threshold: nextThreshold,
          status,
          last_updated_at: new Date().toISOString(),
        })
        .eq('inventory_id', inventoryId)
        .eq('quantity', existing.quantity)
        .select();

      if (updateError) {
        return NextResponse.json(
          { message: updateError.message || 'Failed to update stock.' },
          { status: 500 }
        );
      }

      if (rows && rows.length > 0) {
        updated = rows[0];
        break;
      }
    }

    if (!updated) {
      return NextResponse.json(
        { message: 'Stock changed concurrently. Please try again.' },
        { status: 409 }
      );
    }

    // Do not insert a misleading 0-change history record when Set count leaves quantity unchanged
    if (quantityChange === 0) {
      return NextResponse.json({
        item: updated,
        transaction: null,
        warning: null,
      });
    }

    const detailedReason =
      reason === 'Other' && note ? note : note ? `${reason} — ${note}` : reason;
    const canonicalType =
      mode === 'in' ? 'Restock' : mode === 'out' ? 'Deduct' : quantityChange >= 0 ? 'Restock' : 'Deduct';

    // Try saving with dedicated reason column first (if migration applied), then fallback gracefully
    let txResult = await supabase
      .from('tbl_InventoryTransaction')
      .insert({
        inventory_id: inventoryId,
        staff_id: actor.staffId || null,
        adjustment_type: canonicalType,
        reason: detailedReason,
        quantity_change: quantityChange,
      })
      .select()
      .single();

    if (txResult.error) {
      txResult = await supabase
        .from('tbl_InventoryTransaction')
        .insert({
          inventory_id: inventoryId,
          staff_id: actor.staffId || null,
          adjustment_type: detailedReason,
          quantity_change: quantityChange,
        })
        .select()
        .single();
    }

    if (txResult.error) {
      txResult = await supabase
        .from('tbl_InventoryTransaction')
        .insert({
          inventory_id: inventoryId,
          staff_id: actor.staffId || null,
          adjustment_type: canonicalType,
          quantity_change: quantityChange,
        })
        .select()
        .single();
    }

    return NextResponse.json({
      item: updated,
      transaction: txResult.data || null,
      warning: txResult.error ? `Stock updated, but history log failed: ${txResult.error.message}` : null,
    });
  } catch (err) {
    console.error('Error in PATCH /api/inventory/[id]:', err);
    return NextResponse.json(
      { message: 'Unable to update stock right now.', error: err.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/inventory/[id] - Unlinks any tbl_MenuItem (marking it unavailable) and soft-deletes
 * tbl_Inventory when supported so Stock History is preserved.
 */
export async function DELETE(request, { params }) {
  try {
    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    if (!canManageInventory(actor)) {
      return NextResponse.json(
        { message: 'Permission denied: Inventory Staff access required.' },
        { status: actor ? 403 : 401 }
      );
    }

    const { id } = await params;
    const inventoryId = Number(id);
    if (!Number.isInteger(inventoryId) || inventoryId <= 0) {
      return NextResponse.json({ message: 'Invalid inventory item ID.' }, { status: 400 });
    }

    const supabase = createServerSupabase();

    const { data: existing, error: findErr } = await supabase
      .from('tbl_Inventory')
      .select('inventory_id, item_name')
      .eq('inventory_id', inventoryId)
      .maybeSingle();

    if (findErr || !existing) {
      return NextResponse.json({ message: 'Inventory item not found.' }, { status: 404 });
    }

    // 1. Unlink any menu item tied to this inventory stock and mark it unavailable
    const { error: unlinkErr } = await supabase
      .from('tbl_MenuItem')
      .update({ inventory_id: null, is_available: false })
      .eq('inventory_id', inventoryId);

    if (unlinkErr) {
      return NextResponse.json(
        { message: unlinkErr.message || 'Failed to unlink menu item from inventory.' },
        { status: 500 }
      );
    }

    // 2. Prefer soft-delete so tbl_InventoryTransaction audit history is preserved
    const softRes = await supabase
      .from('tbl_Inventory')
      .update({ deleted_at: new Date().toISOString() })
      .eq('inventory_id', inventoryId);

    if (softRes.error) {
      // Fallback to hard delete only if deleted_at column has not been migrated yet
      const isMissingColumn =
        softRes.error.code === '42703' ||
        String(softRes.error.message || '').includes('deleted_at');

      if (!isMissingColumn) {
        return NextResponse.json(
          { message: softRes.error.message || 'Failed to remove inventory item.' },
          { status: 500 }
        );
      }

      let delRes = await supabase.from('tbl_Inventory').delete().eq('inventory_id', inventoryId);
      if (
        delRes.error &&
        (delRes.error.code === '23503' || String(delRes.error.message || '').includes('foreign key'))
      ) {
        return NextResponse.json(
          {
            message:
              'Cannot delete this item while stock history exists. Run the latest Supabase migration to enable soft-delete.',
          },
          { status: 409 }
        );
      }

      if (delRes.error) {
        return NextResponse.json(
          { message: delRes.error.message || 'Failed to delete inventory item.' },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      deleted: true,
      inventory_id: inventoryId,
      message: `${existing.item_name} removed from inventory.`,
    });
  } catch (err) {
    console.error('Error in DELETE /api/inventory/[id]:', err);
    return NextResponse.json(
      { message: 'Unable to delete inventory item right now.', error: err.message },
      { status: 500 }
    );
  }
}
