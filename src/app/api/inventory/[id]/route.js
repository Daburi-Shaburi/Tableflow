import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { createTableManagementContext, STAFF_ROLES } from '../../../../lib/tableside';
import { getManilaTodayStr } from '../../../../lib/manilaDate';

const LOW_STOCK_RATIO = 0.25;
const MAX_CAS_RETRIES = 3;

function computeStatus(qty, threshold) {
  const q = Number(qty);
  if (q <= 0) return 'Out of Stock';
  if (q <= Number(threshold)) return 'Low Stock';
  return 'In Stock';
}

function sortBatchesFefo(rows) {
  return [...(rows || [])].sort((a, b) => {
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
}

async function syncInventoryEarliestExpiration(supabase, inventoryId) {
  const { data: batchRows, error } = await supabase
    .from('tbl_InventoryBatch')
    .select('remaining_quantity, expiration_date')
    .eq('inventory_id', inventoryId);

  if (error || !Array.isArray(batchRows) || batchRows.length === 0) return null;

  const activeExpiries = batchRows
    .filter((b) => Number(b.remaining_quantity) > 0 && b.expiration_date)
    .map((b) => String(b.expiration_date).slice(0, 10))
    .sort((a, b) => a.localeCompare(b));

  const earliest = activeExpiries.length > 0 ? activeExpiries[0] : null;
  await supabase
    .from('tbl_Inventory')
    .update({ expiration: earliest })
    .eq('inventory_id', inventoryId);

  return earliest;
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
    const targetBatchId = body.batchId ? Number(body.batchId) : null;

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

    if (targetBatchId && Number.isInteger(targetBatchId) && targetBatchId > 0) {
      // Update a specific batch first, then reflect the delta in tbl_Inventory
      const { data: batchRow, error: batchFetchErr } = await supabase
        .from('tbl_InventoryBatch')
        .select('*')
        .eq('batch_id', targetBatchId)
        .eq('inventory_id', inventoryId)
        .maybeSingle();

      if (batchFetchErr || !batchRow) {
        return NextResponse.json({ message: 'Selected batch was not found.' }, { status: 404 });
      }

      const currentBatchQty = Number(batchRow.remaining_quantity) || 0;
      let newBatchQty = currentBatchQty;

      if (mode === 'in') {
        newBatchQty = Number((currentBatchQty + amount).toFixed(4));
      } else if (mode === 'out') {
        newBatchQty = Number((currentBatchQty - amount).toFixed(4));
        if (newBatchQty < 0) {
          return NextResponse.json(
            {
              message: `Cannot remove more than batch stock (${currentBatchQty}).`,
            },
            { status: 400 }
          );
        }
      } else if (mode === 'set') {
        newBatchQty = Number(amount.toFixed(4));
      }

      quantityChange = Number((newBatchQty - currentBatchQty).toFixed(4));

      const { error: batchUpdateErr } = await supabase
        .from('tbl_InventoryBatch')
        .update({
          remaining_quantity: newBatchQty,
          status: newBatchQty <= 0 ? 'depleted' : 'active',
        })
        .eq('batch_id', targetBatchId);

      if (batchUpdateErr) {
        return NextResponse.json(
          { message: batchUpdateErr.message || 'Failed to update batch stock.' },
          { status: 500 }
        );
      }

      const { data: existing, error: fetchError } = await supabase
        .from('tbl_Inventory')
        .select('*')
        .eq('inventory_id', inventoryId)
        .maybeSingle();

      if (fetchError || !existing) {
        return NextResponse.json({ message: 'Inventory item not found.' }, { status: 404 });
      }

      const currentInvQty = Number(existing.quantity) || 0;
      const newInvQty = Math.max(0, Number((currentInvQty + quantityChange).toFixed(4)));
      const existingThreshold = Number(existing.low_stock_threshold) || 0;
      const existingFullStock =
        existingThreshold > 0 ? existingThreshold / LOW_STOCK_RATIO : 0;
      const nextThreshold =
        newInvQty > existingFullStock
          ? Number((newInvQty * LOW_STOCK_RATIO).toFixed(2))
          : existingThreshold;

      const { data: invRows, error: invUpdateErr } = await supabase
        .from('tbl_Inventory')
        .update({
          quantity: newInvQty,
          low_stock_threshold: nextThreshold,
          status: computeStatus(newInvQty, nextThreshold),
          last_updated_at: new Date().toISOString(),
        })
        .eq('inventory_id', inventoryId)
        .select();

      if (invUpdateErr || !invRows?.length) {
        return NextResponse.json(
          { message: invUpdateErr?.message || 'Batch updated, but failed to update inventory total.' },
          { status: 500 }
        );
      }
      updated = invRows[0];
      const syncedExpiry = await syncInventoryEarliestExpiration(supabase, inventoryId);
      if (syncedExpiry !== undefined) {
        updated = { ...updated, expiration: syncedExpiry };
      }
    } else {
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

      // Sync tbl_InventoryBatch.remaining_quantity using FEFO (earliest expiration date first)
      if (quantityChange !== 0) {
        const { data: rawBatchRows } = await supabase
          .from('tbl_InventoryBatch')
          .select('*')
          .eq('inventory_id', inventoryId);

        const batchRows = sortBatchesFefo(rawBatchRows);
        if (batchRows.length > 0) {
          if (quantityChange > 0) {
            const targetBatch =
              batchRows.find((b) => Number(b.remaining_quantity) > 0) || batchRows[0];
            const nextBatchQty = Number(
              ((Number(targetBatch.remaining_quantity) || 0) + quantityChange).toFixed(4)
            );
            await supabase
              .from('tbl_InventoryBatch')
              .update({
                remaining_quantity: nextBatchQty,
                status: nextBatchQty <= 0 ? 'depleted' : 'active',
              })
              .eq('batch_id', targetBatch.batch_id);
          } else {
            let remainingToDeduct = Math.abs(quantityChange);
            for (const b of batchRows) {
              if (remainingToDeduct <= 0) break;
              const batchRem = Number(b.remaining_quantity) || 0;
              if (batchRem <= 0) continue;
              const deductFromThis = Math.min(batchRem, remainingToDeduct);
              const nextBatchQty = Number((batchRem - deductFromThis).toFixed(4));
              remainingToDeduct = Number((remainingToDeduct - deductFromThis).toFixed(4));
              await supabase
                .from('tbl_InventoryBatch')
                .update({
                  remaining_quantity: nextBatchQty,
                  status: nextBatchQty <= 0 ? 'depleted' : 'active',
                })
                .eq('batch_id', b.batch_id);
            }
          }

          const syncedExpiry = await syncInventoryEarliestExpiration(supabase, inventoryId);
          if (syncedExpiry !== undefined) {
            updated = { ...updated, expiration: syncedExpiry };
          }
        }
      }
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

    if (mode === 'out' && reason.toLowerCase() === 'damaged / wasted' && quantityChange < 0) {
      const { error: wasteErr } = await supabase.from('tbl_WasteLog').insert({
        inventory_id: inventoryId,
        quantity_wasted: Math.abs(quantityChange),
        unit: updated?.unit || 'pcs',
        notes: note ? `Damaged / wasted: ${note}` : 'Damaged / wasted',
        staff_id: actor.userId ? Number(actor.userId) : null,
        waste_date: getManilaTodayStr(),
        logged_at: new Date().toISOString(),
      });
      if (wasteErr) {
        console.warn('PATCH /api/inventory/[id] waste log warning:', wasteErr.message);
      }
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
