import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  Copy,
  Check,
  KeyRound,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import config from '../config';

export default function TwoFactorModal() {
  const {
    t,
    mfaEnabled,
    isMfaModalOpen,
    setIsMfaModalOpen,
    startMfaEnrollment,
    confirmMfaEnrollment,
    disableMfa,
  } = useApp();

  const [enrollment, setEnrollment] = useState(null); // { factorId, qrCode, secret, uri }
  const [otpCode, setOtpCode] = useState('');
  const [showDisableConfirm, setShowDisableConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!isMfaModalOpen) {
      setEnrollment(null);
      setOtpCode('');
      setShowDisableConfirm(false);
      setCopied(false);
      setErrorMsg('');
      setSuccessMsg('');
      setIsBusy(false);
    }
  }, [isMfaModalOpen]);

  if (!isMfaModalOpen) return null;

  const handleClose = () => {
    if (isBusy) return;
    setIsMfaModalOpen(false);
  };

  const handleStartEnroll = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsBusy(true);
    try {
      const res = await startMfaEnrollment();
      if (!res?.ok) {
        setErrorMsg(res?.error === 'mock_mode' ? t('mfa.mockNotice') : t('mfa.enrollFailed'));
        return;
      }
      setEnrollment(res.data);
      setOtpCode('');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmEnroll = async (e) => {
    e.preventDefault();
    if (!enrollment?.factorId || isBusy) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsBusy(true);
    try {
      const res = await confirmMfaEnrollment(enrollment.factorId, otpCode);
      if (!res?.ok) {
        setErrorMsg(t('mfa.invalidCode'));
        return;
      }
      setEnrollment(null);
      setOtpCode('');
      setSuccessMsg(t('mfa.enabledSuccess'));
    } finally {
      setIsBusy(false);
    }
  };

  const handleDisable = async (e) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsBusy(true);
    try {
      const res = await disableMfa(otpCode);
      if (!res?.ok) {
        setErrorMsg(res?.error === 'mfa_invalid_code' ? t('mfa.invalidCode') : t('mfa.disableFailed'));
        return;
      }
      setShowDisableConfirm(false);
      setOtpCode('');
      setSuccessMsg(t('mfa.disabledSuccess'));
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopySecret = async () => {
    if (!enrollment?.secret) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { }
  };

  const handleOtpInput = (val) => {
    setOtpCode(val.replace(/\D/g, '').slice(0, 6));
  };

  return (
    <div
      className="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="glass-card modal-content" style={{ width: 480 }}>
        <div className="modal-header">
          <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={20} style={{ color: mfaEnabled ? 'var(--ok, #10b981)' : 'var(--primary)' }} />
            <span>{t('mfa.modalTitle')}</span>
          </h3>
          <button type="button" className="close-btn" onClick={handleClose}>
            <X size={20} />
          </button>
        </div>

        <div className="mfa-modal-body">
          {config.isMockEnabled ? (
            <div className="mfa-status-box inactive">
              <ShieldAlert size={18} />
              <span>{t('mfa.mockNotice')}</span>
            </div>
          ) : (
            <>
              <div className={`mfa-status-box ${mfaEnabled ? 'active' : 'inactive'}`}>
                {mfaEnabled ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
                <div>
                  <strong>{mfaEnabled ? t('mfa.statusEnabled') : t('mfa.statusDisabled')}</strong>
                  <p>{mfaEnabled ? t('mfa.statusEnabledDesc') : t('mfa.statusDisabledDesc')}</p>
                </div>
              </div>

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

              {/* Case 1: Not enabled & not yet enrolling */}
              {!mfaEnabled && !enrollment && (
                <div className="mfa-action-panel">
                  <p className="mfa-helper-text">{t('mfa.supportedAppsHint')}</p>
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    onClick={handleStartEnroll}
                    disabled={isBusy}
                  >
                    <KeyRound size={16} />
                    <span>{isBusy ? t('login.processing') : t('mfa.startSetup')}</span>
                  </button>
                </div>
              )}

              {/* Case 2: Enrolling — show QR code + secret + 6-digit verify form */}
              {!mfaEnabled && enrollment && (
                <form onSubmit={handleConfirmEnroll} className="mfa-enroll-form">
                  <p className="mfa-step-label">{t('mfa.step1Scan')}</p>
                  {enrollment.qrCode && (
                    <div className="mfa-qr-wrap">
                      <div className="mfa-qr-box">
                        <img src={enrollment.qrCode} alt="2FA QR Code" />
                      </div>
                    </div>
                  )}

                  {enrollment.secret && (
                    <div className="mfa-secret-block">
                      <span className="mfa-secret-label">{t('mfa.setupKeyLabel')}</span>
                      <div className="mfa-secret-row">
                        <code className="mfa-secret-code">{enrollment.secret}</code>
                        <button
                          type="button"
                          className="btn btn-ghost mfa-copy-btn"
                          onClick={handleCopySecret}
                        >
                          {copied ? <Check size={14} /> : <Copy size={14} />}
                          <span>{copied ? t('mfa.copied') : t('mfa.copy')}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="mfa-backup-warning">{t('mfa.backupWarning')}</p>

                  <div className="form-group">
                    <label htmlFor="mfa-enroll-otp">{t('mfa.step2EnterCode')}</label>
                    <input
                      id="mfa-enroll-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="000000"
                      value={otpCode}
                      onChange={(e) => handleOtpInput(e.target.value)}
                      required
                      maxLength={6}
                      className="glass-input mfa-otp-input"
                    />
                  </div>

                  <div className="modal-actions" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        setEnrollment(null);
                        setOtpCode('');
                        setErrorMsg('');
                      }}
                      disabled={isBusy}
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={isBusy || otpCode.length !== 6}
                    >
                      {isBusy ? t('login.processing') : t('mfa.verifyAndEnable')}
                    </button>
                  </div>
                </form>
              )}

              {/* Case 3: Already enabled — allow disabling with 6-digit OTP verification */}
              {mfaEnabled && !showDisableConfirm && (
                <div className="mfa-action-panel">
                  <button
                    type="button"
                    className="btn btn-ghost btn-block"
                    style={{ color: '#f87171', borderColor: 'rgba(248, 113, 113, 0.35)' }}
                    onClick={() => {
                      setShowDisableConfirm(true);
                      setOtpCode('');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                  >
                    {t('mfa.disableButton')}
                  </button>
                </div>
              )}

              {mfaEnabled && showDisableConfirm && (
                <form onSubmit={handleDisable} className="mfa-enroll-form">
                  <p className="mfa-helper-text">{t('mfa.disableConfirmPrompt')}</p>
                  <div className="form-group">
                    <label htmlFor="mfa-disable-otp">{t('mfa.otpLabel')}</label>
                    <input
                      id="mfa-disable-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="000000"
                      value={otpCode}
                      onChange={(e) => handleOtpInput(e.target.value)}
                      required
                      maxLength={6}
                      className="glass-input mfa-otp-input"
                    />
                  </div>
                  <div className="modal-actions" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        setShowDisableConfirm(false);
                        setOtpCode('');
                        setErrorMsg('');
                      }}
                      disabled={isBusy}
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      style={{ background: '#ef4444', borderColor: '#ef4444' }}
                      disabled={isBusy || otpCode.length !== 6}
                    >
                      {isBusy ? t('login.processing') : t('mfa.confirmDisable')}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
