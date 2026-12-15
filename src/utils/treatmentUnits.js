import { getLatestDashboardSnapshot } from './calculations.js';

export function buildVirtualDefaultUnit(devices = [], defaultName = 'สถานีบำบัดหลัก') {
  const realDevices = (devices || []).filter((d) => d && !d.isTest);
  const firstPre = realDevices.find((d) => d.mode === 'before') || null;
  const firstPost = realDevices.find((d) => d.mode === 'after') || null;

  return {
    id: 'default',
    unitId: null,
    hospitalId: firstPost?.hospitalId ?? firstPre?.hospitalId ?? 1,
    name: defaultName,
    locationNote: '',
    preStationId: firstPre?.stationId ?? null,
    postStationId: firstPost?.stationId ?? null,
    isActive: true,
    isVirtual: true,
  };
}

export function filterDevicesForUnit(devices = [], activeUnit = null, allUnits = []) {
  if (!activeUnit || !Array.isArray(allUnits) || allUnits.length <= 1) {
    return devices || [];
  }
  const stationIds = new Set(
    [activeUnit.preStationId, activeUnit.postStationId]
      .filter((v) => v !== null && v !== undefined)
      .map((v) => Number(v))
  );
  return (devices || []).filter((d) => d && stationIds.has(Number(d.stationId)));
}

export function filterRecordsForUnit({
  sensorHistory = [],
  manualHistory = [],
  activeUnit = null,
  allUnits = [],
  includeTestStations = false,
}) {
  if (!activeUnit || !Array.isArray(allUnits) || allUnits.length <= 1) {
    const combined = mergeHistoryRecords(sensorHistory, manualHistory);
    return {
      sensorHistory,
      manualHistory,
      historyData: combined,
    };
  }

  const isPrimaryUnit = String(allUnits[0]?.id) === String(activeUnit.id);
  const stationIds = new Set(
    [activeUnit.preStationId, activeUnit.postStationId]
      .filter((v) => v !== null && v !== undefined)
      .map((v) => Number(v))
  );

  const filteredSensor = (sensorHistory || []).filter((r) => {
    if (!r) return false;
    if (r.isTestStation) return includeTestStations;
    return r.stationId !== null && r.stationId !== undefined && stationIds.has(Number(r.stationId));
  });

  const filteredManual = (manualHistory || []).filter((r) => {
    if (!r) return false;
    if (r.unitId !== null && r.unitId !== undefined) {
      return String(r.unitId) === String(activeUnit.id);
    }
    if (r.stationId !== null && r.stationId !== undefined) {
      return stationIds.has(Number(r.stationId));
    }
    return isPrimaryUnit;
  });

  return {
    sensorHistory: filteredSensor,
    manualHistory: filteredManual,
    historyData: mergeHistoryRecords(filteredSensor, filteredManual),
  };
}

export function mergeHistoryRecords(sensorHistory = [], manualHistory = []) {
  if (!manualHistory.length) return sensorHistory;
  if (!sensorHistory.length) return manualHistory;
  return [...sensorHistory, ...manualHistory].sort((a, b) => {
    const diff = (Date.parse(b?.timestamp) || 0) - (Date.parse(a?.timestamp) || 0);
    if (diff !== 0) return diff;
    return (b?.isManual ? 1 : 0) - (a?.isManual ? 1 : 0);
  });
}

export function computeTreatmentUnitSummaries({
  units = [],
  devices = [],
  sensorHistory = [],
  manualHistory = [],
  displayThresholds = null,
}) {
  const afterPhMin = displayThresholds?.afterPhMin ?? 6.0;
  const afterPhMax = displayThresholds?.afterPhMax ?? 8.5;
  const afterDoMin = displayThresholds?.afterDoMin ?? 5.0;
  const afterDoMax = displayThresholds?.afterDoMax ?? null;

  const deviceByStationId = new Map();
  for (const d of devices || []) {
    if (d?.stationId !== null && d?.stationId !== undefined) {
      deviceByStationId.set(Number(d.stationId), d);
    }
  }

  return (units || []).map((unit) => {
    const preDevice =
      unit.preStationId !== null && unit.preStationId !== undefined
        ? deviceByStationId.get(Number(unit.preStationId)) || null
        : null;
    const postDevice =
      unit.postStationId !== null && unit.postStationId !== undefined
        ? deviceByStationId.get(Number(unit.postStationId)) || null
        : null;

    const scoped = filterRecordsForUnit({
      sensorHistory,
      manualHistory,
      activeUnit: unit,
      allUnits: units,
      includeTestStations: false,
    });
    const snap = getLatestDashboardSnapshot(scoped.historyData, { excludeTestStations: true });
    const postPh = snap.after.ph;
    const postDo = snap.after.do;

    const pairedDevices = [preDevice, postDevice].filter(Boolean);
    const onlineCount = pairedDevices.filter((d) => d.status === 'active').length;

    const isAbnormal =
      (postPh !== null && (postPh < afterPhMin || postPh > afterPhMax)) ||
      (postDo !== null && (postDo < afterDoMin || (afterDoMax !== null && postDo > afterDoMax)));

    let status = 'nodata';
    if (postDevice && postDevice.status !== 'active' && postPh === null && postDo === null) {
      status = 'offline';
    } else if (isAbnormal) {
      status = 'alert';
    } else if (postDevice && postDevice.status !== 'active') {
      status = 'offline';
    } else if (postPh !== null || postDo !== null || onlineCount > 0) {
      status = 'normal';
    }

    return {
      unitId: unit.id,
      status,
      postPh,
      postDo,
      preDevice,
      postDevice,
      pairedCount: pairedDevices.length,
      onlineCount,
      latestTimestamp: snap.latestTimestamp,
    };
  });
}
