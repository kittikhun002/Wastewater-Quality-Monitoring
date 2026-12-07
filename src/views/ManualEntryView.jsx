import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Clock, Cpu, Calendar, History, ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildSensorManualPairMap,
  formatHistoryTimestamp,
  formatRelativeTime,
  toHistoryNumber,
} from '../utils/calculations';
import config from '../config';

const FIELD_DEFINITIONS = {
  ph: { step: '0.01', min: 0, max: 14, placeholder: '7.00', labelKey: 'manual.ph', digits: 2, postKey: 'postPh' },
  do: { step: '0.01', min: 0, max: 20, placeholder: '8.00', labelKey: 'manual.do', digits: 2, postKey: 'postDo' },
  ss: { step: '0.01', min: 0, max: 1000, placeholder: '20.0', labelKey: 'manual.ss', digits: 1, postKey: 'postSs' },
  nitrite: { step: '0.001', min: 0, max: 100, placeholder: '0.500', labelKey: 'manual.nitrite', digits: 3, postKey: 'postNitrite' },
  nitrate: { step: '0.01', min: 0, max: 500, placeholder: '10.0', labelKey: 'manual.nitrate', digits: 1, postKey: 'postNitrate' },
  phosphate: { step: '0.01', min: 0, max: 100, placeholder: '2.00', labelKey: 'manual.phosphate', digits: 2, postKey: 'postPhosphate' },
  levelIn: { step: '0.1', min: 0, max: 500, placeholder: '100.0', labelKey: 'manual.levelIn', digits: 1, postKey: 'postLevelIn' },
  levelOut: { step: '0.1', min: 0, max: 500, placeholder: '95.0', labelKey: 'manual.levelOut', digits: 1, postKey: 'postLevelOut' },
};

const FIELD_KEYS = Object.keys(FIELD_DEFINITIONS);

function toLocalDateTimeInput(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isSameLocalDate(timestamp, dateStr) {
  if (!dateStr) return true;
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return false;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` === dateStr;
}

function buildInitialFields({ timingMode, mode, selectedSensor, existingManual }) {
  const isBefore = mode === 'before';
  const next = {};

  if (timingMode === 'sensor' && selectedSensor) {
    const sensorPh = isBefore ? selectedSensor.postPh : selectedSensor.ph;
    const sensorDo = isBefore ? selectedSensor.postDo : selectedSensor.do;
    const hasSensorPh = toHistoryNumber(sensorPh) !== null;
    const hasSensorDo = toHistoryNumber(sensorDo) !== null;

    const hasAnyExisting = existingManual
      ? FIELD_KEYS.some((k) => {
          const def = FIELD_DEFINITIONS[k];
          const raw = isBefore ? existingManual[def.postKey] : existingManual[k];
          return raw !== undefined && raw !== null && raw !== '-';
        })
      : false;

    for (const key of FIELD_KEYS) {
      const def = FIELD_DEFINITIONS[key];
      const existingRaw = existingManual
        ? (isBefore ? existingManual[def.postKey] : existingManual[key])
        : null;
      const hasExisting = existingRaw !== undefined && existingRaw !== null && existingRaw !== '-';

      let defaultSave = true;
      if (existingManual) {
        defaultSave = hasExisting || (!hasAnyExisting && key !== 'ph' && key !== 'do');
      } else {
        if (key === 'ph' && hasSensorPh) defaultSave = false;
        if (key === 'do' && hasSensorDo) defaultSave = false;
      }

      next[key] = {
        ...def,
        val: hasExisting ? String(existingRaw) : '',
        save: defaultSave,
      };
    }
    return next;
  }

  for (const key of FIELD_KEYS) {
    next[key] = { ...FIELD_DEFINITIONS[key], val: '', save: true };
  }
  return next;
}

export default function ManualEntryView() {
  const {
    t,
    language,
    historyData,
    sensorHistory,
    manualHistory,
    queryHistoryDateRange,
    addHistoryRecord,
    updateHistoryRecord,
    setCurrentView,
  } = useApp();

  const [mode, setMode] = useState('after'); // 'before' | 'after'
  const [timingMode, setTimingMode] = useState('sensor'); // 'sensor' | 'custom'
  const [filterDate, setFilterDate] = useState('');
  const [datedData, setDatedData] = useState(null); // { sensorData, manualData } | null
  const [isLoadingDate, setIsLoadingDate] = useState(false);
  const [selectedSensorId, setSelectedSensorId] = useState(null);
  const [customDateTime, setCustomDateTime] = useState(() => toLocalDateTimeInput());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const isDirtyRef = useRef(false);
  const isBefore = mode === 'before';

  // Available non-test sensor readings for the active mode (filtered by date if selected)
  const sensorOptions = useMemo(() => {
    const rawPool = datedData
      ? datedData.sensorData
      : config.isMockEnabled
        ? historyData.filter((r) => r && !r.isManual)
        : sensorHistory;

    return rawPool
      .filter((r) => r && !r.isTestStation && r.mode === mode && isSameLocalDate(r.timestamp, filterDate))
      .sort((a, b) => (Date.parse(b?.timestamp) || 0) - (Date.parse(a?.timestamp) || 0));
  }, [datedData, historyData, sensorHistory, mode, filterDate]);

  // Manual records pool matching the active dataset (live or date-filtered)
  const manualPool = useMemo(() => {
    const rawPool = datedData
      ? datedData.manualData
      : config.isMockEnabled
        ? historyData.filter((r) => r && r.isManual)
        : manualHistory;

    return rawPool.filter((r) => r && r.isManual && r.mode === mode);
  }, [datedData, historyData, manualHistory, mode]);

  // Map every sensor option to its paired manual lab record (if already recorded)
  const pairedManualBySensorId = useMemo(() => {
    const { bySensorId } = buildSensorManualPairMap(sensorOptions, manualPool);
    return bySensorId;
  }, [sensorOptions, manualPool]);

  // Selected sensor slot (defaults to latest available reading in sensorOptions)
  const selectedSensor = useMemo(() => {
    if (sensorOptions.length === 0) return null;
    if (selectedSensorId) {
      const matched = sensorOptions.find((s) => s.id === selectedSensorId);
      if (matched) return matched;
    }
    return sensorOptions[0];
  }, [sensorOptions, selectedSensorId]);

  const existingPairedManual = selectedSensor
    ? pairedManualBySensorId.get(selectedSensor.id) || null
    : null;

  const isLatestSelected = Boolean(
    selectedSensor && !filterDate && sensorOptions[0]?.id === selectedSensor.id
  );

  // Stay in 'sensor' tab when user chose a date (even if that date has 0 readings) so they can adjust the date
  const hasAnySensorEver = useMemo(() => {
    if (filterDate) return true;
    return sensorOptions.length > 0;
  }, [filterDate, sensorOptions.length]);

  const effectiveTimingMode = timingMode === 'sensor' && hasAnySensorEver ? 'sensor' : 'custom';

  const [fields, setFields] = useState(() =>
    buildInitialFields({
      timingMode: effectiveTimingMode,
      mode,
      selectedSensor,
      existingManual: existingPairedManual,
    })
  );

  // Sync form defaults when mode / timingMode / selected timestamp / paired manual changes without wiping unsaved edits
  const syncSignature = `${effectiveTimingMode}|${mode}|${selectedSensor?.id || 'none'}|${existingPairedManual?.id || 'new'}`;
  const lastSyncedRef = useRef(syncSignature);

  useEffect(() => {
    if (syncSignature === lastSyncedRef.current) return;
    if (isDirtyRef.current) return;
    lastSyncedRef.current = syncSignature;
    setFields(
      buildInitialFields({
        timingMode: effectiveTimingMode,
        mode,
        selectedSensor,
        existingManual: existingPairedManual,
      })
    );
  }, [syncSignature, effectiveTimingMode, mode, selectedSensor, existingPairedManual]);

  const sensorPhVal = selectedSensor ? (isBefore ? selectedSensor.postPh : selectedSensor.ph) : '-';
  const sensorDoVal = selectedSensor ? (isBefore ? selectedSensor.postDo : selectedSensor.do) : '-';
  const hasSensorPh = toHistoryNumber(sensorPhVal) !== null;
  const hasSensorDo = toHistoryNumber(sensorDoVal) !== null;

  const handleModeChange = (e) => {
    const nextMode = e.target.value;
    isDirtyRef.current = false;
    setSavedNotice('');
    setSelectedSensorId(null);
    setMode(nextMode);
  };

  const handleTimingModeChange = (nextTimingMode) => {
    isDirtyRef.current = false;
    setSavedNotice('');
    if (nextTimingMode === 'custom') {
      setCustomDateTime(toLocalDateTimeInput());
    }
    setTimingMode(nextTimingMode);
  };

  const handleFilterDateChange = async (nextDate) => {
    isDirtyRef.current = false;
    setSavedNotice('');
    setFilterDate(nextDate);
    setSelectedSensorId(null);

    if (!nextDate) {
      setDatedData(null);
      return;
    }

    if (!config.isMockEnabled) {
      setIsLoadingDate(true);
      try {
        const res = await queryHistoryDateRange({
          startDate: nextDate,
          endDate: nextDate,
        });
        if (res && !res.error) {
          setDatedData({
            sensorData: res.sensorData || [],
            manualData: res.manualData || [],
          });
        }
      } finally {
        setIsLoadingDate(false);
      }
    }
  };

  const handleSelectSensorTimestamp = (e) => {
    isDirtyRef.current = false;
    setSavedNotice('');
    setSelectedSensorId(e.target.value || null);
  };

  const handleResetToLatest = () => {
    isDirtyRef.current = false;
    setSavedNotice('');
    setFilterDate('');
    setDatedData(null);
    setSelectedSensorId(null);
  };

  const updateVal = (key, val) => {
    isDirtyRef.current = true;
    setSavedNotice('');
    setFields((prev) => ({
      ...prev,
      [key]: { ...prev[key], val },
    }));
  };

  const updateSave = (key, save) => {
    isDirtyRef.current = true;
    setSavedNotice('');
    setFields((prev) => ({
      ...prev,
      [key]: { ...prev[key], save },
    }));
  };

  const handleReset = () => {
    isDirtyRef.current = false;
    setSavedNotice('');
    setFields(
      buildInitialFields({
        timingMode: effectiveTimingMode,
        mode,
        selectedSensor,
        existingManual: existingPairedManual,
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (effectiveTimingMode === 'sensor' && !selectedSensor) {
      alert(t('manual.noSensorOnDate'));
      return;
    }

    const activeKeys = FIELD_KEYS.filter((key) => fields[key].save);
    if (activeKeys.length === 0) {
      alert(t('alert.selectOne'));
      return;
    }

    let resolvedTimestamp = new Date().toISOString();
    let linkedStationId = null;
    let linkedSensorRecordId = null;

    if (effectiveTimingMode === 'sensor' && selectedSensor) {
      resolvedTimestamp = selectedSensor.timestamp;
      linkedStationId = selectedSensor.stationId ?? null;
      linkedSensorRecordId = selectedSensor.recordId ?? null;
    } else {
      const parsedCustom = customDateTime ? new Date(customDateTime) : new Date();
      if (Number.isNaN(parsedCustom.getTime())) {
        alert(t('manual.invalidTimestamp'));
        return;
      }
      resolvedTimestamp = parsedCustom.toISOString();
    }

    const newRecord = {
      mode,
      timestamp: resolvedTimestamp,
      stationId: linkedStationId,
      sensorRecordId: linkedSensorRecordId,
      ph: '-',
      do: '-',
      ss: '-',
      nitrite: '-',
      nitrate: '-',
      phosphate: '-',
      levelIn: '-',
      levelOut: '-',
      postPh: '-',
      postDo: '-',
      postSs: '-',
      postNitrite: '-',
      postNitrate: '-',
      postPhosphate: '-',
      postLevelIn: '-',
      postLevelOut: '-',
    };

    for (const key of activeKeys) {
      const field = fields[key];
      const rawVal = String(field.val ?? '').trim();
      if (!rawVal) {
        alert(`${t('alert.pleaseEnter')} ${t(field.labelKey)}.`);
        return;
      }
      const num = Number(rawVal);
      if (!Number.isFinite(num)) {
        alert(`${t('alert.invalidValue')} ${t(field.labelKey)}.`);
        return;
      }
      if (field.min !== undefined && num < field.min) {
        alert(`${t('alert.invalidValue')} ${t(field.labelKey)} (Min: ${field.min}).`);
        return;
      }
      if (field.max !== undefined && num > field.max) {
        alert(`${t('alert.invalidValue')} ${t(field.labelKey)} (Max: ${field.max}).`);
        return;
      }

      const formatted = num.toFixed(field.digits);
      if (isBefore) {
        newRecord[field.postKey] = formatted;
      } else {
        newRecord[key] = formatted;
      }
    }

    setIsSubmitting(true);
    try {
      const isUpdatingExisting = Boolean(effectiveTimingMode === 'sensor' && existingPairedManual);
      const result = isUpdatingExisting
        ? await updateHistoryRecord(existingPairedManual, newRecord)
        : await addHistoryRecord(newRecord);

      if (!result?.ok) {
        alert(t('alert.saveFailed'));
        return;
      }

      // Keep local datedData synced if user is recording on a past filtered date
      if (datedData && result.data) {
        setDatedData((prev) => {
          if (!prev) return prev;
          const nextManuals = isUpdatingExisting
            ? prev.manualData.map((m) => (m.id === result.data.id ? result.data : m))
            : [result.data, ...prev.manualData.filter((m) => m.id !== result.data.id)];
          return { ...prev, manualData: nextManuals };
        });
      }

      isDirtyRef.current = false;
      const msgKey = isUpdatingExisting ? 'manual.updatedSuccess' : 'alert.savedCount';
      setSavedNotice(t(msgKey).replace('{count}', activeKeys.length));
      if (!isUpdatingExisting && effectiveTimingMode === 'custom') {
        setFields(
          buildInitialFields({
            timingMode: 'custom',
            mode,
            selectedSensor,
            existingManual: null,
          })
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isUpdatingSelected = Boolean(effectiveTimingMode === 'sensor' && existingPairedManual);

  return (
    <div id="manual-view" className="page-section active">
      <div className="page-header">
        <div>
          <h1>{t('manual.title')}</h1>
          <p style={{ color: 'var(--text-muted)' }}>{t('manual.subtitle')}</p>
        </div>
      </div>

      {savedNotice && (
        <div className="manual-success-banner">
          <div className="manual-success-text">
            <CheckCircle2 size={18} />
            <span>{savedNotice}</span>
          </div>
          <div className="manual-success-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setCurrentView('history')}
            >
              <History size={15} /> {t('manual.viewInHistory')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setCurrentView('dashboard')}
            >
              {t('nav.dashboard')} <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      <div className="glass-card form-card">
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group full-row">
              <label htmlFor="manual-treatment-mode">{t('manual.mode')}</label>
              <select
                id="manual-treatment-mode"
                value={mode}
                onChange={handleModeChange}
                className="glass-input"
              >
                <option value="before">{t('manual.modeBefore')}</option>
                <option value="after">{t('manual.modeAfter')}</option>
              </select>
            </div>

            {/* Timing Mode Selector & Sensor History Picker */}
            <div className="form-group full-row">
              <label>{t('manual.timestampModeLabel')}</label>
              <div className="timing-mode-tabs">
                <button
                  type="button"
                  className={`timing-tab ${effectiveTimingMode === 'sensor' ? 'active' : ''}`}
                  onClick={() => handleTimingModeChange('sensor')}
                  disabled={!hasAnySensorEver}
                >
                  <Cpu size={15} />
                  <span>{t('manual.selectSensorHistory')}</span>
                </button>
                <button
                  type="button"
                  className={`timing-tab ${effectiveTimingMode === 'custom' ? 'active' : ''}`}
                  onClick={() => handleTimingModeChange('custom')}
                >
                  <Calendar size={15} />
                  <span>{t('manual.customTimestamp')}</span>
                </button>
              </div>

              {effectiveTimingMode === 'sensor' ? (
                <div className="sensor-history-picker">
                  <div className="sensor-picker-controls">
                    <div className="sensor-picker-date">
                      <label htmlFor="manual-history-date">{t('manual.filterByDate')}</label>
                      <div className="sensor-date-input-row">
                        <input
                          id="manual-history-date"
                          type="date"
                          value={filterDate}
                          onChange={(e) => handleFilterDateChange(e.target.value)}
                          className="glass-input"
                        />
                        {(filterDate || !isLatestSelected) && (
                          <button
                            type="button"
                            className="btn btn-ghost sensor-reset-btn"
                            onClick={handleResetToLatest}
                            title={t('manual.backToLatest')}
                          >
                            <RotateCcw size={14} />
                            <span>{t('manual.latestShort')}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="sensor-picker-slot">
                      <label htmlFor="manual-sensor-slot">
                        {t('manual.chooseSensorTime')} ({sensorOptions.length})
                      </label>
                      <select
                        id="manual-sensor-slot"
                        value={selectedSensor?.id || ''}
                        onChange={handleSelectSensorTimestamp}
                        disabled={isLoadingDate || sensorOptions.length === 0}
                        className="glass-input"
                      >
                        {isLoadingDate ? (
                          <option value="">{t('login.processing')}</option>
                        ) : sensorOptions.length === 0 ? (
                          <option value="">{t('manual.noSensorOnDate')}</option>
                        ) : (
                          sensorOptions.map((s, idx) => {
                            const sPh = isBefore ? s.postPh : s.ph;
                            const sDo = isBefore ? s.postDo : s.do;
                            const hasLab = pairedManualBySensorId.has(s.id);
                            const timeLabel = formatHistoryTimestamp(s.timestamp, language);
                            const latestTag = !filterDate && idx === 0 ? ` (${t('manual.latestShort')})` : '';
                            const statusTag = hasLab
                              ? ` · ✓ ${t('manual.slotFilled')}`
                              : ` · ${t('manual.slotEmpty')}`;
                            return (
                              <option key={s.id} value={s.id}>
                                {`${timeLabel}${latestTag} — pH ${sPh}, DO ${sDo}${statusTag}`}
                              </option>
                            );
                          })
                        )}
                      </select>
                    </div>
                  </div>

                  {selectedSensor ? (
                    <div className="sensor-link-banner" style={{ marginTop: 10, marginBottom: 0 }}>
                      <div className="sensor-link-row">
                        <span className={`section-tag ${mode}`}>
                          {mode === 'after' ? t('section.set1') : t('section.set2')}
                        </span>
                        <span className="sensor-link-time">
                          <Clock size={14} />
                          <strong>{formatHistoryTimestamp(selectedSensor.timestamp, language)}</strong>
                          <span className="sensor-link-rel">
                            ({formatRelativeTime(selectedSensor.timestamp, language)})
                          </span>
                        </span>
                        {selectedSensor.stationName && (
                          <span className="sensor-link-station">
                            <Cpu size={13} />
                            {selectedSensor.stationName}
                          </span>
                        )}
                      </div>
                      <div className="sensor-link-values">
                        <span>{t('manual.sensorRefValues')}:</span>
                        <strong>pH {hasSensorPh ? Number(sensorPhVal).toFixed(2) : '-'}</strong>
                        <span>·</span>
                        <strong>DO {hasSensorDo ? `${Number(sensorDoVal).toFixed(2)} mg/L` : '-'}</strong>
                        {isUpdatingSelected && (
                          <span className="sensor-link-pill updating">{t('manual.alreadyRecordedBadge')}</span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="custom-time-note" style={{ marginTop: 8 }}>
                      {t('manual.noSensorOnDate')}
                    </p>
                  )}
                </div>
              ) : (
                <div className="custom-time-box">
                  {!hasAnySensorEver && timingMode === 'sensor' && (
                    <p className="custom-time-note">{t('manual.noSensorAvailable')}</p>
                  )}
                  <input
                    id="manual-custom-datetime"
                    type="datetime-local"
                    value={customDateTime}
                    onChange={(e) => {
                      isDirtyRef.current = true;
                      setCustomDateTime(e.target.value);
                    }}
                    required
                    className="glass-input"
                  />
                </div>
              )}
            </div>

            {FIELD_KEYS.map((key) => {
              const field = fields[key];
              const isSensorParam = effectiveTimingMode === 'sensor' && selectedSensor && (key === 'ph' || key === 'do');
              const sensorRefVal = key === 'ph' ? sensorPhVal : sensorDoVal;
              const hasSensorRef = key === 'ph' ? hasSensorPh : hasSensorDo;
              const placeholderText = isSensorParam && hasSensorRef
                ? `${t('history.sourceSensor')}: ${Number(sensorRefVal).toFixed(2)}`
                : field.placeholder;

              return (
                <div className="form-group" key={key}>
                  <div className="form-label-row">
                    <label htmlFor={`manual-${key}`}>{t(field.labelKey)}</label>
                    <label className="save-toggle">
                      <input
                        type="checkbox"
                        checked={field.save}
                        onChange={(e) => updateSave(key, e.target.checked)}
                      />
                      <span>{t('manual.save')}</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    id={`manual-${key}`}
                    step={field.step}
                    min={field.min}
                    max={field.max}
                    placeholder={placeholderText}
                    value={field.val}
                    onChange={(e) => updateVal(key, e.target.value)}
                    disabled={!field.save}
                    style={!field.save ? { opacity: 0.5 } : undefined}
                    className="glass-input"
                  />
                </div>
              );
            })}
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={handleReset}>
              {t('manual.reset')}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting || (effectiveTimingMode === 'sensor' && !selectedSensor)}
            >
              {isUpdatingSelected ? t('manual.updateSelectedRecord') : t('manual.saveRecord')}
            </button>
          </div>
        </form>
      </div>

      {/* Shortcut to History for table-view recording/editing */}
      <div className="glass-card manual-history-shortcut">
        <div className="manual-shortcut-text">
          <History size={18} />
          <span>{t('manual.historyShortcutHint')}</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setCurrentView('history')}
        >
          <span>{t('manual.goToHistory')}</span>
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
