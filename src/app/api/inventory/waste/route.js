import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { createTableManagementContext, STAFF_ROLES } from '../../../../lib/tableside';
import { getManilaStartOfDayIso, getManilaTodayStr } from '../../../../lib/manilaDate';

function canManageInventory(actor) {
  if (!actor) return false;
  return (
    actor.roleKey === STAFF_ROLES.INVENTORY ||
    actor.roleKey === STAFF_ROLES.OWNER ||
    actor.roleKey === STAFF_ROLES.ADMIN
  );
}

function isUsedInKitchenTx(row) {
  const r = String(row?.reason || row?.adjustment_type || '')
    .trim()
    .toLowerCase();
  return r === 'used in kitchen' || r.startsWith('used in kitchen —') || r.startsWith('used in kitchen -');
}

function isDirectDamagedWasteLog(row) {
  return String(row?.notes || '').startsWith('Damaged / wasted');
}

/**
 * GET /api/inventory/waste
 * Returns today's stock-outs (for quick leftover logging) and today's logged waste.
 */
export async function GET(request) {
  try {
    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    if (!canManageInventory(actor)) {
      return NextResponse.json(
        { message: 'Permission denied: Inventory Staff access required.' },
        { status: actor ? 403 : 401 }
      );
    }

    const supabase = createServerSupabase();
    const startOfDayIso = getManilaStartOfDayIso();
    const todayStr = getManilaTodayStr();

    const [{ data: txRows, error: txErr }, wasteRes] = await Promise.all([
      supabase
        .from('tbl_InventoryTransaction')
        .select('inventory_id, quantity_change, reason, adjustment_type, created_at')
        .gte('created_at', startOfDayIso)
        .lt('quantity_change', 0),
      supabase
        .from('tbl_WasteLog')
        .select('waste_id, inventory_id, quantity_wasted, unit, notes, waste_date, logged_at, tbl_Inventory ( item_name, unit )')
        .eq('waste_date', todayStr)
        .order('logged_at', { ascending: false }),
    ]);

    if (txErr) {
      console.warn('GET /api/inventory/waste tx warning:', txErr.message);
    }

    const takenOutByInventory = {};
    for (const row of txRows || []) {
      if (!isUsedInKitchenTx(row)) continue;
      const invId = Number(row.inventory_id);
      if (!invId) continue;
      const amt = Math.abs(Number(row.quantity_change) || 0);
      takenOutByInventory[invId] = Number(((takenOutByInventory[invId] || 0) + amt).toFixed(4));
    }

    const tableMissing =
      Boolean(wasteRes.error) &&
      (wasteRes.error.code === '42P01' || String(wasteRes.error.message || '').includes('tbl_WasteLog'));

    if (wasteRes.error && !tableMissing) {
      return NextResponse.json(
        { message: wasteRes.error.message || 'Failed to load waste logs.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      today: todayStr,
      takenOutByInventory,
      logs: tableMissing ? [] : wasteRes.data || [],
      tableMissing,
    });
  } catch (err) {
    console.error('Error in GET /api/inventory/waste:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to load leftover waste data.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/inventory/waste
 * Logs end-of-day thrown-away leftovers to tbl_WasteLog without deducting tbl_Inventory again.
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
    const rawEntries = Array.isArray(body.entries) ? body.entries : [body];

    const normalized = rawEntries
      .map((e) => ({
        inventory_id: Number(e.inventoryId),
        quantity_wasted: Number(e.quantity),
        unit: String(e.unit || 'pcs').trim() || 'pcs',
        notes: String(e.notes || '').trim().slice(0, 200) || null,
      }))
      .filter((e) => Number.isInteger(e.inventory_id) && e.inventory_id > 0 && Number.isFinite(e.quantity_wasted) && e.quantity_wasted > 0);

    if (normalized.length === 0) {
      return NextResponse.json(
        { message: 'Enter a leftover quantity greater than 0 for at least one item.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();
    const startOfDayIso = getManilaStartOfDayIso();
    const todayStr = getManilaTodayStr();
    const nowIso = new Date().toISOString();
    const staffId = actor.userId ? Number(actor.userId) : null;
    const itemIds = [...new Set(normalized.map((e) => e.inventory_id))];

    const [{ data: txRows, error: txErr }, { data: existingWasteRows, error: existingWasteErr }] =
      await Promise.all([
        supabase
          .from('tbl_InventoryTransaction')
          .select('inventory_id, quantity_change, reason, adjustment_type')
          .in('inventory_id', itemIds)
          .gte('created_at', startOfDayIso)
          .lt('quantity_change', 0),
        supabase
          .from('tbl_WasteLog')
          .select('inventory_id, quantity_wasted, notes')
          .in('inventory_id', itemIds)
          .eq('waste_date', todayStr),
      ]);

    if (txErr) {
      return NextResponse.json(
        { message: txErr.message || 'Failed to verify today stock deductions.' },
        { status: 500 }
      );
    }

    if (existingWasteErr) {
      const isMissing =
        existingWasteErr.code === '42P01' ||
        String(existingWasteErr.message || '').includes('tbl_WasteLog');
      return NextResponse.json(
        {
          message: isMissing
            ? 'tbl_WasteLog table has not been created in Supabase yet.'
            : existingWasteErr.message || 'Failed to verify existing waste logs.',
        },
        { status: isMissing ? 400 : 500 }
      );
    }

    const takenOutById = new Map();
    for (const row of txRows || []) {
      if (!isUsedInKitchenTx(row)) continue;
      const id = Number(row.inventory_id);
      takenOutById.set(id, (takenOutById.get(id) || 0) + Math.abs(Number(row.quantity_change) || 0));
    }

    const wastedById = new Map();
    for (const row of existingWasteRows || []) {
      if (isDirectDamagedWasteLog(row)) continue;
      const id = Number(row.inventory_id);
      wastedById.set(id, (wastedById.get(id) || 0) + (Number(row.quantity_wasted) || 0));
    }

    for (const entry of normalized) {
      const takenOut = takenOutById.get(entry.inventory_id) || 0;
      const alreadyWasted = wastedById.get(entry.inventory_id) || 0;
      if (takenOut <= 0) {
        return NextResponse.json(
          { message: 'Waste can only be logged for items reduced for "Used in kitchen" today.' },
          { status: 400 }
        );
      }
      if (alreadyWasted + entry.quantity_wasted > takenOut + 0.0001) {
        return NextResponse.json(
          { message: 'Waste quantity cannot exceed the stock deducted today.' },
          { status: 400 }
        );
      }
      wastedById.set(entry.inventory_id, alreadyWasted + entry.quantity_wasted);
    }

    const rowsToInsert = normalized.map((entry) => ({
      ...entry,
      staff_id: staffId,
      waste_date: todayStr,
      logged_at: nowIso,
    }));

    const { data, error } = await supabase
      .from('tbl_WasteLog')
      .insert(rowsToInsert)
      .select('waste_id, inventory_id, quantity_wasted, unit, notes, waste_date, logged_at');

    if (error) {
      const isMissing =
        error.code === '42P01' || String(error.message || '').includes('tbl_WasteLog');
      return NextResponse.json(
        {
          message: isMissing
            ? 'tbl_WasteLog table has not been created in Supabase yet.'
            : error.message || 'Failed to log leftovers.',
        },
        { status: isMissing ? 400 : 500 }
      );
    }

    return NextResponse.json(
      {
        message: `Logged ${data?.length || rowsToInsert.length} leftover ${
          (data?.length || rowsToInsert.length) === 1 ? 'entry' : 'entries'
        }.`,
        logs: data || [],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Error in POST /api/inventory/waste:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to log leftovers.' },
      { status: 500 }
    );
  }
}
