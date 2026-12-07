export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function toHistoryNumber(value) {
  if (value === null || value === undefined || value === '' || value === '-') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function formatNumericValue(value, digits) {
  const num = toHistoryNumber(value);
  return num !== null ? num.toFixed(digits) : '-';
}

const timestampFormatters = {
  th: new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }),
  en: new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }),
};

const dayFormatters = {
  th: new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short' }),
  en: new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' }),
};

const monthFormatters = {
  th: new Intl.DateTimeFormat('th-TH', { month: 'short', year: 'numeric' }),
  en: new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }),
};

export function formatHistoryTimestamp(timestamp, lang = 'th') {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '-';
  const formatter = lang === 'th' ? timestampFormatters.th : timestampFormatters.en;
  return formatter.format(date);
}

export function formatHistoryDayLabel(timestamp, lang = 'th') {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '-';
  const formatter = lang === 'th' ? dayFormatters.th : dayFormatters.en;
  return formatter.format(date);
}

export function formatHistoryMonthLabel(timestamp, lang = 'th') {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '-';
  const formatter = lang === 'th' ? monthFormatters.th : monthFormatters.en;
  return formatter.format(date);
}

export function formatRelativeTime(timestamp, lang = 'th') {
  const ts = Date.parse(timestamp);
  if (!Number.isFinite(ts)) return '-';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) {
    return lang === 'th' ? 'เมื่อสักครู่' : 'Just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return lang === 'th' ? `${diffMin} นาทีที่แล้ว` : `${diffMin}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return lang === 'th' ? `${diffHr} ชม.ที่แล้ว` : `${diffHr}h ago`;
  }
  const diffDay = Math.floor(diffHr / 24);
  return lang === 'th' ? `${diffDay} วันที่แล้ว` : `${diffDay}d ago`;
}

function getSortedDescending(records) {
  let isDesc = true;
  let prevTime = Infinity;
  for (let i = 0; i < records.length; i++) {
    const t = Date.parse(records[i]?.timestamp) || 0;
    if (t > prevTime) {
      isDesc = false;
      break;
    }
    prevTime = t;
  }
  if (isDesc) return records;
  return [...records].sort((a, b) => (Date.parse(b?.timestamp) || 0) - (Date.parse(a?.timestamp) || 0));
}

export function generateInitialHistory() {
  const data = [];
  const now = new Date();
  for (let i = 0; i < 30; i++) {
    const afterDate = new Date(now);
    afterDate.setDate(afterDate.getDate() - i);
    afterDate.setHours(8 + Math.floor(Math.random() * 10), Math.floor(Math.random() * 60), 0, 0);
    data.push({
      id: `mock-after-${i}`,
      mode: 'after',
      timestamp: afterDate.toISOString(),
      ph: (7.1 + Math.random() * 0.6 - 0.3).toFixed(2),
      do: (7.5 + Math.random() * 2 - 1).toFixed(2),
      ss: (12 + Math.random() * 8).toFixed(1),
      nitrite: (0.12 + Math.random() * 0.12).toFixed(3),
      nitrate: (6 + Math.random() * 3).toFixed(1),
      phosphate: (0.9 + Math.random() * 0.6).toFixed(2),
      levelIn: (78 + Math.random() * 2 - 1).toFixed(1),
      levelOut: (72 + Math.random() * 2 - 1).toFixed(1),
    });

    const beforeDate = new Date(now);
    beforeDate.setDate(beforeDate.getDate() - i);
    beforeDate.setHours(7 + Math.floor(Math.random() * 10), Math.floor(Math.random() * 60), 0, 0);
    data.push({
      id: `mock-before-${i}`,
      mode: 'before',
      timestamp: beforeDate.toISOString(),
      ph: '-',
      do: '-',
      ss: '-',
      nitrite: '-',
      nitrate: '-',
      phosphate: '-',
      levelIn: '-',
      levelOut: '-',
      postPh: (6.6 + Math.random() * 0.8 - 0.4).toFixed(2),
      postDo: (2.8 + Math.random() * 1.8).toFixed(2),
      postSs: (85 + Math.random() * 45).toFixed(1),
      postNitrite: (0.45 + Math.random() * 0.25).toFixed(3),
      postNitrate: (12 + Math.random() * 6).toFixed(1),
      postPhosphate: (2.2 + Math.random() * 1.4).toFixed(2),
      postLevelIn: (82 + Math.random() * 3 - 1.5).toFixed(1),
      postLevelOut: (76 + Math.random() * 3 - 1.5).toFixed(1),
    });
  }
  return data.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export function getLatestParameterValue(historyData, mode, field, fallback = '-') {
  if (!Array.isArray(historyData) || historyData.length === 0) return fallback;
  const isBefore = mode === 'before';
  const targetKey = isBefore
    ? 'post' + field.charAt(0).toUpperCase() + field.slice(1)
    : field;

  const sorted = getSortedDescending(historyData);

  for (const record of sorted) {
    if (!record) continue;
    const matchesMode = record.mode
      ? record.mode === mode
      : (isBefore
        ? toHistoryNumber(record.postPh) !== null
        : toHistoryNumber(record.ph) !== null);

    if (matchesMode) {
      const val = record[targetKey];
      if (toHistoryNumber(val) !== null) {
        return val;
      }
    }
  }
  return fallback;
}

export function getLatestDashboardSnapshot(historyData, options = {}) {
  const excludeTestStations = options.excludeTestStations !== false;
  const after = {
    ph: null,
    do: null,
    ss: '-',
    nitrite: '-',
    nitrate: '-',
    phosphate: '-',
    levelIn: '-',
    levelOut: '-',
    latestTimestamp: null,
  };
  const before = {
    ph: null,
    do: null,
    ss: '-',
    nitrite: '-',
    nitrate: '-',
    phosphate: '-',
    levelIn: '-',
    levelOut: '-',
    latestTimestamp: null,
  };

  if (!Array.isArray(historyData) || historyData.length === 0) {
    return { after, before, latestTimestamp: null };
  }

  const sorted = getSortedDescending(historyData);
  const afterKeys = ['ph', 'do', 'ss', 'nitrite', 'nitrate', 'phosphate', 'levelIn', 'levelOut'];
  const beforePairs = [
    ['ph', 'postPh'],
    ['do', 'postDo'],
    ['ss', 'postSs'],
    ['nitrite', 'postNitrite'],
    ['nitrate', 'postNitrate'],
    ['phosphate', 'postPhosphate'],
    ['levelIn', 'postLevelIn'],
    ['levelOut', 'postLevelOut'],
  ];

  let remaining = afterKeys.length + beforePairs.length;
  let latestTimestamp = null;

  for (const record of sorted) {
    if (!record) continue;
    if (excludeTestStations && record.isTestStation) continue;

    if (!latestTimestamp && record.timestamp) {
      latestTimestamp = record.timestamp;
    }

    if (remaining === 0 && after.latestTimestamp && before.latestTimestamp) break;

    const isAfter = record.mode ? record.mode === 'after' : toHistoryNumber(record.ph) !== null;
    if (isAfter) {
      if (!after.latestTimestamp && record.timestamp) {
        after.latestTimestamp = record.timestamp;
      }
      for (const key of afterKeys) {
        const isUnset = key === 'ph' || key === 'do' ? after[key] === null : after[key] === '-';
        if (!isUnset) continue;
        const num = toHistoryNumber(record[key]);
        if (num !== null) {
          after[key] = key === 'ph' || key === 'do' ? num : record[key];
          remaining--;
        }
      }
    }

    const isBefore = record.mode ? record.mode === 'before' : toHistoryNumber(record.postPh) !== null;
    if (isBefore) {
      if (!before.latestTimestamp && record.timestamp) {
        before.latestTimestamp = record.timestamp;
      }
      for (const [outKey, srcKey] of beforePairs) {
        const isNumericField = outKey === 'ph' || outKey === 'do';
        const isUnset = isNumericField ? before[outKey] === null : before[outKey] === '-';
        if (!isUnset) continue;
        const num = toHistoryNumber(record[srcKey]);
        if (num !== null) {
          before[outKey] = isNumericField ? num : record[srcKey];
          remaining--;
        }
      }
    }
  }

  return { after, before, latestTimestamp };
}

export function exportHistoryCSV(historyData, lang = 'th', viewMode = 'daily', filters = {}) {
  if (!Array.isArray(historyData) || historyData.length === 0) return;
  const afterData = getProcessedHistoryViewData(historyData, 'after', viewMode, lang, filters).map((d) => ({
    dataset: 'after',
    ...d,
  }));
  const beforeData = getProcessedHistoryViewData(historyData, 'before', viewMode, lang, filters).map((d) => ({
    dataset: 'before',
    ...d,
  }));
  const viewData = [...afterData, ...beforeData];
  if (viewData.length === 0) return;
  const header = ['Dataset,Source,Timestamp,pH,DO,SS,Nitrite,Nitrate,Phosphate,Level In,Level Out'];
  const rows = viewData.map((d) => {
    const sourceLabel = viewMode === 'monthly'
      ? 'Monthly Avg'
      : d.isCombined
        ? `Sensor + Lab${d.stationName ? ` (${d.stationName})` : ''}`
        : d.isManual
          ? 'Manual'
          : `Sensor${d.stationName ? ` (${d.stationName})` : ''}`;
    return `${d.dataset},"${sourceLabel.replace(/"/g, '""')}","${String(d.label).replace(/"/g, '""')}",${d.ph},${d.do},${d.ss},${d.nitrite},${d.nitrate},${d.phosphate},${d.levelIn},${d.levelOut}`;
  });
  const csv = header.concat(rows).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `water_data_${viewMode}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

export function buildSensorManualPairMap(sensorRows = [], manualRows = []) {
  const bySensorId = new Map();
  const matchedManualIds = new Set();

  if (!Array.isArray(sensorRows) || !Array.isArray(manualRows) || sensorRows.length === 0 || manualRows.length === 0) {
    return { bySensorId, matchedManualIds };
  }

  // Pass 1: exact match by sensorRecordId === sensor.recordId
  const sensorByRecordId = new Map();
  for (const s of sensorRows) {
    if (s?.recordId !== null && s?.recordId !== undefined) {
      sensorByRecordId.set(Number(s.recordId), s);
    }
  }

  for (const m of manualRows) {
    if (!m || m.sensorRecordId === null || m.sensorRecordId === undefined) continue;
    const matchedSensor = sensorByRecordId.get(Number(m.sensorRecordId));
    if (matchedSensor && !bySensorId.has(matchedSensor.id)) {
      bySensorId.set(matchedSensor.id, m);
      matchedManualIds.add(m.id);
    }
  }

  // Pass 2: fallback match by exact timestamp + mode (+ compatible stationId) for legacy / unmigrated rows
  const sensorsByTsMode = new Map();
  for (const s of sensorRows) {
    if (!s || bySensorId.has(s.id)) continue;
    const ts = Date.parse(s.timestamp);
    if (!Number.isFinite(ts)) continue;
    const key = `${s.mode || 'after'}|${ts}`;
    if (!sensorsByTsMode.has(key)) sensorsByTsMode.set(key, []);
    sensorsByTsMode.get(key).push(s);
  }

  for (const m of manualRows) {
    if (!m || matchedManualIds.has(m.id)) continue;
    if (m.sensorRecordId !== null && m.sensorRecordId !== undefined) continue;
    const ts = Date.parse(m.timestamp);
    if (!Number.isFinite(ts)) continue;
    const key = `${m.mode || 'after'}|${ts}`;
    const candidates = sensorsByTsMode.get(key);
    if (!candidates || candidates.length === 0) continue;

    const matchedSensor = candidates.find(
      (s) =>
        !bySensorId.has(s.id) &&
        (m.stationId == null || s.stationId == null || Number(m.stationId) === Number(s.stationId))
    );
    if (matchedSensor) {
      bySensorId.set(matchedSensor.id, m);
      matchedManualIds.add(m.id);
    }
  }

  return { bySensorId, matchedManualIds };
}

function pickMergedValue(manualVal, sensorVal) {
  return toHistoryNumber(manualVal) !== null ? manualVal : sensorVal;
}

export function mergeSensorAndManualRecords(records = [], datasetMode = 'after') {
  const sensorRows = [];
  const manualRows = [];

  for (const r of records) {
    if (!r) continue;
    if (r.isManual) {
      manualRows.push(r);
    } else {
      sensorRows.push(r);
    }
  }

  const { bySensorId, matchedManualIds } = buildSensorManualPairMap(sensorRows, manualRows);
  const allKeys = [
    'ph', 'do', 'ss', 'nitrite', 'nitrate', 'phosphate', 'levelIn', 'levelOut',
    'postPh', 'postDo', 'postSs', 'postNitrite', 'postNitrate', 'postPhosphate', 'postLevelIn', 'postLevelOut',
  ];

  const merged = [];

  for (const s of sensorRows) {
    const pairedManual = bySensorId.get(s.id);
    if (pairedManual) {
      const combined = {
        ...s,
        id: s.id,
        dbId: pairedManual.dbId ?? null,
        recordId: s.recordId ?? null,
        stationId: s.stationId ?? pairedManual.stationId ?? null,
        stationName: s.stationName || null,
        recordedBy: pairedManual.recordedBy || null,
        note: pairedManual.note || null,
        timestamp: s.timestamp,
        mode: datasetMode,
        isManual: false,
        isCombined: true,
        hasSensor: true,
        hasManual: true,
        sensorPh: datasetMode === 'before' ? s.postPh : s.ph,
        sensorDo: datasetMode === 'before' ? s.postDo : s.do,
        manualRecord: pairedManual,
        sensorRecord: s,
      };
      for (const k of allKeys) {
        combined[k] = pickMergedValue(pairedManual[k], s[k]);
      }
      merged.push(combined);
    } else {
      merged.push({
        ...s,
        isManual: false,
        isCombined: false,
        hasSensor: true,
        hasManual: false,
        sensorPh: datasetMode === 'before' ? s.postPh : s.ph,
        sensorDo: datasetMode === 'before' ? s.postDo : s.do,
        manualRecord: null,
        sensorRecord: s,
      });
    }
  }

  for (const m of manualRows) {
    if (matchedManualIds.has(m.id)) continue;
    merged.push({
      ...m,
      isManual: true,
      isCombined: false,
      hasSensor: false,
      hasManual: true,
      sensorPh: '-',
      sensorDo: '-',
      manualRecord: m,
      sensorRecord: null,
    });
  }

  return getSortedDescending(merged);
}

export function getProcessedHistoryViewData(
  historyData,
  datasetMode = 'after',
  viewMode = 'daily',
  lang = 'th',
  filters = {}
) {
  if (!Array.isArray(historyData)) return [];
  const isBefore = datasetMode === 'before';
  const afterFields = ['ph', 'do', 'ss', 'nitrite', 'nitrate', 'phosphate', 'levelIn', 'levelOut'];
  const beforeFields = ['postPh', 'postDo', 'postSs', 'postNitrite', 'postNitrate', 'postPhosphate', 'postLevelIn', 'postLevelOut'];
  const sourceFields = isBefore ? beforeFields : afterFields;

  const includeTestStations = Boolean(filters.includeTestStations);
  const sourceFilter = filters.source || 'all'; // 'all' | 'sensor' | 'manual'
  const startMs = filters.startDate ? new Date(`${filters.startDate}T00:00:00`).getTime() : null;
  const endMs = filters.endDate ? new Date(`${filters.endDate}T23:59:59.999`).getTime() : null;

  // Step 1: Filter by test station, date range, and datasetMode BEFORE merging so paired rows stay together
  const modeFiltered = historyData.filter((record) => {
    if (!record) return false;
    if (!includeTestStations && record.isTestStation) return false;

    if (startMs !== null || endMs !== null) {
      const ts = Date.parse(record.timestamp);
      if (!Number.isFinite(ts)) return false;
      if (startMs !== null && ts < startMs) return false;
      if (endMs !== null && ts > endMs) return false;
    }

    if (record.mode === datasetMode) return true;
    if (record.mode) return false;
    return sourceFields.some((field) => toHistoryNumber(record[field]) !== null);
  });

  // Step 2: Merge paired sensor + manual records into unified timestamp rows
  const merged = mergeSensorAndManualRecords(modeFiltered, datasetMode);

  // Step 3: Apply source filter on merged rows
  const sorted = merged.filter((row) => {
    if (sourceFilter === 'manual') return row.hasManual;
    if (sourceFilter === 'sensor') return row.hasSensor;
    return true;
  });

  const mapField = (row, afterKey, beforeKey) => (isBefore ? row[beforeKey] : row[afterKey]);

  if (viewMode === 'daily') {
    return sorted.map((row) => {
      const ph = mapField(row, 'ph', 'postPh');
      const doVal = mapField(row, 'do', 'postDo');
      const ss = mapField(row, 'ss', 'postSs');
      return {
        id: row.id ?? `${row.timestamp}-${datasetMode}`,
        dbId: row.dbId ?? null,
        recordId: row.recordId ?? null,
        stationId: row.stationId ?? null,
        isManual: Boolean(row.isManual),
        isCombined: Boolean(row.isCombined),
        hasSensor: Boolean(row.hasSensor),
        hasManual: Boolean(row.hasManual),
        isTestStation: Boolean(row.isTestStation),
        stationName: row.stationName || null,
        recordedBy: row.recordedBy || null,
        sensorPh: formatNumericValue(row.sensorPh, 2),
        sensorDo: formatNumericValue(row.sensorDo, 2),
        timestamp: row.timestamp,
        mode: datasetMode,
        manualRecord: row.manualRecord || null,
        sensorRecord: row.sensorRecord || null,
        rawRecord: row.manualRecord || row,
        label: formatHistoryTimestamp(row.timestamp, lang),
        chartLabel: formatHistoryDayLabel(row.timestamp, lang),
        ph: formatNumericValue(ph, 2),
        do: formatNumericValue(doVal, 2),
        ss: formatNumericValue(ss, 1),
        nitrite: formatNumericValue(mapField(row, 'nitrite', 'postNitrite'), 3),
        nitrate: formatNumericValue(mapField(row, 'nitrate', 'postNitrate'), 1),
        phosphate: formatNumericValue(mapField(row, 'phosphate', 'postPhosphate'), 2),
        levelIn: formatNumericValue(mapField(row, 'levelIn', 'postLevelIn'), 1),
        levelOut: formatNumericValue(mapField(row, 'levelOut', 'postLevelOut'), 1),
        chartPh: toHistoryNumber(ph),
        chartDo: toHistoryNumber(doVal),
      };
    });
  }

  // Monthly mode
  const monthBuckets = new Map();
  const fields = isBefore
    ? [
      { out: 'ph', src: 'postPh' },
      { out: 'do', src: 'postDo' },
      { out: 'ss', src: 'postSs' },
      { out: 'nitrite', src: 'postNitrite' },
      { out: 'nitrate', src: 'postNitrate' },
      { out: 'phosphate', src: 'postPhosphate' },
      { out: 'levelIn', src: 'postLevelIn' },
      { out: 'levelOut', src: 'postLevelOut' },
    ]
    : [
      { out: 'ph', src: 'ph' },
      { out: 'do', src: 'do' },
      { out: 'ss', src: 'ss' },
      { out: 'nitrite', src: 'nitrite' },
      { out: 'nitrate', src: 'nitrate' },
      { out: 'phosphate', src: 'phosphate' },
      { out: 'levelIn', src: 'levelIn' },
      { out: 'levelOut', src: 'levelOut' },
    ];

  for (const row of sorted) {
    const date = new Date(row.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    if (!monthBuckets.has(key)) {
      const valueMap = {};
      for (const field of fields) valueMap[field.out] = [];
      monthBuckets.set(key, {
        timestamp: new Date(date.getFullYear(), date.getMonth(), 1).toISOString(),
        values: valueMap,
      });
    }
    const bucket = monthBuckets.get(key);
    for (const field of fields) {
      const numeric = toHistoryNumber(row[field.src]);
      if (numeric !== null) bucket.values[field.out].push(numeric);
    }
  }

  const average = (values) =>
    values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  const formatAverage = (value, digits) => (value === null ? '-' : value.toFixed(digits));

  return [...monthBuckets.values()]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .map((bucket) => {
      const avgPh = average(bucket.values.ph || []);
      const avgDo = average(bucket.values.do || []);
      const avgSs = average(bucket.values.ss || []);
      const avgNitrite = average(bucket.values.nitrite || []);
      const avgNitrate = average(bucket.values.nitrate || []);
      const avgPhosphate = average(bucket.values.phosphate || []);
      const avgLevelIn = average(bucket.values.levelIn || []);
      const avgLevelOut = average(bucket.values.levelOut || []);

      return {
        id: `${bucket.timestamp}-${datasetMode}`,
        label: formatHistoryMonthLabel(bucket.timestamp, lang),
        chartLabel: formatHistoryMonthLabel(bucket.timestamp, lang),
        chartPh: avgPh,
        chartDo: avgDo,
        ph: formatAverage(avgPh, 2),
        do: formatAverage(avgDo, 2),
        ss: formatAverage(avgSs, 1),
        nitrite: formatAverage(avgNitrite, 3),
        nitrate: formatAverage(avgNitrate, 1),
        phosphate: formatAverage(avgPhosphate, 2),
        levelIn: formatAverage(avgLevelIn, 1),
        levelOut: formatAverage(avgLevelOut, 1),
      };
    });
}
