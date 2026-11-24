import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase/client';

const TABLE = 'tbl_Table';
export const WARNING_MINUTES = 15; // "Almost out of time" starts at 15 minutes left
const DEFAULT_LIMIT_MINUTES = 120; // 2-hour dining time

// Works out a table's display state and how much time is left.
// state: 'available' | 'occupied' | 'warning' | 'expired' | 'billing'
export function getTableState(table, now) {
  const status = String(table.table_status || '').trim().toLowerCase();
  if (status === 'available' || status === '') {
    return { state: 'available', remainingMs: null };
  }

  const limitMin = table.dining_time_limit > 0 ? table.dining_time_limit : DEFAULT_LIMIT_MINUTES;
  const remainingMs = table.start_time
    ? new Date(table.start_time).getTime() + limitMin * 60000 - now
    : null;

  if (status.startsWith('billing')) return { state: 'billing', remainingMs };
  if (remainingMs === null) return { state: 'occupied', remainingMs };
  if (remainingMs <= 0) return { state: 'expired', remainingMs };
  if (remainingMs <= WARNING_MINUTES * 60000) return { state: 'warning', remainingMs };
  return { state: 'occupied', remainingMs };
}

// 01:59:30, or -00:05:10 once the time is up
export function formatRemaining(ms) {
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${ms < 0 ? '-' : ''}${h}:${m}:${s}`;
}

export function summarizeTables(tables) {
  return {
    available: tables.filter((t) => t.state === 'available').length,
    occupied: tables.filter((t) => t.state !== 'available').length,
    warning: tables.filter((t) => t.state === 'warning').length,
    expired: tables.filter((t) => t.state === 'expired').length,
  };
}

export default function useTables() {
  const [rawTables, setRawTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(Date.now());

  const refresh = useCallback(async () => {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .order('table_number', { ascending: true });

    if (error) {
      console.error('Tables load error:', error);
      setError(error.message);
    } else {
      setError(null);
      setRawTables(data || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();

    const channel = supabase
      .channel('tbl_table-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, () => refresh())
      .subscribe();

    const poll = setInterval(refresh, 15000); // safety net
    const tick = setInterval(() => setNow(Date.now()), 1000); // countdown

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  const tables = useMemo(
    () => rawTables.map((t) => ({ ...t, ...getTableState(t, now) })),
    [rawTables, now]
  );

  async function updateTable(tableId, values) {
    const { error } = await supabase.from(TABLE).update(values).eq('table_id', tableId);
    if (error) {
      console.error('Table update failed:', error);
      alert(`Could not update table: ${error.message}`);
      return false;
    }
    await refresh();
    return true;
  }

  const markBilling = (tableId) => updateTable(tableId, { table_status: 'Billing out' });

  const releaseTable = (tableId) =>
    updateTable(tableId, {
      table_status: 'Available',
      start_time: null,
      is_active: false,
      queue_id: null,
    });

  return { tables, loading, error, refresh, markBilling, releaseTable };
}