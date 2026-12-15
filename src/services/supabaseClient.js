import { createClient } from '@supabase/supabase-js';
import config from '../config';
import {
  DEFAULT_DISPLAY_THRESHOLDS,
  validateDisplayThresholds,
  normalizeDisplayThresholds,
  mergeAfterThresholds,
  resetStationStatesWaterOnly,
} from '../utils/thresholds';

export {
  DEFAULT_DISPLAY_THRESHOLDS,
  validateDisplayThresholds,
  normalizeDisplayThresholds,
  mergeAfterThresholds,
  resetStationStatesWaterOnly,
};

// สร้าง Supabase Client (ถ้ายังไม่ได้ใส่ Key จะเป็น null เพื่อไม่ให้แอปแครช)
export const supabase = config.hasValidSupabase
  ? createClient(config.supabaseUrl, config.supabaseAnonKey)
  : null;

function toNullableNumber(value) {
  if (value === null || value === undefined || value === '' || value === '-') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function formatMeasurementField(value, digits) {
  const num = toNullableNumber(value);
  return num !== null ? num.toFixed(digits) : '-';
}

// แปลง device_type ของตาราง station ('pre' / 'post') ให้เป็น mode ของหน้าเว็บ ('before' / 'after')
export function resolveStationMode(station) {
  const type = String(station?.device_type || '').trim().toLowerCase();
  if (type === 'post' || type === 'after') return 'after';
  if (type === 'pre' || type === 'before') return 'before';
  const code = String(station?.device_code || station?.station_name || '').toLowerCase();
  if (code.includes('after') || code.includes('หลัง')) return 'after';
  return 'before';
}

// ตรวจสอบว่าเป็นสถานีทดสอบหรือไม่ (เช่น สถานีทดสอบ / wastewatertest)
export function isTestStation(station) {
  const code = String(station?.device_code || '').toLowerCase();
  const name = String(station?.station_name || '').toLowerCase();
  return code.includes('test') || name.includes('test') || name.includes('ทดสอบ');
}

// คำนวณสถานะสถานีจากเวลา last_seen (ออนไลน์ถ้าส่งข้อมูลภายใน 30 นาทีล่าสุด)
export function deriveStationStatus(lastSeen) {
  if (!lastSeen) return 'offline';
  const ts = Date.parse(lastSeen);
  if (!Number.isFinite(ts)) return 'offline';
  const diffMs = Date.now() - ts;
  if (diffMs <= 30 * 60 * 1000) return 'active';
  if (diffMs <= 24 * 60 * 60 * 1000) return 'maintenance';
  return 'offline';
}

// แปลงแถวจากตาราง measurement_data (เซ็นเซอร์อัตโนมัติ — อ่านอย่างเดียว)
export function formatMeasurementDataRow(r, stationMap = {}) {
  const station = stationMap[r.station_id];
  const mode = resolveStationMode(station);
  const isBefore = mode === 'before';

  return {
    id: `db-${r.record_id}`,
    recordId: r.record_id,
    stationId: r.station_id,
    stationName: station?.station_name || `Station #${r.station_id}`,
    deviceCode: station?.device_code || '',
    isTestStation: isTestStation(station),
    timestamp: r.measured_at,
    mode,
    isManual: false,
    ph: isBefore ? '-' : formatMeasurementField(r.ph_value, 2),
    do: isBefore ? '-' : formatMeasurementField(r.do_value, 2),
    ss: '-',
    nitrite: '-',
    nitrate: '-',
    phosphate: '-',
    levelIn: '-',
    levelOut: '-',
    postPh: isBefore ? formatMeasurementField(r.ph_value, 2) : '-',
    postDo: isBefore ? formatMeasurementField(r.do_value, 2) : '-',
    postSs: '-',
    postNitrite: '-',
    postNitrate: '-',
    postPhosphate: '-',
    postLevelIn: '-',
    postLevelOut: '-',
  };
}

// แปลงแถวจากตาราง manual_measurements (ผลตรวจแล็บ / กรอกด้วยตนเอง)
export function formatManualMeasurementRow(r) {
  const isBefore = r.mode === 'pre' || r.mode === 'before';
  return {
    id: `manual-${r.id}`,
    dbId: r.id,
    hospitalId: r.hospital_id ?? 1,
    stationId: r.station_id ?? null,
    unitId: r.unit_id ?? null,
    sensorRecordId: r.sensor_record_id ?? null,
    isTestStation: false,
    timestamp: r.measured_at,
    mode: isBefore ? 'before' : 'after',
    isManual: true,
    recordedBy: r.recorded_by || null,
    note: r.note || null,
    ph: isBefore ? '-' : formatMeasurementField(r.ph, 2),
    do: isBefore ? '-' : formatMeasurementField(r.do_value, 2),
    ss: isBefore ? '-' : formatMeasurementField(r.ss, 1),
    nitrite: isBefore ? '-' : formatMeasurementField(r.nitrite, 3),
    nitrate: isBefore ? '-' : formatMeasurementField(r.nitrate, 1),
    phosphate: isBefore ? '-' : formatMeasurementField(r.phosphate, 2),
    levelIn: isBefore ? '-' : formatMeasurementField(r.level_in, 1),
    levelOut: isBefore ? '-' : formatMeasurementField(r.level_out, 1),
    postPh: isBefore ? formatMeasurementField(r.ph, 2) : '-',
    postDo: isBefore ? formatMeasurementField(r.do_value, 2) : '-',
    postSs: isBefore ? formatMeasurementField(r.ss, 1) : '-',
    postNitrite: isBefore ? formatMeasurementField(r.nitrite, 3) : '-',
    postNitrate: isBefore ? formatMeasurementField(r.nitrate, 1) : '-',
    postPhosphate: isBefore ? formatMeasurementField(r.phosphate, 2) : '-',
    postLevelIn: isBefore ? formatMeasurementField(r.level_in, 1) : '-',
    postLevelOut: isBefore ? formatMeasurementField(r.level_out, 1) : '-',
  };
}

function formatUserProfileRow(u, hospitalMap = {}) {
  return {
    id: u.user_id,
    authUserId: u.auth_user_id || null,
    name: u.full_name,
    email: u.email,
    role: u.role || 'user',
    status: u.status || 'pending',
    authProvider: u.auth_provider || (u.line_user_id ? 'line' : 'email'),
    lineUserId: u.line_user_id || null,
    lineDisplayName: u.line_display_name || null,
    avatarUrl: u.avatar_url || u.line_picture_url || null,
    hospitalId: u.hospital_id ?? 1,
    hospital: u.hospital_id === 1 || !u.hospital_id ? 'pranangklao' : (hospitalMap[u.hospital_id] || 'pranangklao'),
    requestedAt: u.requested_at || u.created_at,
  };
}

function formatSystemLogRow(l) {
  return {
    id: `log-${l.log_id}`,
    logId: l.log_id,
    hospitalId: l.hospital_id ?? 1,
    actorEmail: l.actor_email || null,
    timestamp: l.created_at,
    type: l.action_type || 'SYSTEM',
    message: l.message,
  };
}

// ==========================================
// 1. Hospital & Stations (ตารางเดิมของเพื่อน — อ่านอย่างเดียว ไม่แก้ไข)
//    หมายเหตุ: ไม่ยุ่งกับตาราง station_credential
// ==========================================

export async function getSupabaseHospitals() {
  if (!supabase) return { data: null, error: null };
  try {
    const { data, error } = await supabase
      .from('hospital')
      .select('hospital_id, hospital_name, address, phone')
      .order('hospital_id', { ascending: true });

    if (error) {
      console.error('Supabase hospital fetch error:', error);
      return { data: null, error };
    }
    return { data: data || [], error: null };
  } catch (err) {
    console.error('Error fetching hospital:', err);
    return { data: null, error: err };
  }
}

export async function getSupabaseStations() {
  if (!supabase) return { data: null, error: null };
  try {
    const { data, error } = await supabase
      .from('station')
      .select('station_id, hospital_id, station_name, device_type, device_code, firmware_version, last_seen')
      .order('station_id', { ascending: true });

    if (error) {
      console.error('Supabase station fetch error:', error);
      return { data: null, error };
    }
    return { data: data || [], error: null };
  } catch (err) {
    console.error('Error fetching station:', err);
    return { data: null, error: err };
  }
}

// เพิ่มสถานีใหม่ใน public.station (admin / superadmin — ไม่แตะ station_credential)
export async function insertSupabaseStation({
  hospitalId = 1,
  stationName,
  deviceType = 'pre',
  deviceCode,
  firmwareVersion = null,
}) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  try {
    const cleanFirmware = String(firmwareVersion ?? '').trim();
    const payload = {
      hospital_id: Number(hospitalId) || 1,
      station_name: String(stationName || '').trim(),
      device_type: deviceType === 'post' ? 'post' : 'pre',
      device_code: String(deviceCode || '').trim(),
      firmware_version: cleanFirmware || null,
    };

    const { data, error } = await supabase
      .from('station')
      .insert([payload])
      .select('station_id, hospital_id, station_name, device_type, device_code, firmware_version, last_seen');

    if (error) {
      console.error('Supabase station insert error:', error);
      return { data: null, error };
    }
    return { data: data?.[0] || null, error: null };
  } catch (err) {
    console.error('Error inserting station:', err);
    return { data: null, error: err };
  }
}

// แก้ไขข้อมูลสถานีใน public.station (admin / superadmin)
export async function updateSupabaseStation(stationId, updated = {}) {
  if (!supabase || !stationId) return { data: null, error: new Error('Invalid station') };
  try {
    const payload = {};
    if (updated.stationName !== undefined) {
      payload.station_name = String(updated.stationName || '').trim();
    }
    if (updated.deviceType !== undefined) {
      payload.device_type = updated.deviceType === 'post' ? 'post' : 'pre';
    }
    if (updated.deviceCode !== undefined) {
      payload.device_code = String(updated.deviceCode || '').trim();
    }
    if (updated.hospitalId !== undefined) {
      payload.hospital_id = Number(updated.hospitalId) || 1;
    }
    if (updated.firmwareVersion !== undefined) {
      const cleanFirmware = String(updated.firmwareVersion ?? '').trim();
      payload.firmware_version = cleanFirmware || null;
    }

    const { data, error } = await supabase
      .from('station')
      .update(payload)
      .eq('station_id', stationId)
      .select('station_id, hospital_id, station_name, device_type, device_code, firmware_version, last_seen');

    if (error) {
      console.error('Supabase station update error:', error);
      return { data: null, error };
    }
    if (!data || data.length === 0) {
      return { data: null, error: { code: '42501', message: 'Permission denied' } };
    }
    return { data: data[0], error: null };
  } catch (err) {
    console.error('Error updating station:', err);
    return { data: null, error: err };
  }
}

// ลบสถานีใน public.station (admin / superadmin — จะถูกบล็อกหากมี FK ผูกอยู่กับ measurement_data)
export async function deleteSupabaseStation(stationId) {
  if (!supabase || !stationId) return { ok: false, error: new Error('Invalid station') };
  try {
    const { data, error } = await supabase
      .from('station')
      .delete()
      .eq('station_id', stationId)
      .select('station_id');

    if (error) {
      console.error('Supabase station delete error:', error);
      return { ok: false, error };
    }
    if (!data || data.length === 0) {
      return { ok: false, error: { code: '42501', message: 'Permission denied' } };
    }
    return { ok: true, error: null };
  } catch (err) {
    console.error('Error deleting station:', err);
    return { ok: false, error: err };
  }
}

export function mapStationsToDevices(stations, hospitals = []) {
  const hospitalMap = {};
  for (const h of hospitals) {
    hospitalMap[h.hospital_id] = h.hospital_name;
  }

  return (stations || []).map((s) => {
    const fw = s.firmware_version ? ` (v${s.firmware_version})` : '';
    return {
      id: `station-${s.station_id}`,
      stationId: s.station_id,
      hospitalId: s.hospital_id,
      name: s.station_name || `Station #${s.station_id}`,
      deviceCode: s.device_code || '-',
      firmwareVersion: s.firmware_version || null,
      responsible: `${s.device_code || s.device_type || 'Sensor'}${fw}`,
      loc: hospitalMap[s.hospital_id] || config.hospitalName,
      status: deriveStationStatus(s.last_seen),
      deviceType: s.device_type,
      mode: resolveStationMode(s),
      isTest: isTestStation(s),
      lastSeen: s.last_seen,
      fromSupabase: true,
    };
  });
}

// ==========================================
// 2. Sensor Measurements (ตาราง measurement_data — อ่านอย่างเดียว + Realtime)
// ==========================================

export async function getSupabaseMeasurements(limit = 100, stationMap = {}, options = {}) {
  if (!supabase) return { data: null, error: null };
  try {
    let query = supabase
      .from('measurement_data')
      .select('record_id, station_id, measured_at, ph_value, do_value')
      .order('measured_at', { ascending: false })
      .limit(limit);

    if (options.startIso) {
      query = query.gte('measured_at', options.startIso);
    }
    if (options.endIso) {
      query = query.lte('measured_at', options.endIso);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Supabase measurement_data fetch error:', error);
      return { data: null, error };
    }

    return {
      data: (data || []).map((r) => formatMeasurementDataRow(r, stationMap)),
      error: null,
    };
  } catch (err) {
    console.error('Error fetching measurement_data from Supabase:', err);
    return { data: null, error: err };
  }
}

export function subscribeToSupabaseMeasurements(onNewRecord, getStationMap) {
  if (!supabase) return () => { };

  const channel = supabase
    .channel('realtime:measurement_data')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'measurement_data' },
      (payload) => {
        const r = payload.new;
        if (!r) return;
        const stationMap = typeof getStationMap === 'function' ? getStationMap() : {};
        onNewRecord(formatMeasurementDataRow(r, stationMap));
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

// ==========================================
// 3. Manual Measurements (ตารางใหม่ manual_measurements — อ่าน/เขียน + Realtime)
// ==========================================

export async function getSupabaseManualMeasurements(limit = 100, options = {}) {
  if (!supabase) return { data: null, error: null };
  try {
    let query = supabase
      .from('manual_measurements')
      .select('*')
      .order('measured_at', { ascending: false })
      .limit(limit);

    if (options.startIso) {
      query = query.gte('measured_at', options.startIso);
    }
    if (options.endIso) {
      query = query.lte('measured_at', options.endIso);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Supabase manual_measurements fetch error:', error);
      return { data: null, error };
    }
    return { data: (data || []).map(formatManualMeasurementRow), error: null };
  } catch (err) {
    console.error('Error fetching manual_measurements:', err);
    return { data: null, error: err };
  }
}

function isMissingManualOptionalColumnError(error, colName) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (code === 'PGRST204' || code === '42703') && msg.includes(colName);
}

export async function insertSupabaseManualMeasurement(record, meta = {}) {
  if (!supabase) return null;
  try {
    const isBefore = record.mode === 'before' || record.mode === 'pre';
    const linkedSensorId = record.sensorRecordId ?? meta.sensorRecordId ?? null;
    const linkedUnitId = record.unitId ?? meta.unitId ?? null;
    const payload = {
      hospital_id: meta.hospitalId ?? 1,
      station_id: record.stationId ?? meta.stationId ?? null,
      mode: isBefore ? 'pre' : 'post',
      measured_at: record.timestamp || new Date().toISOString(),
      ph: isBefore ? toNullableNumber(record.postPh) : toNullableNumber(record.ph),
      do_value: isBefore ? toNullableNumber(record.postDo) : toNullableNumber(record.do),
      ss: isBefore ? toNullableNumber(record.postSs) : toNullableNumber(record.ss),
      nitrite: isBefore ? toNullableNumber(record.postNitrite) : toNullableNumber(record.nitrite),
      nitrate: isBefore ? toNullableNumber(record.postNitrate) : toNullableNumber(record.nitrate),
      phosphate: isBefore ? toNullableNumber(record.postPhosphate) : toNullableNumber(record.phosphate),
      level_in: isBefore ? toNullableNumber(record.postLevelIn) : toNullableNumber(record.levelIn),
      level_out: isBefore ? toNullableNumber(record.postLevelOut) : toNullableNumber(record.levelOut),
      recorded_by: meta.recordedBy || null,
      note: meta.note || null,
    };
    if (linkedSensorId !== null && linkedSensorId !== undefined && linkedSensorId !== '') {
      payload.sensor_record_id = Number(linkedSensorId);
    }
    if (linkedUnitId !== null && linkedUnitId !== undefined && linkedUnitId !== '' && Number.isFinite(Number(linkedUnitId))) {
      payload.unit_id = Number(linkedUnitId);
    }

    let currentPayload = { ...payload };
    let { data, error } = await supabase
      .from('manual_measurements')
      .insert([currentPayload])
      .select();

    // Graceful fallback if optional columns (unit_id / sensor_record_id) haven't been migrated yet
    for (let attempt = 0; attempt < 2 && error; attempt += 1) {
      if (isMissingManualOptionalColumnError(error, 'unit_id') && 'unit_id' in currentPayload) {
        const { unit_id, ...rest } = currentPayload;
        currentPayload = rest;
      } else if (
        isMissingManualOptionalColumnError(error, 'sensor_record_id') &&
        'sensor_record_id' in currentPayload
      ) {
        const { sensor_record_id, ...rest } = currentPayload;
        currentPayload = rest;
      } else {
        break;
      }
      ({ data, error } = await supabase
        .from('manual_measurements')
        .insert([currentPayload])
        .select());
    }

    if (error) {
      console.error('Supabase manual_measurements insert error:', error);
      return null;
    }
    return data?.[0] ? formatManualMeasurementRow(data[0]) : null;
  } catch (err) {
    console.error('Error inserting manual_measurements:', err);
    return null;
  }
}

export async function updateSupabaseManualMeasurement(dbId, record) {
  if (!supabase || !dbId) return null;
  try {
    const isBefore = record.mode === 'before' || record.mode === 'pre';
    const payload = {
      mode: isBefore ? 'pre' : 'post',
      ph: isBefore ? toNullableNumber(record.postPh) : toNullableNumber(record.ph),
      do_value: isBefore ? toNullableNumber(record.postDo) : toNullableNumber(record.do),
      ss: isBefore ? toNullableNumber(record.postSs) : toNullableNumber(record.ss),
      nitrite: isBefore ? toNullableNumber(record.postNitrite) : toNullableNumber(record.nitrite),
      nitrate: isBefore ? toNullableNumber(record.postNitrate) : toNullableNumber(record.nitrate),
      phosphate: isBefore ? toNullableNumber(record.postPhosphate) : toNullableNumber(record.phosphate),
      level_in: isBefore ? toNullableNumber(record.postLevelIn) : toNullableNumber(record.levelIn),
      level_out: isBefore ? toNullableNumber(record.postLevelOut) : toNullableNumber(record.levelOut),
    };
    if (record.timestamp) {
      payload.measured_at = record.timestamp;
    }
    if (record.stationId !== undefined) {
      payload.station_id = record.stationId ?? null;
    }
    if (record.sensorRecordId !== undefined) {
      payload.sensor_record_id =
        record.sensorRecordId !== null && record.sensorRecordId !== ''
          ? Number(record.sensorRecordId)
          : null;
    }

    let { data, error } = await supabase
      .from('manual_measurements')
      .update(payload)
      .eq('id', dbId)
      .select();

    if (error && isMissingSensorRecordColumnError(error) && 'sensor_record_id' in payload) {
      const { sensor_record_id, ...fallbackPayload } = payload;
      ({ data, error } = await supabase
        .from('manual_measurements')
        .update(fallbackPayload)
        .eq('id', dbId)
        .select());
    }

    if (error) {
      console.error('Supabase manual_measurements update error:', error);
      return null;
    }
    return data?.[0] ? formatManualMeasurementRow(data[0]) : null;
  } catch (err) {
    console.error('Error updating manual_measurements:', err);
    return null;
  }
}

export async function deleteSupabaseManualMeasurement(dbId) {
  if (!supabase || !dbId) return false;
  try {
    const { error } = await supabase
      .from('manual_measurements')
      .delete()
      .eq('id', dbId);

    if (error) {
      console.error('Supabase manual_measurements delete error:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Error deleting manual_measurements:', err);
    return false;
  }
}

export function subscribeToSupabaseManualMeasurements(handlers) {
  if (!supabase) return () => { };

  const onInsert = typeof handlers === 'function' ? handlers : handlers?.onInsert;
  const onUpdate = typeof handlers === 'object' ? handlers?.onUpdate : null;
  const onDelete = typeof handlers === 'object' ? handlers?.onDelete : null;

  const channel = supabase
    .channel('realtime:manual_measurements')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'manual_measurements' },
      (payload) => {
        if (payload.new && onInsert) onInsert(formatManualMeasurementRow(payload.new));
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'manual_measurements' },
      (payload) => {
        if (payload.new && onUpdate) onUpdate(formatManualMeasurementRow(payload.new));
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'manual_measurements' },
      (payload) => {
        if (payload.old?.id != null && onDelete) onDelete(`manual-${payload.old.id}`);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

// ==========================================
// 4. User Profiles (ตารางใหม่ user_profiles — อ่าน/เขียน)
// ==========================================

export async function getSupabaseUserProfiles(hospitalMap = {}) {
  if (!supabase) return { data: null, error: null };
  try {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .order('user_id', { ascending: true });

    if (error) {
      console.error('Supabase user_profiles fetch error:', error);
      return { data: null, error };
    }
    const formatted = (data || []).map((u) => formatUserProfileRow(u, hospitalMap));
    return {
      data: {
        users: formatted.filter((u) => u.status === 'approved'),
        pendingUsers: formatted.filter((u) => u.status === 'pending'),
      },
      error: null,
    };
  } catch (err) {
    console.error('Error fetching user_profiles:', err);
    return { data: null, error: err };
  }
}

export async function insertSupabaseUserProfile(user, hospitalMap = {}) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  try {
    const payload = {
      hospital_id: user.hospitalId ?? 1,
      full_name: user.name,
      email: user.email,
      role: user.role || 'user',
      status: user.status || 'approved',
    };
    const { data, error } = await supabase.from('user_profiles').insert([payload]).select();
    if (error) {
      console.error('Supabase user_profiles insert error:', error);
      return { data: null, error };
    }
    if (!data || data.length === 0) {
      return { data: null, error: { code: '42501', message: 'Permission denied' } };
    }
    return { data: formatUserProfileRow(data[0], hospitalMap), error: null };
  } catch (err) {
    console.error('Error inserting user_profiles:', err);
    return { data: null, error: err };
  }
}

export async function updateSupabaseUserProfile(userId, updated, hospitalMap = {}) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  try {
    const payload = {};
    if (updated.name !== undefined) payload.full_name = updated.name;
    if (updated.email !== undefined) payload.email = updated.email;
    if (updated.role !== undefined) payload.role = updated.role;
    if (updated.status !== undefined) payload.status = updated.status;
    if (updated.hospitalId !== undefined) payload.hospital_id = updated.hospitalId;

    const { data, error } = await supabase
      .from('user_profiles')
      .update(payload)
      .eq('user_id', userId)
      .select();

    if (error) {
      console.error('Supabase user_profiles update error:', error);
      return { data: null, error };
    }
    if (!data || data.length === 0) {
      return { data: null, error: { code: '42501', message: 'Permission denied' } };
    }
    return { data: formatUserProfileRow(data[0], hospitalMap), error: null };
  } catch (err) {
    console.error('Error updating user_profiles:', err);
    return { data: null, error: err };
  }
}

export async function deleteSupabaseUserProfile(userId) {
  if (!supabase) return { ok: false, error: new Error('Supabase is not configured') };
  try {
    const { data, error } = await supabase
      .from('user_profiles')
      .delete()
      .eq('user_id', userId)
      .select('user_id');

    if (error) {
      console.error('Supabase user_profiles delete error:', error);
      return { ok: false, error };
    }
    if (!data || data.length === 0) {
      return { ok: false, error: { code: '42501', message: 'Permission denied' } };
    }
    return { ok: true, error: null };
  } catch (err) {
    console.error('Error deleting user_profiles:', err);
    return { ok: false, error: err };
  }
}

// ==========================================
// 5. System Logs (ตารางใหม่ system_logs — อ่าน/เขียน)
// ==========================================

export async function getSupabaseLogs(limit = 100) {
  if (!supabase) return { data: null, error: null };
  try {
    const { data, error } = await supabase
      .from('system_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Supabase system_logs fetch error:', error);
      return { data: null, error };
    }
    return { data: (data || []).map(formatSystemLogRow), error: null };
  } catch (err) {
    console.error('Error fetching system_logs:', err);
    return { data: null, error: err };
  }
}

export async function insertSupabaseLog(log) {
  if (!supabase) return null;
  try {
    const payload = {
      hospital_id: log.hospitalId ?? 1,
      actor_email: log.actorEmail || null,
      action_type: log.type || 'SYSTEM',
      message: log.message,
    };
    const { data, error } = await supabase.from('system_logs').insert([payload]).select();
    if (error) throw error;
    return data?.[0] ? formatSystemLogRow(data[0]) : null;
  } catch (err) {
    console.error('Error inserting system_logs:', err);
    return null;
  }
}

// ==========================================
// 6. Supabase Authentication (Login / Sign Up / Reset Password / Session)
// ==========================================

export async function getSupabaseSession() {
  if (!supabase) return { session: null, error: null };
  try {
    const { data, error } = await supabase.auth.getSession();
    return { session: data?.session || null, error };
  } catch (err) {
    console.error('Error getting Supabase session:', err);
    return { session: null, error: err };
  }
}

export function onSupabaseAuthStateChange(callback) {
  if (!supabase) return () => { };
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
  return () => {
    data?.subscription?.unsubscribe();
  };
}

export async function signInWithSupabase(email, password) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    return { data, error };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function signInWithGoogleSupabase() {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  try {
    const redirectUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    return { data, error };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function verifySupabaseOtpToken(tokenHash) {
  if (!supabase || !tokenHash) {
    return { data: null, error: new Error('Invalid OTP token') };
  }
  try {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'magiclink',
    });
    return { data, error };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function signUpWithSupabase({ fullName, email, password, hospitalId = 1 }) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  try {
    const redirectUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          hospital_id: hospitalId,
        },
        emailRedirectTo: redirectUrl,
      },
    });
    return { data, error };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function signOutFromSupabase() {
  if (!supabase) return { error: null };
  try {
    const { error } = await supabase.auth.signOut();
    return { error };
  } catch (err) {
    return { error: err };
  }
}

export async function sendSupabasePasswordReset(email) {
  if (!supabase) return { error: new Error('Supabase is not configured') };
  try {
    const redirectUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: redirectUrl,
    });
    return { error };
  } catch (err) {
    return { error: err };
  }
}

export async function updateSupabasePassword(newPassword) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  try {
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    return { data, error };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function getSupabaseMyProfile(authUser, hospitalMap = {}) {
  if (!supabase || !authUser) return { profile: null, error: null };
  try {
    const authEmail = String(authUser.email || '').trim().toLowerCase();

    // 1. ค้นหาจาก auth_user_id ที่ตรงกับบัญชีนี้จริง ๆ เท่านั้น
    const byAuthId = await supabase
      .from('user_profiles')
      .select('*')
      .eq('auth_user_id', authUser.id)
      .maybeSingle();

    if (byAuthId.error) {
      return { profile: null, error: byAuthId.error };
    }
    if (byAuthId.data) {
      return { profile: formatUserProfileRow(byAuthId.data, hospitalMap), error: null };
    }

    // 2. กรณีบัญชียังไม่ถูกผูก auth_user_id ให้ค้นหาจาก email ที่ตรงกันเป๊ะและยังไม่มี auth_user_id เท่านั้น
    if (authEmail) {
      const byEmail = await supabase
        .from('user_profiles')
        .select('*')
        .ilike('email', authEmail)
        .is('auth_user_id', null)
        .maybeSingle();

      if (byEmail.error) {
        return { profile: null, error: byEmail.error };
      }
      if (byEmail.data) {
        return { profile: formatUserProfileRow(byEmail.data, hospitalMap), error: null };
      }
    }

    return { profile: null, error: null };
  } catch (err) {
    console.error('Error loading user profile:', err);
    return { profile: null, error: err };
  }
}

// ==========================================
// 7. Supabase Multi-Factor Authentication (2FA / TOTP)
// ==========================================

export async function getSupabaseMfaStatus() {
  if (!supabase) {
    return {
      currentLevel: null,
      nextLevel: null,
      mfaEnabled: false,
      mfaRequired: false,
      factorId: null,
      error: null,
    };
  }
  try {
    const [aalRes, factorsRes] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);

    const error = aalRes.error || factorsRes.error || null;
    if (error) {
      return {
        currentLevel: null,
        nextLevel: null,
        mfaEnabled: false,
        mfaRequired: false,
        factorId: null,
        error,
      };
    }

    const currentLevel = aalRes.data?.currentLevel || null;
    const nextLevel = aalRes.data?.nextLevel || null;
    const verifiedTotp = (factorsRes.data?.totp || []).filter((f) => f.status === 'verified');
    const factorId = verifiedTotp[0]?.id || null;
    const mfaEnabled = Boolean(factorId);
    const mfaRequired = Boolean(mfaEnabled && currentLevel === 'aal1' && nextLevel === 'aal2');

    return {
      currentLevel,
      nextLevel,
      mfaEnabled,
      mfaRequired,
      factorId,
      error: null,
    };
  } catch (err) {
    console.error('Error checking Supabase MFA status:', err);
    return {
      currentLevel: null,
      nextLevel: null,
      mfaEnabled: false,
      mfaRequired: false,
      factorId: null,
      error: err,
    };
  }
}

export async function enrollSupabaseTotp(friendlyName = 'HydroMonitor Authenticator') {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  try {
    // Clean up any unfinished unverified TOTP factors so re-enrollment never collides
    const listRes = await supabase.auth.mfa.listFactors();
    const unverified = (listRes.data?.all || []).filter(
      (f) => f.factor_type === 'totp' && f.status === 'unverified'
    );
    for (const stale of unverified) {
      await supabase.auth.mfa.unenroll({ factorId: stale.id });
    }

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName,
      issuer: 'HydroMonitor',
    });

    if (error || !data) {
      return { data: null, error: error || new Error('Failed to enroll 2FA') };
    }

    return {
      data: {
        factorId: data.id,
        qrCode: data.totp?.qr_code || '',
        secret: data.totp?.secret || '',
        uri: data.totp?.uri || '',
      },
      error: null,
    };
  } catch (err) {
    console.error('Error enrolling TOTP:', err);
    return { data: null, error: err };
  }
}

export async function verifySupabaseMfaChallenge(factorId, code) {
  if (!supabase || !factorId) {
    return { data: null, error: new Error('Invalid MFA factor') };
  }
  try {
    const cleanCode = String(code || '').replace(/\s+/g, '');
    const { data, error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code: cleanCode,
    });
    return { data, error };
  } catch (err) {
    console.error('Error verifying MFA challenge:', err);
    return { data: null, error: err };
  }
}

export async function unenrollSupabaseMfaFactor(factorId) {
  if (!supabase || !factorId) {
    return { data: null, error: new Error('Invalid MFA factor') };
  }
  try {
    const { data, error } = await supabase.auth.mfa.unenroll({ factorId });
    return { data, error };
  } catch (err) {
    console.error('Error unenrolling MFA factor:', err);
    return { data: null, error: err };
  }
}

// ==========================================
// 7. Real-time LINE Alert Settings & Logs (ตารางใหม่ฝั่งเว็บเรา)
// ==========================================

export const DEFAULT_USER_ALERT_SETTINGS = Object.freeze({
  // Opt-in by default so alerts stay OFF until the user explicitly turns them on
  enabled: false,
  phMin: 6.0,
  phMax: 8.5,
  doMin: 5.0,
  doMax: null,
  offlineEnabled: true,
  offlineMinutes: 30,
  repeatMinutes: 0, // 0 = ส่งครั้งเดียวต่อเหตุการณ์ (ไม่ส่งซ้ำจนกว่าจะกลับปกติ)
});

function isMissingAlertTableError(error) {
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

function formatAlertSettingsRow(row) {
  if (!row) return { ...DEFAULT_USER_ALERT_SETTINGS };
  return {
    enabled: row.enabled !== undefined ? Boolean(row.enabled) : false,
    phMin: toNullableNumber(row.ph_min) ?? DEFAULT_USER_ALERT_SETTINGS.phMin,
    phMax: toNullableNumber(row.ph_max) ?? DEFAULT_USER_ALERT_SETTINGS.phMax,
    doMin: toNullableNumber(row.do_min) ?? DEFAULT_USER_ALERT_SETTINGS.doMin,
    doMax: toNullableNumber(row.do_max),
    offlineEnabled: row.offline_enabled !== undefined ? Boolean(row.offline_enabled) : true,
    offlineMinutes: toNullableNumber(row.offline_minutes) ?? DEFAULT_USER_ALERT_SETTINGS.offlineMinutes,
    repeatMinutes: toNullableNumber(row.repeat_minutes) ?? DEFAULT_USER_ALERT_SETTINGS.repeatMinutes,
    updatedAt: row.updated_at || null,
  };
}

export async function getSupabaseMyAlertSettings(userId) {
  if (!supabase || !userId) {
    return { data: { ...DEFAULT_USER_ALERT_SETTINGS }, error: null, isMissingTable: false };
  }
  try {
    const { data, error } = await supabase
      .from('user_alert_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return {
        data: { ...DEFAULT_USER_ALERT_SETTINGS },
        error,
        isMissingTable: isMissingAlertTableError(error),
      };
    }

    return {
      data: formatAlertSettingsRow(data),
      error: null,
      isMissingTable: false,
    };
  } catch (err) {
    console.error('Error fetching alert settings:', err);
    return { data: { ...DEFAULT_USER_ALERT_SETTINGS }, error: err, isMissingTable: false };
  }
}

function isMissingOptionalColumnError(error, columnName) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (code === '42703' || code === 'PGRST204') && msg.includes(String(columnName || '').toLowerCase());
}

export async function upsertSupabaseMyAlertSettings(userId, settings, syncedDisplayThresholds = null) {
  if (!supabase || !userId) {
    return { data: null, error: new Error('Supabase is not configured'), isMissingTable: false };
  }
  try {
    const payload = {
      user_id: userId,
      enabled: Boolean(settings.enabled),
      ph_min: Number(settings.phMin),
      ph_max: Number(settings.phMax),
      do_min: Number(settings.doMin),
      do_max: settings.doMax === null || settings.doMax === '' || settings.doMax === undefined
        ? null
        : Number(settings.doMax),
      offline_enabled: Boolean(settings.offlineEnabled),
      offline_minutes: Math.round(Number(settings.offlineMinutes)),
      repeat_minutes: Math.round(Number(settings.repeatMinutes)),
      // Reset states so updated personal ranges apply immediately on the next reading
      last_water_state: 'normal',
      last_water_alert_at: null,
      last_offline_state: 'online',
      last_offline_alert_at: null,
      station_states: {},
      updated_at: new Date().toISOString(),
    };

    if (syncedDisplayThresholds) {
      payload.display_thresholds = normalizeDisplayThresholds(syncedDisplayThresholds);
    }

    let attemptPayload = { ...payload };
    let data = null;
    let error = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      ({ data, error } = await supabase
        .from('user_alert_settings')
        .upsert(attemptPayload, { onConflict: 'user_id' })
        .select('*')
        .single());

      if (!error) break;
      if ('display_thresholds' in attemptPayload && isMissingOptionalColumnError(error, 'display_thresholds')) {
        delete attemptPayload.display_thresholds;
        continue;
      }
      if ('station_states' in attemptPayload && isMissingOptionalColumnError(error, 'station_states')) {
        delete attemptPayload.station_states;
        continue;
      }
      break;
    }

    if (error) {
      return { data: null, error, isMissingTable: isMissingAlertTableError(error) };
    }

    return {
      data: formatAlertSettingsRow(data),
      displayThresholds: data?.display_thresholds
        ? mergeAfterThresholds(data.display_thresholds, {
            phMin: data.ph_min,
            phMax: data.ph_max,
            doMin: data.do_min,
            doMax: data.do_max,
          })
        : null,
      error: null,
      isMissingTable: false,
    };
  } catch (err) {
    console.error('Error saving alert settings:', err);
    return { data: null, error: err, isMissingTable: false };
  }
}

export async function getSupabaseMyAlertLogs(userId, limit = 15) {
  if (!supabase || !userId) return { data: [], error: null, isMissingTable: false };
  try {
    const { data, error } = await supabase
      .from('line_alert_logs')
      .select('id, station_name, alert_type, severity, ph_value, do_value, measured_at, summary, delivery_status, error_message, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      return { data: [], error, isMissingTable: isMissingAlertTableError(error) };
    }

    return { data: data || [], error: null, isMissingTable: false };
  } catch (err) {
    console.error('Error fetching alert logs:', err);
    return { data: [], error: err, isMissingTable: false };
  }
}

export async function invokeLineAlertAction(payload) {
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) {
      return { ok: false, error: 'unauthorized' };
    }

    const res = await fetch('/api/line-alert-action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload || {}),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, error: 'alert_api_unavailable' };
    }

    return await res.json();
  } catch (err) {
    console.error('Error calling /api/line-alert-action:', err);
    return { ok: false, error: 'alert_api_unavailable' };
  }
}

// ==========================================
// 8. Per-User Display Standard Thresholds (Dashboard + History + 3D)
// ==========================================

function isMissingDisplayThresholdsColumnError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('display_thresholds') ||
    msg.includes('user_alert_settings')
  );
}

export async function getSupabaseMyDisplayThresholds(userId) {
  if (!supabase || !userId) {
    return { data: null, error: null, isMissingColumn: false };
  }
  try {
    const { data, error } = await supabase
      .from('user_alert_settings')
      .select('display_thresholds, ph_min, ph_max, do_min, do_max')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      if (isMissingDisplayThresholdsColumnError(error)) {
        // Fallback: still read authoritative after-treatment alert ranges even if display_thresholds column is missing
        const fallbackRes = await supabase
          .from('user_alert_settings')
          .select('ph_min, ph_max, do_min, do_max')
          .eq('user_id', userId)
          .maybeSingle();
        if (!fallbackRes.error && fallbackRes.data) {
          return {
            data: mergeAfterThresholds(null, fallbackRes.data),
            error: null,
            isMissingColumn: true,
          };
        }
        return { data: null, error: null, isMissingColumn: true };
      }
      return { data: null, error, isMissingColumn: false };
    }

    if (!data) {
      return { data: null, error: null, isMissingColumn: false };
    }

    // Keep after-treatment display ranges 100% synced with authoritative LINE alert columns (ph_min/ph_max/do_min/do_max)
    return {
      data: mergeAfterThresholds(data.display_thresholds, data),
      error: null,
      isMissingColumn: false,
    };
  } catch (err) {
    console.error('Error fetching display thresholds:', err);
    return { data: null, error: err, isMissingColumn: false };
  }
}

export async function saveSupabaseMyDisplayThresholds(userId, thresholds) {
  if (!supabase || !userId) {
    return { ok: false, error: new Error('Supabase is not configured'), isMissingColumn: false };
  }
  const normalized = normalizeDisplayThresholds(thresholds);
  try {
    let existing = null;
    let lookupErr = null;
    ({ data: existing, error: lookupErr } = await supabase
      .from('user_alert_settings')
      .select('user_id, ph_min, ph_max, do_min, do_max, station_states')
      .eq('user_id', userId)
      .maybeSingle());

    if (lookupErr && isMissingOptionalColumnError(lookupErr, 'station_states')) {
      ({ data: existing, error: lookupErr } = await supabase
        .from('user_alert_settings')
        .select('user_id, ph_min, ph_max, do_min, do_max')
        .eq('user_id', userId)
        .maybeSingle());
    }

    if (lookupErr) {
      return { ok: false, error: lookupErr, isMissingColumn: isMissingDisplayThresholdsColumnError(lookupErr) };
    }

    const nowIso = new Date().toISOString();

    if (existing) {
      const afterChanged =
        toNullableNumber(existing.ph_min) !== normalized.afterPhMin ||
        toNullableNumber(existing.ph_max) !== normalized.afterPhMax ||
        toNullableNumber(existing.do_min) !== normalized.afterDoMin ||
        toNullableNumber(existing.do_max) !== normalized.afterDoMax;

      // Sync after-treatment ranges directly with LINE alert columns while preserving enabled & offline state
      const updatePayload = {
        display_thresholds: normalized,
        ph_min: normalized.afterPhMin,
        ph_max: normalized.afterPhMax,
        do_min: normalized.afterDoMin,
        do_max: normalized.afterDoMax,
        updated_at: nowIso,
      };

      if (afterChanged) {
        updatePayload.last_water_state = 'normal';
        updatePayload.last_water_alert_at = null;
        if ('station_states' in existing) {
          updatePayload.station_states = resetStationStatesWaterOnly(existing.station_states);
        }
      }

      let attemptPayload = { ...updatePayload };
      let updateErr = null;
      let missingDisplayCol = false;

      for (let attempt = 0; attempt < 3; attempt += 1) {
        ({ error: updateErr } = await supabase
          .from('user_alert_settings')
          .update(attemptPayload)
          .eq('user_id', userId));

        if (!updateErr) break;
        if ('display_thresholds' in attemptPayload && isMissingOptionalColumnError(updateErr, 'display_thresholds')) {
          delete attemptPayload.display_thresholds;
          missingDisplayCol = true;
          continue;
        }
        if ('station_states' in attemptPayload && isMissingOptionalColumnError(updateErr, 'station_states')) {
          delete attemptPayload.station_states;
          continue;
        }
        break;
      }

      if (updateErr) {
        return { ok: false, error: updateErr, isMissingColumn: isMissingDisplayThresholdsColumnError(updateErr) };
      }
      return { ok: true, data: normalized, isMissingColumn: missingDisplayCol };
    }

    // Insert with enabled: false so saving dashboard display ranges never opts the user into LINE alerts unexpectedly
    const insertPayload = {
      user_id: userId,
      enabled: false,
      ph_min: normalized.afterPhMin,
      ph_max: normalized.afterPhMax,
      do_min: normalized.afterDoMin,
      do_max: normalized.afterDoMax,
      display_thresholds: normalized,
      updated_at: nowIso,
    };

    let attemptInsert = { ...insertPayload };
    let insertErr = null;
    let missingDisplayCol = false;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      ({ error: insertErr } = await supabase.from('user_alert_settings').insert([attemptInsert]));
      if (!insertErr) break;
      if ('display_thresholds' in attemptInsert && isMissingOptionalColumnError(insertErr, 'display_thresholds')) {
        delete attemptInsert.display_thresholds;
        missingDisplayCol = true;
        continue;
      }
      break;
    }

    if (insertErr) {
      return { ok: false, error: insertErr, isMissingColumn: isMissingDisplayThresholdsColumnError(insertErr) };
    }

    return { ok: true, data: normalized, isMissingColumn: missingDisplayCol };
  } catch (err) {
    console.error('Error saving display thresholds:', err);
    return { ok: false, error: err, isMissingColumn: false };
  }
}

// ==========================================
// 9. Treatment Units (ตารางฝั่งเว็บเรา public.treatment_units — จับคู่เซ็นเซอร์ก่อน/หลังบำบัด)
// ==========================================

function isMissingTreatmentUnitsTableError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return code === '42P01' || code === 'PGRST205' || msg.includes('treatment_units');
}

function formatTreatmentUnitRow(row) {
  return {
    id: row.unit_id,
    unitId: row.unit_id,
    hospitalId: row.hospital_id ?? 1,
    name: row.unit_name,
    locationNote: row.location_note || '',
    preStationId: row.pre_station_id ?? null,
    postStationId: row.post_station_id ?? null,
    isActive: row.is_active !== false,
    isVirtual: false,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

export async function getSupabaseTreatmentUnits() {
  if (!supabase) return { data: null, error: null, isMissingTable: false };
  try {
    const { data, error } = await supabase
      .from('treatment_units')
      .select('unit_id, hospital_id, unit_name, location_note, pre_station_id, post_station_id, is_active, created_at, updated_at')
      .order('unit_id', { ascending: true });

    if (error) {
      if (isMissingTreatmentUnitsTableError(error)) {
        return { data: [], error: null, isMissingTable: true };
      }
      return { data: null, error, isMissingTable: false };
    }

    return {
      data: (data || []).map(formatTreatmentUnitRow),
      error: null,
      isMissingTable: false,
    };
  } catch (err) {
    console.error('Error fetching treatment_units:', err);
    return { data: null, error: err, isMissingTable: false };
  }
}

export async function insertSupabaseTreatmentUnit({
  hospitalId = 1,
  name,
  locationNote = '',
  preStationId = null,
  postStationId = null,
}) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured'), isMissingTable: false };
  try {
    const payload = {
      hospital_id: Number(hospitalId) || 1,
      unit_name: String(name || '').trim(),
      location_note: String(locationNote || '').trim() || null,
      pre_station_id: preStationId !== null && preStationId !== '' ? Number(preStationId) : null,
      post_station_id: postStationId !== null && postStationId !== '' ? Number(postStationId) : null,
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('treatment_units')
      .insert([payload])
      .select('unit_id, hospital_id, unit_name, location_note, pre_station_id, post_station_id, is_active, created_at, updated_at')
      .single();

    if (error) {
      return { data: null, error, isMissingTable: isMissingTreatmentUnitsTableError(error) };
    }
    return { data: data ? formatTreatmentUnitRow(data) : null, error: null, isMissingTable: false };
  } catch (err) {
    console.error('Error inserting treatment_units:', err);
    return { data: null, error: err, isMissingTable: false };
  }
}

export async function updateSupabaseTreatmentUnit(unitId, updated) {
  if (!supabase || !unitId) return { data: null, error: new Error('Invalid unit ID'), isMissingTable: false };
  try {
    const payload = {
      updated_at: new Date().toISOString(),
    };
    if (updated.name !== undefined) payload.unit_name = String(updated.name || '').trim();
    if (updated.locationNote !== undefined) payload.location_note = String(updated.locationNote || '').trim() || null;
    if (updated.hospitalId !== undefined) payload.hospital_id = Number(updated.hospitalId) || 1;
    if (updated.preStationId !== undefined) {
      payload.pre_station_id =
        updated.preStationId !== null && updated.preStationId !== '' ? Number(updated.preStationId) : null;
    }
    if (updated.postStationId !== undefined) {
      payload.post_station_id =
        updated.postStationId !== null && updated.postStationId !== '' ? Number(updated.postStationId) : null;
    }

    const { data, error } = await supabase
      .from('treatment_units')
      .update(payload)
      .eq('unit_id', unitId)
      .select('unit_id, hospital_id, unit_name, location_note, pre_station_id, post_station_id, is_active, created_at, updated_at')
      .single();

    if (error) {
      return { data: null, error, isMissingTable: isMissingTreatmentUnitsTableError(error) };
    }
    return { data: data ? formatTreatmentUnitRow(data) : null, error: null, isMissingTable: false };
  } catch (err) {
    console.error('Error updating treatment_units:', err);
    return { data: null, error: err, isMissingTable: false };
  }
}

export async function deleteSupabaseTreatmentUnit(unitId) {
  if (!supabase || !unitId) return { ok: false, error: new Error('Invalid unit ID'), isMissingTable: false };
  try {
    const { data, error } = await supabase
      .from('treatment_units')
      .delete()
      .eq('unit_id', unitId)
      .select('unit_id');

    if (error) {
      return { ok: false, error, isMissingTable: isMissingTreatmentUnitsTableError(error) };
    }
    return { ok: Array.isArray(data) && data.length > 0, error: null, isMissingTable: false };
  } catch (err) {
    console.error('Error deleting treatment_units:', err);
    return { ok: false, error: err, isMissingTable: false };
  }
}
