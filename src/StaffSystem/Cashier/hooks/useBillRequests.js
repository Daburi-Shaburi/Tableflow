import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../FrontDesk/lib/supabase/client';

// "UNLTD 199" = unlimited grill base for PHP 199 per person, plus any paid orders.
export const PRICE_PER_PAX = 199;

// Status saved on each finished transaction (must be allowed by tbl_Transaction's rules)
export const TRANSACTION_STATUS = 'Paid';
export const PAYMENT_METHODS = ['Cash', 'GCash'];

// PWD / Senior Citizen discount: 20% off the per-person price, for each eligible person
export const DISCOUNT_RATE = 0.2;
export const DISCOUNT_LABELS = {
  pwd: 'PWD',
  senior: 'Senior Citizen',
  both: 'PWD / Senior Citizen',
};

export function discountPerPerson() {
  return Math.round(PRICE_PER_PAX * DISCOUNT_RATE * 100) / 100;
}

export function computeDiscount(eligiblePax) {
  return Math.round(PRICE_PER_PAX * DISCOUNT_RATE * (Number(eligiblePax) || 0) * 100) / 100;
}

// false = bill every add-on the customer ordered (even if the waiter has not marked it done yet).
// true  = bill only add-ons the waiter already marked Completed.
const BILL_ONLY_COMPLETED_ORDERS = false;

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
      .select(
        'queue_id, queue_number, pax, customer_name, payment_method, discount_requested, discount_type, discount_pax, discount_verified'
      )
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

  // 3b. Load persisted per-customer ID verification records (non-fatal if empty)
  let storedDecisions = {};
  if (tableIds.length > 0) {
    try {
      const decRes = await fetch(
        `/api/cashier/bills/discount?tableIds=${encodeURIComponent(tableIds.join(','))}`,
        { cache: 'no-store' }
      );
      if (decRes.ok) {
        const decJson = await decRes.json().catch(() => ({}));
        if (decJson?.decisions && typeof decJson.decisions === 'object') {
          storedDecisions = decJson.decisions;
        }
      }
    } catch {
      // Ignore transient fetch errors; DB discount_verified / discount_pax still work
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

    const baseTotal = pax * PRICE_PER_PAX;
    const grossTotal = baseTotal + addonsTotal;

    const discountRequest = (() => {
      for (const t of g.tables) {
        if (!t.discount_request || !t.discount_request_start || !t.start_time) continue;
        const asked = new Date(t.discount_request_start).getTime();
        const seated = new Date(t.start_time).getTime();
        if (asked === seated) return t.discount_request;
      }
      return null;
    })();

    let storedBeneficiaries = [];
    let storedLocalVerified = false;
    let storedLocalPax = 0;
    for (const t of g.tables) {
      const rec = storedDecisions[String(t.table_id)];
      if (!rec) continue;
      if (rec.startTime && t.start_time) {
        const a = new Date(rec.startTime).getTime();
        const b = new Date(t.start_time).getTime();
        if (Number.isFinite(a) && Number.isFinite(b) && a !== b) continue;
      }
      if (rec.verified) {
        storedLocalVerified = true;
        storedLocalPax = Math.max(0, Number(rec.pax) || 0);
      }
      if (Array.isArray(rec.beneficiaries) && rec.beneficiaries.length > 0) {
        storedBeneficiaries = rec.beneficiaries;
        break;
      }
    }

    const discountVerified = Boolean(
      discountRequest && (q ? q.discount_verified : storedLocalVerified)
    );
    const discountPax = discountVerified
      ? Math.max(0, Number(q ? q.discount_pax : storedLocalPax) || 0)
      : 0;
    const discountDecision = discountVerified
      ? discountPax > 0
        ? { status: 'approved', pax: discountPax, beneficiaries: storedBeneficiaries }
        : { status: 'rejected', pax: 0, beneficiaries: [] }
      : null;
    const discountAmount =
      discountDecision?.status === 'approved' ? computeDiscount(discountDecision.pax) : 0;
    const amountDue = Math.max(0, Math.round((grossTotal - discountAmount) * 100) / 100);

    return {
      ...g,
      queueNumber: q?.queue_number ?? null,
      customerName: q?.customer_name ?? null,
      // GCash receipt the customer uploaded (ignored if it belongs to an older sitting)
      ...(() => {
        for (const t of g.tables) {
          if (!t.payment_proof_start || !t.start_time) continue;
          const sameSitting =
            new Date(t.payment_proof_start).getTime() === new Date(t.start_time).getTime();
          if (sameSitting) {
            return {
              paymentProofUrl: t.payment_proof_url || null,
              paymentProofStatus: t.payment_proof_status || null,
            };
          }
        }
        return { paymentProofUrl: null, paymentProofStatus: null };
      })(),
      // Discount the customer asked for ('pwd' | 'senior' | 'both') & server-verified status
      discountRequest,
      discountVerified,
      discountPax,
      discountDecision,
      discountAmount,
      paymentMethod: (() => {
        const raw = g.tables.map((t) => t.payment_method).find(Boolean) || q?.payment_method;
        if (!raw) return null;
        return String(raw).toLowerCase() === 'gcash' ? 'GCash' : 'Cash';
      })(),
      pax,
      seatedAt,
      baseTotal,
      addonsTotal,
      addonItems: [...addonMap.values()],
      total: grossTotal,
      amountDue,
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_queue' }, () => {
        if (!ignore) refresh();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_Order' }, () => {
        if (!ignore) refresh();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_OrderItem' }, () => {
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
  // `discount` (optional): { requested, status: 'approved' | 'rejected', pax, amount }
  async function completeBilling(
    bill,
    { paymentMethod = 'Cash', staffId = null, discount = null } = {}
  ) {
    const discountAmount = discount?.status === 'approved' ? Number(discount.amount) || 0 : 0;
    const grossTotal = bill.total;
    const netTotal = Math.max(0, Math.round((grossTotal - discountAmount) * 100) / 100);

    const { data, error: rpcError } = await supabase.rpc('complete_billing', {
      p_queue_id: bill.queueId,
      p_table_ids: bill.tables.map((t) => t.table_id),
      p_staff_id: staffId,
      p_payment_method: paymentMethod,
      p_subtotal: grossTotal, // before discount
      p_total: netTotal, // what the customer actually pays
      p_status: TRANSACTION_STATUS,
    });

    if (rpcError) {
      console.error('Complete billing failed:', rpcError);
      alert(`Could not complete payment: ${rpcError.message}`);
      await refresh();
      return null;
    }

    // Keep a record of the discount decision on the transaction (best effort)
    if (discount && data !== null && data !== undefined) {
      const { error: discountError } = await supabase.rpc('record_transaction_discount', {
        p_transaction_id: data,
        p_requested: discount.requested,
        p_status: discount.status,
        p_pax: discount.status === 'approved' ? Number(discount.pax) || 0 : 0,
        p_amount: discountAmount,
      });
      if (discountError) {
        console.error('Could not record discount on transaction:', discountError.message);
      }
    }

    // Keep the GCash receipt link on the finished transaction (best effort)
    if (bill.paymentProofUrl && data !== null && data !== undefined) {
      const { error: proofError } = await supabase.rpc('record_transaction_proof', {
        p_transaction_id: data,
        p_url: bill.paymentProofUrl,
      });
      if (proofError) {
        console.error('Could not record receipt on transaction:', proofError.message);
      }
    }

    if (data !== null && data !== undefined) {
      try {
        const billingOutRaw = (bill.tables || []).map((t) => t.billing_out_at).find(Boolean);
        const sessionEndIso = billingOutRaw
          ? new Date(billingOutRaw).toISOString()
          : new Date().toISOString();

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
              sessionEndTime: sessionEndIso,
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

  // Cashier verifies / rejects the GCash receipt: status = 'verified' | 'rejected' | 'pending'
  async function reviewPaymentProof(bill, status) {
    const { error: reviewError } = await supabase.rpc('review_payment_proof', {
      p_table_ids: bill.tables.map((t) => t.table_id),
      p_status: status,
    });
    if (reviewError) {
      console.error('Review payment proof failed:', reviewError);
      alert(`Could not update the receipt: ${reviewError.message}`);
      return false;
    }
    await refresh();
    return true;
  }

  // Cashier verifies customer IDs and submits the number of discounted customers + ID records.
  // status: 'approved' | 'rejected' | 'pending' (undo)
  async function saveDiscountDecision(bill, { status, pax = 0, beneficiaries = [] }) {
    try {
      const res = await fetch('/api/cashier/bills/discount', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queueId: bill.queueId,
          tableIds: bill.tables.map((t) => t.table_id),
          status,
          discountPax: pax,
          discountType: bill.discountRequest || null,
          beneficiaries,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        alert(data.message || 'Could not save discount verification.');
        return null;
      }
      await refresh();
      return data;
    } catch (err) {
      console.error('Save discount decision failed:', err);
      alert('Network error while saving discount verification.');
      return null;
    }
  }

  return {
    bills,
    loading,
    error,
    now,
    refresh,
    completeBilling,
    reviewPaymentProof,
    saveDiscountDecision,
  };
}