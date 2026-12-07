import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { getManilaStartOfDayIso } from '../../../../lib/manilaDate';
import LocalStateStore from '../../../../lib/tableside/repositories/LocalStateStore';

/**
 * GET /api/queue/display
 * Public read-only endpoint for the outside customer Queue Display screen (/queue-display).
 * Returns:
 *  - nowCalling : the waiting customer currently pinged/called by Front Desk (or null)
 *  - upNext     : the next waiting party in line (excluding nowCalling)
 *  - upcoming   : remaining waiting parties after upNext
 *  - totalWaiting
 */
export async function GET() {
  try {
    const supabase = createServerSupabase();
    const startOfDayIso = getManilaStartOfDayIso();

    let { data, error } = await supabase
      .from('tbl_queue')
      .select('queue_id, queue_number, customer_name, pax, status, created_at, called_at, ping_count')
      .eq('status', 'waiting')
      .gte('created_at', startOfDayIso)
      .order('created_at', { ascending: true });

    let hasDbCallColumns = true;
    if (
      error &&
      (error.code === '42703' ||
        String(error.message || '').includes('called_at') ||
        String(error.message || '').includes('ping_count'))
    ) {
      hasDbCallColumns = false;
      ({ data, error } = await supabase
        .from('tbl_queue')
        .select('queue_id, queue_number, customer_name, pax, status, created_at')
        .eq('status', 'waiting')
        .gte('created_at', startOfDayIso)
        .order('created_at', { ascending: true }));
    }

    if (error) {
      return NextResponse.json(
        { message: error.message || 'Failed to load queue display.' },
        { status: 500 }
      );
    }

    const waiting = data || [];
    let nowCalling = null;

    if (hasDbCallColumns) {
      const calledRows = waiting
        .filter((q) => Boolean(q.called_at))
        .sort((a, b) => new Date(b.called_at).getTime() - new Date(a.called_at).getTime());

      if (calledRows.length > 0) {
        const match = calledRows[0];
        nowCalling = {
          queue_id: match.queue_id,
          queue_number: match.queue_number,
          customer_name: match.customer_name || null,
          pax: match.pax,
          created_at: match.created_at,
          called_at: match.called_at,
          ping_count: Number(match.ping_count) || 1,
        };
      }
    } else {
      const storedCall = LocalStateStore.getCalledQueue();
      if (storedCall?.queue_id) {
        const match = waiting.find((q) => Number(q.queue_id) === Number(storedCall.queue_id));
        if (match) {
          nowCalling = {
            queue_id: match.queue_id,
            queue_number: match.queue_number,
            customer_name: match.customer_name || null,
            pax: match.pax,
            created_at: match.created_at,
            called_at: storedCall.called_at,
            ping_count: storedCall.ping_count || 1,
          };
        } else {
          // Auto-clear stale call once the party has been seated or cancelled
          LocalStateStore.clearCalledQueue(storedCall.queue_id);
        }
      }
    }

    const remaining = nowCalling
      ? waiting.filter((q) => Number(q.queue_id) !== Number(nowCalling.queue_id))
      : waiting;

    const upNext = remaining[0] || null;
    const upcoming = remaining.slice(1, 7);

    return NextResponse.json({
      nowCalling,
      upNext,
      upcoming,
      totalWaiting: waiting.length,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error in GET /api/queue/display:', err);
    return NextResponse.json(
      { message: 'Unable to load queue display.', error: err.message },
      { status: 500 }
    );
  }
}
