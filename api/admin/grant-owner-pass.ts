// ONE-TIME owner pass grant — Supabase shift ke baad owner ka All Govt pass
// entitlements me lagane ke liye. Service-role key sirf Vercel env me hai,
// isliye grant server endpoint se hota hai; key kabhi bahar nahi aati.
//
// Safety design:
//  - Fixed grant: email / pass_type / expiry code me hard-coded hain. Token
//    leak ho bhi jaye to sirf wahi ek intended grant repeat ho sakta hai,
//    koi generic admin power nahi milti.
//  - OWNER_GRANT_TOKEN env absent = 404 (fail-closed, endpoint exist hi
//    nahi karta jaisa behave karta hai). Token header me, timing-safe compare.
//  - Idempotent: existing manual all_govt entitlement (order_id NULL,
//    expiry >= target) hai to dobara insert nahi hota.
//  - Auth user na ho to password-LESS confirmed user banta hai (owner ka
//    password hum kabhi set nahi karte); owner baad me Google sign-in
//    (same verified email link ho jata hai) ya password-reset se ghusega.
//
// USE KE BAAD: ye file delete + OWNER_GRANT_TOKEN env remove + redeploy.

import { createHash, timingSafeEqual } from 'node:crypto';
import { getSupabaseServerConfig } from '../_lib/supabaseServer.js';

const OWNER_EMAIL = 'gig.ritik546@gmail.com';
const PASS_TYPE = 'all_govt';
// 29 June 2027, din ke end tak IST (23:59:59 IST = 18:29:59 UTC).
const EXPIRES_AT = '2027-06-29T18:29:59.000Z';

interface VercelLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

function tokenMatches(provided: string, expected: string): boolean {
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse,
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  const expectedToken = (process.env.OWNER_GRANT_TOKEN || '').trim();
  if (!expectedToken) {
    // Env hata diya = endpoint band. 404 taaki existence bhi confirm na ho.
    res.status(404).json({ ok: false, message: 'Not found.' });
    return;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ ok: false, message: 'Method not allowed. Use POST.' });
    return;
  }
  const headerToken = req.headers['x-owner-grant-token'];
  const providedToken = (Array.isArray(headerToken) ? headerToken[0] : headerToken || '').trim();
  if (!providedToken || !tokenMatches(providedToken, expectedToken)) {
    res.status(401).json({ ok: false, message: 'Unauthorized.' });
    return;
  }

  const config = getSupabaseServerConfig();
  if (!config) {
    res.status(503).json({ ok: false, code: 'supabase_not_configured' });
    return;
  }

  const serviceFetch = (path: string, init: RequestInit): Promise<Response> =>
    fetch(`${config.url}${path}`, {
      ...init,
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });

  try {
    // 1. Auth user dhundo (admin list, paginated).
    let userId: string | null = null;
    let userCreated = false;
    for (let page = 1; page <= 20 && !userId; page += 1) {
      const listRes = await serviceFetch(
        `/auth/v1/admin/users?page=${page}&per_page=200`,
        { method: 'GET' },
      );
      if (!listRes.ok) {
        res.status(502).json({ ok: false, code: `auth_list_${listRes.status}` });
        return;
      }
      const data = await listRes.json().catch(() => null);
      const users: Array<{ id?: string; email?: string }> = Array.isArray(data?.users)
        ? data.users
        : [];
      const match = users.find(
        (u) => String(u?.email || '').trim().toLowerCase() === OWNER_EMAIL,
      );
      if (match?.id) userId = String(match.id);
      if (users.length < 200) break;
    }

    // 2. User nahi hai to password-less confirmed user banao.
    if (!userId) {
      const createRes = await serviceFetch('/auth/v1/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          email: OWNER_EMAIL,
          email_confirm: true,
          user_metadata: { owner_grant: 'all_govt_until_2027-06-29' },
        }),
      });
      if (!createRes.ok) {
        res.status(502).json({ ok: false, code: `auth_create_${createRes.status}` });
        return;
      }
      const created = await createRes.json().catch(() => null);
      if (!created?.id) {
        res.status(502).json({ ok: false, code: 'auth_create_no_id' });
        return;
      }
      userId = String(created.id);
      userCreated = true;
    }

    // 3. Idempotency: manual all_govt entitlement pehle se hai?
    const existingRes = await serviceFetch(
      `/rest/v1/entitlements?user_id=eq.${encodeURIComponent(userId)}` +
        `&pass_type=eq.${PASS_TYPE}&order_id=is.null` +
        `&expires_at=gte.${encodeURIComponent(EXPIRES_AT)}` +
        `&select=id,expires_at&limit=1`,
      { method: 'GET' },
    );
    if (!existingRes.ok) {
      res.status(502).json({ ok: false, code: `entitlement_read_${existingRes.status}` });
      return;
    }
    const existing = await existingRes.json().catch(() => null);
    if (Array.isArray(existing) && existing.length > 0) {
      res.status(200).json({
        ok: true,
        alreadyGranted: true,
        userCreated,
        entitlementId: String(existing[0]?.id || ''),
        expiresAt: String(existing[0]?.expires_at || EXPIRES_AT),
      });
      return;
    }

    // 4. Grant insert (order_id NULL = manual grant, valid row hai).
    const insertRes = await serviceFetch('/rest/v1/entitlements', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: userId,
        pass_type: PASS_TYPE,
        order_id: null,
        starts_at: new Date().toISOString(),
        expires_at: EXPIRES_AT,
      }),
    });
    if (!insertRes.ok) {
      res.status(502).json({ ok: false, code: `entitlement_insert_${insertRes.status}` });
      return;
    }
    const inserted = await insertRes.json().catch(() => null);
    const row = Array.isArray(inserted) ? inserted[0] : null;
    res.status(200).json({
      ok: true,
      alreadyGranted: false,
      userCreated,
      entitlementId: String(row?.id || ''),
      expiresAt: String(row?.expires_at || EXPIRES_AT),
    });
  } catch {
    res.status(502).json({ ok: false, code: 'network_error' });
  }
}
