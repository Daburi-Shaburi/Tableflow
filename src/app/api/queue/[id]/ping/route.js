import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase/server';
import { createTableManagementContext, TableAccessError } from '../../../../../lib/tableside';
import LocalStateStore from '../../../../../lib/tableside/repositories/LocalStateStore';

/**
 * POST /api/queue/[id]/ping
 * Front Desk pings/calls a waiting customer so their queue number & name appear
 * prominently on the outside customer Queue Display (/queue-display) with a chime.
 */
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const queueId = parseInt(id, 10);
    if (!queueId || Number.isNaN(queueId)) {
      return NextResponse.json({ message: 'Invalid queue ID.' }, { status: 400 });
    }

    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanChangeTableStatus(actor);

    const supabase = createServerSupabase();
    const { data: queueRow, error } = await supabase
      .from('tbl_queue')
      .select('queue_id, queue_number, customer_name, pax, status')
      .eq('queue_id', queueId)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { message: error.message || 'Unable to look up queue entry.' },
        { status: 500 }
      );
    }

    if (!queueRow) {
      return NextResponse.json({ message: 'Queue entry not found.' }, { status: 404 });
    }

    if (String(queueRow.status || '').toLowerCase() !== 'waiting') {
      return NextResponse.json(
        { message: `${queueRow.queue_number} is no longer waiting in the queue.` },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    let nextPingCount = 1;

    // Try persisting call state in Supabase (shared across all devices)
    const { data: existingCallData, error: existingCallErr } = await supabase
      .from('tbl_queue')
      .select('called_at, ping_count')
      .eq('queue_id', queueId)
      .maybeSingle();

    const hasDbCallColumns =
      !existingCallErr ||
      (existingCallErr.code !== '42703' &&
        !String(existingCallErr.message || '').includes('called_at') &&
        !String(existingCallErr.message || '').includes('ping_count'));

    if (hasDbCallColumns && !existingCallErr) {
      nextPingCount = existingCallData?.called_at
        ? (Number(existingCallData.ping_count) || 1) + 1
        : 1;

      await supabase
        .from('tbl_queue')
        .update({ called_at: null })
        .eq('status', 'waiting')
        .neq('queue_id', queueId);

      await supabase
        .from('tbl_queue')
        .update({ called_at: nowIso, ping_count: nextPingCount })
        .eq('queue_id', queueId);
    }

    const called = LocalStateStore.setCalledQueue({
      queue_id: queueRow.queue_id,
      queue_number: queueRow.queue_number,
      customer_name: queueRow.customer_name,
      pax: queueRow.pax,
    });
    if (hasDbCallColumns && !existingCallErr) {
      called.called_at = nowIso;
      called.ping_count = nextPingCount;
    }

    return NextResponse.json({
      success: true,
      called,
      message: `Calling ${queueRow.queue_number}${queueRow.customer_name ? ` (${queueRow.customer_name})` : ''} on the queue display.`,
    });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in POST /api/queue/[id]/ping:', err);
    return NextResponse.json(
      { message: 'Failed to ping customer.', error: err.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/queue/[id]/ping
 * Clears the currently called queue entry from the outside display.
 */
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const queueId = parseInt(id, 10);

    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanChangeTableStatus(actor);

    const supabase = createServerSupabase();
    if (!Number.isNaN(queueId)) {
      await supabase
        .from('tbl_queue')
        .update({ called_at: null, ping_count: 0 })
        .eq('queue_id', queueId);
    }

    LocalStateStore.clearCalledQueue(Number.isNaN(queueId) ? null : queueId);
    return NextResponse.json({ success: true, message: 'Queue call cleared.' });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in DELETE /api/queue/[id]/ping:', err);
    return NextResponse.json({ message: 'Failed to clear queue call.' }, { status: 500 });
  }
}
