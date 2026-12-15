import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Clock,
  Cpu,
  History,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildSensorManualPairMap,
  getProcessedHistoryViewData,
  formatHistoryTimestamp,
  formatRelativeTime,
  toHistoryNumber,
} from '../utils/calculations';
import HistoryDataTables from '../components/HistoryDataTables';
import ManualEditModal from '../components/ManualEditModal';
import TreatmentUnitBar from '../components/TreatmentUnitBar';
import { filterRecordsForUnit } from '../utils/treatmentUnits';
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

function buildInitialFields({ mode, latestSensor, existingManual }) {
  const isBefore = mode === 'before';
  const next = {};

  if (latestSensor) {
    const sensorPh = isBefore ? latestSensor.postPh : latestSensor.ph;
    const sensorDo = isBefore ? latestSensor.postDo : latestSensor.do;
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
    theme,
    unitHistoryData: historyData,
    unitSensorHistory: sensorHistory,
    unitManualHistory: manualHistory,
    treatmentUnits,
    activeUnit,
    queryHistoryDateRange,
    addHistoryRecord,
    updateHistoryRecord,
    deleteHistoryRecord,
    setCurrentView,
  } = useApp();

  // Top form states (always auto-matches latest sensor reading of active mode)
  const [mode, setMode] = useState('after'); // 'before' | 'after'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const isDirtyRef = useRef(false);
  const isBefore = mode === 'before';

  // Bottom editable split tables states
  const [tableStartDate, setTableStartDate] = useState('');
  const [tableEndDate, setTableEndDate] = useState('');
  const [appliedStartDate, setAppliedStartDate] = useState('');
  const [appliedEndDate, setAppliedEndDate] = useState('');
  const [tableRangedHistory, setTableRangedHistory] = useState(null);
  const [isTableFiltering, setIsTableFiltering] = useState(false);
  const [tableSourceFilter, setTableSourceFilter] = useState('all'); // 'all' | 'sensor' | 'manual'
  const [modalState, setModalState] = useState(null); // { editingRecord, sensorContext } | null

  // Latest non-test sensor reading for the active mode
  const latestSensor = useMemo(() => {
    const pool = config.isMockEnabled
      ? historyData.filter((r) => r && !r.isManual)
      : sensorHistory;

    let best = null;
    let bestTs = -Infinity;
    for (const r of pool) {
      if (!r || r.isTestStation || r.mode !== mode) continue;
      const ts = Date.parse(r.timestamp);
      if (Number.isFinite(ts) && ts > bestTs) {
        bestTs = ts;
        best = r;
      }
    }
    return best;
  }, [historyData, sensorHistory, mode]);

  // Check if latest sensor reading already has a paired manual lab record
  const existingPairedManual = useMemo(() => {
    if (!latestSensor) return null;
    const pool = (config.isMockEnabled ? historyData : manualHistory).filter(
      (r) => r && r.isManual && r.mode === mode
    );
    const { bySensorId } = buildSensorManualPairMap([latestSensor], pool);
    return bySensorId.get(latestSensor.id) || null;
  }, [latestSensor, historyData, manualHistory, mode]);

  const [fields, setFields] = useState(() =>
    buildInitialFields({
      mode,
      latestSensor,
      existingManual: existingPairedManual,
    })
  );

  // Sync form defaults when mode / unit / latest sensor / paired manual changes without wiping unsaved edits
  const syncSignature = `${activeUnit?.id || 'default'}|${mode}|${latestSensor?.id || 'none'}|${existingPairedManual?.id || 'new'}`;
  const lastSyncedRef = useRef(syncSignature);

  useEffect(() => {
    if (syncSignature === lastSyncedRef.current) return;
    if (isDirtyRef.current) return;
    lastSyncedRef.current = syncSignature;
    setFields(
      buildInitialFields({
        mode,
        latestSensor,
        existingManual: existingPairedManual,
      })
    );
  }, [syncSignature, mode, latestSensor, existingPairedManual]);

  // Bottom split tables processed data
  const tableFilters = useMemo(
    () => ({
      startDate: appliedStartDate || null,
      endDate: appliedEndDate || null,
      source: tableSourceFilter,
      includeTestStations: false,
    }),
    [appliedStartDate, appliedEndDate, tableSourceFilter]
  );

  const tableDataset = useMemo(() => {
    if (tableRangedHistory === null) return historyData;
    return filterRecordsForUnit({
      sensorHistory: tableRangedHistory.sensorData || [],
      manualHistory: tableRangedHistory.manualData || [],
      activeUnit,
      allUnits: treatmentUnits,
      includeTestStations: false,
    }).historyData;
  }, [tableRangedHistory, historyData, activeUnit, treatmentUnits]);

  const tableBeforeData = useMemo(
    () => getProcessedHistoryViewData(tableDataset, 'before', 'daily', language, tableFilters),
    [tableDataset, language, tableFilters]
  );

  const tableAfterData = useMemo(
    () => getProcessedHistoryViewData(tableDataset, 'after', 'daily', language, tableFilters),
    [tableDataset, language, tableFilters]
  );

  const tableResetKey = `${activeUnit?.id || 'default'}|${appliedStartDate}|${appliedEndDate}|${tableSourceFilter}`;

  const sensorPhVal = latestSensor ? (isBefore ? latestSensor.postPh : latestSensor.ph) : '-';
  const sensorDoVal = latestSensor ? (isBefore ? latestSensor.postDo : latestSensor.do) : '-';
  const hasSensorPh = toHistoryNumber(sensorPhVal) !== null;
  const hasSensorDo = toHistoryNumber(sensorDoVal) !== null;

  const syncTableCacheOnUpsert = (savedRecord, isEdit) => {
    if (!savedRecord || tableRangedHistory === null) return;
    setTableRangedHistory((prev) => {
      if (!prev) return prev;
      const nextManual = isEdit
        ? (prev.manualData || []).map((item) => (item.id === savedRecord.id ? savedRecord : item))
        : [savedRecord, ...(prev.manualData || []).filter((item) => item.id !== savedRecord.id)];
      return { ...prev, manualData: nextManual };
    });
  };

  const syncTableCacheOnDelete = (deletedId) => {
    if (!deletedId || tableRangedHistory === null) return;
    setTableRangedHistory((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        manualData: (prev.manualData || []).filter((item) => item.id !== deletedId),
      };
    });
  };

  const handleModeChange = (e) => {
    const nextMode = e.target.value;
    isDirtyRef.current = false;
    setSavedNotice('');
    setMode(nextMode);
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
        mode,
        latestSensor,
        existingManual: existingPairedManual,
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const activeKeys = FIELD_KEYS.filter((key) => fields[key].save);
    if (activeKeys.length === 0) {
      alert(t('alert.selectOne'));
      return;
    }

    const newRecord = {
      mode,
      timestamp: latestSensor?.timestamp || new Date().toISOString(),
      stationId: latestSensor?.stationId ?? null,
      sensorRecordId: latestSensor?.recordId ?? null,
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
      const isUpdatingExisting = Boolean(latestSensor && existingPairedManual);
      const result = isUpdatingExisting
        ? await updateHistoryRecord(existingPairedManual, newRecord)
        : await addHistoryRecord(newRecord);

      if (!result?.ok) {
        alert(t('alert.saveFailed'));
        return;
      }

      syncTableCacheOnUpsert(result.data, isUpdatingExisting);
      isDirtyRef.current = false;
      const msgKey = isUpdatingExisting ? 'manual.updatedSuccess' : 'alert.savedCount';
      setSavedNotice(t(msgKey).replace('{count}', activeKeys.length));

      if (!latestSensor) {
        setFields(buildInitialFields({ mode, latestSensor: null, existingManual: null }));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Bottom split table filter & modal handlers
  const handleApplyTableFilter = async (e) => {
    e.preventDefault();
    if (tableStartDate && tableEndDate && tableStartDate > tableEndDate) {
      alert(t('history.invalidDateRange'));
      return;
    }
    setAppliedStartDate(tableStartDate);
    setAppliedEndDate(tableEndDate);

    if (!tableStartDate && !tableEndDate) {
      setTableRangedHistory(null);
      return;
    }

    if (!config.isMockEnabled) {
      setIsTableFiltering(true);
      try {
        const res = await queryHistoryDateRange({
          startDate: tableStartDate || null,
          endDate: tableEndDate || null,
        });
        if (res?.data !== null) {
          setTableRangedHistory({
            sensorData: res.sensorData || [],
            manualData: res.manualData || [],
          });
        }
      } finally {
        setIsTableFiltering(false);
      }
    }
  };

  const handleResetTableFilters = () => {
    setTableStartDate('');
    setTableEndDate('');
    setAppliedStartDate('');
    setAppliedEndDate('');
    setTableRangedHistory(null);
    setTableSourceFilter('all');
  };

  const handleDeleteManual = async (row) => {
    const targetManual = row?.manualRecord || (row?.isManual ? row.rawRecord : null);
    if (!targetManual) return;
    const confirmMsg = row.isCombined
      ? t('history.deleteCombinedLabConfirm')
      : t('history.deleteManualConfirm');
    if (!window.confirm(confirmMsg)) return;
    const result = await deleteHistoryRecord(targetManual);
    if (!result?.ok) {
      alert(t('alert.deleteFailed'));
      return;
    }
    isDirtyRef.current = false;
    syncTableCacheOnDelete(targetManual.id);
  };

  const handleModalSaved = (savedRecord, actionType) => {
    isDirtyRef.current = false;
    syncTableCacheOnUpsert(savedRecord, actionType !== 'add');
  };

  const isUpdatingLatest = Boolean(latestSensor && existingPairedManual);

  return (
    <div id="manual-view" className="page-section active">
      <div className="page-header">
        <div>
          <h1>{t('manual.title')}</h1>
          <p style={{ color: 'var(--text-muted)' }}>{t('manual.subtitle')}</p>
        </div>
      </div>

      <TreatmentUnitBar />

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

            {latestSensor && (
              <div className="form-group full-row">
                <div className="sensor-link-banner" style={{ marginBottom: 0 }}>
                  <div className="sensor-link-row">
                    <span className={`section-tag ${mode}`}>
                      {mode === 'after' ? t('section.set1') : t('section.set2')}
                    </span>
                    <span className="sensor-link-time">
                      <Clock size={14} />
                      <strong>{formatHistoryTimestamp(latestSensor.timestamp, language)}</strong>
                      <span className="sensor-link-rel">
                        ({formatRelativeTime(latestSensor.timestamp, language)})
                      </span>
                    </span>
                    {latestSensor.stationName && (
                      <span className="sensor-link-station">
                        <Cpu size={13} />
                        {latestSensor.stationName}
                      </span>
                    )}
                  </div>
                  <div className="sensor-link-values">
                    <span>{t('manual.sensorRefValues')}:</span>
                    <strong>pH {hasSensorPh ? Number(sensorPhVal).toFixed(2) : '-'}</strong>
                    <span>·</span>
                    <strong>DO {hasSensorDo ? `${Number(sensorDoVal).toFixed(2)} mg/L` : '-'}</strong>
                    {isUpdatingLatest && (
                      <span className="sensor-link-pill updating">{t('manual.alreadyRecordedBadge')}</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {FIELD_KEYS.map((key) => {
              const field = fields[key];
              const isSensorParam = Boolean(latestSensor) && (key === 'ph' || key === 'do');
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
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isUpdatingLatest ? t('manual.updateLatestRecord') : t('manual.saveRecord')}
            </button>
          </div>
        </form>
      </div>

      {/* Editable split tables (Before | After) */}
      <section className="manual-tables-section">
        <div className="manual-tables-header">
          <div>
            <h2>{t('manual.tableSectionTitle')}</h2>
            <p>{t('manual.tableSectionHint')}</p>
          </div>
        </div>

        <form className="glass-card history-filter-bar" onSubmit={handleApplyTableFilter}>
          <div className="filter-field">
            <label htmlFor="manual-table-start-date">{t('history.startDate')}</label>
            <input
              id="manual-table-start-date"
              type="date"
              value={tableStartDate}
              onChange={(e) => setTableStartDate(e.target.value)}
              className="glass-input filter-input"
            />
          </div>

          <div className="filter-field">
            <label htmlFor="manual-table-end-date">{t('history.endDate')}</label>
            <input
              id="manual-table-end-date"
              type="date"
              value={tableEndDate}
              onChange={(e) => setTableEndDate(e.target.value)}
              className="glass-input filter-input"
            />
          </div>

          <div className="filter-field">
            <label htmlFor="manual-table-source-filter">{t('history.source')}</label>
            <select
              id="manual-table-source-filter"
              value={tableSourceFilter}
              onChange={(e) => setTableSourceFilter(e.target.value)}
              className="glass-input filter-input"
            >
              <option value="all">{t('history.sourceAll')}</option>
              <option value="sensor">{t('history.sourceSensor')}</option>
              <option value="manual">{t('history.sourceManual')}</option>
            </select>
          </div>

          <div className="filter-buttons">
            <button type="submit" className="btn btn-primary" disabled={isTableFiltering}>
              <Search size={15} /> {t('history.applyFilter')}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleResetTableFilters}
              disabled={isTableFiltering}
            >
              <RotateCcw size={15} /> {t('manual.reset')}
            </button>
          </div>
        </form>

        <HistoryDataTables
          beforeData={tableBeforeData}
          afterData={tableAfterData}
          isDaily
          editable
          theme={theme}
          t={t}
          resetKey={tableResetKey}
          onAddLab={(sensorRecord) =>
            setModalState({ editingRecord: null, sensorContext: sensorRecord })
          }
          onEditManual={(manualRecord, sensorRecord) =>
            setModalState({ editingRecord: manualRecord, sensorContext: sensorRecord })
          }
          onDeleteManual={handleDeleteManual}
        />
      </section>

      <ManualEditModal
        isOpen={Boolean(modalState)}
        onClose={() => setModalState(null)}
        editingRecord={modalState?.editingRecord || null}
        sensorContext={modalState?.sensorContext || null}
        onSaved={handleModalSaved}
      />
    </div>
  );
}
