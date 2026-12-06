import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { getManilaTodayStr } from '../../../../lib/manilaDate';
import {
  formatFullDay,
  getManilaParts,
  isIgnoredTransactionStatus,
  pickTxDate,
  pickTxTotal,
  shiftManilaDate,
} from '../../../../lib/ownerAnalytics';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatHourShort(h) {
  const hr = ((h % 24) + 24) % 24;
  if (hr === 0) return '12a';
  if (hr < 12) return `${hr}a`;
  if (hr === 12) return '12p';
  return `${hr - 12}p`;
}

function formatHourFull(h) {
  const hr = ((h % 24) + 24) % 24;
  const suffix = hr < 12 ? 'AM' : 'PM';
  const h12 = hr % 12 === 0 ? 12 : hr % 12;
  return `${h12}:00 ${suffix}`;
}

/**
 * GET /api/owner/peak-analytics?mode=hourly&metric=sales&from=YYYY-MM-DD&to=YYYY-MM-DD
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = String(searchParams.get('mode') || 'hourly').trim().toLowerCase();
    const metric = String(searchParams.get('metric') || 'sales').trim().toLowerCase();
    const todayStr = getManilaTodayStr();
    const currentYear = todayStr.slice(0, 4);
    const from =
      mode === 'seasonal'
        ? `${currentYear}-01-01`
        : String(searchParams.get('from') || shiftManilaDate(todayStr, -29));
    const to =
      mode === 'seasonal'
        ? `${currentYear}-12-31`
        : String(searchParams.get('to') || todayStr);

    if (!ISO_DATE_RE.test(from) || !ISO_DATE_RE.test(to)) {
      return NextResponse.json(
        { message: 'Please provide valid From and To dates.' },
        { status: 400 }
      );
    }
    if (from > to) {
      return NextResponse.json(
        { message: 'From date cannot be later than To date.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();
    const { data: txRows, error: txErr } = await supabase
      .from('tbl_Transaction')
      .select('*');

    if (txErr) {
      return NextResponse.json({ message: txErr.message }, { status: 500 });
    }

    const validTxs = [];
    for (const tx of txRows || []) {
      if (isIgnoredTransactionStatus(tx.status)) continue;
      const dt = pickTxDate(tx);
      if (!dt) continue;
      const parts = getManilaParts(dt);
      if (parts.dateStr < from || parts.dateStr > to) continue;
      validTxs.push({
        parts,
        value: metric === 'orders' ? 1 : pickTxTotal(tx),
      });
    }

    let buckets = [];

    if (mode === 'daily') {
      const sums = Array(7).fill(0);
      for (const item of validTxs) {
        const dow = new Date(`${item.parts.dateStr}T12:00:00+08:00`).getUTCDay();
        sums[dow] += item.value;
      }
      buckets = DAY_ORDER.map((dow) => ({
        label: DAY_SHORT[dow],
        fullLabel: DAY_FULL[dow],
        value: sums[dow],
      }));
    } else if (mode === 'seasonal') {
      const sums = Array(12).fill(0);
      for (const item of validTxs) {
        const mIdx = Number(item.parts.yearMonth.slice(5, 7)) - 1;
        if (mIdx >= 0 && mIdx < 12) sums[mIdx] += item.value;
      }
      buckets = MONTH_NAMES.map((m, idx) => ({
        label: m,
        fullLabel: FULL_MONTH_NAMES[idx],
        value: sums[idx],
      }));
    } else {
      // hourly
      const sums = Array(24).fill(0);
      let minHr = 10;
      let maxHr = 22;
      for (const item of validTxs) {
        const hr = item.parts.hour;
        sums[hr] += item.value;
        if (hr < minHr) minHr = hr;
        if (hr > maxHr) maxHr = hr;
      }
      for (let h = minHr; h <= maxHr; h++) {
        buckets.push({
          label: formatHourShort(h),
          fullLabel: formatHourFull(h),
          value: sums[h],
        });
      }
    }

    const total = buckets.reduce((sum, b) => sum + b.value, 0);
    const nonZero = buckets.filter((b) => b.value > 0);
    const avgPool = nonZero.length > 0 ? nonZero : buckets;
    const average = avgPool.length > 0 ? total / avgPool.length : 0;

    let busiest = null;
    let slowest = null;

    if (nonZero.length > 0) {
      busiest = nonZero.reduce((best, b) => (b.value > best.value ? b : best), nonZero[0]);
      const slowPool = mode === 'daily' ? buckets : nonZero;
      slowest = slowPool.reduce((low, b) => (b.value < low.value ? b : low), slowPool[0]);
    }

    const enrichedBuckets = buckets.map((b) => ({
      ...b,
      isPeak: Boolean(busiest && b.value === busiest.value && b.value > 0),
      isLow: Boolean(
        slowest &&
          busiest &&
          slowest.fullLabel !== busiest.fullLabel &&
          b.fullLabel === slowest.fullLabel
      ),
    }));

    return NextResponse.json({
      mode,
      metric,
      rangeLabel: mode === 'seasonal' ? `Full Year ${currentYear}` : `${formatFullDay(from)} – ${formatFullDay(to)}`,
      buckets: enrichedBuckets,
      summary: {
        busiest,
        slowest,
        average,
        total,
        activeBuckets: nonZero.length,
      },
    });
  } catch (err) {
    console.error('Error in GET /api/owner/peak-analytics:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to load peak analytics.' },
      { status: 500 }
    );
  }
}
