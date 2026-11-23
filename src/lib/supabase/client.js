import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export const supabase = (url && key)
  ? createClient(url, key, {
      auth: { persistSession: false },
    })
  : null;

/**
 * Checks if Supabase client is properly initialized and reachable,
 * specifically verifying access to tbl_queue.
 * @returns {Promise<{ isConnected: boolean, error?: string }>}
 */
export async function testSupabaseConnection() {
  if (!url || !key || !supabase) {
    return {
      isConnected: false,
      error: 'Missing Supabase credentials (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY).',
    };
  }

  try {
    const { error } = await supabase
      .from('tbl_queue')
      .select('queue_id')
      .limit(1);

    if (error) {
      return {
        isConnected: false,
        error: error.message || 'Failed to query tbl_queue',
      };
    }

    return { isConnected: true };
  } catch (err) {
    return {
      isConnected: false,
      error: err instanceof Error ? err.message : 'Unknown connection error',
    };
  }
}
