import React, { useEffect, useState } from 'react';
import {
  X,
  SlidersHorizontal,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Droplets,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_DISPLAY_THRESHOLDS } from '../services/supabaseClient';

export default function DisplayThresholdsModal() {
  const {
    t,
    displayThresholds,
    isThresholdsModalOpen,
    setIsThresholdsModalOpen,
    thresholdsModalFocus,
    saveMyDisplayThresholds,
  } = useApp();

  const [afterPhMin, setAfterPhMin] = useState('6');
  const [afterPhMax, setAfterPhMax] = useState('8.5');
  const [afterDoMin, setAfterDoMin] = useState('5');
  const [afterDoMax, setAfterDoMax] = useState('');

  const [beforePhMin, setBeforePhMin] = useState('6');
  const [beforePhMax, setBeforePhMax] = useState('8.5');
  const [beforeDoMin, setBeforeDoMin] = useState('2');
  const [beforeDoMax, setBeforeDoMax] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!isThresholdsModalOpen) {
      setErrorMsg('');
      setSuccessMsg('');
      setSaving(false);
      return;
    }
    setAfterPhMin(String(displayThresholds.afterPhMin ?? DEFAULT_DISPLAY_THRESHOLDS.afterPhMin));
    setAfterPhMax(String(displayThresholds.afterPhMax ?? DEFAULT_DISPLAY_THRESHOLDS.afterPhMax));
    setAfterDoMin(String(displayThresholds.afterDoMin ?? DEFAULT_DISPLAY_THRESHOLDS.afterDoMin));
    setAfterDoMax(
      displayThresholds.afterDoMax !== null && displayThresholds.afterDoMax !== undefined
        ? String(displayThresholds.afterDoMax)
        : ''
    );
    setBeforePhMin(String(displayThresholds.beforePhMin ?? DEFAULT_DISPLAY_THRESHOLDS.beforePhMin));
    setBeforePhMax(String(displayThresholds.beforePhMax ?? DEFAULT_DISPLAY_THRESHOLDS.beforePhMax));
    setBeforeDoMin(String(displayThresholds.beforeDoMin ?? DEFAULT_DISPLAY_THRESHOLDS.beforeDoMin));
    setBeforeDoMax(
      displayThresholds.beforeDoMax !== null && displayThresholds.beforeDoMax !== undefined
        ? String(displayThresholds.beforeDoMax)
        : ''
    );
  }, [isThresholdsModalOpen, displayThresholds]);

  if (!isThresholdsModalOpen) return null;

  const handleClose = () => {
    if (saving) return;
    setIsThresholdsModalOpen(false);
  };

  const mapError = (code) => {
    if (code === 'invalid_after_ph' || code === 'invalid_before_ph') return t('alerts.errInvalidPh');
    if (code === 'invalid_after_do' || code === 'invalid_before_do') return t('alerts.errInvalidDo');
    return t('alert.saveFailed');
  };

  const handleReset = () => {
    setAfterPhMin(String(DEFAULT_DISPLAY_THRESHOLDS.afterPhMin));
    setAfterPhMax(String(DEFAULT_DISPLAY_THRESHOLDS.afterPhMax));
    setAfterDoMin(String(DEFAULT_DISPLAY_THRESHOLDS.afterDoMin));
    setAfterDoMax('');
    setBeforePhMin(String(DEFAULT_DISPLAY_THRESHOLDS.beforePhMin));
    setBeforePhMax(String(DEFAULT_DISPLAY_THRESHOLDS.beforePhMax));
    setBeforeDoMin(String(DEFAULT_DISPLAY_THRESHOLDS.beforeDoMin));
    setBeforeDoMax('');
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const res = await saveMyDisplayThresholds({
        afterPhMin,
        afterPhMax,
        afterDoMin,
        afterDoMax: afterDoMax.trim() === '' ? null : afterDoMax,
        beforePhMin,
        beforePhMax,
        beforeDoMin,
        beforeDoMax: beforeDoMax.trim() === '' ? null : beforeDoMax,
      });
      if (!res?.ok) {
        setErrorMsg(mapError(res?.error));
        return;
      }
      setSuccessMsg(t('thresholds.saveSuccess'));
    } finally {
      setSaving(false);
    }
  };

  const formatRangePreview = (minStr, maxStr, unit) => {
    const lo = Number(minStr);
    const hasHi = String(maxStr || '').trim() !== '' && Number.isFinite(Number(maxStr));
    const hi = hasHi ? Number(maxStr) : null;
    if (!Number.isFinite(lo)) return '';
    if (hi !== null) return `${t('thresholds.normalRange')}: ${lo} – ${hi} ${unit}`;
    return `${t('thresholds.normalRange')}: ≥ ${lo} ${unit}`;
  };

  return (
    <div
      className="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="glass-card modal-content alert-modal-card">
        <div className="modal-header">
          <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <SlidersHorizontal size={19} style={{ color: 'var(--primary)' }} />
            <span>{t('thresholds.modalTitle')}</span>
          </h3>
          <button type="button" className="close-btn" onClick={handleClose} aria-label={t('p3d.close')}>
            <X size={20} />
          </button>
        </div>

        <div className="alert-modal-body">
          <p className="alert-modal-subtitle">{t('thresholds.modalSubtitle')}</p>

          {errorMsg && (
            <div className="auth-alert error" role="alert" style={{ marginBottom: 0 }}>
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="auth-alert success" role="status" style={{ marginBottom: 0 }}>
              <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="alert-settings-form">
            {/* Section 1: After Treatment */}
            <div className={`alert-range-group${thresholdsModalFocus === 'after' ? ' threshold-focus-ring' : ''}`}>
              <div className="alert-range-header">
                <span className="alert-range-title">
                  <span className="section-tag after" style={{ fontSize: 11.5, padding: '2px 9px' }}>
                    {t('section.set1')}
                  </span>
                  <span>{t('section.hintAfter')}</span>
                </span>
              </div>

              <div className="threshold-metric-block">
                <div className="threshold-metric-head">
                  <span><Droplets size={13} /> pH Level (0–14)</span>
                  <small>{formatRangePreview(afterPhMin, afterPhMax, 'pH')}</small>
                </div>
                <div className="alert-input-grid">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.phMinLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="14"
                      value={afterPhMin}
                      onChange={(e) => setAfterPhMin(e.target.value)}
                      disabled={saving}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.phMaxLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="14"
                      value={afterPhMax}
                      onChange={(e) => setAfterPhMax(e.target.value)}
                      disabled={saving}
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="threshold-metric-block">
                <div className="threshold-metric-head">
                  <span><Droplets size={13} /> Dissolved Oxygen (mg/L)</span>
                  <small>{formatRangePreview(afterDoMin, afterDoMax, 'mg/L')}</small>
                </div>
                <div className="alert-input-grid">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.doMinLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="30"
                      value={afterDoMin}
                      onChange={(e) => setAfterDoMin(e.target.value)}
                      disabled={saving}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.doMaxLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="30"
                      placeholder={t('alerts.noUpperLimit')}
                      value={afterDoMax}
                      onChange={(e) => setAfterDoMax(e.target.value)}
                      disabled={saving}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Before Treatment */}
            <div className={`alert-range-group${thresholdsModalFocus === 'before' ? ' threshold-focus-ring' : ''}`}>
              <div className="alert-range-header">
                <span className="alert-range-title">
                  <span className="section-tag before" style={{ fontSize: 11.5, padding: '2px 9px' }}>
                    {t('section.set2')}
                  </span>
                  <span>{t('section.hintBefore')}</span>
                </span>
              </div>

              <div className="threshold-metric-block">
                <div className="threshold-metric-head">
                  <span><Droplets size={13} /> pH Level (0–14)</span>
                  <small>{formatRangePreview(beforePhMin, beforePhMax, 'pH')}</small>
                </div>
                <div className="alert-input-grid">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.phMinLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="14"
                      value={beforePhMin}
                      onChange={(e) => setBeforePhMin(e.target.value)}
                      disabled={saving}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.phMaxLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="14"
                      value={beforePhMax}
                      onChange={(e) => setBeforePhMax(e.target.value)}
                      disabled={saving}
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="threshold-metric-block">
                <div className="threshold-metric-head">
                  <span><Droplets size={13} /> Dissolved Oxygen (mg/L)</span>
                  <small>{formatRangePreview(beforeDoMin, beforeDoMax, 'mg/L')}</small>
                </div>
                <div className="alert-input-grid">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.doMinLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="30"
                      value={beforeDoMin}
                      onChange={(e) => setBeforeDoMin(e.target.value)}
                      disabled={saving}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.doMaxLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="30"
                      placeholder={t('alerts.noUpperLimit')}
                      value={beforeDoMax}
                      onChange={(e) => setBeforeDoMax(e.target.value)}
                      disabled={saving}
                    />
                  </div>
                </div>
              </div>
            </div>

            <p className="alert-hint-text">{t('thresholds.personalHint')}</p>

            <div className="alert-actions-row">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleReset}
                disabled={saving}
              >
                <RotateCcw size={15} />
                <span>{t('alerts.resetBtn')}</span>
              </button>

              <button type="button" className="btn btn-ghost" onClick={handleClose} disabled={saving}>
                <span>{t('common.cancel')}</span>
              </button>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                <span>{saving ? t('login.processing') : t('alerts.saveBtn')}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
