// ONE-TIME owner admin role set — gig account ko Supabase profiles.role='admin'
// dene ke liye. Service-role key sirf Vercel env me hai, isliye role server
// endpoint se set hota hai; key kabhi bahar nahi aati.
//
// Safety design (grant-owner-pass wala proven pattern):
//  - Fixed target: email + role code me hard-coded hain. Token leak ho bhi
//    jaye to sirf wahi ek intended role-set repeat ho sakta hai, koi generic
//    admin power nahi milti.
//  - OWNER_ADMIN_TOKEN env absent = 404 (fail-closed). Token header me,
//    timing-safe compare.
//  - Idempotent: role pehle se admin/super_admin hai to waisa hi rehta hai.
//  - Profile row na ho to auth user dhundh kar row banata hai (role admin).
//
// USE KE BAAD: ye file delete + OWNER_ADMIN_TOKEN env remove + redeploy.

import { createHash, timingSafeEqual } from 'node:crypto';
import { getSupabaseServerConfig } from '../_lib/supabaseServer.js';

const OWNER_EMAIL = 'gig.ritik546@gmail.com';
const TARGET_ROLE = 'admin';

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

  const expectedToken = (process.env.OWNER_ADMIN_TOKEN || '').trim();
  if (!expectedToken) {
    res.status(404).json({ ok: false, message: 'Not found.' });
    return;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ ok: false, message: 'Method not allowed. Use POST.' });
    return;
  }
  const headerToken = req.headers['x-owner-admin-token'];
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
    // 1. Profile row email se update karo (aam case: row pehle se hai).
    const patchRes = await serviceFetch(
      `/rest/v1/profiles?email=eq.${encodeURIComponent(OWNER_EMAIL)}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ role: TARGET_ROLE }),
      },
    );
    if (!patchRes.ok) {
      res.status(502).json({ ok: false, code: `profile_patch_${patchRes.status}` });
      return;
    }
    const patched = await patchRes.json().catch(() => null);
    if (Array.isArray(patched) && patched.length > 0) {
      res.status(200).json({
        ok: true,
        profileCreated: false,
        email: String(patched[0]?.email || OWNER_EMAIL),
        role: String(patched[0]?.role || ''),
      });
      return;
    }

    // 2. Row nahi hai: auth user dhundo, fir profile row banao.
    let userId: string | null = null;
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
    if (!userId) {
      res.status(404).json({ ok: false, code: 'auth_user_not_found' });
      return;
    }

    const insertRes = await serviceFetch('/rest/v1/profiles', {
      method: 'POST',
      headers: { Prefer: 'return=representation,resolution=merge-duplicates' },
      body: JSON.stringify({
        id: userId,
        email: OWNER_EMAIL,
        display_name: 'Ritik Sahu',
        role: TARGET_ROLE,
      }),
    });
    if (!insertRes.ok) {
      res.status(502).json({ ok: false, code: `profile_insert_${insertRes.status}` });
      return;
    }
    const inserted = await insertRes.json().catch(() => null);
    const row = Array.isArray(inserted) ? inserted[0] : null;
    res.status(200).json({
      ok: true,
      profileCreated: true,
      email: String(row?.email || OWNER_EMAIL),
      role: String(row?.role || ''),
    });
  } catch {
    res.status(502).json({ ok: false, code: 'network_error' });
  }
}
