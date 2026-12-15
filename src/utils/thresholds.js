export const DEFAULT_DISPLAY_THRESHOLDS = Object.freeze({
  afterPhMin: 6.0,
  afterPhMax: 8.5,
  afterDoMin: 5.0,
  afterDoMax: null,
  beforePhMin: 6.0,
  beforePhMax: 8.5,
  beforeDoMin: 2.0,
  beforeDoMax: null,
});

function toNullableNumber(value) {
  if (value === null || value === undefined || value === '' || value === '-') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function validateDisplayThresholds(raw = {}) {
  const afterPhMin = toNullableNumber(raw.afterPhMin);
  const afterPhMax = toNullableNumber(raw.afterPhMax);
  const afterDoMin = toNullableNumber(raw.afterDoMin);
  const afterDoMax = toNullableNumber(raw.afterDoMax);

  const beforePhMin = toNullableNumber(raw.beforePhMin);
  const beforePhMax = toNullableNumber(raw.beforePhMax);
  const beforeDoMin = toNullableNumber(raw.beforeDoMin);
  const beforeDoMax = toNullableNumber(raw.beforeDoMax);

  if (afterPhMin === null || afterPhMax === null || afterPhMin < 0 || afterPhMax > 14 || afterPhMin >= afterPhMax) {
    return { ok: false, error: 'invalid_after_ph' };
  }
  if (afterDoMin === null || afterDoMin < 0 || afterDoMin > 30) {
    return { ok: false, error: 'invalid_after_do' };
  }
  if (afterDoMax !== null && (afterDoMax <= afterDoMin || afterDoMax > 30)) {
    return { ok: false, error: 'invalid_after_do' };
  }
  if (beforePhMin === null || beforePhMax === null || beforePhMin < 0 || beforePhMax > 14 || beforePhMin >= beforePhMax) {
    return { ok: false, error: 'invalid_before_ph' };
  }
  if (beforeDoMin === null || beforeDoMin < 0 || beforeDoMin > 30) {
    return { ok: false, error: 'invalid_before_do' };
  }
  if (beforeDoMax !== null && (beforeDoMax <= beforeDoMin || beforeDoMax > 30)) {
    return { ok: false, error: 'invalid_before_do' };
  }

  return {
    ok: true,
    data: {
      afterPhMin,
      afterPhMax,
      afterDoMin,
      afterDoMax,
      beforePhMin,
      beforePhMax,
      beforeDoMin,
      beforeDoMax,
    },
  };
}

export function normalizeDisplayThresholds(raw = null) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_DISPLAY_THRESHOLDS };
  const merged = {
    ...DEFAULT_DISPLAY_THRESHOLDS,
    ...raw,
  };
  const checked = validateDisplayThresholds(merged);
  return checked.ok ? checked.data : { ...DEFAULT_DISPLAY_THRESHOLDS };
}

export function mergeAfterThresholds(displayThresholds = null, afterSource = null) {
  const base = normalizeDisplayThresholds(displayThresholds);
  if (!afterSource || typeof afterSource !== 'object') return base;

  const nextPhMin = toNullableNumber(afterSource.phMin ?? afterSource.ph_min ?? afterSource.afterPhMin);
  const nextPhMax = toNullableNumber(afterSource.phMax ?? afterSource.ph_max ?? afterSource.afterPhMax);
  const nextDoMin = toNullableNumber(afterSource.doMin ?? afterSource.do_min ?? afterSource.afterDoMin);
  const hasExplicitDoMax =
    'doMax' in afterSource || 'do_max' in afterSource || 'afterDoMax' in afterSource;
  const rawDoMax =
    'doMax' in afterSource
      ? afterSource.doMax
      : 'do_max' in afterSource
        ? afterSource.do_max
        : afterSource.afterDoMax;
  const nextDoMax = hasExplicitDoMax ? toNullableNumber(rawDoMax) : base.afterDoMax;

  return normalizeDisplayThresholds({
    ...base,
    afterPhMin: nextPhMin ?? base.afterPhMin,
    afterPhMax: nextPhMax ?? base.afterPhMax,
    afterDoMin: nextDoMin ?? base.afterDoMin,
    afterDoMax: nextDoMax,
  });
}

export function resetStationStatesWaterOnly(stationStates = null) {
  if (!stationStates || typeof stationStates !== 'object' || Array.isArray(stationStates)) {
    return {};
  }
  const next = {};
  for (const [stationKey, state] of Object.entries(stationStates)) {
    if (!state || typeof state !== 'object') continue;
    next[stationKey] = {
      ...state,
      last_water_state: 'normal',
      last_water_alert_at: null,
    };
  }
  return next;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function round2(val) {
  return Math.round(val * 100) / 100;
}

/**
 * Dynamically calculate yellow warning band widths outside the user's configured [alertLow, alertHigh] range.
 * Scales smoothly whenever the user edits custom thresholds via the pencil button or LINE alert settings.
 */
export function getDynamicWarnMargins({ alertLow = null, alertHigh = null, scaleMax = 14 } = {}) {
  const low = toNullableNumber(alertLow);
  const high = toNullableNumber(alertHigh);
  const maxScale = Number.isFinite(Number(scaleMax)) && Number(scaleMax) > 0 ? Number(scaleMax) : 14;
  const maxCap = maxScale * 0.12;

  let warnMarginLow = 0;
  let warnMarginHigh = 0;

  if (low !== null && high !== null && high > low) {
    const span = high - low;
    const base = clamp(span * 0.4, 0.25, maxCap);
    warnMarginLow = low <= 0 ? 0 : Math.min(base, low * 0.8);
    warnMarginHigh = high >= maxScale ? 0 : Math.min(base, (maxScale - high) * 0.8);
  } else if (low !== null) {
    const base = clamp(low * 0.3, 0.3, maxCap);
    warnMarginLow = low <= 0 ? 0 : Math.min(base, low * 0.8);
  } else if (high !== null) {
    const base = clamp(high * 0.3, 0.25, maxCap);
    warnMarginHigh = high >= maxScale ? 0 : Math.min(base, (maxScale - high) * 0.8);
  }

  return {
    warnMarginLow: round2(warnMarginLow),
    warnMarginHigh: round2(warnMarginHigh),
  };
}

/**
 * Classify a gauge reading into 3 traffic-light tiers:
 * - 'normal'   (green):  within [alertLow, alertHigh]
 * - 'warn'     (yellow): just outside the normal range within dynamic margin
 * - 'critical' (red):    far outside the normal range (beyond dynamic margin)
 * - 'empty':             missing / non-numeric reading
 */
export function getGaugeSeverity(value, { alertLow = null, alertHigh = null, scaleMax = 14 } = {}) {
  const numVal = toNullableNumber(value);
  if (numVal === null) return 'empty';

  const low = toNullableNumber(alertLow);
  const high = toNullableNumber(alertHigh);
  if (low === null && high === null) return 'normal';

  const { warnMarginLow, warnMarginHigh } = getDynamicWarnMargins({
    alertLow: low,
    alertHigh: high,
    scaleMax,
  });

  if (low !== null && numVal < low) {
    return warnMarginLow > 0 && numVal >= low - warnMarginLow ? 'warn' : 'critical';
  }
  if (high !== null && numVal > high) {
    return warnMarginHigh > 0 && numVal <= high + warnMarginHigh ? 'warn' : 'critical';
  }
  return 'normal';
}
