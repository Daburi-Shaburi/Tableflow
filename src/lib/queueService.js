import { supabase, testSupabaseConnection } from './supabase/client';

/**
 * Returns the start of the current 24-hour cycle (today at midnight 00:00:00.000).
 * Used to ensure queue numbers reset back to 001 every 24 hours.
 * @returns {Date}
 */
export function getStartOfCurrent24HourCycle() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  return startOfDay;
}

/**
 * Fetches existing queue items created within the current 24-hour cycle.
 * Falls back gracefully if `created_at` column is not available in the existing table.
 *
 * @returns {Promise<Array<{ queue_number: string|number, [key: string]: any }>>}
 */
export async function getTodaysQueues() {
  const startOfDay = getStartOfCurrent24HourCycle();

  try {
    const { data, error } = await supabase
      .from('tbl_queue')
      .select('queue_number, created_at')
      .gte('created_at', startOfDay.toISOString());

    if (!error && Array.isArray(data)) {
      return data;
    }

    console.warn(
      'created_at column might not exist; querying queue numbers directly:',
      error?.message
    );

    const { data: fallbackData, error: fallbackError } = await supabase
      .from('tbl_queue')
      .select('queue_number')
      .limit(500);

    if (fallbackError) {
      throw new Error(`Failed to query tbl_queue: ${fallbackError.message}`);
    }

    return fallbackData || [];
  } catch (err) {
    console.error('Error fetching today queue records:', err);
    throw err;
  }
}

/**
 * Calculates the next queue number that resets back to 001 every 24 hours.
 *
 * @param {string} [prefix='A'] - Optional queue prefix letter (defaults to 'A')
 * @returns {Promise<{ nextQueueNumber: string, nextSeq: number, queueCountToday: number }>}
 */
export async function calculateNextDailyQueueNumber(prefix = 'A') {
  const cleanPrefix = (prefix || 'A').toUpperCase().trim();
  const existingQueues = await getTodaysQueues();

  let maxSequence = 0;

  for (const item of existingQueues) {
    if (item.queue_number === null || item.queue_number === undefined) continue;

    const rawVal = String(item.queue_number).trim();

    // Check if format has prefix e.g. "C-001" or "A-001"
    const regex = new RegExp(`^${cleanPrefix}-?(\\d+)$`, 'i');
    const match = rawVal.match(regex);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxSequence) {
        maxSequence = num;
      }
    } else {
      // Also match plain numbers e.g. 1, 2, 3
      const plainNumMatch = rawVal.match(/^(\d+)$/);
      if (plainNumMatch && plainNumMatch[1]) {
        const num = parseInt(plainNumMatch[1], 10);
        if (!isNaN(num) && num > maxSequence) {
          maxSequence = num;
        }
      }
    }
  }

  const nextSeq = maxSequence + 1;
  const nextQueueNumber = `${cleanPrefix}-${String(nextSeq).padStart(3, '0')}`;

  return {
    nextQueueNumber,
    nextSeq,
    queueCountToday: existingQueues.length,
  };
}

/**
 * Calculates estimated wait time based on count of tickets ahead.
 * @param {number} waitingAhead
 * @returns {string} e.g. "10 min", "15 min"
 */
export function calculateEstimatedWaitTime(waitingAhead = 0) {
  const minutes = Math.max(10, (waitingAhead || 0) * 5);
  return `${minutes} min`;
}

/**
 * Main Backend Queuing Function:
 * 1. Validates pax.
 * 2. Generates the next daily queue number (A: 1-2 pax, B: 3-4 pax, C: 5+ pax).
 * 3. Inserts queue_number, status and pax into tbl_queue.
 *
 * @param {Object} [options]
 * @param {number|string} options.pax - Number of diners
 * @param {string} [options.prefix] - Custom prefix if specified
 * @returns {Promise<{ queue_id: number|string, queue_number: string, pax: number, waitTime: string }>}
 */
export const MAX_QUEUE_PAX = 20;

export async function createQueueTicket(options = {}) {
  // 0. Validate pax
  const numPax = parseInt(options.pax, 10);
  if (!Number.isInteger(numPax) || numPax <= 0) {
    throw new Error('Invalid number of diners.');
  }
  if (numPax > MAX_QUEUE_PAX) {
    throw new Error(`Maximum of ${MAX_QUEUE_PAX} diners per queue.`);
  }

  // 1. Verify connection to Supabase and tbl_queue
  const connection = await testSupabaseConnection();
  if (!connection.isConnected) {
    throw new Error(
      `Database connection failed: ${connection.error || 'Unable to connect to Supabase.'}`
    );
  }

  // 2. Determine prefix by pax size (A for 1-2, B for 3-4, C for 5+)
  let cleanPrefix = (options.prefix || 'A').toUpperCase().trim();
  if (numPax <= 2) cleanPrefix = 'A';
  else if (numPax <= 4) cleanPrefix = 'B';
  else cleanPrefix = 'C';

  // 3. Generate the next 24-hour daily resetting sequence number
  const { nextQueueNumber, queueCountToday } = await calculateNextDailyQueueNumber(cleanPrefix);
  const queue_number = nextQueueNumber; // e.g. "C-001"

  // 4. Insert into tbl_queue
  const insertPayload = {
    queue_number,
    status: 'waiting',
    pax: numPax,
  };

  console.log('Inserting into tbl_queue:', insertPayload);

  const selectCols = 'queue_id, queue_number, status, pax';

  let insertResult = await supabase
    .from('tbl_queue')
    .insert([insertPayload])
    .select(selectCols)
    .single();

  // If queue_id has no default sequence, assign MAX(queue_id) + 1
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
      .select(selectCols)
      .single();
  }

  // If table requires created_at without default value, retry with explicit timestamp
  if (insertResult.error?.message?.includes('created_at')) {
    insertResult = await supabase
      .from('tbl_queue')
      .insert([{ ...insertPayload, created_at: new Date().toISOString() }])
      .select(selectCols)
      .single();
  }

  if (insertResult.error) {
    if (
      insertResult.error.code === '42501' ||
      insertResult.error.message?.includes('row-level security')
    ) {
      throw new Error(
        'Row-Level Security (RLS) is blocking insert into tbl_queue. Please add an INSERT policy for anon in Supabase.'
      );
    }
    throw new Error(
      `Failed to insert into tbl_queue: ${insertResult.error.message} (code: ${insertResult.error.code})`
    );
  }

  console.log('Inserted row:', insertResult.data);

  const waitTime = calculateEstimatedWaitTime(queueCountToday);

  return {
    queue_id: insertResult.data?.queue_id,
    queue_number: insertResult.data?.queue_number || queue_number,
    status: insertResult.data?.status || 'waiting',
    pax: insertResult.data?.pax ?? numPax,
    waitTime,
  };
}