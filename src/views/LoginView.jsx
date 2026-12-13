import React, { useState, useEffect } from 'react';
import {
  Droplets,
  Sparkles,
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import config from '../config';

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.29a7.21 7.21 0 0 1 0-4.58V6.62H1.28a12 12 0 0 0 0 10.76l4-3.09z" />
      <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.09C6.23 6.87 8.88 4.76 12 4.76z" />
    </svg>
  );
}

function LineIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"
      />
    </svg>
  );
}

export default function LoginView() {
  const {
    t,
    login,
    loginWithGoogle,
    loginWithLine,
    recheckLineApproval,
    clearLinePendingState,
    lineAuthLoading,
    linePendingState,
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
      case 'google_not_enabled':
        return t('social.googleNotEnabled');
      case 'oauth_cancelled':
        return t('social.oauthCancelled');
      case 'line_not_configured':
        return t('social.lineNotConfigured');
      case 'line_server_not_configured':
        return t('social.lineServerNotConfigured');
      case 'line_db_not_migrated':
        return t('social.lineDbNotMigrated');
      case 'line_openid_missing':
        return t('social.lineOpenIdMissing');
      case 'line_api_unavailable':
        return t('social.lineApiUnavailable');
      case 'invalid_line_token':
        return t('social.invalidLineToken');
      case 'line_auth_failed':
      case 'line_session_failed':
        return t('social.lineAuthFailed');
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

  const handleGoogleLogin = async () => {
    if (isSubmitting || lineAuthLoading) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsSubmitting(true);
    try {
      const result = await loginWithGoogle();
      if (!result?.ok) {
        setErrorMsg(translateAuthError(result?.error));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLineLogin = async () => {
    if (isSubmitting || lineAuthLoading) return;
    setErrorMsg('');
    setSuccessMsg('');
    const result = await loginWithLine();
    if (!result?.ok && result?.error !== 'pending_approval' && result?.error !== 'account_rejected') {
      setErrorMsg(translateAuthError(result?.error));
    }
  };

  const handleRecheckLine = async () => {
    if (lineAuthLoading) return;
    setErrorMsg('');
    const result = await recheckLineApproval();
    if (!result?.ok && result?.error !== 'pending_approval' && result?.error !== 'account_rejected') {
      setErrorMsg(translateAuthError(result?.error));
    }
  };

  const titleText =
    linePendingState
      ? t('social.linePendingTitle')
      : mode === 'mfa'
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

        {/* LINE LIFF Auto-Login Loading State (never mask 2FA or password reset forms) */}
        {mode !== 'mfa' && mode !== 'reset' && lineAuthLoading && !linePendingState ? (
          <div className="line-loading-state">
            <RefreshCw size={22} className="spin-icon" style={{ color: '#06C755' }} />
            <p>{t('social.lineVerifying')}</p>
          </div>
        ) : mode !== 'mfa' && mode !== 'reset' && linePendingState ? (
          <div className="line-pending-card">
            <div className="line-pending-profile">
              {linePendingState.lineProfile?.pictureUrl ? (
                <img
                  src={linePendingState.lineProfile.pictureUrl}
                  alt={linePendingState.lineProfile?.name || 'LINE'}
                  className="line-pending-avatar"
                />
              ) : (
                <div className="line-pending-avatar fallback">
                  <LineIcon />
                </div>
              )}
              <div>
                <strong>{linePendingState.lineProfile?.name || 'LINE User'}</strong>
                <span className="provider-badge line">LINE</span>
              </div>
            </div>

            <div className={`auth-alert ${linePendingState.status === 'account_rejected' ? 'error' : 'info'}`}>
              {linePendingState.status === 'account_rejected' ? (
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              ) : (
                <Clock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              )}
              <span>
                {linePendingState.status === 'account_rejected'
                  ? t('login.accountRejected')
                  : linePendingState.isNewRequest
                    ? t('social.linePendingCreated')
                    : t('social.linePendingWaiting')}
              </span>
            </div>

            {errorMsg && (
              <div className="auth-alert error" role="alert">
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{errorMsg}</span>
              </div>
            )}

            {linePendingState.status !== 'account_rejected' && (
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={handleRecheckLine}
                disabled={lineAuthLoading}
              >
                <RefreshCw size={15} className={lineAuthLoading ? 'spin-icon' : ''} />
                <span>{lineAuthLoading ? t('login.processing') : t('social.lineRecheckBtn')}</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-block"
              style={{ marginTop: 10, height: 40 }}
              onClick={() => {
                setErrorMsg('');
                clearLinePendingState();
              }}
            >
              <ArrowLeft size={15} /> {t('login.backToSignIn')}
            </button>
          </div>
        ) : (
          <>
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

        {/* Social Sign In: Google (Gmail) & LINE (LIFF) */}
        {mode === 'signin' && !config.isMockEnabled && (
          <div className="social-auth-section">
            <div className="social-divider">
              <span>{t('social.orContinueWith')}</span>
            </div>
            <div className="social-login-group">
              <button
                type="button"
                className="btn btn-social-google btn-block"
                onClick={handleGoogleLogin}
                disabled={isSubmitting || lineAuthLoading}
              >
                <GoogleIcon />
                <span>{t('social.signInGoogle')}</span>
              </button>
              <button
                type="button"
                className="btn btn-social-line btn-block"
                onClick={handleLineLogin}
                disabled={isSubmitting || lineAuthLoading}
              >
                <LineIcon />
                <span>{t('social.signInLine')}</span>
              </button>
            </div>
          </div>
        )}
          </>
        )}

        <p className="terms" style={{ marginTop: '18px', fontSize: '12px', color: 'var(--text-muted)' }}>
          {t('login.adminHint')}
        </p>
      </div>
    </div>
  );
}
