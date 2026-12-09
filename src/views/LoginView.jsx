import React, { useState, useEffect } from 'react';
import { Droplets, Sparkles, Eye, EyeOff, ArrowLeft, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import config from '../config';

export default function LoginView() {
  const {
    t,
    login,
    signUp,
    requestPasswordReset,
    completePasswordReset,
    isPasswordRecovery,
    authNotice,
    clearAuthNotice,
    mfaRequired,
    mfaPendingEmail,
    verifyMfaLogin,
    cancelMfaLogin,
  } = useApp();

  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'forgot' | 'reset' | 'mfa'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isPasswordRecovery) {
      setMode('reset');
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [isPasswordRecovery]);

  useEffect(() => {
    if (mfaRequired) {
      setMode('mfa');
      setMfaCode('');
      setErrorMsg('');
      setSuccessMsg('');
    } else if (mode === 'mfa') {
      setMode('signin');
    }
  }, [mfaRequired]);

  const translateAuthError = (code) => {
    switch (code) {
      case 'fill_all':
        return t('alert.fillAll');
      case 'invalid_credentials':
        return t('login.invalidCredentials');
      case 'pending_approval':
        return t('login.pendingApproval');
      case 'account_rejected':
        return t('login.accountRejected');
      case 'profile_not_found':
        return t('login.profileNotFound');
      case 'email_not_confirmed':
        return t('login.emailNotConfirmed');
      case 'email_already_registered':
        return t('login.emailAlreadyRegistered');
      case 'weak_password':
        return t('login.weakPassword');
      case 'invalid_email':
        return t('login.invalidEmail');
      case 'rate_limited':
        return t('login.rateLimited');
      case 'password_mismatch':
        return t('login.passwordMismatch');
      case 'mfa_invalid_code':
        return t('mfa.invalidCode');
      default:
        return code || t('login.authFailed');
    }
  };

  useEffect(() => {
    if (authNotice) {
      setErrorMsg(translateAuthError(authNotice));
      clearAuthNotice();
    }
  }, [authNotice]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  const fillQuickDemo = (role) => {
    setErrorMsg('');
    setSuccessMsg('');
    if (role === 'admin') {
      setEmail('admin@hydro.com');
      setPassword('admin');
    } else {
      setEmail('somsri@hydro.com');
      setPassword('user123');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');
    setSuccessMsg('');

    setIsSubmitting(true);
    try {
      if (mode === 'mfa') {
        if (mfaCode.trim().length !== 6) {
          setErrorMsg(t('mfa.invalidCode'));
          return;
        }
        const result = await verifyMfaLogin(mfaCode);
        if (!result?.ok) {
          setErrorMsg(translateAuthError(result?.error));
        }
        return;
      }

      if (mode === 'signin') {
        if (!email.trim() || !password) {
          setErrorMsg(t('alert.fillAll'));
          return;
        }
        const result = await login(email, password);
        if (!result?.ok) {
          setErrorMsg(translateAuthError(result?.error));
        }
        return;
      }

      if (mode === 'signup') {
        if (!fullName.trim() || !email.trim() || !password || !confirmPassword) {
          setErrorMsg(t('alert.fillAll'));
          return;
        }
        if (password.length < 6) {
          setErrorMsg(t('login.weakPassword'));
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg(t('login.passwordMismatch'));
          return;
        }
        const result = await signUp({ fullName, email, password });
        if (!result?.ok) {
          setErrorMsg(translateAuthError(result?.error));
          return;
        }
        if (result.status === 'confirm_email') {
          setSuccessMsg(t('login.signupConfirmEmail'));
          setFullName('');
          setPassword('');
          setConfirmPassword('');
        } else if (result.status === 'approved_ready_to_login') {
          setSuccessMsg(t('login.signupReadyToLogin'));
          setFullName('');
          setPassword('');
          setConfirmPassword('');
          setMode('signin');
        } else if (result.status === 'pending_approval') {
          setSuccessMsg(t('login.signupPendingSuccess'));
          setFullName('');
          setPassword('');
          setConfirmPassword('');
        }
        return;
      }

      if (mode === 'forgot') {
        if (!email.trim()) {
          setErrorMsg(t('alert.fillAll'));
          return;
        }
        const result = await requestPasswordReset(email);
        if (!result?.ok) {
          setErrorMsg(translateAuthError(result?.error));
          return;
        }
        setSuccessMsg(t('login.resetEmailSent'));
        return;
      }

      if (mode === 'reset') {
        if (!password || !confirmPassword) {
          setErrorMsg(t('alert.fillAll'));
          return;
        }
        if (password.length < 6) {
          setErrorMsg(t('login.weakPassword'));
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg(t('login.passwordMismatch'));
          return;
        }
        const result = await completePasswordReset(password);
        if (!result?.ok) {
          setErrorMsg(translateAuthError(result?.error));
          return;
        }
        setSuccessMsg(t('login.passwordUpdated'));
        setPassword('');
        setConfirmPassword('');
        setMode('signin');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const titleText =
    mode === 'mfa'
      ? t('mfa.loginTitle')
      : mode === 'signup'
        ? t('login.signupTitle')
        : mode === 'forgot'
          ? t('login.forgotTitle')
          : mode === 'reset'
            ? t('login.resetTitle')
            : t('login.welcome');

  return (
    <div id="login-view" className="view active" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="glass-card login-card">
        <div className="logo-box">
          {mode === 'mfa' ? (
            <ShieldCheck className="logo-icon" size={30} strokeWidth={2.2} />
          ) : (
            <Droplets className="logo-icon" size={30} strokeWidth={2.2} />
          )}
        </div>

        <h1 className="gradient-text" style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.02em', marginBottom: '8px' }}>
          {titleText}
        </h1>

        <p
          className="subtitle"
          style={{ fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '20px' }}
          dangerouslySetInnerHTML={{ __html: t('login.subtitle') }}
        />

        {/* Tab switcher for Sign In / Sign Up */}
        {(mode === 'signin' || mode === 'signup') && (
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`auth-tab ${mode === 'signin' ? 'active' : ''}`}
              onClick={() => switchMode('signin')}
            >
              {t('login.tabSignIn')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => switchMode('signup')}
            >
              {t('login.tabSignUp')}
            </button>
          </div>
        )}

        {/* Quick Demo Credentials Bar (shown ONLY in offline mock mode) */}
        {config.isMockEnabled && mode === 'signin' && (
          <div className="demo-bar">
            <button type="button" className="btn btn-ghost" onClick={() => fillQuickDemo('admin')}>
              <Sparkles size={13} style={{ color: '#f472b6' }} /> Demo: Admin
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => fillQuickDemo('user')}>
              <Sparkles size={13} style={{ color: 'var(--primary)' }} /> Demo: Staff
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === 'mfa' && (
            <>
              <div className="mfa-login-hint">
                <p>{t('mfa.loginPrompt')}</p>
                {mfaPendingEmail && <strong>{mfaPendingEmail}</strong>}
              </div>
              <div className="input-group">
                <label className="auth-label" htmlFor="login-mfa-otp">
                  {t('mfa.otpLabel')}
                </label>
                <input
                  type="text"
                  id="login-mfa-otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  placeholder="000000"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  className="glass-input mfa-otp-input"
                />
              </div>
            </>
          )}

          {mode === 'signup' && (
            <div className="input-group">
              <label className="auth-label" htmlFor="signup-name">
                {t('users.name')}
              </label>
              <input
                type="text"
                id="signup-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t('login.fullNamePlaceholder')}
                required
                autoComplete="name"
                className="glass-input"
              />
            </div>
          )}

          {(mode === 'signin' || mode === 'signup' || mode === 'forgot') && (
            <div className="input-group">
              <label className="auth-label" htmlFor="login-email">
                {t('login.email')}
              </label>
              <input
                type={config.isMockEnabled && mode === 'signin' ? 'text' : 'email'}
                id="login-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('login.emailPlaceholder')}
                required
                autoComplete="email"
                className="glass-input"
              />
            </div>
          )}

          {(mode === 'signin' || mode === 'signup' || mode === 'reset') && (
            <div className="input-group">
              <div className="auth-label-row">
                <label className="auth-label" htmlFor="login-password" style={{ marginBottom: 0 }}>
                  {mode === 'reset' ? t('login.newPassword') : t('login.password')}
                </label>
                {mode === 'signin' && !config.isMockEnabled && (
                  <button
                    type="button"
                    className="auth-link-btn"
                    onClick={() => switchMode('forgot')}
                  >
                    {t('login.forgotLink')}
                  </button>
                )}
              </div>
              <div className="password-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="login-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'signup' || mode === 'reset'
                      ? t('login.passwordMinPlaceholder')
                      : t('login.passwordPlaceholder')
                  }
                  required
                  minLength={mode === 'signup' || mode === 'reset' ? 6 : undefined}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  className="glass-input"
                  style={{ paddingRight: '42px' }}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}

          {(mode === 'signup' || mode === 'reset') && (
            <div className="input-group">
              <label className="auth-label" htmlFor="confirm-password">
                {t('login.confirmPassword')}
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                id="confirm-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t('login.confirmPasswordPlaceholder')}
                required
                minLength={6}
                autoComplete="new-password"
                className="glass-input"
              />
            </div>
          )}

          {errorMsg && (
            <div className="auth-alert error" role="alert">
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="auth-alert success" role="status">
              <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            style={{ marginTop: '6px' }}
            disabled={isSubmitting || (mode === 'mfa' && mfaCode.length !== 6)}
          >
            <span id="login-btn-text">
              {isSubmitting
                ? t('login.processing')
                : mode === 'mfa'
                  ? t('mfa.verifyLoginBtn')
                  : mode === 'signup'
                    ? t('login.signupButton')
                    : mode === 'forgot'
                      ? t('login.forgotButton')
                      : mode === 'reset'
                        ? t('login.resetButton')
                        : t('login.button')}
            </span>
          </button>

          {mode === 'mfa' && (
            <button
              type="button"
              className="btn btn-ghost btn-block"
              style={{ marginTop: '10px', height: '40px' }}
              disabled={isSubmitting}
              onClick={async () => {
                setErrorMsg('');
                setMfaCode('');
                await cancelMfaLogin();
              }}
            >
              <ArrowLeft size={15} /> {t('login.backToSignIn')}
            </button>
          )}

          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              className="btn btn-ghost btn-block"
              style={{ marginTop: '10px', height: '40px' }}
              onClick={() => switchMode('signin')}
            >
              <ArrowLeft size={15} /> {t('login.backToSignIn')}
            </button>
          )}
        </form>

        <p className="terms" style={{ marginTop: '18px', fontSize: '12px', color: 'var(--text-muted)' }}>
          {t('login.adminHint')}
        </p>
      </div>
    </div>
  );
}
