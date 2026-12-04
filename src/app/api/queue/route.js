import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../lib/supabase/server';
import { getManilaStartOfDayIso, parseUtcTimestamp } from '../../../lib/manilaDate';

const MAX_PAX = 20;
const MAX_INSERT_RETRIES = 3;
const DEFAULT_DINING_LIMIT_MIN = 120;

function formatWaitLabel(totalMinutes) {
  if (totalMinutes <= 0) return 'Can be seated';
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

/**
 * Estimates wait time from live tbl_Table availability & remaining 2-hour dining timers:
 * - Available table(s) can fit pax -> "Can be seated" (0 min)
 * - Occupied -> remaining time of the table closest to its 2-hour limit
 * - More pax than a single table can handle -> sums the remaining times of the closest tables needed
 */
function estimateWaitTime({ pax, tables = [], waitingPartiesAhead = [], nowMs = Date.now() }) {
  if (!Array.isArray(tables) || tables.length === 0) {
    return 'Can be seated';
  }

  const pool = tables
    .map((t) => {
      const capacity = Math.max(1, Number(t.capacity) || 0);
      const isAvailable = String(t.table_status || '').trim().toLowerCase() === 'available';
      const limitMin =
        Number(t.dining_time_limit) > 0
          ? Number(t.dining_time_limit)
          : DEFAULT_DINING_LIMIT_MIN;

      if (isAvailable) {
        return { capacity, freeAtMin: 0, limitMin };
      }

      const startDate = parseUtcTimestamp(t.start_time);
      const remainingMin = startDate
        ? Math.max(1, Math.ceil((startDate.getTime() + limitMin * 60000 - nowMs) / 60000))
        : limitMin;

      return { capacity, freeAtMin: remainingMin, limitMin };
    })
    .filter((t) => t.capacity > 0);

  if (pool.length === 0) return 'Can be seated';

  function assignParty(partyPax) {
    const freeTables = pool
      .filter((t) => t.freeAtMin === 0)
      .sort((a, b) => a.capacity - b.capacity);

    // 1. Single available table fits
    const singleFreeFit = freeTables.find((t) => t.capacity >= partyPax);
    if (singleFreeFit) {
      singleFreeFit.freeAtMin = singleFreeFit.limitMin;
      return 0;
    }

    // 2. Combined available tables fit
    const totalFreeSeats = freeTables.reduce((sum, t) => sum + t.capacity, 0);
    if (totalFreeSeats >= partyPax) {
      let remaining = partyPax;
      for (const t of freeTables) {
        if (remaining <= 0) break;
        t.freeAtMin = t.limitMin;
        remaining -= t.capacity;
      }
      return 0;
    }

    // 3. No free seats -> single occupied table closest to 2 hours that fits partyPax
    pool.sort((a, b) => a.freeAtMin - b.freeAtMin || a.capacity - b.capacity);
    if (totalFreeSeats === 0) {
      const singleOccupiedFit = pool.find((t) => t.capacity >= partyPax);
      if (singleOccupiedFit) {
        const wait = singleOccupiedFit.freeAtMin;
        singleOccupiedFit.freeAtMin += singleOccupiedFit.limitMin;
        return wait;
      }
    }

    // 4. More pax than a single table can handle -> sum closest-to-2-hours tables needed
    let remaining = partyPax;
    let addedWaitMin = 0;
    let safety = 0;
    while (remaining > 0 && safety < 20) {
      safety += 1;
      pool.sort((a, b) => a.freeAtMin - b.freeAtMin || b.capacity - a.capacity);
      const picked = pool[0];
      addedWaitMin += picked.freeAtMin;
      remaining -= picked.capacity;
      picked.freeAtMin += picked.limitMin;
    }

    return addedWaitMin;
  }

  for (const ahead of waitingPartiesAhead) {
    assignParty(Math.max(1, Number(ahead.pax) || 1));
  }

  return formatWaitLabel(assignParty(pax));
}

// GET /api/queue - Check connection and retrieve today's queue count (Asia/Manila midnight)
export async function GET() {
  try {
    const supabase = createServerSupabase();

    const { error: pingError } = await supabase
      .from('tbl_queue')
      .select('queue_id')
      .limit(1);

    if (pingError) {
      return NextResponse.json(
        { isConnected: false, error: pingError.message },
        { status: 503 }
      );
    }

    const startOfDayIso = getManilaStartOfDayIso();
    const { count, error: countError } = await supabase
      .from('tbl_queue')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', startOfDayIso);

    return NextResponse.json({
      isConnected: true,
      queuesToday: countError ? 0 : count || 0,
    });
  } catch (err) {
    return NextResponse.json(
      { isConnected: false, error: err.message || 'Failed to connect to queue database.' },
      { status: 500 }
    );
  }
}

// POST /api/queue - Generate 24-hour Manila-resetting queue ticket and insert into tbl_queue (with pax)
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const supabase = createServerSupabase();

    // 1. Validate pax and determine prefix
    const numPax = parseInt(body.pax, 10);
    if (!Number.isInteger(numPax) || numPax <= 0) {
      return NextResponse.json(
        { message: 'Invalid number of diners.' },
        { status: 400 }
      );
    }
    if (numPax > MAX_PAX) {
      return NextResponse.json(
        { message: `Maximum of ${MAX_PAX} diners per queue.` },
        { status: 400 }
      );
    }

    let prefix = 'C';
    if (numPax <= 2) prefix = 'A';
    else if (numPax <= 4) prefix = 'B';

    // Optional name/nickname typed on the kiosk (trimmed, single spaces, max 30 chars)
    const customerName =
      String(body.customerName ?? '').replace(/\s+/g, ' ').trim().slice(0, 30) || null;

    const startOfDayIso = getManilaStartOfDayIso();

    for (let attempt = 0; attempt < MAX_INSERT_RETRIES; attempt++) {
      let queryRes = await supabase
        .from('tbl_queue')
        .select('queue_number, status, pax, created_at')
        .gte('created_at', startOfDayIso)
        .order('created_at', { ascending: true });

      let existingQueues = queryRes.data || [];

      if (queryRes.error) {
        const fallback = await supabase
          .from('tbl_queue')
          .select('queue_number, status, pax')
          .limit(500);
        existingQueues = fallback.data || [];
      }

      let maxSequence = 0;
      const waitingPartiesAhead = [];
      for (const item of existingQueues) {
        if (String(item.status || '').toLowerCase() === 'waiting') {
          waitingPartiesAhead.push(item);
        }
        if (item.queue_number === null || item.queue_number === undefined) continue;
        const rawVal = String(item.queue_number).trim();

        const regex = new RegExp(`^${prefix}-?(\\d+)$`, 'i');
        const match = rawVal.match(regex);
        if (match && match[1]) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxSequence) {
            maxSequence = num;
          }
        }
      }

      const nextSeq = maxSequence + 1 + attempt;
      const formattedQueueNumber = `${prefix}-${String(nextSeq).padStart(3, '0')}`;

      const insertPayload = {
        queue_number: formattedQueueNumber,
        status: 'waiting',
        pax: numPax,
        customer_name: customerName,
      };

      let insertResult = await supabase
        .from('tbl_queue')
        .insert([insertPayload])
        .select('queue_id, queue_number, status, pax')
        .single();

      if (insertResult.error?.code === '23505') {
        // Unique conflict from another concurrent kiosk -> retry with fresh sequence
        continue;
      }

      if (insertResult.error?.message?.includes('queue_id')) {
        const { data: maxRows } = await supabase
          .from('tbl_queue')
          .select('queue_id')
          .order('queue_id', { ascending: false })
          .limit(1);

        const maxId = maxRows?.[0]?.queue_id ? parseInt(maxRows[0].queue_id, 10) : 0;
        insertPayload.queue_id = isNaN(maxId) ? 1 : maxId + 1;

        insertResult = await supabase
          .from('tbl_queue')
          .insert([insertPayload])
          .select('queue_id, queue_number, status, pax')
          .single();
      }

      if (insertResult.error) {
        return NextResponse.json(
          { message: 'Failed to insert ticket into tbl_queue.', error: insertResult.error.message },
          { status: 500 }
        );
      }

      let tablesRes = await supabase
        .from('tbl_Table')
        .select('table_id, capacity, table_status, start_time, dining_time_limit')
        .is('deleted_at', null);

      if (
        tablesRes.error &&
        (tablesRes.error.code === '42703' || String(tablesRes.error.message || '').includes('deleted_at'))
      ) {
        tablesRes = await supabase
          .from('tbl_Table')
          .select('table_id, capacity, table_status, start_time, dining_time_limit');
      }

      const waitTime = estimateWaitTime({
        pax: numPax,
        tables: tablesRes.data || [],
        waitingPartiesAhead,
      });

      return NextResponse.json(
        {
          success: true,
          data: {
            queue_id: insertResult.data?.queue_id,
            queue_number: insertResult.data?.queue_number || formattedQueueNumber,
            status: insertResult.data?.status || 'waiting',
            pax: insertResult.data?.pax ?? numPax,
            waitTime,
          },
        },
        { status: 201 }
      );
    }

    return NextResponse.json(
      { message: 'Queue is busy right now. Please tap Generate again.' },
      { status: 409 }
    );
  } catch (err) {
    console.error('Error generating queue number:', err);
    return NextResponse.json(
      { message: 'Internal server error while creating queue ticket.', error: err.message },
      { status: 500 }
    );
  }
}
