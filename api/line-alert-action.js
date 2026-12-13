import { createClient } from '@supabase/supabase-js';
import {
  buildTestFlexMessage,
  isMissingAlertsTableError,
  normalizeAlertSettings,
  sendLinePushMessage,
} from '../lib/lineAlertsCore.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export function createLineAlertActionHandler({
  fetchImpl = fetch,
  createAdminClient = (url, serviceRoleKey) =>
    createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  env = process.env,
} = {}) {
  return async function handleLineAlertAction(request) {
    try {
      const rawSupabaseUrl = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
      const supabaseUrl = rawSupabaseUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
      const serviceRoleKey = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      const lineChannelId = String(env.LINE_CHANNEL_ID || '').trim();
      const lineAccessToken = String(env.LINE_MESSAGING_ACCESS_TOKEN || '').trim();
      const liffId = String(env.VITE_LINE_LIFF_ID || '').trim();

      if (!supabaseUrl || !serviceRoleKey) {
        return jsonResponse({ ok: false, error: 'alert_server_not_configured' }, 503);
      }

      const authHeader = String(request.headers.get('authorization') || '');
      const accessToken = authHeader.replace(/^Bearer\s+/i, '').trim();
      if (!accessToken) {
        return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
      }

      let body = null;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'invalid_json_body' }, 400);
      }

      const action = String(body?.action || '').trim();
      const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey);

      const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(accessToken);
      const authUser = authData?.user || null;
      if (authErr || !authUser) {
        return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
      }

      const { data: profile, error: profileErr } = await supabaseAdmin
        .from('user_profiles')
        .select('*')
        .eq('auth_user_id', authUser.id)
        .maybeSingle();

      if (profileErr || !profile || profile.status !== 'approved') {
        return jsonResponse({ ok: false, error: 'account_not_approved' }, 403);
      }

      // Action 1: Send a test LINE Flex Message to caller's personal LINE chat
      if (action === 'test') {
        if (!lineAccessToken) {
          return jsonResponse({ ok: false, error: 'line_messaging_not_configured' }, 503);
        }
        if (!profile.line_user_id) {
          return jsonResponse({ ok: false, error: 'line_not_linked' }, 400);
        }

        const { data: settingsRow, error: settingsErr } = await supabaseAdmin
          .from('user_alert_settings')
          .select('*')
          .eq('user_id', profile.user_id)
          .maybeSingle();

        if (settingsErr && isMissingAlertsTableError(settingsErr)) {
          return jsonResponse({ ok: false, error: 'alerts_db_not_migrated' }, 503);
        }

        const settings = normalizeAlertSettings(settingsRow);
        const flexMessage = buildTestFlexMessage({
          userName: profile.full_name || profile.line_display_name || profile.email,
          settings,
          liffId,
        });

        const pushRes = await sendLinePushMessage({
          accessToken: lineAccessToken,
          to: profile.line_user_id,
          messages: [flexMessage],
          fetchImpl,
        });

        try {
          await supabaseAdmin.from('line_alert_logs').insert([
            {
              user_id: profile.user_id,
              station_id: null,
              station_name: null,
              alert_type: 'test',
              severity: 'info',
              summary: 'ทดสอบการส่งแจ้งเตือนเข้าแชทส่วนตัว LINE',
              delivery_status: pushRes.ok ? 'sent' : 'failed',
              error_message: pushRes.ok ? null : pushRes.errorMessage,
            },
          ]);
        } catch { }

        if (!pushRes.ok) {
          return jsonResponse(
            {
              ok: false,
              error: pushRes.errorCode || 'line_push_failed',
              detail: pushRes.errorMessage,
            },
            pushRes.status >= 400 && pushRes.status < 600 ? pushRes.status : 502
          );
        }

        return jsonResponse({ ok: true }, 200);
      }

      // Action 2: Link a LINE account to caller's existing Email / Google profile
      if (action === 'link_line') {
        if (!lineChannelId) {
          return jsonResponse({ ok: false, error: 'line_server_not_configured' }, 503);
        }

        const idToken = String(body?.idToken || '').trim();
        if (!idToken) {
          return jsonResponse({ ok: false, error: 'missing_line_token' }, 400);
        }

        const verifyParams = new URLSearchParams({
          id_token: idToken,
          client_id: lineChannelId,
        });

        const verifyRes = await fetchImpl('https://api.line.me/oauth2/v2.1/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: verifyParams.toString(),
        });

        let verified = null;
        try {
          verified = await verifyRes.json();
        } catch {
          verified = null;
        }

        if (!verifyRes.ok || !verified?.sub) {
          return jsonResponse({ ok: false, error: 'invalid_line_token' }, 401);
        }

        const lineUserId = String(verified.sub).trim();
        const displayName = String(verified.name || 'LINE User').trim() || 'LINE User';
        const pictureUrl = verified.picture ? String(verified.picture).trim() : null;

        // Prevent hijacking a LINE account already linked to a different user
        const { data: existingOwner, error: ownerErr } = await supabaseAdmin
          .from('user_profiles')
          .select('user_id')
          .eq('line_user_id', lineUserId)
          .maybeSingle();

        if (ownerErr) {
          console.error('[api/line-alert-action] line_user_id collision check failed', ownerErr);
          return jsonResponse({ ok: false, error: 'database_error' }, 500);
        }

        if (existingOwner && existingOwner.user_id !== profile.user_id) {
          return jsonResponse({ ok: false, error: 'line_already_linked' }, 409);
        }

        const { error: updateErr } = await supabaseAdmin
          .from('user_profiles')
          .update({
            line_user_id: lineUserId,
            line_display_name: displayName,
            line_picture_url: pictureUrl,
            avatar_url: profile.avatar_url || pictureUrl,
          })
          .eq('user_id', profile.user_id);

        if (updateErr) {
          console.error('[api/line-alert-action] Failed to bind LINE account', updateErr);
          return jsonResponse({ ok: false, error: 'link_line_failed' }, 500);
        }

        try {
          await supabaseAdmin.from('system_logs').insert([
            {
              hospital_id: profile.hospital_id ?? 1,
              actor_email: profile.email,
              action_type: 'LINE LINK',
              message: `User <strong>${escapeHtml(profile.email)}</strong> linked LINE account (<strong>${escapeHtml(displayName)}</strong>) for alerts.`,
            },
          ]);
        } catch { }

        return jsonResponse(
          {
            ok: true,
            lineProfile: {
              lineUserId,
              displayName,
              pictureUrl,
            },
          },
          200
        );
      }

      // Action 3: Unlink LINE from an Email/Google account (LINE-primary accounts cannot unlink)
      if (action === 'unlink_line') {
        const isLinePrimary =
          profile.auth_provider === 'line' ||
          String(profile.email || '').toLowerCase().endsWith('@line.hydro.local');

        if (isLinePrimary) {
          return jsonResponse({ ok: false, error: 'cannot_unlink_primary_line' }, 400);
        }

        const { error: unlinkErr } = await supabaseAdmin
          .from('user_profiles')
          .update({
            line_user_id: null,
            line_display_name: null,
            line_picture_url: null,
          })
          .eq('user_id', profile.user_id);

        if (unlinkErr) {
          console.error('[api/line-alert-action] Failed to unlink LINE account', unlinkErr);
          return jsonResponse({ ok: false, error: 'unlink_line_failed' }, 500);
        }

        return jsonResponse({ ok: true }, 200);
      }

      return jsonResponse({ ok: false, error: 'unsupported_action' }, 400);
    } catch (err) {
      console.error('[api/line-alert-action] Unhandled error', err);
      return jsonResponse({ ok: false, error: 'internal_server_error' }, 500);
    }
  };
}

const defaultHandler = createLineAlertActionHandler();

export async function POST(request) {
  return defaultHandler(request);
}
