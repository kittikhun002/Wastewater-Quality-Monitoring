import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';

const FIELD_META = [
  { key: 'ph', postKey: 'postPh', labelKey: 'manual.ph', step: '0.01', min: 0, max: 14, digits: 2 },
  { key: 'do', postKey: 'postDo', labelKey: 'manual.do', step: '0.01', min: 0, max: 20, digits: 2 },
  { key: 'ss', postKey: 'postSs', labelKey: 'manual.ss', step: '0.01', min: 0, max: 1000, digits: 1 },
  { key: 'nitrite', postKey: 'postNitrite', labelKey: 'manual.nitrite', step: '0.001', min: 0, max: 100, digits: 3 },
  { key: 'nitrate', postKey: 'postNitrate', labelKey: 'manual.nitrate', step: '0.01', min: 0, max: 500, digits: 1 },
  { key: 'phosphate', postKey: 'postPhosphate', labelKey: 'manual.phosphate', step: '0.01', min: 0, max: 100, digits: 2 },
  { key: 'levelIn', postKey: 'postLevelIn', labelKey: 'manual.levelIn', step: '0.1', min: 0, max: 500, digits: 1 },
  { key: 'levelOut', postKey: 'postLevelOut', labelKey: 'manual.levelOut', step: '0.1', min: 0, max: 500, digits: 1 },
];

export default function ManualEditModal({ isOpen, onClose, editingRecord, onSaved }) {
  const { t, updateHistoryRecord } = useApp();
  const [mode, setMode] = useState('after');
  const [values, setValues] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!editingRecord || !isOpen) return;
    const isBefore = editingRecord.mode === 'before';
    setMode(isBefore ? 'before' : 'after');
    const nextVals = {};
    for (const f of FIELD_META) {
      const raw = isBefore ? (f.postKey ? editingRecord[f.postKey] : '-') : editingRecord[f.key];
      nextVals[f.key] = raw !== undefined && raw !== null && raw !== '-' ? String(raw) : '';
    }
    setValues(nextVals);
  }, [editingRecord, isOpen]);

  if (!isOpen || !editingRecord) return null;

  const isBefore = mode === 'before';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    const updated = {
      mode,
      timestamp: editingRecord.timestamp,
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
    for (const f of FIELD_META) {
      if (isBefore && f.afterOnly) continue;
      const raw = String(values[f.key] ?? '').trim();
      if (!raw) continue;

      const num = Number(raw);
      if (!Number.isFinite(num) || num < f.min || num > f.max) {
        alert(`${t('alert.invalidValue')} ${t(f.labelKey)} (${f.min} - ${f.max})`);
        return;
      }
      const formatted = num.toFixed(f.digits);
      if (isBefore && f.postKey) {
        updated[f.postKey] = formatted;
      } else {
        updated[f.key] = formatted;
      }
      filledCount++;
    }

    if (filledCount === 0) {
      alert(t('alert.selectOne'));
      return;
    }

    setIsSaving(true);
    try {
      const result = await updateHistoryRecord(editingRecord, updated);
      if (!result?.ok) {
        alert(t('alert.saveFailed'));
        return;
      }
      if (onSaved && result.data) {
        onSaved(result.data);
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-card modal-content" style={{ width: 620 }}>
        <div className="modal-header">
          <h3>{t('history.editManualTitle')}</h3>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-grid" style={{ gap: '14px 16px' }}>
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

            {FIELD_META.map((f) => {
              if (isBefore && f.afterOnly) return null;
              return (
                <div className="form-group" key={f.key}>
                  <label htmlFor={`edit-manual-${f.key}`}>{t(f.labelKey)}</label>
                  <input
                    id={`edit-manual-${f.key}`}
                    type="number"
                    step={f.step}
                    min={f.min}
                    max={f.max}
                    placeholder="-"
                    value={values[f.key] ?? ''}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                    className="glass-input"
                  />
                </div>
              );
            })}
          </div>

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
