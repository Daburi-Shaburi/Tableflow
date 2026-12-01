/**
 * Returns today's YYYY-MM-DD date string in Asia/Manila (GMT+8),
 * avoiding UTC off-by-one bugs between 00:00 and 07:59 Manila time.
 */
export function getManilaTodayStr(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Returns an ISO timestamp for 00:00:00.000 today in Asia/Manila (GMT+8).
 */
export function getManilaStartOfDayIso(date = new Date()) {
  const todayManila = getManilaTodayStr(date);
  return new Date(`${todayManila}T00:00:00+08:00`).toISOString();
}

/**
 * Parses a Postgres timestamp string safely as UTC when no timezone suffix is present
 * (Postgres `timestamp without time zone` defaults to UTC in Supabase, which JS otherwise
 * misreads as local time, shifting GMT+8 times by 8 hours).
 */
export function parseUtcTimestamp(ts) {
  if (!ts) return null;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? null : ts;
  const s = String(ts).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(`${s}T00:00:00+08:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);
  const normalized = hasTz ? s : `${s.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Formats a timestamp as 12-hour time in Asia/Manila (e.g., "11:44 PM").
 */
export function formatManilaTime(ts) {
  const d = parseUtcTimestamp(ts);
  if (!d) return '-';
  return d.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
