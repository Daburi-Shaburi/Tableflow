import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { getManilaTodayStr } from '../../../../lib/manilaDate';
import {
  formatFullDay,
  getManilaParts,
  isIgnoredTransactionStatus,
  pickTxDate,
  pickTxTotal,
  shiftManilaDate,
} from '../../../../lib/ownerAnalytics';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/owner/sales-report?from=YYYY-MM-DD&to=YYYY-MM-DD
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const todayStr = getManilaTodayStr();
    const from = String(searchParams.get('from') || shiftManilaDate(todayStr, -6));
    const to = String(searchParams.get('to') || todayStr);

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
    const [
      { data: txRows, error: txErr },
      { data: orderRows, error: ordErr },
      { data: queueRows, error: qErr },
    ] = await Promise.all([
      supabase.from('tbl_Transaction').select('*').order('transaction_id', { ascending: true }),
      supabase
        .from('tbl_Order')
        .select('order_id, transaction_id, status, tbl_OrderItem ( quantity )'),
      supabase.from('tbl_queue').select('queue_id, pax'),
    ]);

    if (txErr) {
      return NextResponse.json({ message: txErr.message }, { status: 500 });
    }
    if (ordErr) {
      console.warn('sales-report order load warning:', ordErr.message);
    }
    if (qErr) {
      console.warn('sales-report queue load warning:', qErr.message);
    }

    const paxByQueueId = new Map((queueRows || []).map((q) => [Number(q.queue_id), Number(q.pax) || 1]));

    const addonQtyByTxId = new Map();
    for (const ord of orderRows || []) {
      const ordStatus = String(ord.status || '').trim().toLowerCase();
      if (['cancelled', 'canceled', 'removed'].includes(ordStatus)) continue;
      if (!ord.transaction_id) continue;
      const tid = Number(ord.transaction_id);
      const qty = (ord.tbl_OrderItem || []).reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
      addonQtyByTxId.set(tid, (addonQtyByTxId.get(tid) || 0) + qty);
    }

    const dayMap = new Map();
    const dayCount =
      Math.floor(
        (new Date(`${to}T00:00:00+08:00`).getTime() -
          new Date(`${from}T00:00:00+08:00`).getTime()) /
          86400000
      ) + 1;

    // Pre-populate daily rows when range is <= 90 days so quiet days appear in audit tables
    if (dayCount > 0 && dayCount <= 90) {
      for (let i = 0; i < dayCount; i++) {
        const dStr = shiftManilaDate(from, i);
        dayMap.set(dStr, {
          date: dStr,
          dateLabel: formatFullDay(dStr),
          orders: 0,
          itemsSold: 0,
          revenue: 0,
        });
      }
    }

    for (const tx of txRows || []) {
      if (isIgnoredTransactionStatus(tx.status)) continue;
      const dt = pickTxDate(tx);
      if (!dt) continue;
      const { dateStr } = getManilaParts(dt);
      if (dateStr < from || dateStr > to) continue;

      const revenue = pickTxTotal(tx);
      const pax = tx.queue_id ? paxByQueueId.get(Number(tx.queue_id)) || 1 : 1;
      const addonQty = addonQtyByTxId.get(Number(tx.transaction_id)) || 0;
      const itemsSold = pax + addonQty;

      if (!dayMap.has(dateStr)) {
        dayMap.set(dateStr, {
          date: dateStr,
          dateLabel: formatFullDay(dateStr),
          orders: 0,
          itemsSold: 0,
          revenue: 0,
        });
      }

      const row = dayMap.get(dateStr);
      row.orders += 1;
      row.itemsSold += itemsSold;
      row.revenue += revenue;
    }

    const rows = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));
    const totalRevenue = rows.reduce((sum, r) => sum + r.revenue, 0);
    const totalOrders = rows.reduce((sum, r) => sum + r.orders, 0);
    const totalItemsSold = rows.reduce((sum, r) => sum + r.itemsSold, 0);
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    const breakdown = rows.map((r) => ({
      ...r,
      sharePct: totalRevenue > 0 ? (r.revenue / totalRevenue) * 100 : 0,
    }));

    return NextResponse.json({
      from,
      to,
      summary: {
        totalRevenue,
        totalOrders,
        avgOrderValue,
        totalItemsSold,
      },
      breakdown,
    });
  } catch (err) {
    console.error('Error in GET /api/owner/sales-report:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to generate sales report.' },
      { status: 500 }
    );
  }
}
