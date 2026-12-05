import { getManilaTodayStr, parseUtcTimestamp } from './manilaDate';

export function pickTxTotal(row) {
  const preferred = ['total', 'total_amount', 'grand_total', 'amount', 'total_price', 'amount_paid'];
  for (const k of preferred) {
    if (row[k] !== undefined && row[k] !== null) return Number(row[k]) || 0;
  }
  const keys = Object.keys(row || {});
  const loose = keys.find((k) => /total|amount/i.test(k) && !/sub/i.test(k));
  if (loose) return Number(row[loose]) || 0;
  const sub = keys.find((k) => /subtotal/i.test(k));
  return sub ? Number(row[sub]) || 0 : 0;
}

export function pickTxDate(row) {
  const raw =
    row?.created_at ?? row?.created_on ?? row?.transaction_date ?? row?.paid_at ?? row?.date ?? null;
  return parseUtcTimestamp(raw);
}

export function getManilaParts(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = Number(map.hour) % 24;
  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    yearMonth: `${map.year}-${map.month}`,
    year: map.year,
    hour,
  };
}

export function formatShortDay(dateStr) {
  const d = new Date(`${dateStr}T00:00:00+08:00`);
  return d.toLocaleDateString('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDay(dateStr) {
  const d = new Date(`${dateStr}T00:00:00+08:00`);
  return d.toLocaleDateString('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function shiftManilaDate(baseDateStr, deltaDays) {
  const d = new Date(`${baseDateStr}T00:00:00+08:00`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return getManilaTodayStr(d);
}

export function isIgnoredTransactionStatus(status) {
  const s = String(status || '').trim().toLowerCase();
  return ['cancelled', 'canceled', 'void', 'refunded'].includes(s);
}
