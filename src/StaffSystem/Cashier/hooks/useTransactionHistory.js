import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../FrontDesk/lib/supabase/client';

export const PAGE_SIZE = 10;

// Loads ONE page (10 rows) of tbl_Transaction, newest first.
// `method` is 'All' | 'Cash' | 'GCash'.
export default function useTransactionHistory(page, method) {
  const [tick, setTick] = useState(0);
  const key = `${page}|${method}|${tick}`;
  const [result, setResult] = useState({ key: null, rows: [], count: 0, error: null });

  useEffect(() => {
    let ignore = false;
    (async () => {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from('tbl_Transaction')
        .select('*', { count: 'exact' })
        .order('transaction_id', { ascending: false })
        .range(from, to);
      if (method !== 'All') query = query.eq('payment_method', method);

      const { data, error, count } = await query;
      if (ignore) return;
      if (error) console.error('Transaction history load error:', error.message);
      setResult({
        key,
        rows: data || [],
        count: count || 0,
        error: error ? error.message : null,
      });
    })();
    return () => {
      ignore = true;
    };
  }, [key, page, method]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  return {
    rows: result.rows,
    totalCount: result.count,
    error: result.error,
    loading: result.key !== key,
    refresh,
  };
}
