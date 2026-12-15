import liff from '@line/liff';

const VALID_VIEWS = {
  dashboard: 'dashboard',
  history: 'history',
  manual: 'manual',
  pond3d: 'pond3d',
  '3d': 'pond3d',
  alerts: 'alerts',
};

let initPromise = null;
let initializedLiffId = null;
let liffReady = false;

/**
 * Parse requested view from URL query params (including LINE LIFF's ?liff.state=... redirect format)
 */
export function parseRequestedViewFromUrl(search = '', hash = '') {
  const extractView = (queryStr) => {
    if (!queryStr) return null;
    const clean = queryStr.startsWith('?') ? queryStr.slice(1) : queryStr;
    const params = new URLSearchParams(clean);
    const direct = String(params.get('view') || '').trim().toLowerCase();
    if (direct && VALID_VIEWS[direct]) {
      return VALID_VIEWS[direct];
    }

    const liffState = params.get('liff.state');
    if (liffState) {
      const idx = liffState.indexOf('?');
      const nestedQuery = idx >= 0 ? liffState.slice(idx + 1) : liffState;
      const nestedParams = new URLSearchParams(nestedQuery);
      const nestedView = String(nestedParams.get('view') || '').trim().toLowerCase();
      if (nestedView && VALID_VIEWS[nestedView]) {
        return VALID_VIEWS[nestedView];
      }
    }
    return null;
  };

  return extractView(search) || extractView(hash.includes('?') ? hash.slice(hash.indexOf('?')) : '');
}

/**
 * Parse optional ?unit=<id> deep-link param (including inside LINE LIFF's ?liff.state=...)
 */
export function parseRequestedUnitFromUrl(search = '', hash = '') {
  const extractUnit = (queryStr) => {
    if (!queryStr) return null;
    const clean = queryStr.startsWith('?') ? queryStr.slice(1) : queryStr;
    const params = new URLSearchParams(clean);
    const direct = String(params.get('unit') || '').trim();
    if (/^\d+$/.test(direct)) return Number(direct);

    const liffState = params.get('liff.state');
    if (liffState) {
      const idx = liffState.indexOf('?');
      const nestedQuery = idx >= 0 ? liffState.slice(idx + 1) : liffState;
      const nestedParams = new URLSearchParams(nestedQuery);
      const nestedUnit = String(nestedParams.get('unit') || '').trim();
      if (/^\d+$/.test(nestedUnit)) return Number(nestedUnit);
    }
    return null;
  };

  return extractUnit(search) || extractUnit(hash.includes('?') ? hash.slice(hash.indexOf('?')) : '');
}

/**
 * Clean up ?view=, ?unit=, and ?liff.state= params after deep-link navigation without reloading the page
 */
export function clearDeepLinkParamsFromUrl() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of ['view', 'unit', 'liff.state', 'code', 'state', 'liffClientId', 'liffRedirectUri']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  } catch { }
}

/**
 * Detect whether the page was opened inside the LINE app (Rich Menu / LIFF)
 * or is returning from a LINE Login redirect, so normal desktop browser visits
 * never show an unnecessary LINE loading spinner.
 */
export function shouldAutoInitLineOnLoad(
  search = typeof window !== 'undefined' ? window.location.search : '',
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : ''
) {
  if (/\bLine\//i.test(String(userAgent || '')) || /\bLIFF\b/i.test(String(userAgent || ''))) {
    return true;
  }
  try {
    const clean = String(search || '').startsWith('?') ? String(search).slice(1) : String(search || '');
    const params = new URLSearchParams(clean);
    if (
      params.has('liff.state') ||
      params.has('liffClientId') ||
      params.has('liffRedirectUri') ||
      (params.has('code') && params.has('state'))
    ) {
      return true;
    }
  } catch { }
  return false;
}

/**
 * Initialize LINE LIFF SDK once (safe to call repeatedly, with timeout guard)
 */
export async function initLineLiff(liffId, timeoutMs = 10000) {
  if (!liffId) {
    return { ready: false, isInClient: false, isLoggedIn: false, error: 'line_not_configured' };
  }

  if (liffReady && initializedLiffId === liffId) {
    return {
      ready: true,
      isInClient: liff.isInClient(),
      isLoggedIn: liff.isLoggedIn(),
      error: null,
    };
  }

  if (!initPromise || initializedLiffId !== liffId) {
    initializedLiffId = liffId;
    const initCall = liff.init({ liffId });
    const timeoutCall = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('line_init_timeout')), timeoutMs)
    );
    initPromise = Promise.race([initCall, timeoutCall])
      .then(() => {
        liffReady = true;
        return {
          ready: true,
          isInClient: liff.isInClient(),
          isLoggedIn: liff.isLoggedIn(),
          error: null,
        };
      })
      .catch((err) => {
        initPromise = null;
        liffReady = false;
        console.error('LINE LIFF init failed:', err);
        return {
          ready: false,
          isInClient: false,
          isLoggedIn: false,
          error: err?.message || 'line_init_failed',
        };
      });
  }

  return initPromise;
}

export async function triggerLineLogin(liffId) {
  const status = await initLineLiff(liffId);
  if (!status.ready) {
    return { ok: false, error: status.error || 'line_init_failed' };
  }
  if (!status.isLoggedIn) {
    liff.login({ redirectUri: window.location.href });
    return { ok: true, redirecting: true };
  }
  return { ok: true, redirecting: false };
}

export function getLineIdToken() {
  if (!liffReady) return null;
  try {
    return liff.getIDToken() || null;
  } catch {
    return null;
  }
}

export function logoutLineLiff() {
  if (!liffReady) return;
  try {
    if (!liff.isInClient() && liff.isLoggedIn()) {
      liff.logout();
    }
  } catch { }
}

export async function exchangeLineTokenWithServer(idToken) {
  if (!idToken) {
    return { ok: false, error: 'line_openid_missing' };
  }

  try {
    const res = await fetch('/api/line-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, error: 'line_api_unavailable' };
    }

    const payload = await res.json();
    return payload;
  } catch (err) {
    console.error('Failed to call /api/line-auth:', err);
    return { ok: false, error: 'line_api_unavailable' };
  }
}
