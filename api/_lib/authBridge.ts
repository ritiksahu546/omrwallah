// Firebase -> Supabase session bridge.
//
// Problem: Supabase mode me bhi purana/Google login Firebase session me
// rehta tha, Supabase session banta hi nahi tha — isliye Supabase
// entitlements (Test Pass) wala user bhi locked dikhta tha.
//
// POST /api/auth/bridge
//   Authorization: Bearer <Firebase ID token>
//   -> Firebase token cryptographically verify (Google certs, aud/iss/exp)
//   -> email_verified mandatory (warna koi bhi kisi aur ke email par
//      Supabase session le lega)
//   -> service-role se usi email ka Supabase auth user dhundho (grant wala
//      user wahi hai), na mile to email_confirm:true ke saath banao
//   -> admin generateLink(magiclink) ka one-time hashed_token frontend ko do
//   -> frontend supabase verifyOtp(token_hash) se asli session banata hai
//
// Security: token kabhi log nahi hota, service key sirf server par,
// response me sirf one-time hashed token. IP rate-limit existing pattern.

import {
  checkRateLimit,
  extractBearerToken,
  getClientIp,
  getServerProjectConfig,
  verifyFirebaseIdToken,
  type DecodedFirebaseIdToken,
  type FetchLike,
} from './firebaseServerAuth.js';
import {
  getSupabaseServerConfig,
  isSupabaseBackendEnabled,
  type SupabaseServerConfig,
} from './supabaseServer.js';
import { fetchWithDeadline } from './fetchDeadline.js';

export interface AuthBridgeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface AuthBridgeResponse {
  status: (code: number) => AuthBridgeResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

export interface AuthBridgeDeps {
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  getProjectId?: () => string;
  getSupabaseConfig?: () => SupabaseServerConfig | null;
  isBackendEnabled?: () => boolean;
  fetchFn?: FetchLike;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
}

async function adminFetch(
  config: SupabaseServerConfig,
  path: string,
  init: RequestInit,
  fetchFn: FetchLike,
): Promise<Response> {
  return fetchWithDeadline(fetchFn, `${config.url}${path}`, {
    ...init,
    headers: {
      apikey: config.serviceRoleKey,
      Authorization: `Bearer ${config.serviceRoleKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
}

/** Email se Supabase auth user dhundho (admin list, bounded pages). */
async function findSupabaseUserByEmail(
  config: SupabaseServerConfig,
  email: string,
  fetchFn: FetchLike,
): Promise<{ id: string } | null> {
  const perPage = 200;
  for (let page = 1; page <= 10; page += 1) {
    const res = await adminFetch(
      config,
      `/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
      { method: 'GET' },
      fetchFn,
    );
    if (!res.ok) throw new Error(`admin_list_${res.status}`);
    const data = (await res.json().catch(() => null)) as { users?: unknown[] } | null;
    const users = Array.isArray(data?.users) ? data.users : [];
    for (const raw of users) {
      const user = raw as { id?: unknown; email?: unknown };
      if (
        typeof user?.email === 'string' &&
        user.email.trim().toLowerCase() === email &&
        typeof user?.id === 'string'
      ) {
        return { id: user.id };
      }
    }
    if (users.length < perPage) return null;
  }
  return null;
}

async function createSupabaseUser(
  config: SupabaseServerConfig,
  email: string,
  fetchFn: FetchLike,
): Promise<{ id: string }> {
  const res = await adminFetch(
    config,
    '/auth/v1/admin/users',
    {
      method: 'POST',
      body: JSON.stringify({
        email,
        email_confirm: true,
        user_metadata: { bridged_from: 'firebase' },
      }),
    },
    fetchFn,
  );
  if (!res.ok) throw new Error(`admin_create_${res.status}`);
  const user = (await res.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof user?.id !== 'string' || !user.id) throw new Error('admin_create_no_id');
  return { id: user.id };
}

async function generateMagicLinkTokenHash(
  config: SupabaseServerConfig,
  email: string,
  fetchFn: FetchLike,
): Promise<string> {
  const res = await adminFetch(
    config,
    '/auth/v1/admin/generate_link',
    {
      method: 'POST',
      body: JSON.stringify({ type: 'magiclink', email }),
    },
    fetchFn,
  );
  if (!res.ok) throw new Error(`generate_link_${res.status}`);
  const data = (await res.json().catch(() => null)) as Record<string, any> | null;
  const hashed =
    data?.hashed_token ||
    data?.properties?.hashed_token ||
    data?.action_link_properties?.hashed_token;
  if (typeof hashed !== 'string' || !hashed) throw new Error('generate_link_no_token');
  return hashed;
}

export function createAuthBridgeHandler(deps: AuthBridgeDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 10;

  return async function handler(req: AuthBridgeRequest, res: AuthBridgeResponse): Promise<void> {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed. Use POST.' });
      return;
    }

    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const clientIp = getClientIp(req.headers || {});
    const ipLimit = checkRateLimit(`auth_bridge:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({ ok: false, code: 'RATE_LIMITED', error: 'Bahut zyada requests aayi hain. Kripya 1 minute baad dobara try karein.' });
      return;
    }

    const backendEnabled = deps.isBackendEnabled ? deps.isBackendEnabled() : isSupabaseBackendEnabled();
    const config = deps.getSupabaseConfig ? deps.getSupabaseConfig() : getSupabaseServerConfig();
    if (!backendEnabled || !config) {
      res.status(503).json({ ok: false, code: 'BRIDGE_NOT_CONFIGURED', error: 'Session bridge abhi uplabdh nahi hai.' });
      return;
    }

    const rawToken = extractBearerToken(req.headers?.authorization ?? req.headers?.Authorization);
    if (!rawToken) {
      res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', error: 'Sign in required.' });
      return;
    }

    let decoded: DecodedFirebaseIdToken;
    try {
      const projectId = deps.getProjectId ? deps.getProjectId() : getServerProjectConfig().projectId;
      decoded = deps.verifyIdToken
        ? await deps.verifyIdToken(rawToken, projectId)
        : await verifyFirebaseIdToken(rawToken, projectId, { fetchFn });
    } catch (err) {
      // Token value kabhi log/response me nahi; sirf wajah ka naam log me
      // taaki Cloudflare/Vercel logs me asal fail point dikhe.
      console.error('auth bridge token verify fail:', err instanceof Error ? err.message : 'unknown');
      res.status(401).json({ ok: false, code: 'INVALID_AUTH_TOKEN', error: 'Login session verify nahi ho saka. Dobara sign in karein.' });
      return;
    }

    const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
    if (!email || !decoded.emailVerified) {
      res.status(403).json({
        ok: false,
        code: 'EMAIL_NOT_VERIFIED',
        error: 'Pass unlock ke liye verified email chahiye. Email verify karke dobara sign in karein, ya forgot-password se email login karein.',
      });
      return;
    }

    // Per-account abuse guard (verified email par hi lagta hai).
    const emailLimit = checkRateLimit(`auth_bridge:email:${email}`, 5, 60_000, nowMs);
    if (!emailLimit.allowed) {
      res.setHeader('Retry-After', String(emailLimit.retryAfterSeconds));
      res.status(429).json({ ok: false, code: 'RATE_LIMITED', error: 'Bahut zyada requests aayi hain. Kripya 1 minute baad dobara try karein.' });
      return;
    }

    try {
      const existing = await findSupabaseUserByEmail(config, email, fetchFn);
      if (!existing) {
        await createSupabaseUser(config, email, fetchFn);
      }
      const tokenHash = await generateMagicLinkTokenHash(config, email, fetchFn);
      res.status(200).json({ ok: true, tokenHash, type: 'magiclink', email });
    } catch (err) {
      // Stage code (admin_list_401, generate_link_500 jaisa) log + response
      // detail me — isme koi secret/token nahi hota, diagnosis aasan hota hai.
      const detail = err instanceof Error && /^[a-z_]+_\d+$/.test(err.message) ? err.message : 'bridge_unknown';
      console.error('auth bridge supabase stage fail:', detail);
      res.status(502).json({
        ok: false,
        code: 'BRIDGE_FAILED',
        detail,
        error: 'Session bridge nahi ho saka. Pass unlock ke liye email / forgot-password se sign in karein.',
      });
    }
  };
}

export default createAuthBridgeHandler();
