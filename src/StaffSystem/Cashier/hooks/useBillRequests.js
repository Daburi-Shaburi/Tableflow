import { useCallback, useEffect, useState } from 'react';
// ADJUST if your Supabase client lives somewhere else
import { supabase } from '../../FrontDesk/lib/supabase/client';

// ASSUMPTION: "UNLTD 199" = unlimited for PHP 199 per person.
// Change this number if your price is different.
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

export default function useBillRequests() {
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(Date.now());

  const refresh = useCallback(async () => {
    // 1. Tables that are billing out
    const { data: tables, error: tErr } = await supabase
      .from('tbl_Table')
      .select('*')
      .eq('billing_out_ping', true)
      .order('table_number', { ascending: true });

    const all = await supabase.from('tbl_Table').select('table_number, table_status');
console.log('[cashier] ALL tables:', all.data, all.error);
    console.log('[cashier] billing tables:', tables, 'error:', tErr);
    if (tErr) {
      console.error('Bill requests load error:', tErr);
      setError(tErr.message);
      setLoading(false);
      return;
    }

    // 2. The parties sitting at those tables
    const queueIds = [...new Set((tables || []).map((t) => t.queue_id).filter(Boolean))];
    let queues = {};
    if (queueIds.length > 0) {
      const { data: qs, error: qErr } = await supabase
        .from('tbl_queue')
        .select('queue_id, queue_number, pax')
        .in('queue_id', queueIds);

      if (qErr) {
        console.error('Queue lookup error:', qErr);
        setError(qErr.message);
        setLoading(false);
        return;
      }
      queues = Object.fromEntries((qs || []).map((q) => [q.queue_id, q]));
    }

    // 3. One bill per party (a party can have several tables)
    const groups = new Map();
    for (const t of tables || []) {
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
      return {
        ...g,
        queueNumber: q?.queue_number ?? null,
        pax,
        seatedAt: starts.length ? Math.min(...starts) : null,
        total: pax * PRICE_PER_PAX,
      };
    });

    list.sort((a, b) => (a.seatedAt || 0) - (b.seatedAt || 0));

    setError(null);
    setBills(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();

    const channel = supabase
      .channel('cashier-bill-requests')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_Table' }, () => refresh())
      .subscribe();

    const poll = setInterval(refresh, 15000); // safety net
    const tick = setInterval(() => setNow(Date.now()), 30000); // dining-time display

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  // Called when the cashier confirms payment: saves the transaction,
  // frees the tables and closes the queue record. Returns the transaction id.
  async function completeBilling(bill, { paymentMethod = 'Cash', staffId = null } = {}) {
    const { data, error } = await supabase.rpc('complete_billing', {
      p_queue_id: bill.queueId,
      p_table_ids: bill.tables.map((t) => t.table_id),
      p_staff_id: staffId,
      p_payment_method: paymentMethod,
      p_subtotal: bill.total,
      p_total: bill.total,
      p_status: TRANSACTION_STATUS,
    });

    if (error) {
      console.error('Complete billing failed:', error);
      alert(`Could not complete payment: ${error.message}`);
      await refresh();
      return null;
    }

    await refresh();
    return data; // the new transaction_id
  }

  return { bills, loading, error, now, refresh, completeBilling };
}
