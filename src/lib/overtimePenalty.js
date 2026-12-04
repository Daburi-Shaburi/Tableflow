import { parseUtcTimestamp } from './manilaDate';

export const DEFAULT_DINING_LIMIT_MINUTES = 120;
export const DEFAULT_OVERTIME_PENALTY = 200;
export const DEFAULT_OVERTIME_INTERVAL_PENALTY = 50;
export const DEFAULT_OVERTIME_INTERVAL_MINUTES = 30;

function toEpochMs(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (!value) return null;
  const parsed = parseUtcTimestamp(value);
  return parsed ? parsed.getTime() : null;
}

/**
 * Computes per-pax overtime penalties when dining time exceeds the session limit.
 *
 * - Exceeding the limit adds `basePenalty` (default PHP 200) per pax ("Overtime penalty").
 * - Each full `intervalMinutes` (default 30 min) past the limit adds `intervalPenalty`
 *   (default PHP 50) per pax ("30min Overtime Penalty").
 */
export function calculateOvertimePenalty({
  startTime,
  endTime = Date.now(),
  limitMinutes = DEFAULT_DINING_LIMIT_MINUTES,
  pax = 1,
  basePenalty = DEFAULT_OVERTIME_PENALTY,
  intervalPenalty = DEFAULT_OVERTIME_INTERVAL_PENALTY,
  intervalMinutes = DEFAULT_OVERTIME_INTERVAL_MINUTES,
} = {}) {
  const startMs = toEpochMs(startTime);
  const endMs = toEpochMs(endTime) ?? Date.now();
  const safePax = Math.max(0, Number(pax) || 0);
  const safeLimitMinutes = Number(limitMinutes) > 0 ? Number(limitMinutes) : DEFAULT_DINING_LIMIT_MINUTES;

  if (!startMs || safePax <= 0) {
    return {
      isOvertime: false,
      overtimeMinutes: 0,
      extraIntervals: 0,
      basePenaltyTotal: 0,
      extraPenaltyTotal: 0,
      totalPenalty: 0,
      lineItems: [],
    };
  }

  const limitMs = safeLimitMinutes * 60000;
  const elapsedMs = Math.max(0, endMs - startMs);
  const overtimeMs = elapsedMs - limitMs;

  if (overtimeMs <= 0) {
    return {
      isOvertime: false,
      overtimeMinutes: 0,
      extraIntervals: 0,
      basePenaltyTotal: 0,
      extraPenaltyTotal: 0,
      totalPenalty: 0,
      lineItems: [],
    };
  }

  const overtimeMinutes = Math.floor(overtimeMs / 60000);
  const safeIntervalMinutes = Number(intervalMinutes) > 0 ? Number(intervalMinutes) : DEFAULT_OVERTIME_INTERVAL_MINUTES;
  const extraIntervals = Math.floor(overtimeMs / (safeIntervalMinutes * 60000));

  const baseUnitPrice = Number(basePenalty) || 0;
  const extraUnitPrice = Number(intervalPenalty) || 0;

  const basePenaltyTotal = baseUnitPrice * safePax;
  const extraPenaltyTotal = extraIntervals > 0 ? extraUnitPrice * safePax * extraIntervals : 0;
  const totalPenalty = basePenaltyTotal + extraPenaltyTotal;

  const lineItems = [
    {
      key: 'overtime-penalty',
      name: 'Overtime penalty',
      quantity: safePax,
      unitPrice: baseUnitPrice,
      subtotal: basePenaltyTotal,
    },
  ];

  if (extraIntervals > 0) {
    lineItems.push({
      key: 'overtime-30min-penalty',
      name: '30min Overtime Penalty',
      quantity: safePax * extraIntervals,
      unitPrice: extraUnitPrice,
      subtotal: extraPenaltyTotal,
    });
  }

  return {
    isOvertime: true,
    overtimeMinutes,
    extraIntervals,
    basePenaltyTotal,
    extraPenaltyTotal,
    totalPenalty,
    lineItems,
  };
}
