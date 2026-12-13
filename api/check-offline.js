import { handleSchedule } from '@vercel/schedules';
import { createClient } from '@supabase/supabase-js';
import { runOfflineCheck } from '../lib/lineAlertsCore.js';

export function createOfflineCheckRunner({
  fetchImpl = fetch,
  createAdminClient = (url, serviceRoleKey) =>
    createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  env = process.env,
  nowFn = () => Date.now(),
} = {}) {
  return async function executeOfflineCheck(metadata = {}) {
    const lineAccessToken = String(env.LINE_MESSAGING_ACCESS_TOKEN || '').trim();
    const rawSupabaseUrl = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
    const supabaseUrl = rawSupabaseUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
    const serviceRoleKey = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const liffId = String(env.VITE_LINE_LIFF_ID || '').trim();

    if (!lineAccessToken || !supabaseUrl || !serviceRoleKey) {
      console.warn('[api/check-offline] Alert env vars not configured yet; skipping scheduled check.');
      return { ok: false, skipped: true, error: 'alert_server_not_configured' };
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey);
    const result = await runOfflineCheck({
      supabaseAdmin,
      lineAccessToken,
      liffId,
      nowMs: nowFn(),
      fetchImpl,
    });

    console.log('[api/check-offline] Scheduled check finished', {
      executionId: metadata?.executionId || null,
      ...result,
    });

    return result;
  };
}

const runScheduledOfflineCheck = createOfflineCheckRunner();

export const POST = handleSchedule(async (metadata) => {
  await runScheduledOfflineCheck(metadata);
});
