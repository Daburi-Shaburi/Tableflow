import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase/server';
import LocalStateStore from '../../../../../lib/tableside/repositories/LocalStateStore';

const BUCKET_MARKER = '/storage/v1/object/public/payment-proofs/';
const PRICE_PER_PAX = 199;
const DISCOUNT_RATE = 0.2;

function computeDiscount(eligiblePax) {
  return Math.round(PRICE_PER_PAX * DISCOUNT_RATE * (Number(eligiblePax) || 0) * 100) / 100;
}

async function findTable(supabase, token) {
  return supabase
    .from('tbl_Table')
    .select(
      'table_id, table_number, capacity, table_status, start_time, current_session_id, queue_id, billing_out_ping, payment_method, discount_request, discount_request_start, payment_proof_url, payment_proof_status, payment_proof_start'
    )
    .eq('token', String(token || '').trim())
    .maybeSingle();
}

function sameTimestamp(a, b) {
  if (!a || !b) return false;
  return new Date(a).getTime() === new Date(b).getTime();
}

function sameSittingProof(table) {
  return sameTimestamp(table.payment_proof_start, table.start_time);
}

function activeDiscountRequestForTables(tables) {
  for (const t of tables) {
    if (t.discount_request && sameTimestamp(t.discount_request_start, t.start_time)) {
      return String(t.discount_request).trim().toLowerCase();
    }
  }
  return null;
}

async function loadPartyBillingState(supabase, table) {
  let partyTables = [table];
  if (table.queue_id) {
    const { data: siblingTables } = await supabase
      .from('tbl_Table')
      .select(
        'table_id, table_number, capacity, table_status, start_time, current_session_id, queue_id, billing_out_ping, payment_method, discount_request, discount_request_start, payment_proof_url, payment_proof_status, payment_proof_start'
      )
      .eq('queue_id', table.queue_id)
      .order('table_number', { ascending: true });

    if (Array.isArray(siblingTables) && siblingTables.length > 0) {
      partyTables = siblingTables;
    }
  }

  let queueRow = null;
  if (table.queue_id) {
    const { data: q } = await supabase
      .from('tbl_queue')
      .select(
        'queue_id, queue_number, pax, customer_name, payment_method, discount_requested, discount_type, discount_pax, discount_verified'
      )
      .eq('queue_id', table.queue_id)
      .maybeSingle();
    queueRow = q || null;
  }

  const discountRequest = activeDiscountRequestForTables(partyTables);
  const localDecision = LocalStateStore.getDiscountDecision(table.table_id, table.start_time);

  let discountVerified = false;
  let discountPax = 0;
  if (discountRequest) {
    if (queueRow && typeof queueRow.discount_verified === 'boolean') {
      discountVerified = Boolean(queueRow.discount_verified);
      discountPax = discountVerified ? Math.max(0, Number(queueRow.discount_pax) || 0) : 0;
    } else if (localDecision) {
      discountVerified = Boolean(localDecision.verified);
      discountPax = discountVerified ? Math.max(0, Number(localDecision.pax) || 0) : 0;
    }
  }

  // Load add-on orders matching useBillRequests.js exact calculation
  const tableIds = partyTables.map((t) => t.table_id);
  const { data: orderRows } = await supabase
    .from('tbl_Order')
    .select(
      'order_id, table_id, created_on, status, order_type, session_id, ' +
        'tbl_OrderItem ( menu_item_id, quantity, price_at_order, tbl_MenuItem ( item_name ) )'
    )
    .in('table_id', tableIds);

  const ordersByTableId = new Map();
  for (const row of orderRows || []) {
    const tid = Number(row.table_id);
    if (!ordersByTableId.has(tid)) ordersByTableId.set(tid, []);
    ordersByTableId.get(tid).push(row);
  }

  let addonsTotal = 0;
  const addonMap = new Map();
  for (const t of partyTables) {
    const tableStartMs = t.start_time ? new Date(t.start_time).getTime() : 0;
    const tOrders = ordersByTableId.get(Number(t.table_id)) || [];
    for (const ord of tOrders) {
      const ordStatus = String(ord.status || '').trim().toLowerCase();
      if (['cancelled', 'canceled', 'removed'].includes(ordStatus)) continue;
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

  const pax =
    Number(queueRow?.pax) ||
    partyTables.reduce((sum, t) => sum + (Number(t.capacity) || 0), 0);
  const baseTotal = pax * PRICE_PER_PAX;
  const grossTotal = baseTotal + addonsTotal;
  const discountAmount =
    discountRequest && discountVerified && discountPax > 0
      ? computeDiscount(discountPax)
      : 0;
  const amountDue = Math.max(0, Math.round((grossTotal - discountAmount) * 100) / 100);

  // Payment method: prefer tbl_Table.payment_method, fall back to tbl_queue.payment_method
  const rawMethod =
    partyTables.map((t) => t.payment_method).find(Boolean) || queueRow?.payment_method || '';
  const paymentMethod = String(rawMethod).trim().toLowerCase();

  // Proof status across party tables (current sitting only)
  let proofStatus = null;
  let proofUrl = null;
  for (const t of partyTables) {
    if (sameSittingProof(t)) {
      proofStatus = t.payment_proof_status || null;
      proofUrl = t.payment_proof_url || null;
      break;
    }
  }

  return {
    partyTables,
    billingOut: partyTables.some((t) => Boolean(t.billing_out_ping)),
    paymentMethod,
    proofStatus,
    proofUrl,
    discountRequest,
    discountVerified,
    discountPax,
    breakdown: {
      pax,
      pricePerPax: PRICE_PER_PAX,
      baseTotal,
      addonItems: [...addonMap.values()],
      addonsTotal,
      grossTotal,
      discountAmount,
      amountDue,
      tableNumbers: partyTables.map((t) => t.table_number),
    },
  };
}

// GET: what the customer's waiting screen needs (payment method, discount verification, new bill breakdown, receipt status)
export async function GET(_request, { params }) {
  try {
    const { token } = await params;
    const supabase = createServerSupabase();
    const { data: table, error } = await findTable(supabase, token);
    if (error || !table) {
      return NextResponse.json({ message: 'Table not found.' }, { status: 404 });
    }

    const state = await loadPartyBillingState(supabase, table);
    return NextResponse.json({
      success: true,
      billingOut: state.billingOut,
      paymentMethod: state.paymentMethod,
      proofStatus: state.proofStatus,
      proofUrl: state.proofUrl,
      discountRequest: state.discountRequest,
      discountVerified: state.discountVerified,
      discountPax: state.discountPax,
      breakdown: state.breakdown,
    });
  } catch (err) {
    console.error('Payment proof status error:', err);
    return NextResponse.json({ message: 'Internal server error.' }, { status: 500 });
  }
}

// POST: customer sends the link of the screenshot they uploaded
export async function POST(request, { params }) {
  try {
    const { token } = await params;
    const body = await request.json().catch(() => ({}));
    const proofUrl = String(body.proofUrl || '').trim();

    const base = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
    if (!proofUrl || !proofUrl.startsWith(base) || !proofUrl.includes(BUCKET_MARKER)) {
      return NextResponse.json({ message: 'Invalid receipt image.' }, { status: 400 });
    }

    const supabase = createServerSupabase();
    const { data: table, error } = await findTable(supabase, token);
    if (error || !table) {
      return NextResponse.json({ message: 'Table not found.' }, { status: 404 });
    }
    if (String(table.table_status || '').trim().toLowerCase() !== 'occupied' || !table.billing_out_ping) {
      return NextResponse.json({ message: 'There is no bill waiting for payment.' }, { status: 409 });
    }

    const state = await loadPartyBillingState(supabase, table);

    if (state.paymentMethod !== 'gcash') {
      return NextResponse.json({ message: 'This bill is not paid with GCash.' }, { status: 409 });
    }
    if (state.discountRequest && !state.discountVerified) {
      return NextResponse.json(
        { message: 'Please wait for the cashier to verify your discount IDs first.' },
        { status: 409 }
      );
    }
    if (state.proofStatus === 'verified') {
      return NextResponse.json({ success: true, alreadyVerified: true });
    }

    const { error: updateError } = await supabase
      .from('tbl_Table')
      .update({
        payment_proof_url: proofUrl,
        payment_proof_status: 'pending',
        payment_proof_start: table.start_time,
      })
      .eq('table_id', table.table_id);

    if (updateError) {
      return NextResponse.json(
        { message: 'Could not save your receipt.', error: updateError.message },
        { status: 500 }
      );
    }

    if (table.queue_id) {
      await supabase
        .from('tbl_queue')
        .update({ payment_proof_url: proofUrl })
        .eq('queue_id', table.queue_id);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Payment proof upload error:', err);
    return NextResponse.json({ message: 'Internal server error.' }, { status: 500 });
  }
}
