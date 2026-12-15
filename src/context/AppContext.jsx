import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { translations } from '../i18n/translations';
import { generateInitialHistory } from '../utils/calculations';
import { config } from '../config';
import {
  getSupabaseHospitals,
  getSupabaseStations,
  insertSupabaseStation,
  updateSupabaseStation,
  deleteSupabaseStation,
  mapStationsToDevices,
  resolveStationMode,
  isTestStation,
  getSupabaseMeasurements,
  subscribeToSupabaseMeasurements,
  getSupabaseManualMeasurements,
  insertSupabaseManualMeasurement,
  updateSupabaseManualMeasurement,
  deleteSupabaseManualMeasurement,
  subscribeToSupabaseManualMeasurements,
  getSupabaseUserProfiles,
  insertSupabaseUserProfile,
  updateSupabaseUserProfile,
  deleteSupabaseUserProfile,
  getSupabaseLogs,
  insertSupabaseLog,
  getSupabaseSession,
  onSupabaseAuthStateChange,
  signInWithSupabase,
  signInWithGoogleSupabase,
  verifySupabaseOtpToken,
  signUpWithSupabase,
  signOutFromSupabase,
  sendSupabasePasswordReset,
  updateSupabasePassword,
  getSupabaseMyProfile,
  getSupabaseMfaStatus,
  enrollSupabaseTotp,
  verifySupabaseMfaChallenge,
  unenrollSupabaseMfaFactor,
  DEFAULT_USER_ALERT_SETTINGS,
  getSupabaseMyAlertSettings,
  upsertSupabaseMyAlertSettings,
  getSupabaseMyAlertLogs,
  invokeLineAlertAction,
  DEFAULT_DISPLAY_THRESHOLDS,
  normalizeDisplayThresholds,
  validateDisplayThresholds,
  mergeAfterThresholds,
  getSupabaseMyDisplayThresholds,
  saveSupabaseMyDisplayThresholds,
  getSupabaseTreatmentUnits,
  insertSupabaseTreatmentUnit,
  updateSupabaseTreatmentUnit,
  deleteSupabaseTreatmentUnit,
} from '../services/supabaseClient';
import {
  parseRequestedViewFromUrl,
  parseRequestedUnitFromUrl,
  clearDeepLinkParamsFromUrl,
  shouldAutoInitLineOnLoad,
  initLineLiff,
  triggerLineLogin,
  getLineIdToken,
  logoutLineLiff,
  exchangeLineTokenWithServer,
} from '../services/lineAuth';
import {
  buildVirtualDefaultUnit,
  filterDevicesForUnit,
  filterRecordsForUnit,
  computeTreatmentUnitSummaries,
} from '../utils/treatmentUnits';

const AppContext = createContext(null);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function mapSupabaseAuthError(error) {
  const msg = String(error?.message || '').toLowerCase();
  if (msg.includes('invalid login credentials')) return 'invalid_credentials';
  if (msg.includes('email not confirmed')) return 'email_not_confirmed';
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'email_already_registered';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests') || error?.status === 429) {
    return 'rate_limited';
  }
  if (msg.includes('password') && (msg.includes('6') || msg.includes('short') || msg.includes('weak'))) {
    return 'weak_password';
  }
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return 'invalid_email';
  }
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider')) {
    return 'google_not_enabled';
  }
  return error?.message || 'auth_failed';
}

const DEFAULT_DEVICES = [
  { id: 1, name: 'Main Pump House', responsible: 'Somchai Jaidee', status: 'active', loc: 'Bangkok Hospital' },
  { id: 2, name: 'Treatment Tank B', responsible: 'Somsri Rakdee', status: 'active', loc: 'Siriraj Hospital' },
  { id: 3, name: 'Outlet Sensor', responsible: 'John Doe', status: 'maintenance', loc: 'Chula Hospital' },
];

const DEFAULT_USERS = [
  { id: 1, name: 'System Super Admin', email: 'admin@hydro.com', role: 'superadmin', hospitalId: 1, hospital: 'pranangklao' },
  { id: 2, name: 'Somsri Operation', email: 'somsri@hydro.com', role: 'user', hospitalId: 1, hospital: 'pranangklao' },
  { id: 3, name: 'Engineer Team', email: 'eng@hydro.com', role: 'user', hospitalId: 1, hospital: 'pranangklao' },
];

const DEFAULT_PENDING = [
  {
    id: 101,
    name: 'Narin Operator',
    email: 'narin.signup@hydro.com',
    hospital: 'pranangklao',
    requestedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 102,
    name: 'Lalita Lab Team',
    email: 'lalita.signup@hydro.com',
    hospital: 'pranangklao',
    requestedAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
  },
];

const DEFAULT_LOGS = [
  {
    id: 'local-log-1',
    timestamp: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    type: 'SYSTEM',
    message: 'HydroMonitor system initialized.',
  },
];

export function AppProvider({ children }) {
  // Language & Theme
  const [language, setLanguage] = useState(
    () => localStorage.getItem('lang') || config.defaultLang || 'th'
  );
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

  // Auth state: in live mode, always verified from Supabase Auth JWT session (never trusted from localStorage)
  const [user, setUser] = useState(() => {
    if (!config.isMockEnabled) return null;
    try {
      const saved = localStorage.getItem('hydroUser');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authSession, setAuthSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(() => !config.isMockEnabled);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [authNotice, setAuthNotice] = useState('');

  // Multi-Factor Authentication (2FA / TOTP)
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState(null);
  const [mfaPendingProfile, setMfaPendingProfile] = useState(null);
  const [isMfaModalOpen, setIsMfaModalOpen] = useState(false);
  const [mfaBannerDismissed, setMfaBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('hydroMfaBannerDismissed') === '1';
    } catch {
      return false;
    }
  });

  // LINE LIFF & Social Auth state
  const [lineAuthLoading, setLineAuthLoading] = useState(false);
  const [linePendingState, setLinePendingState] = useState(null); // { status, isNewRequest, lineProfile } | null
  const requestedViewRef = useRef(
    typeof window !== 'undefined'
      ? parseRequestedViewFromUrl(window.location.search, window.location.hash)
      : null
  );
  const lineAutoInitAttemptedRef = useRef(false);

  // Per-user LINE Alert settings & logs
  const [isAlertModalOpen, setIsAlertModalOpen] = useState(false);
  const [alertSettings, setAlertSettings] = useState(() => ({ ...DEFAULT_USER_ALERT_SETTINGS }));
  const [alertLogs, setAlertLogs] = useState([]);
  const [alertSettingsLoading, setAlertSettingsLoading] = useState(false);
  const [alertDbMissing, setAlertDbMissing] = useState(false);
  const [alertLinkBanner, setAlertLinkBanner] = useState(null); // { type: 'success' | 'error', code: string } | null
  const lineLinkProcessedRef = useRef(false);

  // Per-user Display Standard Thresholds (Dashboard + History Chart + 3D View)
  const [displayThresholds, setDisplayThresholds] = useState(() => ({ ...DEFAULT_DISPLAY_THRESHOLDS }));
  const displayThresholdsRef = useRef(displayThresholds);
  useEffect(() => {
    displayThresholdsRef.current = displayThresholds;
  }, [displayThresholds]);
  const [isThresholdsModalOpen, setIsThresholdsModalOpen] = useState(false);
  const [thresholdsModalFocus, setThresholdsModalFocus] = useState(null); // 'after' | 'before' | null

  // Treatment Units (pair pre <-> post stations per treatment plant)
  const [rawTreatmentUnits, setRawTreatmentUnits] = useState(() => {
    if (!config.isMockEnabled) return [];
    try {
      const saved = localStorage.getItem('hydroTreatmentUnits');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });
  const [treatmentUnitsDbMissing, setTreatmentUnitsDbMissing] = useState(false);
  const [activeUnitId, setActiveUnitIdState] = useState(() => {
    if (typeof window !== 'undefined') {
      const urlUnit = parseRequestedUnitFromUrl(window.location.search, window.location.hash);
      if (urlUnit !== null) return urlUnit;
    }
    try {
      const saved = localStorage.getItem('hydroActiveUnitId');
      if (saved && /^\d+$/.test(saved)) return Number(saved);
      if (saved) return saved;
    } catch { }
    return null;
  });

  const setActiveUnitId = useCallback((nextId) => {
    setActiveUnitIdState(nextId);
    try {
      if (nextId !== null && nextId !== undefined) {
        localStorage.setItem('hydroActiveUnitId', String(nextId));
      } else {
        localStorage.removeItem('hydroActiveUnitId');
      }
    } catch { }
  }, []);

  // Navigation
  const [currentView, setCurrentView] = useState('dashboard');

  // Supabase metadata & refs
  const [hospitals, setHospitals] = useState([
    { hospital_id: 1, hospital_name: config.hospitalName },
  ]);
  const [hospitalName, setHospitalName] = useState(config.hospitalName);
  const [supabaseError, setSupabaseError] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);
  const stationMapRef = useRef({});
  const hospitalMapRef = useRef({});
  const usersFetchPromiseRef = useRef(null);
  const recentManualIdsRef = useRef(new Set());
  const skipNextSessionVerifyRef = useRef(false);
  const isSigningUpRef = useRef(false);
  const userRef = useRef(user);
  const languageRef = useRef(language);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  // History & Analysis
  const [historyViewMode, setHistoryViewMode] = useState('daily');

  // Real sensor readings from friend's `measurement_data` (read-only)
  const [sensorHistory, setSensorHistory] = useState([]);

  // Manual readings from `manual_measurements` (live mode) or mock history (mock mode)
  const [manualHistory, setManualHistory] = useState(() => {
    if (!config.isMockEnabled) return [];
    try {
      const saved = localStorage.getItem('historyData');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return generateInitialHistory();
    } catch {
      return generateInitialHistory();
    }
  });

  // Combined history data sorted newest-first (manual precedes sensor on identical timestamp so explicit overrides win)
  const historyData = useMemo(() => {
    if (config.isMockEnabled) return manualHistory;
    if (manualHistory.length === 0) return sensorHistory;
    if (sensorHistory.length === 0) return manualHistory;
    return [...sensorHistory, ...manualHistory].sort((a, b) => {
      const diff = (Date.parse(b?.timestamp) || 0) - (Date.parse(a?.timestamp) || 0);
      if (diff !== 0) return diff;
      return (b?.isManual ? 1 : 0) - (a?.isManual ? 1 : 0);
    });
  }, [sensorHistory, manualHistory]);

  // System Logs (`system_logs` in Supabase mode, localStorage in mock mode)
  const [logs, setLogs] = useState(() => {
    if (!config.isMockEnabled) return [];
    try {
      const parsed = JSON.parse(localStorage.getItem('systemLogs') || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch { }
    return DEFAULT_LOGS;
  });

  // Devices (read-only from friend's `station` table in live mode)
  const [devices, setDevices] = useState(() => {
    if (!config.isMockEnabled) return [];
    try {
      const saved = localStorage.getItem('hydroDevices');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return DEFAULT_DEVICES;
    } catch {
      return DEFAULT_DEVICES;
    }
  });

  // Users (`user_profiles` in Supabase mode, localStorage in mock mode)
  const [users, setUsers] = useState(() => {
    if (!config.isMockEnabled) return [];
    try {
      const saved = localStorage.getItem('hydroUsers');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return DEFAULT_USERS;
    } catch {
      return DEFAULT_USERS;
    }
  });

  // Pending signup requests (`user_profiles` with status='pending' in Supabase mode)
  const [pendingUsers, setPendingUsers] = useState(() => {
    if (!config.isMockEnabled) return [];
    try {
      const saved = localStorage.getItem('hydroPendingUsers');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return DEFAULT_PENDING;
    } catch {
      return DEFAULT_PENDING;
    }
  });

  const isAuthenticated = !!user && !isPasswordRecovery && !mfaRequired;
  const isSuperAdmin = user?.role === 'superadmin';
  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin';
  const isViewer = user?.role === 'viewer';
  const mfaPendingEmail = mfaPendingProfile?.email || '';

  // Effective treatment units: real rows from public.treatment_units, or 1 auto-synthesized virtual unit
  const treatmentUnits = useMemo(() => {
    if (rawTreatmentUnits.length > 0) return rawTreatmentUnits;
    const defaultName = language === 'th' ? 'สถานีบำบัดหลัก' : 'Main Treatment Unit';
    return [buildVirtualDefaultUnit(devices, defaultName)];
  }, [rawTreatmentUnits, devices, language]);

  const activeUnit = useMemo(() => {
    if (!treatmentUnits.length) return null;
    if (activeUnitId !== null && activeUnitId !== undefined) {
      const matched = treatmentUnits.find((u) => String(u.id) === String(activeUnitId));
      if (matched) return matched;
    }
    return treatmentUnits[0];
  }, [treatmentUnits, activeUnitId]);

  const unitDevices = useMemo(
    () => filterDevicesForUnit(devices, activeUnit, treatmentUnits),
    [devices, activeUnit, treatmentUnits]
  );

  const unitScopedHistory = useMemo(
    () =>
      filterRecordsForUnit({
        sensorHistory,
        manualHistory,
        activeUnit,
        allUnits: treatmentUnits,
        includeTestStations: false,
      }),
    [sensorHistory, manualHistory, activeUnit, treatmentUnits]
  );

  const unitSensorHistory = unitScopedHistory.sensorHistory;
  const unitManualHistory = unitScopedHistory.manualHistory;
  const unitHistoryData = unitScopedHistory.historyData;

  const unitSummaries = useMemo(
    () =>
      computeTreatmentUnitSummaries({
        units: treatmentUnits,
        devices,
        sensorHistory,
        manualHistory,
        displayThresholds,
      }),
    [treatmentUnits, devices, sensorHistory, manualHistory, displayThresholds]
  );

  // Document title & preferences sync
  useEffect(() => {
    if (config.appTitle) {
      document.title = config.appTitle;
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('lang', language);
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    localStorage.setItem('theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Persist user/data to localStorage ONLY in mock mode
  useEffect(() => {
    if (!config.isMockEnabled) {
      localStorage.removeItem('hydroUser');
      return;
    }
    if (user) {
      localStorage.setItem('hydroUser', JSON.stringify(user));
    } else {
      localStorage.removeItem('hydroUser');
    }
  }, [user]);

  useEffect(() => {
    if (config.isMockEnabled) localStorage.setItem('systemLogs', JSON.stringify(logs));
  }, [logs]);

  useEffect(() => {
    if (config.isMockEnabled) localStorage.setItem('historyData', JSON.stringify(manualHistory));
  }, [manualHistory]);

  useEffect(() => {
    if (config.isMockEnabled) localStorage.setItem('hydroDevices', JSON.stringify(devices));
  }, [devices]);

  useEffect(() => {
    if (config.isMockEnabled) localStorage.setItem('hydroTreatmentUnits', JSON.stringify(rawTreatmentUnits));
  }, [rawTreatmentUnits]);

  useEffect(() => {
    if (config.isMockEnabled) localStorage.setItem('hydroUsers', JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    if (config.isMockEnabled) localStorage.setItem('hydroPendingUsers', JSON.stringify(pendingUsers));
  }, [pendingUsers]);

  // Memoized translation & UI toggles
  const t = useCallback(
    (key) => translations[language]?.[key] || translations.en?.[key] || key,
    [language]
  );

  const toggleLanguage = useCallback(() => {
    setLanguage((prev) => (prev === 'th' ? 'en' : 'th'));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const addLog = useCallback(async (message, type = 'SYSTEM', persistToDb = true, actorOverride = null) => {
    const tempId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const actorEmail = actorOverride || userRef.current?.email || null;
    const newLog = {
      id: tempId,
      timestamp: new Date().toISOString(),
      type,
      message,
      actorEmail,
    };
    setLogs((prev) => [newLog, ...prev.slice(0, 199)]);

    if (!config.isMockEnabled && persistToDb) {
      const saved = await insertSupabaseLog({
        hospitalId: userRef.current?.hospitalId ?? 1,
        actorEmail,
        type,
        message,
      });
      if (saved?.id) {
        setLogs((prev) => prev.map((item) => (item.id === tempId ? saved : item)));
      }
    }
  }, []);

  const fetchUserDirectory = useCallback(async () => {
    if (usersFetchPromiseRef.current) return usersFetchPromiseRef.current;
    usersFetchPromiseRef.current = getSupabaseUserProfiles(hospitalMapRef.current).finally(() => {
      usersFetchPromiseRef.current = null;
    });
    return usersFetchPromiseRef.current;
  }, []);

  // 1. Initialize & subscribe to real Supabase Auth session (synchronous state updates only to avoid lock deadlocks)
  useEffect(() => {
    if (config.isMockEnabled) {
      setAuthLoading(false);
      return;
    }

    let cancelled = false;

    const initAuth = async () => {
      // Detect OAuth redirect error (e.g., user cancelled Google login consent screen)
      if (typeof window !== 'undefined') {
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(
          window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash
        );
        const oauthErr = searchParams.get('error') || hashParams.get('error');
        if (oauthErr) {
          setAuthNotice(oauthErr === 'access_denied' ? 'oauth_cancelled' : 'auth_failed');
          window.history.replaceState(null, '', window.location.pathname);
        }
      }

      const { session } = await getSupabaseSession();
      if (cancelled) return;
      setAuthSession(session);
      if (!session?.user) {
        setAuthLoading(false);
      }
    };

    initAuth();

    const unsubscribe = onSupabaseAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setAuthSession(session);
        setAuthLoading(false);
        return;
      }
      if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        setMfaRequired(false);
        setMfaEnabled(false);
        setMfaFactorId(null);
        setMfaPendingProfile(null);
        setIsMfaModalOpen(false);
        setAuthSession(null);
        setUser(null);
        setSensorHistory([]);
        setManualHistory([]);
        setDevices([]);
        setUsers([]);
        setPendingUsers([]);
        setLogs([]);
        setAuthLoading(false);
        return;
      }
      setAuthSession(session);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // 2. Verify user_profiles approval status whenever authSession changes (runs outside Auth lock)
  useEffect(() => {
    if (config.isMockEnabled) return;
    if (isPasswordRecovery) return;

    if (!authSession?.user) {
      setUser(null);
      setAuthLoading(false);
      return;
    }

    // Do not race with signUp() while a new account is being registered & signed out
    if (isSigningUpRef.current) {
      return;
    }

    // If login() just verified this user on this tick, skip duplicate fetch
    if (skipNextSessionVerifyRef.current) {
      skipNextSessionVerifyRef.current = false;
      setAuthLoading(false);
      return;
    }

    let cancelled = false;

    const verifyProfile = async () => {
      const { profile, error } = await getSupabaseMyProfile(authSession.user, hospitalMapRef.current);
      if (cancelled || isSigningUpRef.current) return;

      if (error || !profile) {
        await signOutFromSupabase();
        if (!cancelled) {
          setUser(null);
          setAuthNotice('profile_not_found');
          setAuthLoading(false);
        }
        return;
      }

      if (profile.status !== 'approved') {
        const notice = profile.status === 'rejected' ? 'account_rejected' : 'pending_approval';
        await signOutFromSupabase();
        if (!cancelled) {
          setUser(null);
          setAuthNotice(notice);
          setAuthLoading(false);
        }
        return;
      }

      const mfaStatus = await getSupabaseMfaStatus();
      if (cancelled || isSigningUpRef.current) return;

      if (mfaStatus.mfaRequired) {
        setLineAuthLoading(false);
        setLinePendingState(null);
        setMfaEnabled(true);
        setMfaFactorId(mfaStatus.factorId);
        setMfaPendingProfile(profile);
        setMfaRequired(true);
        setUser(null);
        setAuthLoading(false);
        return;
      }

      setMfaEnabled(mfaStatus.mfaEnabled);
      setMfaFactorId(mfaStatus.factorId);
      setMfaPendingProfile(null);
      setMfaRequired(false);
      setLinePendingState(null);
      setAuthNotice('');
      setUser(profile);

      // Apply LINE Rich Menu / URL deep link (e.g. ?view=manual or ?view=alerts) safely based on user role
      if (requestedViewRef.current) {
        const requested = requestedViewRef.current;
        requestedViewRef.current = null;
        clearDeepLinkParamsFromUrl();
        if (requested === 'alerts') {
          setCurrentView('dashboard');
          setIsAlertModalOpen(true);
        } else {
          const safeTarget = requested === 'manual' && profile.role === 'viewer' ? 'dashboard' : requested;
          setCurrentView(safeTarget);
        }
      }

      setAuthLoading(false);
    };

    verifyProfile();

    return () => {
      cancelled = true;
    };
  }, [authSession, isPasswordRecovery]);

  // Real Supabase Auth Login (or local demo login when VITE_ENABLE_MOCK=true)
  const login = useCallback(async (email, password) => {
    const trimmedEmail = email.trim();
    const emailLower = trimmedEmail.toLowerCase();

    if (!trimmedEmail || !password) {
      return { ok: false, error: 'fill_all' };
    }

    setAuthNotice('');
    setLineAuthLoading(false);
    setLinePendingState(null);

    // Live mode: Real Supabase Auth signInWithPassword + user_profiles verification
    if (!config.isMockEnabled) {
      const { data, error } = await signInWithSupabase(emailLower, password);
      if (error || !data?.user) {
        return { ok: false, error: mapSupabaseAuthError(error) };
      }

      const { profile, error: profileErr } = await getSupabaseMyProfile(data.user, hospitalMapRef.current);
      if (profileErr || !profile) {
        await signOutFromSupabase();
        return { ok: false, error: 'profile_not_found' };
      }

      if (profile.status !== 'approved') {
        await signOutFromSupabase();
        return {
          ok: false,
          error: profile.status === 'rejected' ? 'account_rejected' : 'pending_approval',
        };
      }

      const mfaStatus = await getSupabaseMfaStatus();
      skipNextSessionVerifyRef.current = true;

      if (mfaStatus.mfaRequired) {
        setMfaEnabled(true);
        setMfaFactorId(mfaStatus.factorId);
        setMfaPendingProfile(profile);
        setMfaRequired(true);
        setUser(null);
        return { ok: true, mfaRequired: true };
      }

      setMfaEnabled(mfaStatus.mfaEnabled);
      setMfaFactorId(mfaStatus.factorId);
      setMfaPendingProfile(null);
      setMfaRequired(false);
      setUser(profile);
      setCurrentView('dashboard');
      addLog(`User <strong>${escapeHtml(profile.email)}</strong> logged in.`, 'LOGIN', true, profile.email);
      return { ok: true };
    }

    // Mock mode fallback
    const normalizedEmail = emailLower === 'admin' ? 'admin@hydro.com' : emailLower;
    if (normalizedEmail === 'admin@hydro.com') {
      if (password.trim() !== 'admin') {
        return { ok: false, error: 'invalid_credentials' };
      }
      const matchedAdmin = users.find((u) => u.email?.toLowerCase() === 'admin@hydro.com');
      const adminUser = {
        id: matchedAdmin?.id ?? 1,
        name: matchedAdmin?.name || 'System Super Admin',
        email: matchedAdmin?.email || 'admin@hydro.com',
        role: matchedAdmin?.role || 'superadmin',
        hospitalId: matchedAdmin?.hospitalId ?? 1,
        hospital: matchedAdmin?.hospital || 'pranangklao',
      };
      setUser(adminUser);
      addLog(`User <strong>${escapeHtml(adminUser.email)}</strong> logged in.`, 'LOGIN', false, adminUser.email);
      setCurrentView('dashboard');
      return { ok: true };
    }

    const matchedUser = users.find((u) => u.email?.toLowerCase() === normalizedEmail);
    if (!matchedUser) {
      const isPending = pendingUsers.some((p) => p.email?.toLowerCase() === normalizedEmail);
      return { ok: false, error: isPending ? 'pending_approval' : 'invalid_credentials' };
    }

    if (normalizedEmail === 'somsri@hydro.com' && password.trim() !== 'user123') {
      return { ok: false, error: 'invalid_credentials' };
    }

    const loggedInUser = {
      id: matchedUser.id,
      name: matchedUser.name || matchedUser.email,
      email: matchedUser.email,
      role: matchedUser.role || 'user',
      hospitalId: 1,
      hospital: matchedUser.hospital || 'pranangklao',
    };

    setUser(loggedInUser);
    addLog(`User <strong>${escapeHtml(loggedInUser.email)}</strong> logged in.`, 'LOGIN', false, loggedInUser.email);
    setCurrentView('dashboard');
    return { ok: true };
  }, [users, pendingUsers, addLog]);

  // Real Supabase Auth Sign Up (creates pending profile via DB trigger, or links pre-approved email)
  const signUp = useCallback(async ({ fullName, email, password, hospitalId = 1 }) => {
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail || !password) {
      return { ok: false, error: 'fill_all' };
    }
    if (password.length < 6) {
      return { ok: false, error: 'weak_password' };
    }

    setAuthNotice('');

    if (!config.isMockEnabled) {
      isSigningUpRef.current = true;
      try {
        const { data, error } = await signUpWithSupabase({
          fullName: cleanName,
          email: cleanEmail,
          password,
          hospitalId,
        });

        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error) };
        }

        // Supabase returns empty identities array when email already exists (anti-enumeration)
        if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return { ok: false, error: 'email_already_registered' };
        }

        // Email confirmation required (mailer_autoconfirm = false)
        if (!data?.session) {
          return { ok: true, status: 'confirm_email' };
        }

        // Check status in user_profiles, then ALWAYS sign out after signup so user never enters straight in
        const { profile } = await getSupabaseMyProfile(data.user, hospitalMapRef.current);
        await signOutFromSupabase();
        setUser(null);
        setAuthSession(null);

        if (profile && profile.status === 'approved') {
          return { ok: true, status: 'approved_ready_to_login' };
        }
        return { ok: true, status: 'pending_approval' };
      } finally {
        isSigningUpRef.current = false;
      }
    }

    // Mock mode signup
    if (
      users.some((u) => u.email?.toLowerCase() === cleanEmail) ||
      pendingUsers.some((p) => p.email?.toLowerCase() === cleanEmail)
    ) {
      return { ok: false, error: 'email_already_registered' };
    }
    const newPending = {
      id: Date.now(),
      name: cleanName,
      email: cleanEmail,
      hospital: 'pranangklao',
      requestedAt: new Date().toISOString(),
    };
    setPendingUsers((prev) => [...prev, newPending]);
    return { ok: true, status: 'pending_approval' };
  }, [users, pendingUsers, addLog]);

  const requestPasswordReset = useCallback(async (email) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return { ok: false, error: 'fill_all' };

    if (!config.isMockEnabled) {
      const { error } = await sendSupabasePasswordReset(cleanEmail);
      if (error) return { ok: false, error: mapSupabaseAuthError(error) };
    }
    return { ok: true };
  }, []);

  const completePasswordReset = useCallback(async (newPassword) => {
    if (!newPassword || newPassword.length < 6) {
      return { ok: false, error: 'weak_password' };
    }
    if (!config.isMockEnabled) {
      const { error } = await updateSupabasePassword(newPassword);
      if (error) return { ok: false, error: mapSupabaseAuthError(error) };
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      setIsPasswordRecovery(false);
    }
    return { ok: true };
  }, []);

  // MFA (2FA / TOTP) actions
  const verifyMfaLogin = useCallback(async (code) => {
    const cleanCode = String(code || '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      return { ok: false, error: 'mfa_invalid_code' };
    }
    if (!mfaFactorId) {
      return { ok: false, error: 'mfa_no_factor' };
    }

    const { error } = await verifySupabaseMfaChallenge(mfaFactorId, cleanCode);
    if (error) {
      return { ok: false, error: 'mfa_invalid_code' };
    }

    skipNextSessionVerifyRef.current = true;
    let finalProfile = mfaPendingProfile;
    if (!finalProfile && authSession?.user) {
      const res = await getSupabaseMyProfile(authSession.user, hospitalMapRef.current);
      finalProfile = res.profile;
    }
    if (!finalProfile) {
      return { ok: false, error: 'profile_not_found' };
    }

    setMfaRequired(false);
    setMfaEnabled(true);
    setMfaPendingProfile(null);
    setUser(finalProfile);
    if (requestedViewRef.current) {
      const requested = requestedViewRef.current;
      requestedViewRef.current = null;
      clearDeepLinkParamsFromUrl();
      if (requested === 'alerts') {
        setCurrentView('dashboard');
        setIsAlertModalOpen(true);
      } else {
        setCurrentView(requested === 'manual' && finalProfile.role === 'viewer' ? 'dashboard' : requested);
      }
    } else {
      setCurrentView('dashboard');
    }
    addLog(
      `User <strong>${escapeHtml(finalProfile.email)}</strong> logged in (2FA).`,
      'LOGIN',
      true,
      finalProfile.email
    );
    return { ok: true };
  }, [mfaFactorId, mfaPendingProfile, authSession, addLog]);

  const cancelMfaLogin = useCallback(async () => {
    if (!config.isMockEnabled) {
      await signOutFromSupabase();
    }
    setMfaRequired(false);
    setMfaPendingProfile(null);
    setMfaFactorId(null);
    setMfaEnabled(false);
    setUser(null);
  }, []);

  const startMfaEnrollment = useCallback(async () => {
    if (config.isMockEnabled) {
      return { ok: false, error: 'mock_mode' };
    }
    const label = userRef.current?.email ? `HydroMonitor (${userRef.current.email})` : 'HydroMonitor';
    const { data, error } = await enrollSupabaseTotp(label);
    if (error || !data) {
      return { ok: false, error: error?.message || 'mfa_enroll_failed' };
    }
    return { ok: true, data };
  }, []);

  const confirmMfaEnrollment = useCallback(async (factorId, code) => {
    const cleanCode = String(code || '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      return { ok: false, error: 'mfa_invalid_code' };
    }
    const { error } = await verifySupabaseMfaChallenge(factorId, cleanCode);
    if (error) {
      return { ok: false, error: 'mfa_invalid_code' };
    }

    skipNextSessionVerifyRef.current = true;
    setMfaEnabled(true);
    setMfaFactorId(factorId);
    setMfaRequired(false);
    const actor = userRef.current?.email || 'unknown';
    addLog(`User <strong>${escapeHtml(actor)}</strong> enabled 2FA (TOTP).`, 'MFA ENABLED', true, actor);
    return { ok: true };
  }, [addLog]);

  const disableMfa = useCallback(async (code) => {
    const cleanCode = String(code || '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      return { ok: false, error: 'mfa_invalid_code' };
    }
    if (!mfaFactorId) {
      return { ok: false, error: 'mfa_no_factor' };
    }

    // Verify current OTP first to confirm ownership & guarantee aal2 session
    const verifyRes = await verifySupabaseMfaChallenge(mfaFactorId, cleanCode);
    if (verifyRes.error) {
      return { ok: false, error: 'mfa_invalid_code' };
    }

    const { error } = await unenrollSupabaseMfaFactor(mfaFactorId);
    if (error) {
      return { ok: false, error: 'mfa_disable_failed' };
    }

    skipNextSessionVerifyRef.current = true;
    setMfaEnabled(false);
    setMfaFactorId(null);
    const actor = userRef.current?.email || 'unknown';
    addLog(`User <strong>${escapeHtml(actor)}</strong> disabled 2FA.`, 'MFA DISABLED', true, actor);
    return { ok: true };
  }, [mfaFactorId, addLog]);

  const dismissMfaBanner = useCallback(() => {
    try {
      sessionStorage.setItem('hydroMfaBannerDismissed', '1');
    } catch { }
    setMfaBannerDismissed(true);
  }, []);

  // Google OAuth Sign In (via Supabase Auth built-in Google Provider)
  const loginWithGoogle = useCallback(async () => {
    if (config.isMockEnabled) {
      return { ok: false, error: 'mock_mode' };
    }
    setAuthNotice('');
    setLineAuthLoading(false);
    setLinePendingState(null);
    const { error } = await signInWithGoogleSupabase();
    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }
    return { ok: true, redirecting: true };
  }, []);

  // LINE LIFF token exchange -> Vercel /api/line-auth -> Supabase Auth Session
  const completeLineTokenExchange = useCallback(async (idToken) => {
    const res = await exchangeLineTokenWithServer(idToken);
    if (res?.status === 'pending_approval' || res?.status === 'account_rejected') {
      setLinePendingState({
        status: res.status,
        isNewRequest: Boolean(res.isNewRequest),
        lineProfile: res.lineProfile || null,
      });
      return { ok: false, error: res.status };
    }

    if (!res?.ok || !res?.tokenHash) {
      return { ok: false, error: res?.error || 'line_auth_failed' };
    }

    const { error: otpErr } = await verifySupabaseOtpToken(res.tokenHash);
    if (otpErr) {
      return { ok: false, error: 'line_session_failed' };
    }

    setLinePendingState(null);
    return { ok: true };
  }, []);

  // Auto-authenticate ONLY when opened inside LINE App (Rich Menu) or returning from LINE Login redirect
  useEffect(() => {
    if (config.isMockEnabled || !config.hasLineLiff) return;
    if (authLoading || authSession?.user || isPasswordRecovery || mfaRequired) {
      setLineAuthLoading(false);
      return;
    }
    if (lineAutoInitAttemptedRef.current) return;
    if (!shouldAutoInitLineOnLoad()) return;

    lineAutoInitAttemptedRef.current = true;
    let cancelled = false;

    const autoInitLine = async () => {
      setLineAuthLoading(true);
      try {
        const status = await initLineLiff(config.lineLiffId);
        if (cancelled || !status.ready) return;

        if (status.isLoggedIn) {
          const idToken = getLineIdToken();
          if (!idToken) {
            if (!cancelled) setAuthNotice('line_openid_missing');
            return;
          }
          const result = await completeLineTokenExchange(idToken);
          if (!cancelled && !result.ok && result.error !== 'pending_approval' && result.error !== 'account_rejected') {
            setAuthNotice(result.error);
          }
        }
      } finally {
        setLineAuthLoading(false);
      }
    };

    autoInitLine();
    return () => {
      cancelled = true;
      setLineAuthLoading(false);
    };
  }, [authLoading, authSession, isPasswordRecovery, mfaRequired, completeLineTokenExchange]);

  const loginWithLine = useCallback(async () => {
    if (config.isMockEnabled) {
      return { ok: false, error: 'mock_mode' };
    }
    if (!config.hasLineLiff) {
      return { ok: false, error: 'line_not_configured' };
    }
    setAuthNotice('');
    setLineAuthLoading(true);
    try {
      const loginRes = await triggerLineLogin(config.lineLiffId);
      if (!loginRes.ok) {
        return { ok: false, error: loginRes.error || 'line_init_failed' };
      }
      if (loginRes.redirecting) {
        return { ok: true, redirecting: true };
      }
      const idToken = getLineIdToken();
      if (!idToken) {
        return { ok: false, error: 'line_openid_missing' };
      }
      return await completeLineTokenExchange(idToken);
    } finally {
      setLineAuthLoading(false);
    }
  }, [completeLineTokenExchange]);

  const recheckLineApproval = useCallback(async () => {
    if (!config.hasLineLiff) return { ok: false, error: 'line_not_configured' };
    setLineAuthLoading(true);
    try {
      const idToken = getLineIdToken();
      if (!idToken) {
        return await loginWithLine();
      }
      return await completeLineTokenExchange(idToken);
    } finally {
      setLineAuthLoading(false);
    }
  }, [completeLineTokenExchange, loginWithLine]);

  const clearLinePendingState = useCallback(() => {
    setLinePendingState(null);
    logoutLineLiff();
  }, []);

  // Load current user's personal LINE alert settings & recent delivery logs
  const loadMyAlertSettings = useCallback(async () => {
    const activeUser = userRef.current;
    if (!activeUser?.id) return { ok: false, error: 'not_authenticated' };

    if (config.isMockEnabled) {
      try {
        const raw = localStorage.getItem(`hydroAlertSettings_${activeUser.id}`);
        if (raw) {
          setAlertSettings({ ...DEFAULT_USER_ALERT_SETTINGS, ...JSON.parse(raw) });
        } else {
          setAlertSettings({ ...DEFAULT_USER_ALERT_SETTINGS });
        }
      } catch {
        setAlertSettings({ ...DEFAULT_USER_ALERT_SETTINGS });
      }
      setAlertLogs([]);
      setAlertDbMissing(false);
      return { ok: true };
    }

    setAlertSettingsLoading(true);
    try {
      const [settingsRes, logsRes] = await Promise.all([
        getSupabaseMyAlertSettings(activeUser.id),
        getSupabaseMyAlertLogs(activeUser.id, 15),
      ]);

      if (settingsRes.isMissingTable || logsRes.isMissingTable) {
        setAlertDbMissing(true);
      } else {
        setAlertDbMissing(false);
      }

      if (settingsRes.data) {
        setAlertSettings(settingsRes.data);
        // Keep Dashboard after-treatment ranges synced with authoritative LINE alert columns
        const syncedDisplay = mergeAfterThresholds(displayThresholdsRef.current, settingsRes.data);
        displayThresholdsRef.current = syncedDisplay;
        setDisplayThresholds(syncedDisplay);
        try {
          localStorage.setItem(`hydroDisplayThresholds_${activeUser.id}`, JSON.stringify(syncedDisplay));
        } catch { }
      }
      setAlertLogs(logsRes.data || []);
      return { ok: !settingsRes.error, isMissingTable: settingsRes.isMissingTable };
    } finally {
      setAlertSettingsLoading(false);
    }
  }, []);

  const saveMyAlertSettings = useCallback(async (nextSettings) => {
    const activeUser = userRef.current;
    if (!activeUser?.id) return { ok: false, error: 'not_authenticated' };

    const phMin = Number(nextSettings.phMin);
    const phMax = Number(nextSettings.phMax);
    const doMin = Number(nextSettings.doMin);
    const hasDoMax = nextSettings.doMax !== '' && nextSettings.doMax !== null && nextSettings.doMax !== undefined;
    const doMax = hasDoMax ? Number(nextSettings.doMax) : null;
    const offlineMinutes = Math.round(Number(nextSettings.offlineMinutes));
    const repeatMinutes = Math.round(Number(nextSettings.repeatMinutes));

    if (!Number.isFinite(phMin) || !Number.isFinite(phMax) || phMin < 0 || phMax > 14 || phMin >= phMax) {
      return { ok: false, error: 'invalid_ph_range' };
    }
    if (!Number.isFinite(doMin) || doMin < 0 || doMin > 30) {
      return { ok: false, error: 'invalid_do_range' };
    }
    if (doMax !== null && (!Number.isFinite(doMax) || doMax <= doMin || doMax > 30)) {
      return { ok: false, error: 'invalid_do_range' };
    }
    if (!Number.isFinite(offlineMinutes) || offlineMinutes < 15 || offlineMinutes > 1440) {
      return { ok: false, error: 'invalid_offline_minutes' };
    }
    if (!Number.isFinite(repeatMinutes) || repeatMinutes < 0 || repeatMinutes > 1440) {
      return { ok: false, error: 'invalid_repeat_minutes' };
    }

    const normalized = {
      enabled: Boolean(nextSettings.enabled),
      phMin,
      phMax,
      doMin,
      doMax,
      offlineEnabled: Boolean(nextSettings.offlineEnabled),
      offlineMinutes,
      repeatMinutes,
    };

    // Option A: Always sync after-treatment ranges with Dashboard / History / 3D Display Thresholds
    const syncedDisplay = mergeAfterThresholds(displayThresholdsRef.current, normalized);

    if (config.isMockEnabled) {
      setAlertSettings(normalized);
      displayThresholdsRef.current = syncedDisplay;
      setDisplayThresholds(syncedDisplay);
      try {
        localStorage.setItem(`hydroAlertSettings_${activeUser.id}`, JSON.stringify(normalized));
        localStorage.setItem(`hydroDisplayThresholds_${activeUser.id}`, JSON.stringify(syncedDisplay));
      } catch { }
      return { ok: true, data: normalized };
    }

    const res = await upsertSupabaseMyAlertSettings(activeUser.id, normalized, syncedDisplay);
    if (res.error) {
      if (res.isMissingTable) {
        setAlertDbMissing(true);
        return { ok: false, error: 'alerts_db_not_migrated' };
      }
      return { ok: false, error: 'save_failed' };
    }

    setAlertDbMissing(false);
    setAlertSettings(res.data || normalized);
    const finalDisplay = res.displayThresholds || syncedDisplay;
    displayThresholdsRef.current = finalDisplay;
    setDisplayThresholds(finalDisplay);
    try {
      localStorage.setItem(`hydroDisplayThresholds_${activeUser.id}`, JSON.stringify(finalDisplay));
    } catch { }
    return { ok: true, data: res.data || normalized };
  }, []);

  const sendTestLineAlert = useCallback(async () => {
    if (config.isMockEnabled) return { ok: false, error: 'mock_mode' };
    const res = await invokeLineAlertAction({ action: 'test' });
    await loadMyAlertSettings();
    return res;
  }, [loadMyAlertSettings]);

  const linkLineAccountForAlerts = useCallback(async () => {
    if (config.isMockEnabled) return { ok: false, error: 'mock_mode' };
    if (!config.hasLineLiff) return { ok: false, error: 'line_not_configured' };

    const status = await initLineLiff(config.lineLiffId);
    if (!status.ready) {
      return { ok: false, error: status.error || 'line_init_failed' };
    }

    if (!status.isLoggedIn) {
      try {
        sessionStorage.setItem('hydroPendingLineLink', '1');
      } catch { }
      const loginRes = await triggerLineLogin(config.lineLiffId);
      if (!loginRes.ok) {
        try {
          sessionStorage.removeItem('hydroPendingLineLink');
        } catch { }
        return { ok: false, error: loginRes.error || 'line_init_failed' };
      }
      return { ok: true, redirecting: true };
    }

    const idToken = getLineIdToken();
    if (!idToken) {
      return { ok: false, error: 'line_openid_missing' };
    }

    const res = await invokeLineAlertAction({ action: 'link_line', idToken });
    if (res?.ok && res.lineProfile) {
      setUser((prev) =>
        prev
          ? {
              ...prev,
              lineUserId: res.lineProfile.lineUserId,
              lineDisplayName: res.lineProfile.displayName,
              avatarUrl: prev.avatarUrl || res.lineProfile.pictureUrl || null,
            }
          : prev
      );
      await loadMyAlertSettings();
    }
    return res;
  }, [loadMyAlertSettings]);

  const unlinkLineAccountForAlerts = useCallback(async () => {
    if (config.isMockEnabled) return { ok: false, error: 'mock_mode' };
    const res = await invokeLineAlertAction({ action: 'unlink_line' });
    if (res?.ok) {
      setUser((prev) =>
        prev
          ? {
              ...prev,
              lineUserId: null,
              lineDisplayName: null,
            }
          : prev
      );
      logoutLineLiff();
    }
    return res;
  }, []);

  // Complete pending LINE link automatically after Email/Google user returns from LINE Login redirect
  useEffect(() => {
    if (!isAuthenticated || !user?.id || config.isMockEnabled || !config.hasLineLiff) return;
    if (lineLinkProcessedRef.current) return;

    let hasPendingLink = false;
    try {
      hasPendingLink = sessionStorage.getItem('hydroPendingLineLink') === '1';
    } catch {
      hasPendingLink = false;
    }
    if (!hasPendingLink) return;

    lineLinkProcessedRef.current = true;
    try {
      sessionStorage.removeItem('hydroPendingLineLink');
    } catch { }

    let cancelled = false;
    const finishPendingLink = async () => {
      try {
        const status = await initLineLiff(config.lineLiffId);
        clearDeepLinkParamsFromUrl();
        if (cancelled) return;
        if (!status.ready || !status.isLoggedIn) {
          setAlertLinkBanner({ type: 'error', code: 'line_auth_failed' });
          setIsAlertModalOpen(true);
          return;
        }
        const idToken = getLineIdToken();
        if (!idToken) {
          setAlertLinkBanner({ type: 'error', code: 'line_openid_missing' });
          setIsAlertModalOpen(true);
          return;
        }
        const res = await invokeLineAlertAction({ action: 'link_line', idToken });
        if (cancelled) return;
        if (res?.ok && res.lineProfile) {
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  lineUserId: res.lineProfile.lineUserId,
                  lineDisplayName: res.lineProfile.displayName,
                  avatarUrl: prev.avatarUrl || res.lineProfile.pictureUrl || null,
                }
              : prev
          );
          setAlertLinkBanner({ type: 'success', code: 'line_linked' });
        } else {
          setAlertLinkBanner({ type: 'error', code: res?.error || 'link_line_failed' });
        }
        setIsAlertModalOpen(true);
      } finally {
        lineLinkProcessedRef.current = false;
      }
    };

    finishPendingLink();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  // Auto-load personal LINE alert settings on login and whenever modal opens
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    loadMyAlertSettings();
  }, [isAuthenticated, user?.id, isAlertModalOpen, loadMyAlertSettings]);

  // Auto-load per-user Display Standard Thresholds (localStorage immediate + Supabase sync)
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setDisplayThresholds({ ...DEFAULT_DISPLAY_THRESHOLDS });
      return;
    }

    const storageKey = `hydroDisplayThresholds_${user.id}`;
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = normalizeDisplayThresholds(JSON.parse(cached));
        displayThresholdsRef.current = parsed;
        setDisplayThresholds(parsed);
      } else {
        const defaults = { ...DEFAULT_DISPLAY_THRESHOLDS };
        displayThresholdsRef.current = defaults;
        setDisplayThresholds(defaults);
      }
    } catch {
      const defaults = { ...DEFAULT_DISPLAY_THRESHOLDS };
      displayThresholdsRef.current = defaults;
      setDisplayThresholds(defaults);
    }

    if (config.isMockEnabled) return;

    let cancelled = false;
    getSupabaseMyDisplayThresholds(user.id).then((res) => {
      if (cancelled) return;
      if (res?.data) {
        displayThresholdsRef.current = res.data;
        setDisplayThresholds(res.data);
        try {
          localStorage.setItem(storageKey, JSON.stringify(res.data));
        } catch { }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  const openThresholdsModal = useCallback((focus = null) => {
    setThresholdsModalFocus(focus);
    setIsThresholdsModalOpen(true);
  }, []);

  const saveMyDisplayThresholds = useCallback(async (nextThresholds) => {
    const activeUser = userRef.current;
    if (!activeUser?.id) return { ok: false, error: 'not_authenticated' };

    const checked = validateDisplayThresholds(nextThresholds);
    if (!checked.ok) {
      return checked;
    }

    const normalized = checked.data;
    displayThresholdsRef.current = normalized;
    setDisplayThresholds(normalized);
    // Option A: Immediately reflect after-treatment ranges inside LINE Alert Settings state too
    setAlertSettings((prev) => {
      const nextAlerts = {
        ...prev,
        phMin: normalized.afterPhMin,
        phMax: normalized.afterPhMax,
        doMin: normalized.afterDoMin,
        doMax: normalized.afterDoMax,
      };
      if (config.isMockEnabled) {
        try {
          localStorage.setItem(`hydroAlertSettings_${activeUser.id}`, JSON.stringify(nextAlerts));
        } catch { }
      }
      return nextAlerts;
    });
    try {
      localStorage.setItem(`hydroDisplayThresholds_${activeUser.id}`, JSON.stringify(normalized));
    } catch { }

    if (config.isMockEnabled) {
      return { ok: true, data: normalized, syncedToCloud: false };
    }

    const res = await saveSupabaseMyDisplayThresholds(activeUser.id, normalized);
    return {
      ok: true,
      data: normalized,
      syncedToCloud: Boolean(res?.ok),
      isMissingColumn: Boolean(res?.isMissingColumn),
    };
  }, []);

  const resetMyDisplayThresholds = useCallback(async () => {
    return saveMyDisplayThresholds(DEFAULT_DISPLAY_THRESHOLDS);
  }, [saveMyDisplayThresholds]);

  const logout = useCallback(async () => {
    const currentEmail = userRef.current?.email || 'unknown';
    // Log BEFORE signOut so the JWT is still valid for RLS insert into system_logs
    if (!config.isMockEnabled && userRef.current) {
      await addLog(`User <strong>${escapeHtml(currentEmail)}</strong> logged out.`, 'LOGOUT', true, currentEmail);
      await signOutFromSupabase();
    } else {
      addLog(`User <strong>${escapeHtml(currentEmail)}</strong> logged out.`, 'LOGOUT', false, currentEmail);
    }
    logoutLineLiff();
    setLinePendingState(null);
    setIsAlertModalOpen(false);
    setAlertSettings({ ...DEFAULT_USER_ALERT_SETTINGS });
    setAlertLogs([]);
    setAlertLinkBanner(null);
    setIsThresholdsModalOpen(false);
    setThresholdsModalFocus(null);
    setDisplayThresholds({ ...DEFAULT_DISPLAY_THRESHOLDS });
    setUser(null);
    setCurrentView('dashboard');
  }, [addLog]);

  // Add station: Admin & SuperAdmin insert into public.station in live mode (mock mode stays local)
  const addDevice = useCallback(async (device) => {
    const cleanName = String(device.name || '').trim();
    if (!cleanName) return { ok: false, error: 'fill_all' };

    if (!config.isMockEnabled) {
      if (!isAdmin) {
        return { ok: false, error: 'permission_denied' };
      }
      const cleanCode = String(device.deviceCode || '').trim();
      if (!cleanCode) return { ok: false, error: 'fill_all' };

      const { data: savedStation, error } = await insertSupabaseStation({
        hospitalId: Number(device.hospitalId) || 1,
        stationName: cleanName,
        deviceType: device.deviceType === 'post' ? 'post' : 'pre',
        deviceCode: cleanCode,
        firmwareVersion: device.firmwareVersion ?? null,
      });

      if (error) {
        if (error.code === '42501') return { ok: false, error: 'permission_denied' };
        if (error.code === '23505') return { ok: false, error: 'duplicate_device_code' };
        return { ok: false, error: 'save_failed' };
      }
      if (!savedStation) return { ok: false, error: 'permission_denied' };

      stationMapRef.current = {
        ...stationMapRef.current,
        [savedStation.station_id]: savedStation,
      };
      const [mapped] = mapStationsToDevices([savedStation], hospitals);
      setDevices((prev) => [...prev, mapped]);
      addLog(
        `${t('log.adminAddedDevice')} <strong>${escapeHtml(savedStation.station_name)}</strong> (${escapeHtml(savedStation.device_code)}).`,
        'CREATE DEVICE'
      );
      return { ok: true, data: mapped };
    }

    const cleanDevice = {
      name: cleanName,
      responsible: String(device.responsible || '').trim(),
      loc: String(device.loc || '').trim(),
      status: device.status || 'active',
    };

    let created = null;
    setDevices((prev) => {
      const newId = `local-dev-${Date.now()}`;
      created = { ...cleanDevice, id: newId };
      return [...prev, created];
    });
    addLog(`${t('log.adminAddedDevice')} <strong>${escapeHtml(cleanDevice.name)}</strong>.`, 'CREATE DEVICE');
    return { ok: true, data: created };
  }, [isAdmin, hospitals, addLog, t]);

  const updateDevice = useCallback(async (id, updated) => {
    const cleanName = String(updated.name || '').trim();
    if (!cleanName) return { ok: false, error: 'fill_all' };

    // Live mode: Admin & SuperAdmin update all editable station fields in public.station
    if (!config.isMockEnabled) {
      if (!isAdmin) return { ok: false, error: 'permission_denied' };
      const target = devices.find((d) => d.id === id);
      if (!target?.stationId) return { ok: false, error: 'not_found' };

      const cleanCode = String(updated.deviceCode ?? target.deviceCode ?? '').trim();
      if (!cleanCode) return { ok: false, error: 'fill_all' };

      const nextDeviceType =
        updated.deviceType !== undefined
          ? (updated.deviceType === 'post' ? 'post' : 'pre')
          : (target.deviceType === 'post' ? 'post' : 'pre');
      const nextHospitalId =
        updated.hospitalId !== undefined
          ? (Number(updated.hospitalId) || 1)
          : (target.hospitalId ?? 1);
      const nextFirmware =
        updated.firmwareVersion !== undefined
          ? updated.firmwareVersion
          : (target.firmwareVersion ?? '');

      const { data: savedStation, error } = await updateSupabaseStation(target.stationId, {
        stationName: cleanName,
        deviceCode: cleanCode,
        deviceType: nextDeviceType,
        hospitalId: nextHospitalId,
        firmwareVersion: nextFirmware,
      });
      if (error) {
        if (error.code === '42501') return { ok: false, error: 'permission_denied' };
        if (error.code === '23505') return { ok: false, error: 'duplicate_device_code' };
        return { ok: false, error: 'save_failed' };
      }
      if (!savedStation) {
        return { ok: false, error: 'permission_denied' };
      }

      const nextStationMap = {
        ...stationMapRef.current,
        [savedStation.station_id]: savedStation,
      };
      stationMapRef.current = nextStationMap;

      const [mapped] = mapStationsToDevices([savedStation], hospitals);
      setDevices((prev) => prev.map((d) => (d.id === id ? mapped : d)));

      const modeChanged = resolveStationMode(savedStation) !== target.mode;
      if (modeChanged) {
        const refreshed = await getSupabaseMeasurements(200, nextStationMap);
        if (refreshed.data !== null) {
          setSensorHistory(refreshed.data);
        }
      } else {
        const nextIsTest = isTestStation(savedStation);
        setSensorHistory((prev) =>
          prev.map((item) =>
            item.stationId === savedStation.station_id
              ? {
                ...item,
                stationName: savedStation.station_name,
                deviceCode: savedStation.device_code || '',
                isTestStation: nextIsTest,
              }
              : item
          )
        );
      }

      addLog(
        `${t('log.adminUpdatedDevice')} <strong>${escapeHtml(savedStation.station_name)}</strong> (${escapeHtml(savedStation.device_code)}).`,
        'UPDATE DEVICE'
      );
      return { ok: true, data: mapped };
    }

    const cleanUpdated = {
      name: cleanName,
      responsible: String(updated.responsible || '').trim(),
      loc: String(updated.loc || '').trim(),
      status: updated.status || 'active',
    };

    setDevices((prev) => prev.map((d) => (d.id === id ? { ...d, ...cleanUpdated } : d)));
    addLog(`${t('log.adminUpdatedDevice')} <strong>${escapeHtml(cleanUpdated.name)}</strong>.`, 'UPDATE DEVICE');
    return { ok: true };
  }, [isAdmin, devices, hospitals, addLog, t]);

  const deleteDevice = useCallback(async (id) => {
    const target = devices.find((d) => d.id === id);
    if (!target) return { ok: false, error: 'not_found' };

    if (!config.isMockEnabled) {
      if (!isAdmin) return { ok: false, error: 'permission_denied' };
      if (!target.stationId) return { ok: false, error: 'not_found' };

      const { ok, error } = await deleteSupabaseStation(target.stationId);
      if (!ok) {
        if (error?.code === '23503') return { ok: false, error: 'station_in_use' };
        if (error?.code === '42501') return { ok: false, error: 'permission_denied' };
        return { ok: false, error: 'delete_failed' };
      }

      const nextStationMap = { ...stationMapRef.current };
      delete nextStationMap[target.stationId];
      stationMapRef.current = nextStationMap;

      setDevices((prev) => prev.filter((d) => d.id !== id));
      setSensorHistory((prev) => prev.filter((item) => item.stationId !== target.stationId));
      setRawTreatmentUnits((prev) =>
        prev.map((u) => ({
          ...u,
          preStationId: Number(u.preStationId) === Number(target.stationId) ? null : u.preStationId,
          postStationId: Number(u.postStationId) === Number(target.stationId) ? null : u.postStationId,
        }))
      );
      addLog(
        `${t('log.adminDeletedDevice')} <strong>${escapeHtml(target.name)}</strong> (${escapeHtml(target.deviceCode)}).`,
        'DELETE DEVICE'
      );
      return { ok: true };
    }

    setDevices((prev) => prev.filter((d) => d.id !== id));
    addLog(`${t('log.adminDeletedDevice')} <strong>${escapeHtml(target.name)}</strong>.`, 'DELETE DEVICE');
    return { ok: true };
  }, [isAdmin, devices, addLog, t]);

  // Treatment Unit CRUD (Admin & SuperAdmin pair pre <-> post stations into named treatment units)
  const addTreatmentUnit = useCallback(async (unit) => {
    const cleanName = String(unit?.name || '').trim();
    if (!cleanName) return { ok: false, error: 'fill_all' };

    const preId = unit.preStationId !== null && unit.preStationId !== '' && unit.preStationId !== undefined
      ? Number(unit.preStationId)
      : null;
    const postId = unit.postStationId !== null && unit.postStationId !== '' && unit.postStationId !== undefined
      ? Number(unit.postStationId)
      : null;
    if (preId !== null && postId !== null && preId === postId) {
      return { ok: false, error: 'distinct_stations_required' };
    }

    if (!config.isMockEnabled) {
      if (!isAdmin) return { ok: false, error: 'permission_denied' };
      const { data: created, error, isMissingTable } = await insertSupabaseTreatmentUnit({
        hospitalId: Number(unit.hospitalId) || userRef.current?.hospitalId || 1,
        name: cleanName,
        locationNote: unit.locationNote || '',
        preStationId: preId,
        postStationId: postId,
      });

      if (isMissingTable) {
        setTreatmentUnitsDbMissing(true);
        return { ok: false, error: 'units_db_not_migrated' };
      }
      if (error) {
        if (error.code === '42501') return { ok: false, error: 'permission_denied' };
        if (error.code === '23505') return { ok: false, error: 'duplicate_station_pair' };
        if (error.code === '23514') return { ok: false, error: 'distinct_stations_required' };
        return { ok: false, error: 'save_failed' };
      }
      if (!created) return { ok: false, error: 'save_failed' };

      setTreatmentUnitsDbMissing(false);
      setRawTreatmentUnits((prev) => [...prev, created]);
      addLog(
        `Admin added treatment unit <strong>${escapeHtml(created.name)}</strong>.`,
        'CREATE UNIT'
      );
      return { ok: true, data: created };
    }

    const created = {
      id: Date.now(),
      unitId: Date.now(),
      hospitalId: 1,
      name: cleanName,
      locationNote: String(unit.locationNote || '').trim(),
      preStationId: preId,
      postStationId: postId,
      isActive: true,
      isVirtual: false,
    };
    setRawTreatmentUnits((prev) => [...prev, created]);
    addLog(`Admin added treatment unit <strong>${escapeHtml(created.name)}</strong>.`, 'CREATE UNIT');
    return { ok: true, data: created };
  }, [isAdmin, addLog]);

  const updateTreatmentUnit = useCallback(async (unitId, updated) => {
    const cleanName = String(updated?.name || '').trim();
    if (!cleanName) return { ok: false, error: 'fill_all' };

    const preId = updated.preStationId !== null && updated.preStationId !== '' && updated.preStationId !== undefined
      ? Number(updated.preStationId)
      : null;
    const postId = updated.postStationId !== null && updated.postStationId !== '' && updated.postStationId !== undefined
      ? Number(updated.postStationId)
      : null;
    if (preId !== null && postId !== null && preId === postId) {
      return { ok: false, error: 'distinct_stations_required' };
    }

    if (!config.isMockEnabled) {
      if (!isAdmin) return { ok: false, error: 'permission_denied' };
      const { data: saved, error, isMissingTable } = await updateSupabaseTreatmentUnit(unitId, {
        name: cleanName,
        locationNote: updated.locationNote ?? '',
        hospitalId: updated.hospitalId,
        preStationId: preId,
        postStationId: postId,
      });

      if (isMissingTable) {
        setTreatmentUnitsDbMissing(true);
        return { ok: false, error: 'units_db_not_migrated' };
      }
      if (error) {
        if (error.code === '42501') return { ok: false, error: 'permission_denied' };
        if (error.code === '23505') return { ok: false, error: 'duplicate_station_pair' };
        if (error.code === '23514') return { ok: false, error: 'distinct_stations_required' };
        return { ok: false, error: 'save_failed' };
      }
      if (!saved) return { ok: false, error: 'save_failed' };

      setRawTreatmentUnits((prev) => prev.map((u) => (String(u.id) === String(unitId) ? saved : u)));
      addLog(
        `Admin updated treatment unit <strong>${escapeHtml(saved.name)}</strong>.`,
        'UPDATE UNIT'
      );
      return { ok: true, data: saved };
    }

    setRawTreatmentUnits((prev) =>
      prev.map((u) =>
        String(u.id) === String(unitId)
          ? {
              ...u,
              name: cleanName,
              locationNote: String(updated.locationNote || '').trim(),
              preStationId: preId,
              postStationId: postId,
            }
          : u
      )
    );
    return { ok: true };
  }, [isAdmin, addLog]);

  const deleteTreatmentUnit = useCallback(async (unitId) => {
    const target = rawTreatmentUnits.find((u) => String(u.id) === String(unitId));
    if (!target) return { ok: false, error: 'not_found' };

    if (!config.isMockEnabled) {
      if (!isAdmin) return { ok: false, error: 'permission_denied' };
      const { ok, error, isMissingTable } = await deleteSupabaseTreatmentUnit(unitId);
      if (isMissingTable) {
        setTreatmentUnitsDbMissing(true);
        return { ok: false, error: 'units_db_not_migrated' };
      }
      if (!ok) {
        if (error?.code === '42501') return { ok: false, error: 'permission_denied' };
        return { ok: false, error: 'delete_failed' };
      }
    }

    setRawTreatmentUnits((prev) => prev.filter((u) => String(u.id) !== String(unitId)));
    if (String(activeUnitId) === String(unitId)) {
      setActiveUnitId(null);
    }
    addLog(`Admin deleted treatment unit <strong>${escapeHtml(target.name)}</strong>.`, 'DELETE UNIT');
    return { ok: true };
  }, [isAdmin, rawTreatmentUnits, activeUnitId, setActiveUnitId, addLog]);

  // User actions (synced to `user_profiles` in Supabase mode: admin manages all except superadmin)
  const addUser = useCallback(async (userData) => {
    const requestedRole = userData.role || 'user';
    if (!isSuperAdmin && requestedRole === 'superadmin') {
      return { ok: false, error: 'superadmin_only' };
    }

    const targetHospitalId = Number(userData.hospitalId) || user?.hospitalId || 1;

    const cleanUser = {
      name: userData.name.trim(),
      email: userData.email.trim().toLowerCase(),
      role: requestedRole,
      hospitalId: targetHospitalId,
      hospital: targetHospitalId === 1 ? 'pranangklao' : (hospitalMapRef.current[targetHospitalId] || 'pranangklao'),
      status: 'approved',
    };

    if (users.some((u) => u.email?.toLowerCase() === cleanUser.email)) {
      return { ok: false, error: 'duplicate_email' };
    }

    if (!config.isMockEnabled) {
      const { data: saved, error } = await insertSupabaseUserProfile(cleanUser, hospitalMapRef.current);
      if (error) {
        if (error.code === '23505') return { ok: false, error: 'duplicate_email' };
        if (error.code === '42501') return { ok: false, error: 'permission_denied' };
        return { ok: false, error: 'save_failed' };
      }
      if (!saved) return { ok: false, error: 'save_failed' };
      setUsers((prev) => [...prev, saved]);
      addLog(`${t('log.adminAddedUser')} <strong>${escapeHtml(saved.name)}</strong> (${escapeHtml(saved.role)}).`, 'CREATE USER');
      return { ok: true, data: saved };
    }

    let created = null;
    setUsers((prev) => {
      const newId = prev.length ? Math.max(...prev.map((u) => Number(u.id) || 0), 0) + 1 : 1;
      created = { ...cleanUser, id: newId };
      return [...prev, created];
    });
    addLog(`${t('log.adminAddedUser')} <strong>${escapeHtml(cleanUser.name)}</strong> (${escapeHtml(cleanUser.role)}).`, 'CREATE USER');
    return { ok: true, data: created };
  }, [users, user, isSuperAdmin, addLog, t]);

  const updateUser = useCallback(async (id, updated) => {
    const existing = users.find((u) => u.id === id);
    if (!existing) return { ok: false, error: 'not_found' };

    const requestedRole = updated.role || existing.role || 'user';
    const isTargetSuperAdmin = existing.role === 'superadmin';
    const isNewRoleSuperAdmin = requestedRole === 'superadmin';

    if (!isSuperAdmin && (isTargetSuperAdmin || isNewRoleSuperAdmin)) {
      return { ok: false, error: 'superadmin_only' };
    }

    // Prevent demoting the last remaining superadmin
    if (existing.role === 'superadmin' && requestedRole !== 'superadmin') {
      const superAdminCount = users.filter((u) => u.role === 'superadmin').length;
      if (superAdminCount <= 1) {
        return { ok: false, error: 'last_superadmin' };
      }
    }

    const targetHospitalId = Number(updated.hospitalId) || existing.hospitalId || user?.hospitalId || 1;

    const cleanUpdated = {
      name: updated.name.trim(),
      email: updated.email.trim().toLowerCase(),
      role: requestedRole,
      hospitalId: targetHospitalId,
      hospital: targetHospitalId === 1 ? 'pranangklao' : (hospitalMapRef.current[targetHospitalId] || 'pranangklao'),
    };

    if (users.some((u) => u.id !== id && u.email?.toLowerCase() === cleanUpdated.email)) {
      return { ok: false, error: 'duplicate_email' };
    }

    let finalUser = { id, ...cleanUpdated };
    if (!config.isMockEnabled) {
      const { data: saved, error } = await updateSupabaseUserProfile(id, cleanUpdated, hospitalMapRef.current);
      if (error) {
        if (error.code === '23505') return { ok: false, error: 'duplicate_email' };
        if (error.code === '42501') return { ok: false, error: 'permission_denied' };
        return { ok: false, error: 'save_failed' };
      }
      if (!saved) return { ok: false, error: 'save_failed' };
      finalUser = saved;
    }

    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...finalUser } : u)));
    if (user && (user.id === id || user.email?.toLowerCase() === existing.email?.toLowerCase())) {
      setUser((prev) => (prev ? { ...prev, ...finalUser } : prev));
      if (hospitalMapRef.current[finalUser.hospitalId]) {
        setHospitalName(hospitalMapRef.current[finalUser.hospitalId]);
      }
    }
    addLog(`${t('log.adminUpdatedUser')} <strong>${escapeHtml(finalUser.name)}</strong> (${escapeHtml(finalUser.role)}).`, 'UPDATE USER');
    return { ok: true, data: finalUser };
  }, [users, user, isSuperAdmin, addLog, t]);

  const deleteUser = useCallback(async (id) => {
    const target = users.find((u) => u.id === id);
    if (!target) return { ok: false, error: 'not_found' };

    if (user && (target.id === user.id || target.email?.toLowerCase() === user.email?.toLowerCase())) {
      return { ok: false, error: 'cannot_delete_self' };
    }

    if (!isSuperAdmin && target.role === 'superadmin') {
      return { ok: false, error: 'superadmin_only' };
    }

    if (target.role === 'superadmin') {
      const superAdminCount = users.filter((u) => u.role === 'superadmin').length;
      if (superAdminCount <= 1) {
        return { ok: false, error: 'last_superadmin' };
      }
    }

    if (!config.isMockEnabled) {
      const { ok: deleted, error } = await deleteSupabaseUserProfile(id);
      if (!deleted) {
        if (error?.code === '42501') return { ok: false, error: 'permission_denied' };
        return { ok: false, error: 'delete_failed' };
      }
    }

    setUsers((prev) => prev.filter((u) => u.id !== id));
    addLog(`${t('log.adminDeletedUser')} <strong>${escapeHtml(target.name)}</strong>.`, 'DELETE USER');
    return { ok: true };
  }, [users, user, isSuperAdmin, addLog, t]);

  const acceptPendingUser = useCallback(async (id, assignedRole = 'user') => {
    const pending = pendingUsers.find((u) => u.id === id);
    if (!pending) return { ok: false, error: 'not_found' };

    const safeRole = ['admin', 'user', 'viewer'].includes(assignedRole) ? assignedRole : 'user';
    const cleanEmail = pending.email.trim().toLowerCase();
    if (users.some((u) => u.email?.toLowerCase() === cleanEmail)) {
      return { ok: false, error: 'duplicate_email' };
    }

    if (!config.isMockEnabled) {
      const { data: approved, error } = await updateSupabaseUserProfile(
        id,
        { status: 'approved', role: safeRole },
        hospitalMapRef.current
      );
      if (error?.code === '42501') return { ok: false, error: 'permission_denied' };
      if (!approved) return { ok: false, error: 'save_failed' };
      setUsers((prev) => [...prev, approved]);
      setPendingUsers((prev) => prev.filter((u) => u.id !== id));
      addLog(
        `${t('log.adminAcceptedUser')} <strong>${escapeHtml(approved.name)}</strong> (${escapeHtml(approved.role)}).`,
        'CREATE USER'
      );
      return { ok: true, data: approved };
    }

    let accepted = null;
    setUsers((prev) => {
      const newId = prev.length ? Math.max(...prev.map((u) => Number(u.id) || 0), 0) + 1 : 1;
      accepted = {
        id: newId,
        name: pending.name.trim(),
        email: cleanEmail,
        role: safeRole,
        hospital: pending.hospital || 'pranangklao',
      };
      return [...prev, accepted];
    });
    setPendingUsers((prev) => prev.filter((u) => u.id !== id));
    addLog(
      `${t('log.adminAcceptedUser')} <strong>${escapeHtml(pending.name)}</strong> (${escapeHtml(safeRole)}).`,
      'CREATE USER'
    );
    return { ok: true, data: accepted };
  }, [pendingUsers, users, addLog, t]);

  const rejectPendingUser = useCallback(async (id) => {
    const pending = pendingUsers.find((u) => u.id === id);
    if (!pending) return { ok: false, error: 'not_found' };

    if (!config.isMockEnabled) {
      const { ok: deleted, error } = await deleteSupabaseUserProfile(id);
      if (!deleted) {
        if (error?.code === '42501') return { ok: false, error: 'permission_denied' };
        return { ok: false, error: 'delete_failed' };
      }
    }

    setPendingUsers((prev) => prev.filter((u) => u.id !== id));
    addLog(`${t('log.adminRejectedUser')} <strong>${escapeHtml(pending.name)}</strong>.`, 'DELETE USER');
    return { ok: true };
  }, [pendingUsers, addLog, t]);

  // Load real data after verified authentication
  useEffect(() => {
    if (config.isMockEnabled || !isAuthenticated) return;

    let cancelled = false;
    let unsubSensor = () => { };
    let unsubManual = () => { };
    let pollTimer = null;

    const loadMeasurementsAndStations = async () => {
      setSupabaseError(null);

      const [hospitalsRes, stationsRes, manualRes, unitsRes] = await Promise.all([
        getSupabaseHospitals(),
        getSupabaseStations(),
        getSupabaseManualMeasurements(200),
        getSupabaseTreatmentUnits(),
      ]);

      if (cancelled) return;

      const firstErr = stationsRes.error || hospitalsRes.error;
      if (firstErr) {
        setSupabaseError({
          code: firstErr.code || 'FETCH_ERROR',
          message: firstErr.message || 'Unable to read from Supabase',
        });
        return;
      }

      const hospitalsList = hospitalsRes.data || [];
      const stations = stationsRes.data || [];

      const nextHospitalMap = {};
      for (const h of hospitalsList) {
        nextHospitalMap[h.hospital_id] = h.hospital_name;
      }
      hospitalMapRef.current = nextHospitalMap;

      if (hospitalsList.length > 0) {
        setHospitals(hospitalsList);
        const myHospital =
          hospitalsList.find((h) => h.hospital_id === (userRef.current?.hospitalId ?? 1)) ||
          hospitalsList[0];
        if (myHospital?.hospital_name) {
          setHospitalName(myHospital.hospital_name);
        }
      }

      const nextStationMap = {};
      for (const s of stations) {
        nextStationMap[s.station_id] = s;
      }
      stationMapRef.current = nextStationMap;
      setDevices(mapStationsToDevices(stations, hospitalsList));

      if (manualRes.data !== null) {
        setManualHistory(manualRes.data);
      }
      setTreatmentUnitsDbMissing(Boolean(unitsRes?.isMissingTable));
      if (Array.isArray(unitsRes?.data)) {
        setRawTreatmentUnits(unitsRes.data);
      }

      const measurementsRes = await getSupabaseMeasurements(200, nextStationMap);
      if (cancelled) return;

      if (measurementsRes.error) {
        setSupabaseError({
          code: measurementsRes.error.code || 'FETCH_ERROR',
          message: measurementsRes.error.message || 'Unable to read measurement_data',
        });
        return;
      }

      setSensorHistory(measurementsRes.data || []);

      // Realtime: friend's `measurement_data`
      unsubSensor = subscribeToSupabaseMeasurements(
        (newRecord) => {
          if (cancelled) return;
          setSensorHistory((prev) => {
            if (prev.some((item) => item.id === newRecord.id)) return prev;
            return [newRecord, ...prev].slice(0, 200);
          });

          const isThai = languageRef.current === 'th';
          const modeText =
            newRecord.mode === 'after'
              ? isThai ? 'หลังบำบัด' : 'After Treatment'
              : isThai ? 'ก่อนบำบัด' : 'Before Treatment';
          const phVal = newRecord.ph !== '-' ? newRecord.ph : newRecord.postPh;
          addLog(
            `Sensor telemetry (${escapeHtml(newRecord.stationName)}): <strong>${escapeHtml(modeText)}</strong> (pH: ${escapeHtml(phVal)})`,
            'TELEMETRY',
            false
          );
        },
        () => stationMapRef.current
      );

      // Realtime: `manual_measurements` (INSERT / UPDATE / DELETE)
      unsubManual = subscribeToSupabaseManualMeasurements({
        onInsert: (newRecord) => {
          if (cancelled) return;
          setManualHistory((prev) => {
            if (prev.some((item) => item.id === newRecord.id)) return prev;
            return [newRecord, ...prev].slice(0, 500);
          });
          if (recentManualIdsRef.current.has(newRecord.id)) {
            recentManualIdsRef.current.delete(newRecord.id);
          }
        },
        onUpdate: (updatedRecord) => {
          if (cancelled) return;
          setManualHistory((prev) =>
            prev.map((item) => (item.id === updatedRecord.id ? updatedRecord : item))
          );
        },
        onDelete: (deletedId) => {
          if (cancelled) return;
          setManualHistory((prev) => prev.filter((item) => item.id !== deletedId));
        },
      });

      setLastRefreshedAt(new Date().toISOString());

      // Lightweight fallback poll every 60s when tab is visible
      pollTimer = setInterval(async () => {
        if (cancelled || document.visibilityState !== 'visible') return;
        const [latestStations, latestMeasurements] = await Promise.all([
          getSupabaseStations(),
          getSupabaseMeasurements(200, stationMapRef.current),
        ]);
        if (cancelled) return;
        if (latestStations.data !== null) {
          const nextMap = {};
          for (const s of latestStations.data) nextMap[s.station_id] = s;
          stationMapRef.current = nextMap;
          setDevices(mapStationsToDevices(latestStations.data, hospitalsList));
        }
        if (latestMeasurements.data !== null) {
          setSensorHistory(latestMeasurements.data);
          setLastRefreshedAt(new Date().toISOString());
        }
      }, 60000);
    };

    loadMeasurementsAndStations();

    return () => {
      cancelled = true;
      unsubSensor();
      unsubManual();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [isAuthenticated, addLog]);

  // Load admin-only tables (`user_profiles`, `system_logs`) ONLY when logged in as verified Admin
  useEffect(() => {
    if (config.isMockEnabled || !isAuthenticated || !isAdmin) return;

    let cancelled = false;
    const loadAdminData = async () => {
      const [profilesRes, logsRes] = await Promise.all([
        fetchUserDirectory(),
        getSupabaseLogs(100),
      ]);
      if (cancelled) return;
      if (profilesRes?.data) {
        setUsers(profilesRes.data.users);
        setPendingUsers(profilesRes.data.pendingUsers);
      }
      if (logsRes?.data !== null) {
        setLogs(logsRes.data);
      }
    };

    loadAdminData();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isAdmin, fetchUserDirectory]);

  // Query arbitrary historical date range WITHOUT overwriting live Dashboard data or racing with 60s poll
  const queryHistoryDateRange = useCallback(async ({ startDate, endDate }) => {
    if (config.isMockEnabled || !isAuthenticated) {
      return { data: null, error: null };
    }
    const options = {};
    if (startDate) {
      options.startIso = new Date(`${startDate}T00:00:00`).toISOString();
    }
    if (endDate) {
      options.endIso = new Date(`${endDate}T23:59:59.999`).toISOString();
    }

    const [sensorRes, manualRes] = await Promise.all([
      getSupabaseMeasurements(500, stationMapRef.current, options),
      getSupabaseManualMeasurements(500, options),
    ]);

    const err = sensorRes.error || manualRes.error;
    if (err) {
      return { data: null, error: err };
    }

    const sensorData = sensorRes.data || [];
    const manualData = manualRes.data || [];
    const combined = [...sensorData, ...manualData].sort((a, b) => {
      const diff = (Date.parse(b?.timestamp) || 0) - (Date.parse(a?.timestamp) || 0);
      if (diff !== 0) return diff;
      return (b?.isManual ? 1 : 0) - (a?.isManual ? 1 : 0);
    });
    return { data: combined, sensorData, manualData, error: null };
  }, [isAuthenticated]);

  // Refresh live stations & latest measurements on demand
  const refreshLiveData = useCallback(async () => {
    if (config.isMockEnabled || !isAuthenticated) return { ok: true };
    setIsRefreshing(true);
    try {
      const [hospitalsRes, stationsRes, manualRes, unitsRes] = await Promise.all([
        getSupabaseHospitals(),
        getSupabaseStations(),
        getSupabaseManualMeasurements(200),
        getSupabaseTreatmentUnits(),
      ]);

      const firstErr = stationsRes.error || hospitalsRes.error;
      if (firstErr) {
        setSupabaseError({
          code: firstErr.code || 'FETCH_ERROR',
          message: firstErr.message || 'Unable to read from Supabase',
        });
        return { ok: false, error: firstErr.message };
      }

      setSupabaseError(null);
      const hospitalsList = hospitalsRes.data || [];
      const stations = stationsRes.data || [];

      const nextHospitalMap = {};
      for (const h of hospitalsList) nextHospitalMap[h.hospital_id] = h.hospital_name;
      hospitalMapRef.current = nextHospitalMap;

      if (hospitalsList.length > 0) {
        setHospitals(hospitalsList);
      }

      const nextStationMap = {};
      for (const s of stations) nextStationMap[s.station_id] = s;
      stationMapRef.current = nextStationMap;
      setDevices(mapStationsToDevices(stations, hospitalsList));

      if (manualRes.data !== null) {
        setManualHistory(manualRes.data);
      }
      setTreatmentUnitsDbMissing(Boolean(unitsRes?.isMissingTable));
      if (Array.isArray(unitsRes?.data)) {
        setRawTreatmentUnits(unitsRes.data);
      }

      const measurementsRes = await getSupabaseMeasurements(200, nextStationMap);
      if (measurementsRes.error) {
        setSupabaseError({
          code: measurementsRes.error.code || 'FETCH_ERROR',
          message: measurementsRes.error.message || 'Unable to read measurement_data',
        });
        return { ok: false, error: measurementsRes.error.message };
      }

      setSensorHistory(measurementsRes.data || []);
      setLastRefreshedAt(new Date().toISOString());
      return { ok: true };
    } finally {
      setIsRefreshing(false);
    }
  }, [isAuthenticated]);

  // Save manual entry into `manual_measurements`
  const addHistoryRecord = useCallback(async (record) => {
    const modeLabel = record.mode === 'after' ? t('section.set1') : t('section.set2');
    const actor = user?.email || 'unknown';

    if (!config.isMockEnabled) {
      const stations = Object.values(stationMapRef.current);
      const matching = stations.filter((s) => resolveStationMode(s) === record.mode);
      const preferred =
        matching.find((s) => !String(s.device_code || '').toLowerCase().includes('test')) || matching[0];

      const activeUnitStationId =
        record.mode === 'before' ? activeUnit?.preStationId : activeUnit?.postStationId;
      const resolvedUnitId =
        record.unitId !== undefined
          ? record.unitId
          : activeUnit && !activeUnit.isVirtual
            ? activeUnit.id
            : null;

      const saved = await insertSupabaseManualMeasurement(record, {
        hospitalId: user?.hospitalId ?? 1,
        stationId: record.stationId ?? activeUnitStationId ?? preferred?.station_id ?? null,
        unitId: resolvedUnitId,
        sensorRecordId: record.sensorRecordId ?? null,
        recordedBy: actor,
      });

      if (!saved) {
        return { ok: false, error: 'save_failed' };
      }

      recentManualIdsRef.current.add(saved.id);
      setTimeout(() => recentManualIdsRef.current.delete(saved.id), 30000);

      setManualHistory((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)].slice(0, 500));
      addLog(
        `Manual record saved by <strong>${escapeHtml(actor)}</strong> (${escapeHtml(modeLabel)}).`,
        'MANUAL ENTRY',
        true,
        actor
      );
      return { ok: true, data: saved };
    }

    const localRecord = {
      ...record,
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      isManual: true,
      recordedBy: actor,
      stationId: record.stationId ?? null,
      unitId: record.unitId ?? (activeUnit && !activeUnit.isVirtual ? activeUnit.id : null),
      sensorRecordId: record.sensorRecordId ?? null,
    };
    setManualHistory((prev) => [localRecord, ...prev].slice(0, 500));
    addLog(
      `Manual record saved by <strong>${escapeHtml(actor)}</strong> (${escapeHtml(modeLabel)}).`,
      'MANUAL ENTRY'
    );
    return { ok: true, data: localRecord };
  }, [user, activeUnit, addLog, t]);

  // Edit an existing manual measurement record (sensor records are read-only)
  const updateHistoryRecord = useCallback(async (record, updatedValues) => {
    if (isViewer || !record?.isManual) {
      return { ok: false, error: 'forbidden' };
    }
    const actor = user?.email || 'unknown';
    const modeLabel = (updatedValues.mode || record.mode) === 'after' ? t('section.set1') : t('section.set2');

    if (!config.isMockEnabled) {
      if (!record.dbId) return { ok: false, error: 'invalid_record' };
      const saved = await updateSupabaseManualMeasurement(record.dbId, updatedValues);
      if (!saved) return { ok: false, error: 'save_failed' };
      setManualHistory((prev) => prev.map((item) => (item.id === saved.id ? saved : item)));
      addLog(
        `Manual record #${escapeHtml(record.dbId)} updated by <strong>${escapeHtml(actor)}</strong> (${escapeHtml(modeLabel)}).`,
        'MANUAL ENTRY',
        true,
        actor
      );
      return { ok: true, data: saved };
    }

    const merged = { ...record, ...updatedValues };
    setManualHistory((prev) => prev.map((item) => (item.id === record.id ? merged : item)));
    addLog(
      `Manual record updated by <strong>${escapeHtml(actor)}</strong> (${escapeHtml(modeLabel)}).`,
      'MANUAL ENTRY'
    );
    return { ok: true, data: merged };
  }, [isViewer, user, addLog, t]);

  // Delete an existing manual measurement record (sensor records are read-only)
  const deleteHistoryRecord = useCallback(async (record) => {
    if (isViewer || !record?.isManual) {
      return { ok: false, error: 'forbidden' };
    }
    const actor = user?.email || 'unknown';
    const modeLabel = record.mode === 'after' ? t('section.set1') : t('section.set2');

    if (!config.isMockEnabled) {
      if (!record.dbId) return { ok: false, error: 'invalid_record' };
      const deleted = await deleteSupabaseManualMeasurement(record.dbId);
      if (!deleted) return { ok: false, error: 'delete_failed' };
      setManualHistory((prev) => prev.filter((item) => item.id !== record.id));
      addLog(
        `Manual record #${escapeHtml(record.dbId)} deleted by <strong>${escapeHtml(actor)}</strong> (${escapeHtml(modeLabel)}).`,
        'MANUAL ENTRY',
        true,
        actor
      );
      return { ok: true };
    }

    setManualHistory((prev) => prev.filter((item) => item.id !== record.id));
    addLog(
      `Manual record deleted by <strong>${escapeHtml(actor)}</strong> (${escapeHtml(modeLabel)}).`,
      'MANUAL ENTRY'
    );
    return { ok: true };
  }, [isViewer, user, addLog, t]);

  const contextValue = useMemo(
    () => ({
      language,
      toggleLanguage,
      theme,
      toggleTheme,
      t,
      hospitals,
      hospitalName,
      supabaseError,
      isRefreshing,
      lastRefreshedAt,
      refreshLiveData,
      queryHistoryDateRange,
      user,
      authLoading,
      isPasswordRecovery,
      authNotice,
      clearAuthNotice: () => setAuthNotice(''),
      mfaRequired,
      mfaEnabled,
      mfaPendingEmail,
      isMfaModalOpen,
      setIsMfaModalOpen,
      mfaBannerDismissed,
      dismissMfaBanner,
      verifyMfaLogin,
      cancelMfaLogin,
      startMfaEnrollment,
      confirmMfaEnrollment,
      disableMfa,
      isAuthenticated,
      isSuperAdmin,
      isAdmin,
      isViewer,
      login,
      loginWithGoogle,
      loginWithLine,
      recheckLineApproval,
      clearLinePendingState,
      lineAuthLoading,
      linePendingState,
      isAlertModalOpen,
      setIsAlertModalOpen,
      alertSettings,
      alertLogs,
      alertSettingsLoading,
      alertDbMissing,
      alertLinkBanner,
      clearAlertLinkBanner: () => setAlertLinkBanner(null),
      loadMyAlertSettings,
      saveMyAlertSettings,
      sendTestLineAlert,
      linkLineAccountForAlerts,
      unlinkLineAccountForAlerts,
      displayThresholds,
      isThresholdsModalOpen,
      setIsThresholdsModalOpen,
      thresholdsModalFocus,
      openThresholdsModal,
      saveMyDisplayThresholds,
      resetMyDisplayThresholds,
      signUp,
      requestPasswordReset,
      completePasswordReset,
      logout,
      currentView,
      setCurrentView,
      historyData,
      sensorHistory,
      manualHistory,
      addHistoryRecord,
      updateHistoryRecord,
      deleteHistoryRecord,
      historyViewMode,
      setHistoryViewMode,
      devices,
      addDevice,
      updateDevice,
      deleteDevice,
      treatmentUnits,
      rawTreatmentUnits,
      treatmentUnitsDbMissing,
      activeUnitId,
      setActiveUnitId,
      activeUnit,
      unitDevices,
      unitSensorHistory,
      unitManualHistory,
      unitHistoryData,
      unitSummaries,
      addTreatmentUnit,
      updateTreatmentUnit,
      deleteTreatmentUnit,
      users,
      addUser,
      updateUser,
      deleteUser,
      pendingUsers,
      acceptPendingUser,
      rejectPendingUser,
      logs,
      addLog,
    }),
    [
      language,
      toggleLanguage,
      theme,
      toggleTheme,
      t,
      hospitals,
      hospitalName,
      supabaseError,
      isRefreshing,
      lastRefreshedAt,
      refreshLiveData,
      queryHistoryDateRange,
      user,
      authLoading,
      isPasswordRecovery,
      authNotice,
      mfaRequired,
      mfaEnabled,
      mfaPendingEmail,
      isMfaModalOpen,
      mfaBannerDismissed,
      dismissMfaBanner,
      verifyMfaLogin,
      cancelMfaLogin,
      startMfaEnrollment,
      confirmMfaEnrollment,
      disableMfa,
      isAuthenticated,
      isSuperAdmin,
      isAdmin,
      isViewer,
      login,
      loginWithGoogle,
      loginWithLine,
      recheckLineApproval,
      clearLinePendingState,
      lineAuthLoading,
      linePendingState,
      isAlertModalOpen,
      alertSettings,
      alertLogs,
      alertSettingsLoading,
      alertDbMissing,
      alertLinkBanner,
      loadMyAlertSettings,
      saveMyAlertSettings,
      sendTestLineAlert,
      linkLineAccountForAlerts,
      unlinkLineAccountForAlerts,
      displayThresholds,
      isThresholdsModalOpen,
      thresholdsModalFocus,
      openThresholdsModal,
      saveMyDisplayThresholds,
      resetMyDisplayThresholds,
      signUp,
      requestPasswordReset,
      completePasswordReset,
      logout,
      currentView,
      historyData,
      sensorHistory,
      manualHistory,
      addHistoryRecord,
      updateHistoryRecord,
      deleteHistoryRecord,
      historyViewMode,
      devices,
      addDevice,
      updateDevice,
      deleteDevice,
      treatmentUnits,
      rawTreatmentUnits,
      treatmentUnitsDbMissing,
      activeUnitId,
      setActiveUnitId,
      activeUnit,
      unitDevices,
      unitSensorHistory,
      unitManualHistory,
      unitHistoryData,
      unitSummaries,
      addTreatmentUnit,
      updateTreatmentUnit,
      deleteTreatmentUnit,
      users,
      addUser,
      updateUser,
      deleteUser,
      pendingUsers,
      acceptPendingUser,
      rejectPendingUser,
      logs,
      addLog,
    ]
  );

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
