import React, { useState, useEffect } from 'react';
import { X, Clock, Cpu } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatHistoryTimestamp, toHistoryNumber } from '../utils/calculations';

const LAB_FIELDS = [
  { key: 'ss', postKey: 'postSs', labelKey: 'manual.ss', step: '0.01', min: 0, max: 1000, digits: 1, placeholder: '20.0' },
  { key: 'nitrite', postKey: 'postNitrite', labelKey: 'manual.nitrite', step: '0.001', min: 0, max: 100, digits: 3, placeholder: '0.500' },
  { key: 'nitrate', postKey: 'postNitrate', labelKey: 'manual.nitrate', step: '0.01', min: 0, max: 500, digits: 1, placeholder: '10.0' },
  { key: 'phosphate', postKey: 'postPhosphate', labelKey: 'manual.phosphate', step: '0.01', min: 0, max: 100, digits: 2, placeholder: '2.00' },
  { key: 'levelIn', postKey: 'postLevelIn', labelKey: 'manual.levelIn', step: '0.1', min: 0, max: 500, digits: 1, placeholder: '100.0' },
  { key: 'levelOut', postKey: 'postLevelOut', labelKey: 'manual.levelOut', step: '0.1', min: 0, max: 500, digits: 1, placeholder: '95.0' },
];

const SENSOR_FIELDS = [
  { key: 'ph', postKey: 'postPh', labelKey: 'manual.ph', step: '0.01', min: 0, max: 14, digits: 2, placeholder: '7.00' },
  { key: 'do', postKey: 'postDo', labelKey: 'manual.do', step: '0.01', min: 0, max: 20, digits: 2, placeholder: '8.00' },
];

const ALL_FIELDS = [...SENSOR_FIELDS, ...LAB_FIELDS];

export default function ManualEditModal({
  isOpen,
  onClose,
  editingRecord = null,
  sensorContext = null,
  onSaved,
}) {
  const { t, language, addHistoryRecord, updateHistoryRecord } = useApp();
  const [mode, setMode] = useState('after');
  const [values, setValues] = useState({});
  const [sensorFieldEnabled, setSensorFieldEnabled] = useState({ ph: true, do: true });
  const [isSaving, setIsSaving] = useState(false);

  const isAddForSensor = Boolean(!editingRecord && sensorContext);
  const isLockedToSensor = Boolean(sensorContext);

  const sensorMode = sensorContext?.mode === 'before' ? 'before' : 'after';
  const sensorPhVal = sensorContext
    ? (sensorMode === 'before' ? sensorContext.postPh : sensorContext.ph)
    : '-';
  const sensorDoVal = sensorContext
    ? (sensorMode === 'before' ? sensorContext.postDo : sensorContext.do)
    : '-';
  const hasSensorPh = toHistoryNumber(sensorPhVal) !== null;
  const hasSensorDo = toHistoryNumber(sensorDoVal) !== null;

  useEffect(() => {
    if (!isOpen || (!editingRecord && !sensorContext)) return;

    const targetMode = sensorContext
      ? (sensorContext.mode === 'before' ? 'before' : 'after')
      : (editingRecord?.mode === 'before' ? 'before' : 'after');
    const isBeforeTarget = targetMode === 'before';
    setMode(targetMode);

    const nextVals = {};
    for (const f of ALL_FIELDS) {
      if (editingRecord) {
        const raw = isBeforeTarget ? editingRecord[f.postKey] : editingRecord[f.key];
        nextVals[f.key] = raw !== undefined && raw !== null && raw !== '-' ? String(raw) : '';
      } else {
        nextVals[f.key] = '';
      }
    }
    setValues(nextVals);

    if (sensorContext) {
      // Uncheck pH / DO by default when sensor already reported them (unless existing manual edit already overrode them)
      setSensorFieldEnabled({
        ph: editingRecord ? Boolean(nextVals.ph) : !hasSensorPh,
        do: editingRecord ? Boolean(nextVals.do) : !hasSensorDo,
      });
    } else {
      setSensorFieldEnabled({ ph: true, do: true });
    }
  }, [editingRecord, sensorContext, isOpen, hasSensorPh, hasSensorDo]);

  if (!isOpen || (!editingRecord && !sensorContext)) return null;

  const isBefore = mode === 'before';
  const targetTimestamp = sensorContext?.timestamp || editingRecord?.timestamp || new Date().toISOString();

  const handleToggleSensorField = (key, checked) => {
    setSensorFieldEnabled((prev) => ({ ...prev, [key]: checked }));
    if (!checked) {
      setValues((prev) => ({ ...prev, [key]: '' }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    const payload = {
      mode,
      timestamp: targetTimestamp,
      stationId: sensorContext?.stationId ?? editingRecord?.stationId ?? null,
      sensorRecordId: sensorContext?.recordId ?? editingRecord?.sensorRecordId ?? null,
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

    let filledCount = 0;
    for (const f of ALL_FIELDS) {
      const isSensorParam = f.key === 'ph' || f.key === 'do';
      if (isLockedToSensor && isSensorParam && !sensorFieldEnabled[f.key]) {
        continue;
      }
      const raw = String(values[f.key] ?? '').trim();
      if (!raw) continue;

      const num = Number(raw);
      if (!Number.isFinite(num) || num < f.min || num > f.max) {
        alert(`${t('alert.invalidValue')} ${t(f.labelKey)} (${f.min} - ${f.max})`);
        return;
      }
      const formatted = num.toFixed(f.digits);
      if (isBefore) {
        payload[f.postKey] = formatted;
      } else {
        payload[f.key] = formatted;
      }
      filledCount++;
    }

    if (filledCount === 0) {
      alert(t('alert.enterAtLeastOne'));
      return;
    }

    setIsSaving(true);
    try {
      const result = isAddForSensor
        ? await addHistoryRecord(payload)
        : await updateHistoryRecord(editingRecord, payload);

      if (!result?.ok) {
        alert(t('alert.saveFailed'));
        return;
      }
      if (onSaved && result.data) {
        onSaved(result.data, isAddForSensor ? 'add' : 'edit');
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const modalTitle = isAddForSensor
    ? t('history.addLabTitle')
    : isLockedToSensor
      ? t('history.editLabTitle')
      : t('history.editManualTitle');

  const orderedFields = isLockedToSensor ? [...LAB_FIELDS, ...SENSOR_FIELDS] : ALL_FIELDS;

  return (
    <div
      className="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-card modal-content" style={{ width: 640 }}>
        <div className="modal-header">
          <h3>{modalTitle}</h3>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Locked Sensor Timestamp Reference Banner (no time/mode picker needed) */}
        {isLockedToSensor ? (
          <div className="sensor-link-banner">
            <div className="sensor-link-row">
              <span className={`section-tag ${mode}`}>
                {mode === 'after' ? t('section.set1') : t('section.set2')}
              </span>
              <span className="sensor-link-time">
                <Clock size={14} />
                <strong>{formatHistoryTimestamp(targetTimestamp, language)}</strong>
              </span>
              {sensorContext?.stationName && (
                <span className="sensor-link-station">
                  <Cpu size={13} />
                  {sensorContext.stationName}
                </span>
              )}
            </div>
            <div className="sensor-link-values">
              <span>{t('manual.sensorRefValues')}:</span>
              <strong>pH {hasSensorPh ? Number(sensorPhVal).toFixed(2) : '-'}</strong>
              <span>·</span>
              <strong>DO {hasSensorDo ? `${Number(sensorDoVal).toFixed(2)} mg/L` : '-'}</strong>
            </div>
          </div>
        ) : (
          <div className="sensor-link-banner compact">
            <span className="sensor-link-time">
              <Clock size={14} />
              <strong>{formatHistoryTimestamp(targetTimestamp, language)}</strong>
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-grid" style={{ gap: '14px 16px' }}>
            {!isLockedToSensor && (
              <div className="form-group full-row">
                <label htmlFor="edit-manual-mode">{t('manual.mode')}</label>
                <select
                  id="edit-manual-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="glass-input"
                >
                  <option value="before">{t('manual.modeBefore')}</option>
                  <option value="after">{t('manual.modeAfter')}</option>
                </select>
              </div>
            )}

            {orderedFields.map((f) => {
              const isSensorParam = f.key === 'ph' || f.key === 'do';
              const showOverrideToggle = isLockedToSensor && isSensorParam;
              const isDisabled = showOverrideToggle && !sensorFieldEnabled[f.key];
              const sensorRefVal = f.key === 'ph' ? sensorPhVal : sensorDoVal;
              const hasSensorRef = f.key === 'ph' ? hasSensorPh : hasSensorDo;
              const placeholderText = showOverrideToggle && hasSensorRef
                ? `${t('history.sourceSensor')}: ${Number(sensorRefVal).toFixed(2)}`
                : f.placeholder;

              return (
                <div className="form-group" key={f.key}>
                  <div className="form-label-row">
                    <label htmlFor={`edit-manual-${f.key}`}>{t(f.labelKey)}</label>
                    {showOverrideToggle && (
                      <label className="save-toggle">
                        <input
                          type="checkbox"
                          checked={Boolean(sensorFieldEnabled[f.key])}
                          onChange={(e) => handleToggleSensorField(f.key, e.target.checked)}
                        />
                        <span>{t('manual.overrideSensor')}</span>
                      </label>
                    )}
                  </div>
                  <input
                    id={`edit-manual-${f.key}`}
                    type="number"
                    step={f.step}
                    min={f.min}
                    max={f.max}
                    placeholder={placeholderText}
                    value={values[f.key] ?? ''}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                    disabled={isDisabled}
                    style={isDisabled ? { opacity: 0.55 } : undefined}
                    className="glass-input"
                  />
                </div>
              );
            })}
          </div>

          {isLockedToSensor && (
            <p className="modal-helper-hint">{t('history.addLabHint')}</p>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              {t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
