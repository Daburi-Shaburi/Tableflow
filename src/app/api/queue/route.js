import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../lib/supabase/server';

function getStartOfDay() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  return startOfDay;
}

// GET /api/queue - Check connection and retrieve today's queue count
export async function GET() {
  try {
    const supabase = createServerSupabase();

    // Verify connection by querying tbl_queue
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

    // Get today's count for current 24-hour cycle
    const startOfDay = getStartOfDay();
    const { count, error: countError } = await supabase
      .from('tbl_queue')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', startOfDay.toISOString());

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

// POST /api/queue - Generate 24-hour resetting queue ticket and insert into tbl_queue
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const supabase = createServerSupabase();

    // 1. Connection check on tbl_queue
    const { error: pingError } = await supabase
      .from('tbl_queue')
      .select('queue_id')
      .limit(1);

    if (pingError) {
      return NextResponse.json(
        { message: 'Database connection error.', error: pingError.message },
        { status: 503 }
      );
    }

    // 2. Validate pax and determine prefix
    let prefix = (body.prefix || 'A').toUpperCase().trim();
    if (body.pax !== undefined && body.pax !== null && body.pax !== '') {
      const numPax = parseInt(body.pax, 10);
      if (isNaN(numPax) || numPax <= 0) {
        return NextResponse.json(
          { message: 'Invalid number of diners.' },
          { status: 400 }
        );
      }
      if (numPax > 20) {
        return NextResponse.json(
          { message: 'Maximum of 20 diners per queue.' },
          { status: 400 }
        );
      }
      if (numPax <= 2) prefix = 'A';
      else if (numPax <= 4) prefix = 'B';
      else prefix = 'C';
    }

    // 3. Daily 24-hour reset sequence calculation
    const startOfDay = getStartOfDay();

    let queryRes = await supabase
      .from('tbl_queue')
      .select('queue_number, created_at')
      .gte('created_at', startOfDay.toISOString());

    let existingQueues = queryRes.data || [];

    // Fallback if created_at column is not present in schema
    if (queryRes.error) {
      const fallback = await supabase
        .from('tbl_queue')
        .select('queue_number')
        .limit(500);
      existingQueues = fallback.data || [];
    }

    let maxSequence = 0;
    for (const item of existingQueues) {
      if (item.queue_number === null || item.queue_number === undefined) continue;
      const rawVal = String(item.queue_number).trim();

      const regex = new RegExp(`^${prefix}-?(\\d+)$`, 'i');
      const match = rawVal.match(regex);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxSequence) {
          maxSequence = num;
        }
      } else {
        const plainNum = rawVal.match(/^(\d+)$/);
        if (plainNum && plainNum[1]) {
          const num = parseInt(plainNum[1], 10);
          if (!isNaN(num) && num > maxSequence) {
            maxSequence = num;
          }
        }
      }
    }

    const nextSeq = maxSequence + 1;
    const formattedQueueNumber = `${prefix}-${String(nextSeq).padStart(3, '0')}`;

    // 4. Input into tbl_queue with status: 'waiting'
    let insertPayload = {
      queue_number: formattedQueueNumber,
      status: 'waiting',
    };

    let insertResult = await supabase
      .from('tbl_queue')
      .insert([insertPayload])
      .select('queue_id, queue_number, status')
      .single();

    // If queue_id has no sequence default, manually calculate MAX(queue_id) + 1
    if (
      insertResult.error &&
      insertResult.error.message &&
      insertResult.error.message.includes('queue_id')
    ) {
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
        .select('queue_id, queue_number, status')
        .single();
    }

    if (
      insertResult.error &&
      insertResult.error.message &&
      insertResult.error.message.includes('created_at')
    ) {
      insertResult = await supabase
        .from('tbl_queue')
        .insert([{ ...insertPayload, created_at: new Date().toISOString() }])
        .select('queue_id, queue_number, status')
        .single();
    }

    if (insertResult.error) {
      return NextResponse.json(
        { message: 'Failed to insert ticket into tbl_queue.', error: insertResult.error.message },
        { status: 500 }
      );
    }

    const waitMinutes = Math.max(10, existingQueues.length * 5);

    return NextResponse.json(
      {
        success: true,
        data: {
          queue_id: insertResult.data?.queue_id,
          queue_number: insertResult.data?.queue_number || formattedQueueNumber,
          status: insertResult.data?.status || 'waiting',
          waitTime: `${waitMinutes} min`,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Error generating queue number:', err);
    return NextResponse.json(
      { message: 'Internal server error while creating queue ticket.', error: err.message },
      { status: 500 }
    );
  }
}
