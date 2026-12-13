import { createClient } from '@supabase/supabase-js';
import {
  processWaterMeasurementEvent,
  verifyTimingSafeSecret,
} from '../lib/lineAlertsCore.js';

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export function createLineAlertWebhookHandler({
  fetchImpl = fetch,
  createAdminClient = (url, serviceRoleKey) =>
    createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  env = process.env,
  nowFn = () => Date.now(),
} = {}) {
  return async function handleLineAlertWebhook(request) {
    try {
      const webhookSecret = String(env.ALERT_WEBHOOK_SECRET || '').trim();
      const lineAccessToken = String(env.LINE_MESSAGING_ACCESS_TOKEN || '').trim();
      const rawSupabaseUrl = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
      const supabaseUrl = rawSupabaseUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
      const serviceRoleKey = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      const liffId = String(env.VITE_LINE_LIFF_ID || '').trim();

      if (!webhookSecret || !lineAccessToken || !supabaseUrl || !serviceRoleKey) {
        console.error('[api/line-alert-webhook] Missing server environment variables', {
          hasWebhookSecret: Boolean(webhookSecret),
          hasLineAccessToken: Boolean(lineAccessToken),
          hasSupabaseUrl: Boolean(supabaseUrl),
          hasServiceRoleKey: Boolean(serviceRoleKey),
        });
        return jsonResponse({ ok: false, error: 'alert_server_not_configured' }, 503);
      }

      const providedHeader =
        request.headers.get('x-webhook-secret') ||
        String(request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');

      if (!verifyTimingSafeSecret(providedHeader, webhookSecret)) {
        return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
      }

      let payload = null;
      try {
        payload = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'invalid_json_body' }, 400);
      }

      // Supabase Database Webhook sends { type: 'INSERT', table: 'measurement_data', record: {...} }
      const eventType = String(payload?.type || 'INSERT').toUpperCase();
      if (eventType !== 'INSERT') {
        return jsonResponse({ ok: true, skipped: true, reason: `ignored_event_${eventType}` }, 200);
      }

      const record = payload?.record || null;
      if (!record || typeof record !== 'object') {
        return jsonResponse({ ok: false, error: 'missing_record' }, 400);
      }

      const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey);
      const result = await processWaterMeasurementEvent({
        record,
        supabaseAdmin,
        lineAccessToken,
        liffId,
        nowMs: nowFn(),
        fetchImpl,
      });

      if (!result.ok) {
        const status = result.error === 'alerts_db_not_migrated' ? 503 : 500;
        return jsonResponse(result, status);
      }

      return jsonResponse(result, 200);
    } catch (err) {
      console.error('[api/line-alert-webhook] Unhandled error', err);
      return jsonResponse({ ok: false, error: 'internal_server_error' }, 500);
    }
  };
}

const defaultHandler = createLineAlertWebhookHandler();

export async function POST(request) {
  return defaultHandler(request);
}
