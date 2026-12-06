import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../FrontDesk/lib/supabase/client';
import { parseUtcTimestamp } from '../../../lib/manilaDate';
import {
  calculateOvertimePenalty,
  fetchBillingConfig,
} from '../../../lib/overtimePenalty';

// "UNLTD 199" = unlimited grill base for PHP 199 per person, plus any paid orders.
export const PRICE_PER_PAX = 199;

// Status saved on each finished transaction (must be allowed by tbl_Transaction's rules)
export const TRANSACTION_STATUS = 'Paid';
export const PAYMENT_METHODS = ['Cash', 'GCash'];

// false = bill every add-on the customer ordered (even if the waiter has not marked it done yet).
// true  = bill only add-ons the waiter already marked Completed.
const BILL_ONLY_COMPLETED_ORDERS = true;

export function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDuration(fromMs, toMs) {
  if (!fromMs) return '-';
  const minutes = Math.max(0, Math.floor((toMs - fromMs) / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

async function fetchBillsList() {
  // 1. Tables that are billing out + billing config
  const [{ data: tables, error: tErr }, billingConfig] = await Promise.all([
    supabase
      .from('tbl_Table')
      .select('*')
      .eq('billing_out_ping', true)
      .order('table_number', { ascending: true }),
    fetchBillingConfig(supabase),
  ]);

  if (tErr) {
    throw new Error(tErr.message);
  }

  const billingTables = tables || [];
  if (billingTables.length === 0) return [];

  // 2. The parties sitting at those tables
  const queueIds = [...new Set(billingTables.map((t) => t.queue_id).filter(Boolean))];
  let queues = {};
  if (queueIds.length > 0) {
    const { data: qs, error: qErr } = await supabase
      .from('tbl_queue')
      .select(`
        queue_id,
        queue_number,
        pax,
        customer_name,
        payment_method,
        payment_proof_url
      `)
      .in('queue_id', queueIds);

    if (qErr) {
      throw new Error(qErr.message);
    }
    queues = Object.fromEntries((qs || []).map((q) => [q.queue_id, q]));
  }

  // 3. Load completed add-on orders for these billing tables during their current sitting
  const tableIds = billingTables.map((t) => t.table_id);
  const ordersByTableId = new Map();
  if (tableIds.length > 0) {
  const { data: orderRows, error: oErr } = await supabase
    .from('tbl_Order')
    .select(
      'order_id, table_id, created_on, status, order_type, session_id, ' +
        'tbl_OrderItem ( menu_item_id, quantity, price_at_order, tbl_MenuItem ( item_name ) )'
    )
    .in('table_id', tableIds);

  if (oErr) {
    throw new Error(oErr.message);
  }

  for (const row of orderRows || []) {
    const tid = Number(row.table_id);
    if (!ordersByTableId.has(tid)) ordersByTableId.set(tid, []);
    ordersByTableId.get(tid).push(row);
  }
}

  // 4. One bill per party (a party can have several tables)
  const groups = new Map();
  for (const t of billingTables) {
    const key = t.queue_id ?? `t${t.table_id}`;
    if (!groups.has(key)) groups.set(key, { key, queueId: t.queue_id ?? null, tables: [] });
    groups.get(key).tables.push(t);
  }

  const list = [...groups.values()].map((g) => {
    const q = g.queueId ? queues[g.queueId] : null;
    const pax = q?.pax ?? g.tables.reduce((sum, t) => sum + (t.capacity || 0), 0);
    const starts = g.tables
      .map((t) => (t.start_time ? parseUtcTimestamp(t.start_time)?.getTime() : null))
      .filter(Boolean);
    const seatedAt = starts.length ? Math.min(...starts) : null;
    const billingOutTimes = g.tables
      .map((t) => (t.billing_out_at ? parseUtcTimestamp(t.billing_out_at)?.getTime() : null))
      .filter(Boolean);
    const billedAt = billingOutTimes.length ? Math.min(...billingOutTimes) : Date.now();
    const limitMinutes = Math.max(
      ...g.tables.map((t) =>
        Number(t.dining_time_limit) > 0
          ? Number(t.dining_time_limit)
          : billingConfig.dining_limit_minutes
      )
    );

    let addonsTotal = 0;
    const addonMap = new Map();
    for (const t of g.tables) {
      const tableStartMs = t.start_time ? new Date(t.start_time).getTime() : 0;
      const tOrders = ordersByTableId.get(Number(t.table_id)) || [];
      for (const ord of tOrders) {
        const ordStatus = String(ord.status || '').trim().toLowerCase();
        if (['cancelled', 'canceled', 'removed'].includes(ordStatus)) continue;
        if (BILL_ONLY_COMPLETED_ORDERS && ordStatus !== 'completed') continue;
        if (String(ord.order_type || '').trim().toLowerCase() === 'initial') continue;

        if (t.current_session_id && ord.session_id) {
          if (String(ord.session_id) !== String(t.current_session_id)) continue;
        } else {
          const ordMs = ord.created_on ? new Date(ord.created_on).getTime() : 0;
          if (tableStartMs && ordMs && ordMs < tableStartMs - 5000) continue;
        }

        for (const item of ord.tbl_OrderItem || []) {
          const qty = Number(item.quantity) || 0;
          const unitPrice = Number(item.price_at_order) || 0;
          if (qty <= 0) continue;
          const subtotal = unitPrice * qty;
          addonsTotal += subtotal;

          const itemName = item.tbl_MenuItem?.item_name || `Item #${item.menu_item_id || ''}`.trim();
          const mapKey = `${item.menu_item_id ?? itemName}-${unitPrice}`;
          const existing = addonMap.get(mapKey);
          if (existing) {
            existing.quantity += qty;
            existing.subtotal += subtotal;
          } else {
            addonMap.set(mapKey, {
              key: mapKey,
              name: itemName,
              quantity: qty,
              unitPrice,
              subtotal,
            });
          }
        }
      }
    }

    const basePaxPrice = billingConfig.base_pax_price;
    const baseTotal = pax * basePaxPrice;
    const overtime = calculateOvertimePenalty({
      startTime: seatedAt,
      endTime: billedAt,
      limitMinutes,
      pax,
      basePenalty: billingConfig.overtime_penalty,
      intervalPenalty: billingConfig.overtime_interval_penalty,
      intervalMinutes: billingConfig.overtime_interval_minutes,
    });
    return {
      ...g,
      queueNumber: q?.queue_number ?? null,
      customerName: q?.customer_name ?? null,
      paymentProofUrl:
        q?.payment_proof_url ?? null,
      paymentMethod: (() => {
        const raw = g.tables.map((t) => t.payment_method).find(Boolean);
        if (!raw) return null;
        return String(raw).toLowerCase() === 'gcash' ? 'GCash' : 'Cash';
      })(),
      pax,
      seatedAt,
      billedAt,
      basePaxPrice,
      baseTotal,
      addonsTotal,
      addonItems: [...addonMap.values()],
      overtime,
      total: baseTotal + addonsTotal + overtime.totalPenalty,
    };
  });

  list.sort((a, b) => (a.seatedAt || 0) - (b.seatedAt || 0));
  return list;
}

export default function useBillRequests() {
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    try {
      const list = await fetchBillsList();
      setError(null);
      setBills(list);
    } catch (err) {
      console.error('Bill requests load error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const list = await fetchBillsList();
        if (!ignore) {
          setError(null);
          setBills(list);
          setLoading(false);
        }
      } catch (err) {
        if (!ignore) {
          console.error('Bill requests load error:', err);
          setError(err.message);
          setLoading(false);
        }
      }
    }
    init();

    const channel = supabase
      .channel('cashier-bill-requests')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_Table' }, () => {
        if (!ignore) refresh();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_Order' }, () => {
        if (!ignore) refresh();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_OrderItem' }, () => {
        if (!ignore) refresh();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_BillingConfig' }, () => {
        if (!ignore) refresh();
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tbl_queue',
        },
        () => {
          if (!ignore) refresh();
        }
      )
      .subscribe();

    const poll = setInterval(() => {
      if (!ignore) refresh();
    }, 15000);
    const tick = setInterval(() => setNow(Date.now()), 30000);

    return () => {
      ignore = true;
      supabase.removeChannel(channel);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  // Called when the cashier confirms payment: saves the transaction,
  // frees the tables and closes the queue record. Returns the transaction id.
  async function completeBilling(bill, { paymentMethod = 'Cash', staffId = null } = {}) {
    const { data, error: rpcError } = await supabase.rpc('complete_billing', {
      p_queue_id: bill.queueId,
      p_table_ids: bill.tables.map((t) => t.table_id),
      p_staff_id: staffId,
      p_payment_method: paymentMethod,
      p_subtotal: bill.total,
      p_total: bill.total,
      p_status: TRANSACTION_STATUS,
    });

    if (rpcError) {
      console.error('Complete billing failed:', rpcError);
      alert(`Could not complete payment: ${rpcError.message}`);
      await refresh();
      return null;
    }

    if (data !== null && data !== undefined) {
      try {
        const [assignRes, breakdownRes] = await Promise.all([
          fetch('/api/cashier/orders/assign-transaction', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              transactionId: data,
              tables: (bill.tables || []).map((t) => ({
                table_id: t.table_id,
                current_session_id: t.current_session_id ?? null,
                start_time: t.start_time ?? null,
              })),
            }),
          }),
          fetch('/api/cashier/transactions/breakdown', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              transactionId: data,
              baseTotal: bill.baseTotal ?? 0,
              addonsTotal: bill.addonsTotal ?? 0,
              penaltyTotal: bill.overtime?.totalPenalty ?? 0,
              sessionStartTime: bill.seatedAt ? new Date(bill.seatedAt).toISOString() : null,
              sessionEndTime: bill.billedAt ? new Date(bill.billedAt).toISOString() : new Date().toISOString(),
            }),
          }),
        ]);

        if (!assignRes.ok) {
          const errBody = await assignRes.json().catch(() => ({}));
          console.error('Assign transaction_id to orders failed:', errBody.message || assignRes.status);
        }
        if (!breakdownRes.ok) {
          const errBody = await breakdownRes.json().catch(() => ({}));
          console.error('Save transaction breakdown failed:', errBody.message || breakdownRes.status);
        }
      } catch (err) {
        console.error('Post-billing updates error:', err);
      }
    }

    await refresh();
    return data;
  }

  return { bills, loading, error, now, refresh, completeBilling };
}
