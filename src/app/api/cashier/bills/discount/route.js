import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase/server';
import LocalStateStore from '../../../../../lib/tableside/repositories/LocalStateStore';

/**
 * POST /api/cashier/bills/discount
 * Persists the cashier's manual ID verification & discounted guest count for a billing-out party.
 * Body: {
 *   queueId?: number | null,
 *   tableIds: number[],
 *   status: 'approved' | 'rejected' | 'pending',
 *   discountPax?: number,
 *   discountType?: string | null
 * }
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const status = String(body.status || '').trim().toLowerCase();
    const rawTableIds = Array.isArray(body.tableIds) ? body.tableIds : [];
    const tableIds = rawTableIds
      .map((id) => parseInt(id, 10))
      .filter((id) => Number.isInteger(id) && id > 0);
    const queueId =
      body.queueId !== null && body.queueId !== undefined && body.queueId !== ''
        ? parseInt(body.queueId, 10)
        : null;

    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return NextResponse.json(
        { message: 'Invalid discount verification status.' },
        { status: 400 }
      );
    }

    if (tableIds.length === 0 && !queueId) {
      return NextResponse.json(
        { message: 'At least one tableId or queueId is required.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();

    // Load affected tables to validate pax bounds & start_time
    let tablesQuery = supabase
      .from('tbl_Table')
      .select('table_id, capacity, start_time, queue_id, discount_request');
    if (tableIds.length > 0) {
      tablesQuery = tablesQuery.in('table_id', tableIds);
    } else {
      tablesQuery = tablesQuery.eq('queue_id', queueId);
    }

    const { data: tables, error: tablesErr } = await tablesQuery;
    if (tablesErr || !tables || tables.length === 0) {
      return NextResponse.json(
        { message: 'Could not find billing table(s).', error: tablesErr?.message },
        { status: 404 }
      );
    }

    const resolvedQueueId =
      queueId || tables.map((t) => t.queue_id).find((id) => id !== null && id !== undefined) || null;
    const resolvedTableIds = tables.map((t) => t.table_id);

    let maxPax = tables.reduce((sum, t) => sum + (Number(t.capacity) || 0), 0);
    if (resolvedQueueId) {
      const { data: qRow } = await supabase
        .from('tbl_queue')
        .select('pax')
        .eq('queue_id', resolvedQueueId)
        .maybeSingle();
      if (qRow?.pax) {
        maxPax = Number(qRow.pax);
      }
    }

    const requestedPax = parseInt(body.discountPax, 10);
    const verified = status !== 'pending';
    let safePax = 0;
    if (status === 'approved') {
      if (!Number.isInteger(requestedPax) || requestedPax < 0 || requestedPax > maxPax) {
        return NextResponse.json(
          { message: `Number of discounted customers must be between 0 and ${maxPax}.` },
          { status: 400 }
        );
      }
      safePax = requestedPax;
    }

    const resolvedType =
      String(
        body.discountType ||
          tables.map((t) => t.discount_request).find(Boolean) ||
          ''
      )
        .trim()
        .toLowerCase() || null;

    if (resolvedQueueId) {
      const { error: queueUpdateErr } = await supabase
        .from('tbl_queue')
        .update({
          discount_requested: Boolean(resolvedType),
          discount_type: resolvedType,
          discount_pax: safePax,
          discount_verified: verified,
        })
        .eq('queue_id', resolvedQueueId);

      if (queueUpdateErr) {
        return NextResponse.json(
          { message: 'Could not save discount verification.', error: queueUpdateErr.message },
          { status: 500 }
        );
      }
    }

    for (const t of tables) {
      if (verified) {
        LocalStateStore.setDiscountDecision(t.table_id, {
          startTime: t.start_time || null,
          verified: true,
          pax: safePax,
          type: resolvedType,
        });
      } else {
        LocalStateStore.clearDiscountDecision(t.table_id);
      }
    }

    // Touch tbl_Table so Supabase Realtime subscribers on the customer screen update immediately
    if (resolvedTableIds.length > 0 && resolvedType) {
      await supabase
        .from('tbl_Table')
        .update({ discount_request: resolvedType })
        .in('table_id', resolvedTableIds);
    }

    return NextResponse.json({
      success: true,
      queueId: resolvedQueueId,
      tableIds: resolvedTableIds,
      discountVerified: verified,
      discountPax: safePax,
      status: !verified ? 'pending' : safePax > 0 ? 'approved' : 'rejected',
    });
  } catch (err) {
    console.error('Error in POST /api/cashier/bills/discount:', err);
    return NextResponse.json(
      { message: 'Internal server error.', error: err.message },
      { status: 500 }
    );
  }
}
