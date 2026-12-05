import { parseUtcTimestamp } from './manilaDate';

export const DEFAULT_BASE_PAX_PRICE = 199;
export const DEFAULT_DINING_LIMIT_MINUTES = 120;
export const DEFAULT_OVERTIME_PENALTY = 200;
export const DEFAULT_OVERTIME_INTERVAL_PENALTY = 50;
export const DEFAULT_OVERTIME_INTERVAL_MINUTES = 30;

export const DEFAULT_BILLING_CONFIG = {
  base_pax_price: DEFAULT_BASE_PAX_PRICE,
  dining_limit_minutes: DEFAULT_DINING_LIMIT_MINUTES,
  overtime_penalty: DEFAULT_OVERTIME_PENALTY,
  overtime_interval_penalty: DEFAULT_OVERTIME_INTERVAL_PENALTY,
  overtime_interval_minutes: DEFAULT_OVERTIME_INTERVAL_MINUTES,
};

export function normalizeBillingConfig(row) {
  if (!row) return { ...DEFAULT_BILLING_CONFIG };
  const basePax = Number(row.base_pax_price);
  const diningLimit = Number(row.dining_limit_minutes);
  const overtimeBase = Number(row.overtime_penalty);
  const overtimeInterval = Number(row.overtime_interval_penalty);
  const intervalMins = Number(row.overtime_interval_minutes);

  return {
    base_pax_price:
      Number.isFinite(basePax) && basePax >= 0 ? basePax : DEFAULT_BASE_PAX_PRICE,
    dining_limit_minutes:
      Number.isFinite(diningLimit) && diningLimit > 0
        ? diningLimit
        : DEFAULT_DINING_LIMIT_MINUTES,
    overtime_penalty:
      Number.isFinite(overtimeBase) && overtimeBase >= 0
        ? overtimeBase
        : DEFAULT_OVERTIME_PENALTY,
    overtime_interval_penalty:
      Number.isFinite(overtimeInterval) && overtimeInterval >= 0
        ? overtimeInterval
        : DEFAULT_OVERTIME_INTERVAL_PENALTY,
    overtime_interval_minutes:
      Number.isFinite(intervalMins) && intervalMins > 0
        ? intervalMins
        : DEFAULT_OVERTIME_INTERVAL_MINUTES,
  };
}

export async function fetchBillingConfig(supabaseClient) {
  if (!supabaseClient) return { ...DEFAULT_BILLING_CONFIG };
  try {
    const { data, error } = await supabaseClient
      .from('tbl_BillingConfig')
      .select(
        'base_pax_price, dining_limit_minutes, overtime_penalty, overtime_interval_penalty, overtime_interval_minutes'
      )
      .eq('config_id', 1)
      .maybeSingle();

    if (error) {
      console.warn('fetchBillingConfig fallback to defaults:', error.message);
      return { ...DEFAULT_BILLING_CONFIG };
    }

    return normalizeBillingConfig(data);
  } catch (err) {
    console.warn('fetchBillingConfig exception, using defaults:', err);
    return { ...DEFAULT_BILLING_CONFIG };
  }
}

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
