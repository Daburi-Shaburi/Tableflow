import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { getManilaTodayStr, parseUtcTimestamp } from '../../../../lib/manilaDate';
import { formatFullDay, getManilaParts, shiftManilaDate } from '../../../../lib/ownerAnalytics';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isUsedInKitchenReason(row) {
  const r = String(row?.reason || row?.adjustment_type || '')
    .trim()
    .toLowerCase();
  return r === 'used in kitchen' || r.startsWith('used in kitchen —') || r.startsWith('used in kitchen -');
}

function isDamagedWastedReason(row) {
  const r = String(row?.reason || row?.adjustment_type || '')
    .trim()
    .toLowerCase();
  return r === 'damaged / wasted' || r.startsWith('damaged / wasted —') || r.startsWith('damaged / wasted -');
}

function roundQty(n) {
  return Number((Number(n) || 0).toFixed(2));
}

/**
 * GET /api/owner/inventory-report?from=YYYY-MM-DD&to=YYYY-MM-DD&search=
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const todayStr = getManilaTodayStr();
    const from = String(searchParams.get('from') || shiftManilaDate(todayStr, -29));
    const to = String(searchParams.get('to') || todayStr);
    const search = String(searchParams.get('search') || '').trim().toLowerCase();

    if (!ISO_DATE_RE.test(from) || !ISO_DATE_RE.test(to)) {
      return NextResponse.json(
        { message: 'Please provide valid From and To dates.' },
        { status: 400 }
      );
    }
    if (from > to) {
      return NextResponse.json(
        { message: 'From date cannot be later than To date.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();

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

    let menuRes = await supabase
      .from('tbl_MenuItem')
      .select('menu_item_id, inventory_id')
      .is('deleted_at', null);

    if (
      menuRes.error &&
      (menuRes.error.code === '42703' || String(menuRes.error.message || '').includes('deleted_at'))
    ) {
      menuRes = await supabase.from('tbl_MenuItem').select('menu_item_id, inventory_id');
    }

    const [txRes, wasteRes, batchRes] = await Promise.all([
      supabase
        .from('tbl_InventoryTransaction')
        .select('inventory_id, quantity_change, reason, adjustment_type, created_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('tbl_WasteLog')
        .select('inventory_id, quantity_wasted, waste_date, notes'),
      supabase
        .from('tbl_InventoryBatch')
        .select('inventory_id, remaining_quantity, expiration_date'),
    ]);

    if (invRes.error) {
      return NextResponse.json({ message: invRes.error.message }, { status: 500 });
    }
    if (txRes.error) {
      console.warn('inventory-report tx load warning:', txRes.error.message);
    }
    if (batchRes.error) {
      console.warn('inventory-report batch load warning:', batchRes.error.message);
    }

    const wasteTableMissing =
      Boolean(wasteRes.error) &&
      (wasteRes.error.code === '42P01' || String(wasteRes.error.message || '').includes('tbl_WasteLog'));
    if (wasteRes.error && !wasteTableMissing) {
      console.warn('inventory-report waste load warning:', wasteRes.error.message);
    }

    const menuInventoryIds = new Set(
      (menuRes.data || [])
        .map((m) => Number(m.inventory_id))
        .filter((id) => Number.isInteger(id) && id > 0)
    );

    const dayCount =
      Math.max(
        1,
        Math.floor(
          (new Date(`${to}T00:00:00+08:00`).getTime() -
            new Date(`${from}T00:00:00+08:00`).getTime()) /
            86400000
        ) + 1
      );

    // Exclude menu items; keep only ingredients
    const ingredientMap = new Map();
    for (const inv of invRes.data || []) {
      const invId = Number(inv.inventory_id);
      if (!invId || menuInventoryIds.has(invId)) continue;
      ingredientMap.set(invId, {
        inventory_id: invId,
        item_name: inv.item_name || `Item #${invId}`,
        unit: inv.unit || 'units',
        currentStock: Number(inv.quantity) || 0,
        expiration: inv.expiration ? String(inv.expiration).slice(0, 10) : null,
        stockIn: 0,
        stockOut: 0,
        usedQty: 0,
        damagedTxQty: 0,
        wastedQty: 0,
        spoiledQty: 0,
        hasBatchRows: false,
      });
    }

    // 1. Aggregate In vs Out and Kitchen Usage from tbl_InventoryTransaction
    for (const tx of txRes.data || []) {
      const invId = Number(tx.inventory_id);
      const entry = ingredientMap.get(invId);
      if (!entry) continue;

      const dt = parseUtcTimestamp(tx.created_at);
      if (!dt) continue;
      const { dateStr } = getManilaParts(dt);
      if (dateStr < from || dateStr > to) continue;

      const change = Number(tx.quantity_change) || 0;
      if (change > 0) {
        entry.stockIn += change;
      } else if (change < 0) {
        const absOut = Math.abs(change);
        entry.stockOut += absOut;
        if (isUsedInKitchenReason(tx)) {
          entry.usedQty += absOut;
        } else if (isDamagedWastedReason(tx)) {
          entry.damagedTxQty += absOut;
        }
      }
    }

    // 2. Aggregate Waste from tbl_WasteLog (or fallback to Damaged/Wasted tx if table missing)
    if (!wasteTableMissing && Array.isArray(wasteRes.data)) {
      for (const w of wasteRes.data) {
        const invId = Number(w.inventory_id);
        const entry = ingredientMap.get(invId);
        if (!entry) continue;
        const wDate = w.waste_date ? String(w.waste_date).slice(0, 10) : '';
        if (!wDate || wDate < from || wDate > to) continue;
        entry.wastedQty += Number(w.quantity_wasted) || 0;
      }
    } else {
      for (const entry of ingredientMap.values()) {
        entry.wastedQty = entry.damagedTxQty;
      }
    }

    // 3. Aggregate Spoilage (expired remaining stock) from tbl_InventoryBatch
    for (const b of batchRes.data || []) {
      const invId = Number(b.inventory_id);
      const entry = ingredientMap.get(invId);
      if (!entry) continue;
      entry.hasBatchRows = true;
      const rem = Number(b.remaining_quantity) || 0;
      const exp = b.expiration_date ? String(b.expiration_date).slice(0, 10) : '';
      if (rem > 0 && exp && exp < todayStr) {
        entry.spoiledQty += rem;
      }
    }

    // Fallback if an ingredient has no batch rows but its top-level expiration is past
    for (const entry of ingredientMap.values()) {
      if (!entry.hasBatchRows && entry.expiration && entry.expiration < todayStr && entry.currentStock > 0) {
        entry.spoiledQty = entry.currentStock;
      }
    }

    const items = [];
    let totalUsed = 0;
    let totalWasted = 0;
    let totalSpoiled = 0;
    let totalIn = 0;
    let totalOut = 0;

    for (const entry of ingredientMap.values()) {
      const usedQty = roundQty(entry.usedQty);
      const wastedQty = roundQty(entry.wastedQty);
      const spoiledQty = roundQty(entry.spoiledQty);
      const stockIn = roundQty(entry.stockIn);
      const stockOut = roundQty(entry.stockOut);

      totalUsed += usedQty;
      totalWasted += wastedQty;
      totalSpoiled += spoiledQty;
      totalIn += stockIn;
      totalOut += stockOut;

      if (search && !entry.item_name.toLowerCase().includes(search)) {
        continue;
      }

      const accountedOut = usedQty + wastedQty + spoiledQty;
      const wasteRatePct = accountedOut > 0 ? Number(((wastedQty / accountedOut) * 100).toFixed(1)) : 0;
      const spoilageRatePct =
        accountedOut > 0 ? Number(((spoiledQty / accountedOut) * 100).toFixed(1)) : 0;

      const avgDaily = usedQty / dayCount;
      const avgWeekly = avgDaily * 7;
      const avgMonthly = avgDaily * 30;

      items.push({
        inventory_id: entry.inventory_id,
        item_name: entry.item_name,
        unit: entry.unit,
        currentStock: roundQty(entry.currentStock),
        usedQty,
        avgDaily: roundQty(avgDaily),
        avgWeekly: roundQty(avgWeekly),
        avgMonthly: roundQty(avgMonthly),
        wastedQty,
        wasteRatePct,
        spoiledQty,
        spoilageRatePct,
        stockIn,
        stockOut,
      });
    }

    // Sort highest usage first, then wasted/spoiled, then alphabetically
    items.sort(
      (a, b) =>
        b.usedQty - a.usedQty ||
        b.wastedQty - a.wastedQty ||
        b.spoiledQty - a.spoiledQty ||
        a.item_name.localeCompare(b.item_name)
    );

    const totalAccountedOut = totalUsed + totalWasted + totalSpoiled;
    const overallWasteRatePct =
      totalAccountedOut > 0 ? Number(((totalWasted / totalAccountedOut) * 100).toFixed(1)) : 0;
    const overallSpoilageRatePct =
      totalAccountedOut > 0 ? Number(((totalSpoiled / totalAccountedOut) * 100).toFixed(1)) : 0;

    return NextResponse.json({
      rangeLabel: `${formatFullDay(from)} – ${formatFullDay(to)}`,
      dayCount,
      summary: {
        totalUsed: roundQty(totalUsed),
        avgDailyUsed: roundQty(totalUsed / dayCount),
        avgWeeklyUsed: roundQty((totalUsed / dayCount) * 7),
        avgMonthlyUsed: roundQty((totalUsed / dayCount) * 30),
        totalWasted: roundQty(totalWasted),
        overallWasteRatePct,
        totalSpoiled: roundQty(totalSpoiled),
        overallSpoilageRatePct,
        totalIn: roundQty(totalIn),
        totalOut: roundQty(totalOut),
        netFlow: roundQty(totalIn - totalOut),
      },
      items,
    });
  } catch (err) {
    console.error('Error in GET /api/owner/inventory-report:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to load inventory report.' },
      { status: 500 }
    );
  }
}
