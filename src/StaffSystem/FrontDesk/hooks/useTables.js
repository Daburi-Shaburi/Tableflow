import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase/client';
import { TABLE_STATUS } from '../../../lib/tableside/models/Table';
import { parseUtcTimestamp } from '../../../lib/manilaDate';

const TABLE = 'tbl_Table';
export const WARNING_MINUTES = 15; // "Almost out of time" starts at 15 minutes left
const DEFAULT_LIMIT_MINUTES = 120; // 2-hour dining time

// Works out a table's display state and how much time is left.
// Database statuses are strictly AVAILABLE and OCCUPIED; 'billing' is a ping on an OCCUPIED table.
// Display state: 'available' | 'occupied' | 'warning' | 'expired' | 'billing'
export function getTableState(table, now) {
  const status = String(table.table_status || '').trim().toUpperCase();
  if (status === TABLE_STATUS.AVAILABLE.toUpperCase() || status === '') {
    return { state: 'available', remainingMs: null };
  }

  const limitMin = table.dining_time_limit > 0 ? table.dining_time_limit : DEFAULT_LIMIT_MINUTES;
  const startDate = parseUtcTimestamp(table.start_time);

  // Pause the countdown timer while the table is in Billing out state
  if (table.billing_out_ping) {
    const pausedDate = parseUtcTimestamp(table.billing_out_at);
    const effectiveNow = pausedDate ? pausedDate.getTime() : now;
    const remainingMs = startDate
      ? startDate.getTime() + limitMin * 60000 - effectiveNow
      : null;
    return { state: 'billing', remainingMs };
  }

  const remainingMs = startDate
    ? startDate.getTime() + limitMin * 60000 - now
    : null;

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

export default function useTables(user = null) {
  const [rawTables, setRawTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  const authToken = user?.authToken;
  const staffHeaders = useMemo(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    return headers;
  }, [authToken]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/tables', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to load tables.');
      }
      setError(null);
      setRawTables(data.tables || []);
    } catch (err) {
      console.error('Tables load error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function initialLoad() {
      try {
        const res = await fetch('/api/tables', { cache: 'no-store' });
        const data = await res.json();
        if (!ignore) {
          if (!res.ok) {
            setError(data.message || 'Failed to load tables.');
          } else {
            setError(null);
            setRawTables(data.tables || []);
          }
          setLoading(false);
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message);
          setLoading(false);
        }
      }
    }
    initialLoad();

    const channel = supabase
      .channel('tbl_table-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, () => refresh())
      .subscribe();

    const poll = setInterval(refresh, 5000);
    const tick = setInterval(() => setNow(Date.now()), 1000);

    return () => {
      ignore = true;
      supabase.removeChannel(channel);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  const tables = useMemo(
    () => rawTables.map((t) => ({ ...t, ...getTableState(t, now) })),
    [rawTables, now]
  );

  // Front Desk action: AVAILABLE -> OCCUPIED (creates new session ID on server)
  const openTable = useCallback(
    async (tableId) => {
      try {
        const res = await fetch(`/api/tables/${tableId}/status`, {
          method: 'PATCH',
          headers: staffHeaders,
          body: JSON.stringify({ action: 'open' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.message || 'Could not open table.');
          return false;
        }
        await refresh();
        return true;
      } catch (err) {
        console.error('Open table failed:', err);
        alert('Could not open table.');
        return false;
      }
    },
    [staffHeaders, refresh]
  );

  // Front Desk action: OCCUPIED -> AVAILABLE (ends active session on server)
  const closeTable = useCallback(
    async (tableId) => {
      try {
        const res = await fetch(`/api/tables/${tableId}/status`, {
          method: 'PATCH',
          headers: staffHeaders,
          body: JSON.stringify({ action: 'close' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.message || 'Could not close table.');
          return false;
        }
        await refresh();
        return true;
      } catch (err) {
        console.error('Close table failed:', err);
        alert('Could not close table.');
        return false;
      }
    },
    [staffHeaders, refresh]
  );

  // Front Desk action: send billing-out ping on an OCCUPIED table (does not change DB table_status)
  const markBilling = useCallback(
    async (tableId) => {
      try {
        const res = await fetch(`/api/tables/${tableId}/ping`, {
          method: 'POST',
          headers: staffHeaders,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.message || 'Could not send billing-out ping.');
          return false;
        }
        await refresh();
        return true;
      } catch (err) {
        console.error('Billing-out ping failed:', err);
        alert('Could not send billing-out ping.');
        return false;
      }
    },
    [staffHeaders, refresh]
  );

  return {
    tables,
    loading,
    error,
    refresh,
    openTable,
    closeTable,
    markBilling,
    releaseTable: closeTable,
  };
}
