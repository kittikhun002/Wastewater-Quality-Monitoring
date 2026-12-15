import crypto from 'node:crypto';

export const DEFAULT_ALERT_SETTINGS = Object.freeze({
  // Opt-in by default: nobody receives LINE alerts until they explicitly enable it
  enabled: false,
  ph_min: 6.0,
  ph_max: 8.5,
  do_min: 5.0,
  do_max: null,
  offline_enabled: true,
  offline_minutes: 30,
  // 0 = send once per incident (stay silent while stuck abnormal until returning to normal)
  repeat_minutes: 0,
  last_water_state: 'normal',
  last_water_alert_at: null,
  last_offline_state: 'online',
  last_offline_alert_at: null,
  station_states: {},
});

export function toNullableNumber(value) {
  if (value === null || value === undefined || value === '' || value === '-') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function normalizeAlertSettings(row = null) {
  if (!row) return { ...DEFAULT_ALERT_SETTINGS, station_states: {} };
  const phMin = toNullableNumber(row.ph_min);
  const phMax = toNullableNumber(row.ph_max);
  const doMin = toNullableNumber(row.do_min);
  const doMax = toNullableNumber(row.do_max);
  const offlineMinutes = toNullableNumber(row.offline_minutes);
  const repeatMinutes = toNullableNumber(row.repeat_minutes);
  const rawStationStates =
    row.station_states && typeof row.station_states === 'object' && !Array.isArray(row.station_states)
      ? row.station_states
      : {};

  return {
    enabled: row.enabled !== undefined ? Boolean(row.enabled) : DEFAULT_ALERT_SETTINGS.enabled,
    ph_min: phMin !== null ? phMin : DEFAULT_ALERT_SETTINGS.ph_min,
    ph_max: phMax !== null ? phMax : DEFAULT_ALERT_SETTINGS.ph_max,
    do_min: doMin !== null ? doMin : DEFAULT_ALERT_SETTINGS.do_min,
    do_max: doMax !== null ? doMax : null,
    offline_enabled:
      row.offline_enabled !== undefined
        ? Boolean(row.offline_enabled)
        : DEFAULT_ALERT_SETTINGS.offline_enabled,
    offline_minutes:
      offlineMinutes !== null
        ? Math.min(1440, Math.max(15, Math.round(offlineMinutes)))
        : DEFAULT_ALERT_SETTINGS.offline_minutes,
    repeat_minutes:
      repeatMinutes !== null
        ? Math.min(1440, Math.max(0, Math.round(repeatMinutes)))
        : DEFAULT_ALERT_SETTINGS.repeat_minutes,
    last_water_state: row.last_water_state === 'alert' ? 'alert' : 'normal',
    last_water_alert_at: row.last_water_alert_at || null,
    last_offline_state: row.last_offline_state === 'offline' ? 'offline' : 'online',
    last_offline_alert_at: row.last_offline_alert_at || null,
    station_states: { ...rawStationStates },
  };
}

export function getStationAlertState(settings, stationId) {
  const key = stationId !== null && stationId !== undefined ? String(stationId) : null;
  const states = settings?.station_states && typeof settings.station_states === 'object'
    ? settings.station_states
    : {};

  if (key && states[key] && typeof states[key] === 'object') {
    const entry = states[key];
    return {
      last_water_state: entry.last_water_state === 'alert' ? 'alert' : 'normal',
      last_water_alert_at: entry.last_water_alert_at || null,
      last_offline_state: entry.last_offline_state === 'offline' ? 'offline' : 'online',
      last_offline_alert_at: entry.last_offline_alert_at || null,
    };
  }

  // Backward-compatible fallback when station_states has no entries yet
  if (Object.keys(states).length === 0) {
    return {
      last_water_state: settings?.last_water_state === 'alert' ? 'alert' : 'normal',
      last_water_alert_at: settings?.last_water_alert_at || null,
      last_offline_state: settings?.last_offline_state === 'offline' ? 'offline' : 'online',
      last_offline_alert_at: settings?.last_offline_alert_at || null,
    };
  }

  return {
    last_water_state: 'normal',
    last_water_alert_at: null,
    last_offline_state: 'online',
    last_offline_alert_at: null,
  };
}

export function resolveStationMode(station) {
  const type = String(station?.device_type || '').trim().toLowerCase();
  if (type === 'post' || type === 'after') return 'after';
  if (type === 'pre' || type === 'before') return 'before';
  const code = String(station?.device_code || station?.station_name || '').toLowerCase();
  if (code.includes('after') || code.includes('หลัง')) return 'after';
  return 'before';
}

export function isTestStation(station) {
  const code = String(station?.device_code || '').toLowerCase();
  const name = String(station?.station_name || '').toLowerCase();
  return code.includes('test') || name.includes('test') || name.includes('ทดสอบ');
}

export function isMissingAlertsTableError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('user_alert_settings') ||
    msg.includes('line_alert_logs')
  );
}

export function verifyTimingSafeSecret(provided, expected) {
  const a = String(provided || '').trim();
  const b = String(expected || '').trim();
  if (!a || !b) return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function formatPhRange(settings) {
  const s = normalizeAlertSettings(settings);
  return `${s.ph_min.toFixed(1)}–${s.ph_max.toFixed(1)}`;
}

export function formatDoRange(settings) {
  const s = normalizeAlertSettings(settings);
  if (s.do_max !== null) {
    return `${s.do_min.toFixed(1)}–${s.do_max.toFixed(1)} mg/L`;
  }
  return `≥ ${s.do_min.toFixed(1)} mg/L`;
}

export function formatBangkokTimestamp(isoStr) {
  const ts = isoStr ? Date.parse(isoStr) : Date.now();
  if (!Number.isFinite(ts)) return '-';
  try {
    return (
      new Intl.DateTimeFormat('th-TH', {
        timeZone: 'Asia/Bangkok',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(ts)) + ' น.'
    );
  } catch {
    return new Date(ts).toISOString();
  }
}

export function buildLiffUrl(liffId, view = 'dashboard', unitId = null) {
  const cleanLiff = String(liffId || '').trim();
  const unitQuery =
    unitId !== null && unitId !== undefined && String(unitId).trim() !== ''
      ? `&unit=${encodeURIComponent(unitId)}`
      : '';
  if (cleanLiff) {
    return `https://liff.line.me/${encodeURIComponent(cleanLiff)}?view=${encodeURIComponent(view)}${unitQuery}`;
  }
  return `https://wastewater-quality-monitoring.vercel.app/?view=${encodeURIComponent(view)}${unitQuery}`;
}

/**
 * Evaluate after-treatment pH and DO against a single user's personal thresholds.
 */
export function evaluateWaterReading({ ph, doValue }, rawSettings) {
  const settings = normalizeAlertSettings(rawSettings);
  const phNum = toNullableNumber(ph);
  const doNum = toNullableNumber(doValue);

  const reasons = [];
  let phOutOfRange = false;
  let doOutOfRange = false;

  if (phNum !== null) {
    if (phNum < settings.ph_min) {
      phOutOfRange = true;
      reasons.push(`pH ${phNum.toFixed(2)} ต่ำกว่าเกณฑ์ (${formatPhRange(settings)})`);
    } else if (phNum > settings.ph_max) {
      phOutOfRange = true;
      reasons.push(`pH ${phNum.toFixed(2)} สูงกว่าเกณฑ์ (${formatPhRange(settings)})`);
    }
  }

  if (doNum !== null) {
    if (doNum < settings.do_min) {
      doOutOfRange = true;
      reasons.push(`DO ${doNum.toFixed(2)} mg/L ต่ำกว่าเกณฑ์ (${formatDoRange(settings)})`);
    } else if (settings.do_max !== null && doNum > settings.do_max) {
      doOutOfRange = true;
      reasons.push(`DO ${doNum.toFixed(2)} mg/L สูงกว่าเกณฑ์ (${formatDoRange(settings)})`);
    }
  }

  const isAbnormal = phOutOfRange || doOutOfRange;
  return {
    isAbnormal,
    severity: isAbnormal ? 'warning' : 'normal',
    ph: phNum,
    doValue: doNum,
    phOutOfRange,
    doOutOfRange,
    reasons,
  };
}

/**
 * Decide whether to send a LINE alert or silently reset state.
 * - Never sends a "back to normal" message.
 * - When repeatMinutes === 0 (default): sends ONCE per incident and stays silent while
 *   still abnormal until the reading returns to normal first.
 * - When repeatMinutes > 0: re-alerts after repeatMinutes if still abnormal.
 */
export function decideAbnormalAlertAction({
  isAbnormal,
  lastState,
  lastAlertAt,
  repeatMinutes = 0,
  nowMs = Date.now(),
  normalState = 'normal',
  abnormalState = 'alert',
}) {
  if (!isAbnormal) {
    if (lastState === abnormalState) {
      return { shouldSend: false, shouldUpdateState: true, nextState: normalState };
    }
    return { shouldSend: false, shouldUpdateState: false, nextState: normalState };
  }

  // First time entering abnormal state -> alert immediately
  if (lastState !== abnormalState) {
    return { shouldSend: true, shouldUpdateState: true, nextState: abnormalState };
  }

  // Already in abnormal state -> check user's repeat policy
  const repeatMin = Math.max(0, Number(repeatMinutes) || 0);
  if (repeatMin <= 0) {
    return { shouldSend: false, shouldUpdateState: false, nextState: abnormalState };
  }

  const lastMs = lastAlertAt ? Date.parse(lastAlertAt) : NaN;
  if (!Number.isFinite(lastMs) || nowMs - lastMs >= repeatMin * 60_000) {
    return { shouldSend: true, shouldUpdateState: true, nextState: abnormalState };
  }

  return { shouldSend: false, shouldUpdateState: false, nextState: abnormalState };
}

function makeFlexMetricRow(label, valueText, rangeText, isOut) {
  return {
    type: 'box',
    layout: 'vertical',
    spacing: 'xs',
    margin: 'md',
    paddingAll: '10px',
    backgroundColor: isOut ? '#FEF2F2' : '#F8FAFC',
    cornerRadius: '8px',
    contents: [
      {
        type: 'box',
        layout: 'baseline',
        contents: [
          {
            type: 'text',
            text: label,
            size: 'sm',
            color: '#475569',
            weight: 'bold',
            flex: 2,
          },
          {
            type: 'text',
            text: valueText,
            size: 'lg',
            weight: 'bold',
            color: isOut ? '#DC2626' : '#0F172A',
            align: 'end',
            flex: 3,
          },
        ],
      },
      {
        type: 'text',
        text: `เกณฑ์ที่ตั้งไว้: ${rangeText}${isOut ? ' (ค่าผิดปกติ)' : ' (ปกติ)'}`,
        size: 'xs',
        color: isOut ? '#B91C1C' : '#64748B',
      },
    ],
  };
}

function makeFlexFooter(liffId, unitId = null) {
  return {
    type: 'box',
    layout: 'vertical',
    spacing: 'sm',
    paddingTop: '8px',
    contents: [
      {
        type: 'button',
        style: 'primary',
        color: '#0284C7',
        height: 'sm',
        action: {
          type: 'uri',
          label: 'เปิดแดชบอร์ด',
          uri: buildLiffUrl(liffId, 'dashboard', unitId),
        },
      },
      {
        type: 'button',
        style: 'secondary',
        height: 'sm',
        action: {
          type: 'uri',
          label: 'ปรับช่วงแจ้งเตือน',
          uri: buildLiffUrl(liffId, 'alerts', unitId),
        },
      },
    ],
  };
}

function formatAlertTargetLabel(stationName, unitName) {
  const cleanUnit = String(unitName || '').trim();
  const cleanStation = String(stationName || 'สถานีหลังบำบัด').trim();
  if (cleanUnit && cleanUnit !== cleanStation) {
    return `${cleanUnit} · ${cleanStation}`;
  }
  return cleanStation;
}

export function buildWaterAlertFlexMessage({
  stationName = 'สถานีหลังบำบัด',
  unitName = null,
  unitId = null,
  measuredAt,
  evaluation,
  settings,
  liffId,
}) {
  const headerBg = '#DC2626';
  const headerTitle = '⚠️ แจ้งเตือนค่าผิดปกติ (หลังบำบัด)';
  const targetLabel = formatAlertTargetLabel(stationName, unitName);

  const phDisplay = evaluation.ph !== null ? evaluation.ph.toFixed(2) : '-';
  const doDisplay = evaluation.doValue !== null ? `${evaluation.doValue.toFixed(2)} mg/L` : '-';
  const summaryText = evaluation.reasons.join(' · ');

  return {
    type: 'flex',
    altText: `⚠️ ค่าผิดปกติ (${targetLabel}): ${summaryText}`.slice(0, 390),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: headerBg,
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: headerTitle,
            color: '#FFFFFF',
            weight: 'bold',
            size: 'md',
            wrap: true,
          },
          {
            type: 'text',
            text: `${targetLabel} · ${formatBangkokTimestamp(measuredAt)}`,
            color: '#FFFFFFCC',
            size: 'xs',
            margin: 'xs',
            wrap: true,
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: summaryText,
            size: 'sm',
            color: '#1E293B',
            weight: 'bold',
            wrap: true,
          },
          makeFlexMetricRow('ค่า pH', phDisplay, formatPhRange(settings), evaluation.phOutOfRange),
          makeFlexMetricRow(
            'ออกซิเจนละลายน้ำ (DO)',
            doDisplay,
            formatDoRange(settings),
            evaluation.doOutOfRange
          ),
        ],
      },
      footer: makeFlexFooter(liffId, unitId),
    },
  };
}

export function buildOfflineAlertFlexMessage({
  stationName = 'สถานีหลังบำบัด',
  unitName = null,
  unitId = null,
  lastSeenAt,
  minutesOffline,
  settings,
  liffId,
}) {
  const s = normalizeAlertSettings(settings);
  const targetLabel = formatAlertTargetLabel(stationName, unitName);
  const durationText =
    minutesOffline >= 60
      ? `${Math.floor(minutesOffline / 60)} ชม. ${minutesOffline % 60} นาที`
      : `${minutesOffline} นาที`;

  return {
    type: 'flex',
    altText: `📡 ${targetLabel} ขาดการติดต่อแล้ว ${durationText} (เกณฑ์ ${s.offline_minutes} นาที)`.slice(
      0,
      390
    ),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#475569',
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: '📡 เซ็นเซอร์ขาดการติดต่อ (หลังบำบัด)',
            color: '#FFFFFF',
            weight: 'bold',
            size: 'md',
            wrap: true,
          },
          {
            type: 'text',
            text: targetLabel,
            color: '#E2E8F0',
            size: 'xs',
            margin: 'xs',
            wrap: true,
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: `ไม่พบข้อมูลจากเซ็นเซอร์มาแล้ว ${durationText}`,
            size: 'md',
            weight: 'bold',
            color: '#DC2626',
            wrap: true,
          },
          {
            type: 'text',
            text: `ติดต่อล่าสุด: ${lastSeenAt ? formatBangkokTimestamp(lastSeenAt) : 'ไม่พบข้อมูล'}`,
            size: 'sm',
            color: '#334155',
            wrap: true,
          },
          {
            type: 'text',
            text: `เกณฑ์แจ้งเตือนที่ตั้งไว้: เกิน ${s.offline_minutes} นาที`,
            size: 'xs',
            color: '#64748B',
            wrap: true,
          },
        ],
      },
      footer: makeFlexFooter(liffId, unitId),
    },
  };
}

export function buildTestFlexMessage({ userName = 'ผู้ใช้งาน', settings, liffId }) {
  const s = normalizeAlertSettings(settings);
  const repeatText =
    s.repeat_minutes > 0 ? `เตือนซ้ำทุก ${s.repeat_minutes} นาที` : 'ส่ง 1 ครั้งต่อเหตุการณ์ (ไม่ส่งซ้ำ)';

  return {
    type: 'flex',
    altText: `🔔 ทดสอบการแจ้งเตือน HydroMonitor สำเร็จ (${userName})`.slice(0, 390),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#0284C7',
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: '🔔 ทดสอบการแจ้งเตือนสำเร็จ',
            color: '#FFFFFF',
            weight: 'bold',
            size: 'md',
          },
          {
            type: 'text',
            text: `HydroMonitor · สำหรับ ${userName}`,
            color: '#E0F2FE',
            size: 'xs',
            margin: 'xs',
            wrap: true,
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: 'บัญชี LINE ของคุณพร้อมรับแจ้งเตือนค่าผิดปกติ (หลังบำบัด) และเซ็นเซอร์ Offline แล้ว',
            size: 'sm',
            color: '#1E293B',
            wrap: true,
          },
          {
            type: 'separator',
            margin: 'sm',
          },
          {
            type: 'text',
            text: `• ช่วง pH ปกติ: ${formatPhRange(s)}`,
            size: 'xs',
            color: '#334155',
          },
          {
            type: 'text',
            text: `• ช่วง DO ปกติ: ${formatDoRange(s)}`,
            size: 'xs',
            color: '#334155',
          },
          {
            type: 'text',
            text: `• แจ้ง Offline: ${s.offline_enabled ? `เมื่อเงียบเกิน ${s.offline_minutes} นาที` : 'ปิดอยู่'}`,
            size: 'xs',
            color: '#334155',
          },
          {
            type: 'text',
            text: `• การแจ้งซ้ำ: ${repeatText}`,
            size: 'xs',
            color: '#334155',
          },
        ],
      },
      footer: makeFlexFooter(liffId),
    },
  };
}

export async function sendLinePushMessage({ accessToken, to, messages, fetchImpl = fetch }) {
  if (!accessToken) {
    return { ok: false, status: 503, errorCode: 'line_messaging_not_configured', errorMessage: 'Missing LINE_MESSAGING_ACCESS_TOKEN' };
  }
  if (!to) {
    return { ok: false, status: 400, errorCode: 'line_not_linked', errorMessage: 'Missing LINE user ID' };
  }

  try {
    const res = await fetchImpl('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ to, messages }),
    });

    if (res.ok) {
      return { ok: true, status: res.status, errorCode: null, errorMessage: null };
    }

    let errPayload = null;
    try {
      errPayload = await res.json();
    } catch {
      errPayload = null;
    }

    const msg = String(errPayload?.message || `HTTP ${res.status}`);
    const lower = msg.toLowerCase();
    let errorCode = 'line_push_failed';
    if (res.status === 401) errorCode = 'line_token_invalid';
    else if (res.status === 429) errorCode = 'line_quota_exceeded';
    else if (res.status === 400 && (lower.includes('to') || lower.includes('user') || lower.includes('friend'))) {
      errorCode = 'line_not_friend';
    }

    return { ok: false, status: res.status, errorCode, errorMessage: msg };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      errorCode: 'line_push_network_error',
      errorMessage: err?.message || 'Network error calling LINE Messaging API',
    };
  }
}

async function lookupTreatmentUnitByStationMap(supabaseAdmin) {
  const map = new Map();
  try {
    const { data, error } = await supabaseAdmin
      .from('treatment_units')
      .select('unit_id, unit_name, pre_station_id, post_station_id');
    if (error || !Array.isArray(data)) return map;
    for (const u of data) {
      if (u.pre_station_id !== null && u.pre_station_id !== undefined) {
        map.set(Number(u.pre_station_id), { unitId: u.unit_id, unitName: u.unit_name });
      }
      if (u.post_station_id !== null && u.post_station_id !== undefined) {
        map.set(Number(u.post_station_id), { unitId: u.unit_id, unitName: u.unit_name });
      }
    }
  } catch { }
  return map;
}

function isMissingStationStatesColumnError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (code === '42703' || code === 'PGRST204') && msg.includes('station_states');
}

async function persistAlertState(supabaseAdmin, userId, settings, stationId, stationPatch) {
  const key = stationId !== null && stationId !== undefined ? String(stationId) : null;
  const currentStationState = getStationAlertState(settings, stationId);
  const nextStationState = {
    ...currentStationState,
    ...stationPatch,
  };
  const nextStationStates = {
    ...(settings.station_states || {}),
    ...(key ? { [key]: nextStationState } : {}),
  };

  const payload = {
    user_id: userId,
    enabled: settings.enabled,
    ph_min: settings.ph_min,
    ph_max: settings.ph_max,
    do_min: settings.do_min,
    do_max: settings.do_max,
    offline_enabled: settings.offline_enabled,
    offline_minutes: settings.offline_minutes,
    repeat_minutes: settings.repeat_minutes,
    last_water_state: stationPatch.last_water_state ?? settings.last_water_state,
    last_water_alert_at: stationPatch.last_water_alert_at ?? settings.last_water_alert_at,
    last_offline_state: stationPatch.last_offline_state ?? settings.last_offline_state,
    last_offline_alert_at: stationPatch.last_offline_alert_at ?? settings.last_offline_alert_at,
    station_states: nextStationStates,
    updated_at: new Date().toISOString(),
  };

  let { error } = await supabaseAdmin
    .from('user_alert_settings')
    .upsert(payload, { onConflict: 'user_id' });

  // Graceful fallback if supabase_treatment_units_setup.sql hasn't added station_states yet
  if (error && isMissingStationStatesColumnError(error)) {
    const { station_states, ...legacyPayload } = payload;
    ({ error } = await supabaseAdmin
      .from('user_alert_settings')
      .upsert(legacyPayload, { onConflict: 'user_id' }));
  }

  if (error) {
    console.error('[lineAlertsCore] Failed to persist user_alert_settings state', { userId, error });
  }

  return {
    ...settings,
    last_water_state: payload.last_water_state,
    last_water_alert_at: payload.last_water_alert_at,
    last_offline_state: payload.last_offline_state,
    last_offline_alert_at: payload.last_offline_alert_at,
    station_states: nextStationStates,
  };
}

async function insertAlertLog(supabaseAdmin, logRow) {
  try {
    const { error } = await supabaseAdmin.from('line_alert_logs').insert([logRow]);
    if (error) {
      console.error('[lineAlertsCore] Failed to insert line_alert_logs', error);
    }
  } catch (err) {
    console.error('[lineAlertsCore] Unexpected error inserting line_alert_logs', err);
  }
}

/**
 * Process a newly inserted sensor reading from `measurement_data` (real-time webhook).
 */
export async function processWaterMeasurementEvent({
  record,
  supabaseAdmin,
  lineAccessToken,
  liffId,
  nowMs = Date.now(),
  fetchImpl = fetch,
}) {
  if (!record || record.station_id === undefined || record.station_id === null) {
    return { ok: true, skipped: true, reason: 'missing_station_id', evaluated: 0, sent: 0, failed: 0 };
  }

  const { data: station, error: stationErr } = await supabaseAdmin
    .from('station')
    .select('station_id, hospital_id, station_name, device_code, device_type, last_seen')
    .eq('station_id', record.station_id)
    .maybeSingle();

  if (stationErr) {
    console.error('[lineAlertsCore] Station lookup failed', stationErr);
    return { ok: false, error: 'station_lookup_failed' };
  }

  if (!station) {
    return { ok: true, skipped: true, reason: 'station_not_found', evaluated: 0, sent: 0, failed: 0 };
  }

  if (isTestStation(station)) {
    return { ok: true, skipped: true, reason: 'test_station', evaluated: 0, sent: 0, failed: 0 };
  }

  if (resolveStationMode(station) !== 'after') {
    return { ok: true, skipped: true, reason: 'not_after_treatment', evaluated: 0, sent: 0, failed: 0 };
  }

  const { data: users, error: usersErr } = await supabaseAdmin
    .from('user_profiles')
    .select('user_id, full_name, line_user_id, status')
    .eq('status', 'approved')
    .not('line_user_id', 'is', null);

  if (usersErr) {
    console.error('[lineAlertsCore] user_profiles query failed', usersErr);
    return { ok: false, error: 'users_lookup_failed' };
  }

  const recipients = (users || []).filter((u) => Boolean(String(u.line_user_id || '').trim()));
  if (recipients.length === 0) {
    return { ok: true, skipped: false, evaluated: 0, sent: 0, failed: 0 };
  }

  const userIds = recipients.map((u) => u.user_id);
  const { data: settingsRows, error: settingsErr } = await supabaseAdmin
    .from('user_alert_settings')
    .select('*')
    .in('user_id', userIds);

  if (settingsErr) {
    console.error('[lineAlertsCore] user_alert_settings query failed', settingsErr);
    return {
      ok: false,
      error: isMissingAlertsTableError(settingsErr) ? 'alerts_db_not_migrated' : 'settings_lookup_failed',
    };
  }

  const settingsByUserId = Object.fromEntries((settingsRows || []).map((r) => [r.user_id, r]));
  const unitMap = await lookupTreatmentUnitByStationMap(supabaseAdmin);
  const unitInfo = unitMap.get(Number(station.station_id)) || null;
  const stationName = station.station_name || `สถานีหลังบำบัด #${station.station_id}`;
  const targetLabel = formatAlertTargetLabel(stationName, unitInfo?.unitName);
  const measuredAt = record.measured_at || new Date(nowMs).toISOString();

  let sent = 0;
  let failed = 0;

  for (const user of recipients) {
    const settings = normalizeAlertSettings(settingsByUserId[user.user_id]);
    const stState = getStationAlertState(settings, station.station_id);
    const offlineResetPatch = stState.last_offline_state === 'offline' ? { last_offline_state: 'online' } : null;

    if (!settings.enabled) {
      if (offlineResetPatch) {
        await persistAlertState(supabaseAdmin, user.user_id, settings, station.station_id, offlineResetPatch);
      }
      continue;
    }

    const evaluation = evaluateWaterReading(
      { ph: record.ph_value, doValue: record.do_value },
      settings
    );

    const decision = decideAbnormalAlertAction({
      isAbnormal: evaluation.isAbnormal,
      lastState: stState.last_water_state,
      lastAlertAt: stState.last_water_alert_at,
      repeatMinutes: settings.repeat_minutes,
      nowMs,
      normalState: 'normal',
      abnormalState: 'alert',
    });

    if (decision.shouldSend) {
      const flexMessage = buildWaterAlertFlexMessage({
        stationName,
        unitName: unitInfo?.unitName || null,
        unitId: unitInfo?.unitId || null,
        measuredAt,
        evaluation,
        settings,
        liffId,
      });

      const pushRes = await sendLinePushMessage({
        accessToken: lineAccessToken,
        to: user.line_user_id,
        messages: [flexMessage],
        fetchImpl,
      });

      await insertAlertLog(supabaseAdmin, {
        user_id: user.user_id,
        station_id: station.station_id,
        station_name: targetLabel,
        alert_type: 'water_alert',
        severity: evaluation.severity === 'critical' ? 'critical' : 'warning',
        ph_value: evaluation.ph,
        do_value: evaluation.doValue,
        measured_at: measuredAt,
        summary: evaluation.reasons.join(' · '),
        delivery_status: pushRes.ok ? 'sent' : 'failed',
        error_message: pushRes.ok ? null : pushRes.errorMessage,
      });

      if (pushRes.ok) {
        sent += 1;
        await persistAlertState(supabaseAdmin, user.user_id, settings, station.station_id, {
          ...(offlineResetPatch || {}),
          last_water_state: 'alert',
          last_water_alert_at: new Date(nowMs).toISOString(),
        });
      } else {
        failed += 1;
        if (offlineResetPatch) {
          await persistAlertState(supabaseAdmin, user.user_id, settings, station.station_id, offlineResetPatch);
        }
      }
    } else if (decision.shouldUpdateState || offlineResetPatch) {
      await persistAlertState(supabaseAdmin, user.user_id, settings, station.station_id, {
        ...(offlineResetPatch || {}),
        ...(decision.shouldUpdateState ? { last_water_state: decision.nextState } : {}),
      });
    }
  }

  return {
    ok: true,
    skipped: false,
    stationId: station.station_id,
    stationName: targetLabel,
    evaluated: recipients.length,
    sent,
    failed,
  };
}

/**
 * Periodic check (Vercel Schedule every 15 minutes) for after-treatment sensor offline alerts.
 * Evaluates EACH active after-treatment station independently so multiple treatment units never mask each other.
 */
export async function runOfflineCheck({
  supabaseAdmin,
  lineAccessToken,
  liffId,
  nowMs = Date.now(),
  fetchImpl = fetch,
}) {
  const { data: stations, error: stationErr } = await supabaseAdmin
    .from('station')
    .select('station_id, hospital_id, station_name, device_code, device_type, last_seen');

  if (stationErr) {
    console.error('[lineAlertsCore] Station list failed in offline check', stationErr);
    return { ok: false, error: 'station_lookup_failed' };
  }

  const afterStations = (stations || []).filter(
    (s) => resolveStationMode(s) === 'after' && !isTestStation(s)
  );

  if (afterStations.length === 0) {
    return { ok: true, skipped: true, reason: 'no_after_station', evaluated: 0, sent: 0, failed: 0 };
  }

  // Determine the freshest timestamp per after-treatment station (station.last_seen vs latest measurement_data)
  const stationChecks = [];
  for (const st of afterStations) {
    let freshestTs = st.last_seen ? Date.parse(st.last_seen) : NaN;
    if (!Number.isFinite(freshestTs)) freshestTs = -1;

    try {
      const { data: latestRow } = await supabaseAdmin
        .from('measurement_data')
        .select('station_id, measured_at')
        .in('station_id', [st.station_id])
        .order('measured_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const latestMeasuredTs = latestRow?.measured_at ? Date.parse(latestRow.measured_at) : NaN;
      if (Number.isFinite(latestMeasuredTs) && latestMeasuredTs > freshestTs) {
        freshestTs = latestMeasuredTs;
      }
    } catch { }

    if (freshestTs > 0) {
      stationChecks.push({
        station: st,
        freshestTs,
        lastSeenIso: new Date(freshestTs).toISOString(),
        minutesOffline: Math.max(0, Math.floor((nowMs - freshestTs) / 60_000)),
      });
    }
  }

  if (stationChecks.length === 0) {
    return { ok: true, skipped: true, reason: 'no_timestamp_data', evaluated: 0, sent: 0, failed: 0 };
  }

  const { data: users, error: usersErr } = await supabaseAdmin
    .from('user_profiles')
    .select('user_id, full_name, line_user_id, status')
    .eq('status', 'approved')
    .not('line_user_id', 'is', null);

  if (usersErr) {
    console.error('[lineAlertsCore] user_profiles query failed in offline check', usersErr);
    return { ok: false, error: 'users_lookup_failed' };
  }

  const recipients = (users || []).filter((u) => Boolean(String(u.line_user_id || '').trim()));
  if (recipients.length === 0) {
    return {
      ok: true,
      skipped: false,
      minutesOffline: stationChecks[0].minutesOffline,
      evaluated: 0,
      sent: 0,
      failed: 0,
    };
  }

  const userIds = recipients.map((u) => u.user_id);
  const { data: settingsRows, error: settingsErr } = await supabaseAdmin
    .from('user_alert_settings')
    .select('*')
    .in('user_id', userIds);

  if (settingsErr) {
    console.error('[lineAlertsCore] user_alert_settings query failed in offline check', settingsErr);
    return {
      ok: false,
      error: isMissingAlertsTableError(settingsErr) ? 'alerts_db_not_migrated' : 'settings_lookup_failed',
    };
  }

  const unitMap = await lookupTreatmentUnitByStationMap(supabaseAdmin);
  const settingsByUserId = new Map();
  for (const r of settingsRows || []) {
    settingsByUserId.set(r.user_id, normalizeAlertSettings(r));
  }

  let sent = 0;
  let failed = 0;

  for (const check of stationChecks) {
    const { station, lastSeenIso, minutesOffline } = check;
    const unitInfo = unitMap.get(Number(station.station_id)) || null;
    const stationName = station.station_name || `สถานีหลังบำบัด #${station.station_id}`;
    const targetLabel = formatAlertTargetLabel(stationName, unitInfo?.unitName);

    for (const user of recipients) {
      const settings = settingsByUserId.get(user.user_id) || normalizeAlertSettings(null);
      if (!settings.enabled || !settings.offline_enabled) {
        continue;
      }

      const stState = getStationAlertState(settings, station.station_id);
      const isOffline = minutesOffline >= settings.offline_minutes;
      const decision = decideAbnormalAlertAction({
        isAbnormal: isOffline,
        lastState: stState.last_offline_state,
        lastAlertAt: stState.last_offline_alert_at,
        repeatMinutes: settings.repeat_minutes,
        nowMs,
        normalState: 'online',
        abnormalState: 'offline',
      });

      if (decision.shouldSend) {
        const flexMessage = buildOfflineAlertFlexMessage({
          stationName,
          unitName: unitInfo?.unitName || null,
          unitId: unitInfo?.unitId || null,
          lastSeenAt: lastSeenIso,
          minutesOffline,
          settings,
          liffId,
        });

        const pushRes = await sendLinePushMessage({
          accessToken: lineAccessToken,
          to: user.line_user_id,
          messages: [flexMessage],
          fetchImpl,
        });

        await insertAlertLog(supabaseAdmin, {
          user_id: user.user_id,
          station_id: station.station_id,
          station_name: targetLabel,
          alert_type: 'sensor_offline',
          severity: 'warning',
          ph_value: null,
          do_value: null,
          measured_at: lastSeenIso,
          summary: `เซ็นเซอร์ขาดการติดต่อแล้ว ${minutesOffline} นาที (เกณฑ์ ${settings.offline_minutes} นาที)`,
          delivery_status: pushRes.ok ? 'sent' : 'failed',
          error_message: pushRes.ok ? null : pushRes.errorMessage,
        });

        if (pushRes.ok) {
          sent += 1;
          const updated = await persistAlertState(supabaseAdmin, user.user_id, settings, station.station_id, {
            last_offline_state: 'offline',
            last_offline_alert_at: new Date(nowMs).toISOString(),
          });
          settingsByUserId.set(user.user_id, updated);
        } else {
          failed += 1;
        }
      } else if (decision.shouldUpdateState) {
        const updated = await persistAlertState(supabaseAdmin, user.user_id, settings, station.station_id, {
          last_offline_state: decision.nextState,
        });
        settingsByUserId.set(user.user_id, updated);
      }
    }
  }

  return {
    ok: true,
    skipped: false,
    stationId: stationChecks[0].station.station_id,
    stationName: stationChecks[0].station.station_name || `สถานีหลังบำบัด #${stationChecks[0].station.station_id}`,
    minutesOffline: stationChecks[0].minutesOffline,
    stationsChecked: stationChecks.length,
    evaluated: recipients.length,
    sent,
    failed,
  };
}
