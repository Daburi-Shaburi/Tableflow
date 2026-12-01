import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../FrontDesk/lib/supabase/client';

// "UNLTD 199" = unlimited grill base for PHP 199 per person, plus any paid orders.
export const PRICE_PER_PAX = 199;

// Status saved on each finished transaction (must be allowed by tbl_Transaction's rules)
export const TRANSACTION_STATUS = 'Paid';
export const PAYMENT_METHODS = ['Cash', 'GCash'];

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
  // 1. Tables that are billing out
  const { data: tables, error: tErr } = await supabase
    .from('tbl_Table')
    .select('*')
    .eq('billing_out_ping', true)
    .order('table_number', { ascending: true });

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
      .select('queue_id, queue_number, pax')
      .in('queue_id', queueIds);

    if (qErr) {
      throw new Error(qErr.message);
    }
    queues = Object.fromEntries((qs || []).map((q) => [q.queue_id, q]));
  }

  // 3. Load paid orders/add-ons for these billing tables during their current sitting
  const tableIds = billingTables.map((t) => t.table_id);
  const ordersByTableId = new Map();
  if (tableIds.length > 0) {
    const { data: orderRows } = await supabase
      .from('tbl_Order')
      .select('order_id, table_id, created_on, tbl_OrderItem ( quantity, price_at_order )')
      .in('table_id', tableIds);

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
      .map((t) => (t.start_time ? new Date(t.start_time).getTime() : null))
      .filter(Boolean);
    const seatedAt = starts.length ? Math.min(...starts) : null;

    let addonsTotal = 0;
    for (const t of g.tables) {
      const tableStartMs = t.start_time ? new Date(t.start_time).getTime() : 0;
      const tOrders = ordersByTableId.get(Number(t.table_id)) || [];
      for (const ord of tOrders) {
        const ordMs = ord.created_on ? new Date(ord.created_on).getTime() : 0;
        if (tableStartMs && ordMs && ordMs < tableStartMs - 5000) continue;
        for (const item of ord.tbl_OrderItem || []) {
          addonsTotal += (Number(item.price_at_order) || 0) * (Number(item.quantity) || 0);
        }
      }
    }

    const baseTotal = pax * PRICE_PER_PAX;
    return {
      ...g,
      queueNumber: q?.queue_number ?? null,
      pax,
      seatedAt,
      baseTotal,
      addonsTotal,
      total: baseTotal + addonsTotal,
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

    await refresh();
    return data;
  }

  return { bills, loading, error, now, refresh, completeBilling };
}
