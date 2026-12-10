import { createClient } from '@supabase/supabase-js';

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
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

function isMissingLineColumnError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (code === '42703' || code === 'PGRST204') && msg.includes('line_user_id');
}

export function createLineAuthHandler({
  fetchImpl = fetch,
  createAdminClient = (url, serviceRoleKey) =>
    createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }),
  env = process.env,
} = {}) {
  return async function handleLineAuth(request) {
    try {
      const lineChannelId = String(env.LINE_CHANNEL_ID || '').trim();
      const rawSupabaseUrl = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
      const supabaseUrl = rawSupabaseUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
      const serviceRoleKey = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

      if (!lineChannelId || !supabaseUrl || !serviceRoleKey) {
        console.error('[api/line-auth] Missing server environment variables', {
          hasLineChannelId: Boolean(lineChannelId),
          hasSupabaseUrl: Boolean(supabaseUrl),
          hasServiceRoleKey: Boolean(serviceRoleKey),
        });
        return jsonResponse({ ok: false, error: 'line_server_not_configured' }, 503);
      }

      let body = null;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'invalid_request_body' }, 400);
      }

      const idToken = String(body?.idToken || '').trim();
      if (!idToken) {
        return jsonResponse({ ok: false, error: 'missing_line_token' }, 400);
      }

      // 1. Verify LINE ID Token cryptographically with LINE's official verify endpoint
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
        console.error('[api/line-auth] LINE token verification failed', {
          status: verifyRes.status,
          error: verified?.error,
          description: verified?.error_description,
        });
        return jsonResponse({ ok: false, error: 'invalid_line_token' }, 401);
      }

      const lineUserId = String(verified.sub).trim();
      const displayName = String(verified.name || 'LINE User').trim() || 'LINE User';
      const pictureUrl = verified.picture ? String(verified.picture).trim() : null;
      const lineProfile = { name: displayName, pictureUrl };

      const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey);

      // 2. Check existing user_profiles row by verified line_user_id
      const { data: existingProfile, error: lookupError } = await supabaseAdmin
        .from('user_profiles')
        .select('*')
        .eq('line_user_id', lineUserId)
        .maybeSingle();

      if (lookupError) {
        console.error('[api/line-auth] user_profiles lookup failed', lookupError);
        if (isMissingLineColumnError(lookupError)) {
          return jsonResponse({ ok: false, error: 'line_db_not_migrated' }, 503);
        }
        return jsonResponse({ ok: false, error: 'database_error' }, 500);
      }

      // 3. First-time LINE user -> create pending approval request (NO session issued)
      if (!existingProfile) {
        const syntheticEmail = `line_${lineUserId.toLowerCase()}@line.hydro.local`;
        const { error: insertError } = await supabaseAdmin.from('user_profiles').insert([
          {
            hospital_id: 1,
            full_name: displayName,
            email: syntheticEmail,
            role: 'user',
            status: 'pending',
            auth_provider: 'line',
            line_user_id: lineUserId,
            line_display_name: displayName,
            line_picture_url: pictureUrl,
            avatar_url: pictureUrl,
            requested_at: new Date().toISOString(),
          },
        ]);

        if (insertError) {
          console.error('[api/line-auth] Failed to create pending LINE profile', insertError);
          if (isMissingLineColumnError(insertError)) {
            return jsonResponse({ ok: false, error: 'line_db_not_migrated' }, 503);
          }
          return jsonResponse({ ok: false, error: 'profile_create_failed' }, 500);
        }

        // Best-effort audit log for Admin visibility
        try {
          await supabaseAdmin.from('system_logs').insert([
            {
              hospital_id: 1,
              actor_email: syntheticEmail,
              action_type: 'LINE REQUEST',
              message: `New LINE access request from <strong>${escapeHtml(displayName)}</strong>.`,
            },
          ]);
        } catch (logErr) {
          console.error('[api/line-auth] Failed to write LINE REQUEST audit log', logErr);
        }

        return jsonResponse(
          {
            ok: false,
            status: 'pending_approval',
            isNewRequest: true,
            lineProfile,
          },
          200
        );
      }

      // 4. Refresh LINE display name / avatar metadata (best-effort)
      const resolvedName = existingProfile.full_name || displayName;
      const resolvedPicture = pictureUrl || existingProfile.line_picture_url || existingProfile.avatar_url || null;

      if (existingProfile.status === 'pending') {
        try {
          await supabaseAdmin
            .from('user_profiles')
            .update({
              line_display_name: displayName,
              line_picture_url: resolvedPicture,
              avatar_url: resolvedPicture,
            })
            .eq('user_id', existingProfile.user_id);
        } catch { }

        return jsonResponse(
          {
            ok: false,
            status: 'pending_approval',
            isNewRequest: false,
            lineProfile: { name: resolvedName, pictureUrl: resolvedPicture },
          },
          200
        );
      }

      if (existingProfile.status !== 'approved') {
        return jsonResponse(
          {
            ok: false,
            status: 'account_rejected',
            lineProfile: { name: resolvedName, pictureUrl: resolvedPicture },
          },
          403
        );
      }

      // 5. Approved LINE user -> ensure auth.users exists & generate one-time magiclink tokenHash
      const authEmail = String(
        existingProfile.email || `line_${lineUserId.toLowerCase()}@line.hydro.local`
      )
        .trim()
        .toLowerCase();

      if (!existingProfile.auth_user_id) {
        const createRes = await supabaseAdmin.auth.admin.createUser({
          email: authEmail,
          email_confirm: true,
          user_metadata: {
            full_name: resolvedName,
            auth_provider: 'line',
            line_user_id: lineUserId,
            avatar_url: resolvedPicture,
          },
        });
        // Ignore "already registered" error so previously-deleted-and-reapproved LINE accounts still work
        if (
          createRes.error &&
          !String(createRes.error.message || '').toLowerCase().includes('already')
        ) {
          console.error('[api/line-auth] Failed to provision auth user for LINE account', createRes.error);
          return jsonResponse({ ok: false, error: 'auth_provision_failed' }, 500);
        }
      }

      const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email: authEmail,
      });

      const tokenHash = linkData?.properties?.hashed_token || null;
      const authUserId = linkData?.user?.id || existingProfile.auth_user_id || null;

      if (linkError || !tokenHash) {
        console.error('[api/line-auth] Failed to generate one-time session token', linkError);
        return jsonResponse({ ok: false, error: 'session_mint_failed' }, 500);
      }

      // Keep user_profiles linked to exact auth_user_id and updated LINE avatar
      try {
        await supabaseAdmin
          .from('user_profiles')
          .update({
            auth_user_id: authUserId,
            line_display_name: displayName,
            line_picture_url: resolvedPicture,
            avatar_url: resolvedPicture,
          })
          .eq('user_id', existingProfile.user_id);
      } catch (updateErr) {
        console.error('[api/line-auth] Non-fatal profile metadata update error', updateErr);
      }

      return jsonResponse(
        {
          ok: true,
          status: 'approved',
          tokenHash,
          email: authEmail,
          lineProfile: { name: resolvedName, pictureUrl: resolvedPicture },
        },
        200
      );
    } catch (err) {
      console.error('[api/line-auth] Unhandled error', err);
      return jsonResponse({ ok: false, error: 'internal_server_error' }, 500);
    }
  };
}

const defaultHandler = createLineAuthHandler();

export async function POST(request) {
  return defaultHandler(request);
}
