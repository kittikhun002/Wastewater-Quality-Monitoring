import React, { useEffect, useState } from 'react';
import {
  X,
  Bell,
  BellOff,
  CheckCircle2,
  AlertCircle,
  Send,
  RotateCcw,
  Link2,
  Unlink,
  Clock,
  WifiOff,
  Droplets,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_USER_ALERT_SETTINGS } from '../services/supabaseClient';
import { formatHistoryTimestamp } from '../utils/calculations';
import config from '../config';

function LineBadgeIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"
      />
    </svg>
  );
}

export default function LineAlertSettingsModal() {
  const {
    t,
    language,
    user,
    isAlertModalOpen,
    setIsAlertModalOpen,
    alertSettings,
    alertLogs,
    alertSettingsLoading,
    alertDbMissing,
    alertLinkBanner,
    clearAlertLinkBanner,
    saveMyAlertSettings,
    sendTestLineAlert,
    linkLineAccountForAlerts,
    unlinkLineAccountForAlerts,
  } = useApp();

  const [enabled, setEnabled] = useState(false);
  const [phMin, setPhMin] = useState('6.0');
  const [phMax, setPhMax] = useState('8.5');
  const [doMin, setDoMin] = useState('5.0');
  const [doMax, setDoMax] = useState('');
  const [offlineEnabled, setOfflineEnabled] = useState(true);
  const [offlineMinutes, setOfflineMinutes] = useState('30');
  const [repeatMinutes, setRepeatMinutes] = useState('0');

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [linking, setLinking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Sync form fields from loaded alertSettings whenever modal opens or settings refresh
  useEffect(() => {
    if (!isAlertModalOpen) return;
    setEnabled(Boolean(alertSettings.enabled));
    setPhMin(String(alertSettings.phMin ?? DEFAULT_USER_ALERT_SETTINGS.phMin));
    setPhMax(String(alertSettings.phMax ?? DEFAULT_USER_ALERT_SETTINGS.phMax));
    setDoMin(String(alertSettings.doMin ?? DEFAULT_USER_ALERT_SETTINGS.doMin));
    setDoMax(
      alertSettings.doMax !== null && alertSettings.doMax !== undefined
        ? String(alertSettings.doMax)
        : ''
    );
    setOfflineEnabled(alertSettings.offlineEnabled !== false);
    setOfflineMinutes(String(alertSettings.offlineMinutes ?? DEFAULT_USER_ALERT_SETTINGS.offlineMinutes));
    setRepeatMinutes(String(alertSettings.repeatMinutes ?? DEFAULT_USER_ALERT_SETTINGS.repeatMinutes));
  }, [isAlertModalOpen, alertSettings]);

  // Display post-redirect LINE link result banner if present
  useEffect(() => {
    if (!isAlertModalOpen || !alertLinkBanner) return;
    if (alertLinkBanner.type === 'success') {
      setErrorMsg('');
      setSuccessMsg(t('alerts.linkSuccess'));
    } else {
      setSuccessMsg('');
      setErrorMsg(mapAlertError(alertLinkBanner.code));
    }
    clearAlertLinkBanner();
  }, [isAlertModalOpen, alertLinkBanner]);

  useEffect(() => {
    if (!isAlertModalOpen) {
      setErrorMsg('');
      setSuccessMsg('');
      setSaving(false);
      setTesting(false);
      setLinking(false);
    }
  }, [isAlertModalOpen]);

  if (!isAlertModalOpen) return null;

  const isBusy = saving || testing || linking;
  const hasLinkedLine = Boolean(user?.lineUserId);
  const isLinePrimary =
    user?.authProvider === 'line' ||
    String(user?.email || '').toLowerCase().endsWith('@line.hydro.local');

  function mapAlertError(code) {
    switch (code) {
      case 'invalid_ph_range':
        return t('alerts.errInvalidPh');
      case 'invalid_do_range':
        return t('alerts.errInvalidDo');
      case 'invalid_offline_minutes':
        return t('alerts.errInvalidOffline');
      case 'alerts_db_not_migrated':
        return t('alerts.errDbNotMigrated');
      case 'line_messaging_not_configured':
        return t('alerts.errMessagingNotConfigured');
      case 'line_not_linked':
        return t('alerts.errLineNotLinked');
      case 'line_not_friend':
        return t('alerts.errNotFriend');
      case 'line_quota_exceeded':
        return t('alerts.errQuotaExceeded');
      case 'line_token_invalid':
        return t('alerts.errTokenInvalid');
      case 'line_already_linked':
        return t('alerts.errAlreadyLinked');
      case 'cannot_unlink_primary_line':
        return t('alerts.errCannotUnlinkPrimary');
      case 'alert_api_unavailable':
        return t('alerts.errApiUnavailable');
      case 'line_not_configured':
        return t('social.lineNotConfigured');
      case 'line_openid_missing':
        return t('social.lineOpenIdMissing');
      case 'mock_mode':
        return t('alerts.errMockMode');
      default:
        return t('alerts.errGeneric');
    }
  }

  const handleClose = () => {
    if (isBusy) return;
    setIsAlertModalOpen(false);
  };

  const handleResetDefaults = () => {
    setPhMin(String(DEFAULT_USER_ALERT_SETTINGS.phMin));
    setPhMax(String(DEFAULT_USER_ALERT_SETTINGS.phMax));
    setDoMin(String(DEFAULT_USER_ALERT_SETTINGS.doMin));
    setDoMax('');
    setOfflineEnabled(true);
    setOfflineMinutes(String(DEFAULT_USER_ALERT_SETTINGS.offlineMinutes));
    setRepeatMinutes(String(DEFAULT_USER_ALERT_SETTINGS.repeatMinutes));
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const res = await saveMyAlertSettings({
        enabled,
        phMin,
        phMax,
        doMin,
        doMax: doMax.trim() === '' ? null : doMax,
        offlineEnabled,
        offlineMinutes,
        repeatMinutes,
      });
      if (!res?.ok) {
        setErrorMsg(mapAlertError(res?.error));
        return;
      }
      setSuccessMsg(t('alerts.saveSuccess'));
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (isBusy) return;
    setErrorMsg('');
    setSuccessMsg('');
    setTesting(true);
    try {
      const res = await sendTestLineAlert();
      if (!res?.ok) {
        setErrorMsg(mapAlertError(res?.error));
        return;
      }
      setSuccessMsg(t('alerts.testSuccess'));
    } finally {
      setTesting(false);
    }
  };

  const handleLinkLine = async () => {
    if (isBusy) return;
    setErrorMsg('');
    setSuccessMsg('');
    setLinking(true);
    try {
      const res = await linkLineAccountForAlerts();
      if (!res?.ok) {
        setErrorMsg(mapAlertError(res?.error));
        return;
      }
      if (!res.redirecting) {
        setSuccessMsg(t('alerts.linkSuccess'));
      }
    } finally {
      setLinking(false);
    }
  };

  const handleUnlinkLine = async () => {
    if (isBusy) return;
    if (!window.confirm(t('alerts.unlinkConfirm'))) return;
    setErrorMsg('');
    setSuccessMsg('');
    setLinking(true);
    try {
      const res = await unlinkLineAccountForAlerts();
      if (!res?.ok) {
        setErrorMsg(mapAlertError(res?.error));
        return;
      }
      setSuccessMsg(t('alerts.unlinkSuccess'));
    } finally {
      setLinking(false);
    }
  };

  const previewPhMin = Number.isFinite(Number(phMin)) ? Number(phMin).toFixed(1) : '6.0';
  const previewPhMax = Number.isFinite(Number(phMax)) ? Number(phMax).toFixed(1) : '8.5';
  const previewDoMin = Number.isFinite(Number(doMin)) ? Number(doMin).toFixed(1) : '5.0';
  const hasPreviewDoMax = doMax.trim() !== '' && Number.isFinite(Number(doMax));
  const previewDoMax = hasPreviewDoMax ? Number(doMax).toFixed(1) : null;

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
            <Bell size={20} style={{ color: hasLinkedLine && enabled ? '#06C755' : 'var(--primary)' }} />
            <span>{t('alerts.modalTitle')}</span>
          </h3>
          <button type="button" className="close-btn" onClick={handleClose} aria-label={t('p3d.close')}>
            <X size={20} />
          </button>
        </div>

        <div className="alert-modal-body">
          <p className="alert-modal-subtitle">{t('alerts.modalSubtitle')}</p>

          {/* LINE Connection Status Card */}
          <div className={`alert-line-box ${hasLinkedLine ? 'linked' : 'unlinked'}`}>
            <div className="alert-line-box-head">
              <div className="alert-line-box-title">
                <span className="alert-line-icon">
                  <LineBadgeIcon size={17} />
                </span>
                <div>
                  <strong>
                    {hasLinkedLine ? t('alerts.lineConnectedTitle') : t('alerts.lineDisconnectedTitle')}
                  </strong>
                  <p>
                    {hasLinkedLine
                      ? `${user?.lineDisplayName || user?.name} · ${t('alerts.lineFriendHint')}`
                      : t('alerts.lineDisconnectedDesc')}
                  </p>
                </div>
              </div>
              {!config.isMockEnabled && (
                hasLinkedLine ? (
                  !isLinePrimary && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleUnlinkLine}
                      disabled={isBusy}
                    >
                      <Unlink size={14} />
                      <span>{t('alerts.unlinkBtn')}</span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    className="btn-line-connect"
                    onClick={handleLinkLine}
                    disabled={isBusy}
                  >
                    <Link2 size={15} />
                    <span>{linking ? t('login.processing') : t('alerts.linkBtn')}</span>
                  </button>
                )
              )}
            </div>
          </div>

          {alertDbMissing && (
            <div className="auth-alert error" role="alert" style={{ marginBottom: 0 }}>
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{t('alerts.errDbNotMigrated')}</span>
            </div>
          )}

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

          <form onSubmit={handleSave} className="alert-settings-form">
            {/* Master Enable Switch */}
            <label className="alert-switch-row">
              <div className="alert-switch-label">
                <span className="alert-switch-title">
                  {enabled ? <Bell size={16} /> : <BellOff size={16} />}
                  <span>{t('alerts.enableLabel')}</span>
                </span>
                <span className="alert-switch-desc">{t('alerts.enableDesc')}</span>
              </div>
              <input
                type="checkbox"
                className="alert-toggle-input"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                disabled={isBusy}
              />
            </label>

            <div className={`alert-ranges-section${!enabled ? ' is-disabled' : ''}`}>
              {/* After-treatment pH Range */}
              <div className="alert-range-group">
                <div className="alert-range-header">
                  <span className="alert-range-title">
                    <Droplets size={15} />
                    <span>{t('alerts.phSectionTitle')}</span>
                  </span>
                  <span className="alert-range-chip">
                    {t('alerts.triggerOutside')} {previewPhMin} – {previewPhMax}
                  </span>
                </div>
                <div className="alert-input-grid">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.phMinLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="14"
                      value={phMin}
                      onChange={(e) => setPhMin(e.target.value)}
                      disabled={!enabled || isBusy}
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
                      value={phMax}
                      onChange={(e) => setPhMax(e.target.value)}
                      disabled={!enabled || isBusy}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* After-treatment DO Range */}
              <div className="alert-range-group">
                <div className="alert-range-header">
                  <span className="alert-range-title">
                    <Droplets size={15} />
                    <span>{t('alerts.doSectionTitle')}</span>
                  </span>
                  <span className="alert-range-chip">
                    {previewDoMax
                      ? `${t('alerts.triggerOutside')} ${previewDoMin} – ${previewDoMax} mg/L`
                      : `${t('alerts.triggerBelow')} ${previewDoMin} mg/L`}
                  </span>
                </div>
                <div className="alert-input-grid">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>{t('alerts.doMinLabel')}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="30"
                      value={doMin}
                      onChange={(e) => setDoMin(e.target.value)}
                      disabled={!enabled || isBusy}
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
                      value={doMax}
                      onChange={(e) => setDoMax(e.target.value)}
                      disabled={!enabled || isBusy}
                    />
                  </div>
                </div>
              </div>

              <p className="alert-hint-text" style={{ marginTop: -2 }}>
                {t('alerts.syncDashboardHint')}
              </p>

              {/* Sensor Offline Detection */}
              <div className="alert-range-group">
                <div className="alert-range-header">
                  <label className="alert-inline-check">
                    <input
                      type="checkbox"
                      checked={offlineEnabled}
                      onChange={(e) => setOfflineEnabled(e.target.checked)}
                      disabled={!enabled || isBusy}
                    />
                    <WifiOff size={15} />
                    <span>{t('alerts.offlineTitle')}</span>
                  </label>
                </div>
                {offlineEnabled && (
                  <div className="alert-offline-row">
                    <label htmlFor="alert-offline-minutes">{t('alerts.offlineMinutesLabel')}</label>
                    <div className="alert-offline-input-wrap">
                      <input
                        id="alert-offline-minutes"
                        type="number"
                        min="15"
                        max="1440"
                        step="5"
                        value={offlineMinutes}
                        onChange={(e) => setOfflineMinutes(e.target.value)}
                        disabled={!enabled || isBusy}
                        required
                      />
                      <span>{t('alerts.minutesUnit')}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Repeat Policy (default 0 = send once per incident) */}
              <div className="alert-range-group">
                <div className="alert-range-header">
                  <span className="alert-range-title">
                    <Clock size={15} />
                    <span>{t('alerts.repeatTitle')}</span>
                  </span>
                </div>
                <select
                  className="alert-select"
                  value={repeatMinutes}
                  onChange={(e) => setRepeatMinutes(e.target.value)}
                  disabled={!enabled || isBusy}
                >
                  <option value="0">{t('alerts.repeatOnce')}</option>
                  <option value="30">{t('alerts.repeat30')}</option>
                  <option value="60">{t('alerts.repeat60')}</option>
                  <option value="120">{t('alerts.repeat120')}</option>
                  <option value="360">{t('alerts.repeat360')}</option>
                </select>
                <p className="alert-hint-text">{t('alerts.repeatHint')}</p>
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="alert-actions-row">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleResetDefaults}
                disabled={isBusy}
              >
                <RotateCcw size={15} />
                <span>{t('alerts.resetBtn')}</span>
              </button>

              {!config.isMockEnabled && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleSendTest}
                  disabled={isBusy || !hasLinkedLine}
                  title={!hasLinkedLine ? t('alerts.errLineNotLinked') : undefined}
                >
                  <Send size={15} />
                  <span>{testing ? t('login.processing') : t('alerts.testBtn')}</span>
                </button>
              )}

              <button type="submit" className="btn btn-primary" disabled={isBusy || alertSettingsLoading}>
                <span>{saving ? t('login.processing') : t('alerts.saveBtn')}</span>
              </button>
            </div>
          </form>

          {/* Recent Delivery History */}
          {!config.isMockEnabled && (
            <div className="alert-logs-section">
              <div className="alert-logs-head">
                <h4>{t('alerts.historyTitle')}</h4>
                <span>{alertLogs.length}</span>
              </div>
              {alertSettingsLoading ? (
                <p className="alert-logs-empty">{t('login.processing')}</p>
              ) : alertLogs.length === 0 ? (
                <p className="alert-logs-empty">{t('alerts.historyEmpty')}</p>
              ) : (
                <ul className="alert-logs-list">
                  {alertLogs.slice(0, 8).map((log) => (
                    <li key={log.id} className="alert-log-item">
                      <div className="alert-log-top">
                        <span className={`alert-log-badge ${log.alert_type}`}>
                          {log.alert_type === 'water_alert'
                            ? t('alerts.typeWater')
                            : log.alert_type === 'sensor_offline'
                              ? t('alerts.typeOffline')
                              : t('alerts.typeTest')}
                        </span>
                        <span className={`alert-log-status ${log.delivery_status}`}>
                          {log.delivery_status === 'sent'
                            ? t('alerts.statusSent')
                            : t('alerts.statusFailed')}
                        </span>
                        <span className="alert-log-time">
                          {formatHistoryTimestamp(log.created_at, language)}
                        </span>
                      </div>
                      <p className="alert-log-summary">{log.summary}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
