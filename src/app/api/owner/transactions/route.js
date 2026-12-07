import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { formatManilaTime, getManilaTodayStr, parseUtcTimestamp } from '../../../../lib/manilaDate';
import { fetchBillingConfig } from '../../../../lib/overtimePenalty';
import {
  formatFullDay,
  getManilaParts,
  pickTxDate,
  pickTxTotal,
  shiftManilaDate,
} from '../../../../lib/ownerAnalytics';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_PAGE_SIZE = 20;

/**
 * GET /api/owner/transactions?from=YYYY-MM-DD&to=YYYY-MM-DD&status=all&search=&page=1&limit=20
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const todayStr = getManilaTodayStr();
    const isAllTime = String(searchParams.get('range') || '').trim().toLowerCase() === 'all';
    const from = String(searchParams.get('from') || shiftManilaDate(todayStr, -6));
    const to = String(searchParams.get('to') || todayStr);
    const sortBy = String(searchParams.get('sortBy') || searchParams.get('status') || 'all')
      .trim()
      .toLowerCase();
    const search = String(searchParams.get('search') || '').trim().toLowerCase();
    const page = Math.max(1, Number(searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit')) || DEFAULT_PAGE_SIZE));

    if (!isAllTime && (!ISO_DATE_RE.test(from) || !ISO_DATE_RE.test(to))) {
      return NextResponse.json(
        { message: 'Please provide valid From and To dates.' },
        { status: 400 }
      );
    }

    if (!isAllTime && from > to) {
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
      { data: tableRows, error: tblErr },
      billingConfig,
    ] = await Promise.all([
      supabase.from('tbl_Transaction').select('*').order('transaction_id', { ascending: false }),
      supabase
        .from('tbl_Order')
        .select(
          'order_id, transaction_id, status, tbl_Table ( table_number ), tbl_OrderItem ( quantity, price_at_order, tbl_MenuItem ( item_name ) )'
        ),
      supabase
        .from('tbl_queue')
        .select('queue_id, queue_number, customer_name, pax, payment_proof_url'),
      supabase.from('tbl_Table').select('table_id, table_number'),
      fetchBillingConfig(supabase),
    ]);

    const basePaxPrice = Number(billingConfig?.base_pax_price) > 0 ? Number(billingConfig.base_pax_price) : 199;

    if (txErr) {
      return NextResponse.json({ message: txErr.message }, { status: 500 });
    }
    if (ordErr) {
      console.warn('owner/transactions order load warning:', ordErr.message);
    }
    if (qErr) {
      console.warn('owner/transactions queue load warning:', qErr.message);
    }
    if (tblErr) {
      console.warn('owner/transactions table load warning:', tblErr.message);
    }

    const queueById = new Map((queueRows || []).map((q) => [Number(q.queue_id), q]));
    const tableById = new Map((tableRows || []).map((t) => [Number(t.table_id), t.table_number]));

    const ordersByTxId = new Map();
    for (const ord of orderRows || []) {
      const ordStatus = String(ord.status || '').trim().toLowerCase();
      if (['cancelled', 'canceled', 'removed'].includes(ordStatus)) continue;
      if (!ord.transaction_id) continue;
      const tid = Number(ord.transaction_id);
      if (!ordersByTxId.has(tid)) ordersByTxId.set(tid, []);
      ordersByTxId.get(tid).push(ord);
    }

    const statusSet = new Set();
    const filtered = [];

    for (const tx of txRows || []) {
      const txStatus = String(tx.status || 'Paid').trim();
      if (txStatus) statusSet.add(txStatus);

      const dt = pickTxDate(tx);
      if (!dt) continue;
      const { dateStr } = getManilaParts(dt);
      if (!isAllTime && (dateStr < from || dateStr > to)) continue;

      const txId = Number(tx.transaction_id);
      const q = tx.queue_id ? queueById.get(Number(tx.queue_id)) : null;
      const linkedOrders = ordersByTxId.get(txId) || [];

      const tableNums = [
        ...new Set(
          linkedOrders
            .map((o) => o.tbl_Table?.table_number)
            .filter((n) => n !== undefined && n !== null)
        ),
      ].sort((a, b) => Number(a) - Number(b));

      const fallbackTableNum =
        tx.table_number ?? (tx.table_id ? tableById.get(Number(tx.table_id)) : null);

      const tableLabel =
        tableNums.length > 0
          ? tableNums.map((n) => `Table ${n}`).join(', ')
          : fallbackTableNum !== undefined && fallbackTableNum !== null
            ? `Table ${fallbackTableNum}`
            : '—';

      const amount = pickTxTotal(tx);
      let addonQty = 0;
      let computedAddonsTotal = 0;
      const items = [];

      for (const ord of linkedOrders) {
        for (const it of ord.tbl_OrderItem || []) {
          const qty = Number(it.quantity) || 0;
          if (qty <= 0) continue;
          const subtotal = (Number(it.price_at_order) || 0) * qty;
          addonQty += qty;
          computedAddonsTotal += subtotal;
          items.push({
            name: it.tbl_MenuItem?.item_name || 'Item',
            quantity: qty,
            price: Number(it.price_at_order) || 0,
            subtotal,
          });
        }
      }

      const addonsTotal = Number(tx.addons_total) > 0 ? Number(tx.addons_total) : computedAddonsTotal;
      const penaltyTotal = Number(tx.penalty_total) || 0;
      const discountAmount = Number(tx.discount_amount) || 0;
      const discountPax = Number(tx.discount_pax) || 0;
      const discountType = tx.discount_requested
        ? String(tx.discount_requested).trim().toLowerCase()
        : null;
      const grossAmount = Number(tx.subtotal) > amount ? Number(tx.subtotal) : amount + discountAmount;
      const baseTotal =
        Number(tx.base_total) > 0
          ? Number(tx.base_total)
          : Math.max(0, grossAmount - addonsTotal - penaltyTotal);
      const pax =
        q?.pax && Number(q.pax) > 0
          ? Number(q.pax)
          : Math.max(1, Math.round(baseTotal / basePaxPrice));

      const paymentMethodStr = String(tx.payment_method || 'Cash').trim();
      const hasAddons = addonsTotal > 0 || items.length > 0;
      if (sortBy === 'gcash' && paymentMethodStr.toLowerCase() !== 'gcash') continue;
      if (sortBy === 'cash' && paymentMethodStr.toLowerCase() !== 'cash') continue;
      if (sortBy === 'with-addons' && !hasAddons) continue;
      if (sortBy === 'without-addons' && hasAddons) continue;

      if (search) {
        const matchesId = String(txId).includes(search) || `#${txId}`.includes(search);
        const matchesTable = tableLabel.toLowerCase().includes(search);
        const matchesCustomer = String(q?.customer_name || '').toLowerCase().includes(search);
        if (!matchesId && !matchesTable && !matchesCustomer) continue;
      }

      const startDt = parseUtcTimestamp(tx.session_start_time);
      const endDt = parseUtcTimestamp(tx.session_end_time);

      filtered.push({
        transaction_id: txId,
        dateStr,
        dateLabel: formatFullDay(dateStr),
        timeLabel: formatManilaTime(dt),
        sessionStartLabel: startDt ? formatManilaTime(startDt) : '—',
        sessionEndLabel: endDt ? formatManilaTime(endDt) : '—',
        tableLabel,
        pax,
        itemsCount: pax + addonQty,
        amount,
        baseTotal,
        addonsTotal,
        penaltyTotal,
        discountAmount,
        discountPax,
        discountType,
        paymentMethod: paymentMethodStr || 'Cash',
        paymentProofUrl: tx.payment_proof_url || q?.payment_proof_url || null,
        status: txStatus,
        customerName: q?.customer_name || null,
        queueNumber: q?.queue_number || null,
        items,
      });
    }

    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / limit));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * limit;
    const transactions = filtered.slice(startIdx, startIdx + limit);

    return NextResponse.json({
      transactions,
      totalCount,
      page: safePage,
      totalPages,
      limit,
      statuses: [...statusSet].sort(),
    });
  } catch (err) {
    console.error('Error in GET /api/owner/transactions:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to load transactions.' },
      { status: 500 }
    );
  }
}
