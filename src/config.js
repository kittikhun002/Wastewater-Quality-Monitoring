// HydroMonitor Configuration Helper
// โหลดค่า Environment Variables จาก .env หรือใช้ Default Fallback

const rawUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  '';

const hasValidSupabase =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes('your-project') &&
  !supabaseAnonKey.includes('your-anon-key');

const lineLiffId = String(import.meta.env.VITE_LINE_LIFF_ID || '').trim();
const hasLineLiff = Boolean(lineLiffId) && !lineLiffId.includes('your-liff');

export const config = {
  appTitle: import.meta.env.VITE_APP_TITLE || 'HydroMonitor - ระบบติดตามคุณภาพน้ำเสีย',
  appVersion: import.meta.env.VITE_APP_VERSION || '1.2.0',
  hospitalName: import.meta.env.VITE_HOSPITAL_NAME || 'โรงพยาบาลพระนั่งเกล้า',
  defaultLang: import.meta.env.VITE_DEFAULT_LANG || 'th',
  supabaseUrl,
  supabaseAnonKey,
  hasValidSupabase,
  lineLiffId,
  hasLineLiff,
  // ถ้าตั้ง VITE_ENABLE_MOCK=false และมี supabase config ครบ ให้ใช้ข้อมูลจริง
  isMockEnabled: !hasValidSupabase || import.meta.env.VITE_ENABLE_MOCK === 'true',
  refreshInterval: Number(import.meta.env.VITE_REFRESH_INTERVAL) || 5000,
};

export default config;
