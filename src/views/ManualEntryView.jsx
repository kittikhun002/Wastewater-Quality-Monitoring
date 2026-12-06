import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

export default function ManualEntryView() {
  const { t, addHistoryRecord, setCurrentView } = useApp();

  const [mode, setMode] = useState('after'); // 'before' | 'after'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isBefore = mode === 'before';

  const [fields, setFields] = useState({
    ph: { val: '', save: true, step: '0.01', min: 0, max: 14, placeholder: '7.0', labelKey: 'manual.ph', digits: 2 },
    do: { val: '', save: true, step: '0.01', min: 0, max: 20, placeholder: '8.0', labelKey: 'manual.do', digits: 2 },
    ss: { val: '', save: true, step: '0.01', min: 0, max: 1000, placeholder: '20.0', labelKey: 'manual.ss', digits: 1 },
    nitrite: { val: '', save: true, step: '0.001', min: 0, max: 100, placeholder: '0.5', labelKey: 'manual.nitrite', digits: 3 },
    nitrate: { val: '', save: true, step: '0.01', min: 0, max: 500, placeholder: '10.0', labelKey: 'manual.nitrate', digits: 1 },
    phosphate: { val: '', save: true, step: '0.01', min: 0, max: 100, placeholder: '2.0', labelKey: 'manual.phosphate', digits: 2 },
    levelIn: { val: '', save: true, step: '0.1', min: 0, max: 500, placeholder: '100', labelKey: 'manual.levelIn', digits: 1 },
    levelOut: { val: '', save: true, step: '0.1', min: 0, max: 500, placeholder: '95', labelKey: 'manual.levelOut', digits: 1 },
  });

  const handleModeChange = (e) => {
    setMode(e.target.value);
  };

  const updateVal = (key, val) => {
    setFields((prev) => ({
      ...prev,
      [key]: { ...prev[key], val },
    }));
  };

  const updateSave = (key, save) => {
    setFields((prev) => ({
      ...prev,
      [key]: { ...prev[key], save },
    }));
  };

  const handleReset = () => {
    setFields((prev) => {
      const reset = {};
      Object.keys(prev).forEach((k) => {
        reset[k] = { ...prev[k], val: '', save: true };
      });
      return reset;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const activeKeys = Object.keys(fields).filter((key) => fields[key].save);

    if (activeKeys.length === 0) {
      alert(t('alert.selectOne'));
      return;
    }

    const newRecord = {
      mode,
      timestamp: new Date().toISOString(),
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

    const postMap = {
      ph: 'postPh',
      do: 'postDo',
      ss: 'postSs',
      nitrite: 'postNitrite',
      nitrate: 'postNitrate',
      phosphate: 'postPhosphate',
      levelIn: 'postLevelIn',
      levelOut: 'postLevelOut',
    };

    for (const key of activeKeys) {
      const field = fields[key];
      const rawVal = field.val.trim();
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
        newRecord[postMap[key]] = formatted;
      } else {
        newRecord[key] = formatted;
      }
    }

    setIsSubmitting(true);
    try {
      const result = await addHistoryRecord(newRecord);
      if (!result?.ok) {
        alert(t('alert.saveFailed'));
        return;
      }
      alert(t('alert.savedCount').replace('{count}', activeKeys.length));
      handleReset();
      setCurrentView('dashboard');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div id="manual-view" className="page-section active">
      <div className="page-header">
        <div>
          <h1>{t('manual.title')}</h1>
          <p style={{ color: 'var(--text-muted)' }}>{t('manual.subtitle')}</p>
        </div>
      </div>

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

            {Object.keys(fields).map((key) => {
              const field = fields[key];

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
                    placeholder={field.placeholder}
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
              {t('manual.saveRecord')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
