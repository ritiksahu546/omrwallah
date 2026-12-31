// Supabase client (REST, no extra dependency) — OMRWallah shift, Phase 1.
//
// Safety rules (deploy gate ke saath):
// - Default backend Firebase hi hai. Supabase tabhi active hoga jab
//   VITE_BACKEND=supabase AND VITE_SUPABASE_ANON_KEY dono set hon.
//   Flag off = ye file koi network call nahi karti, site pehle jaisi chalti hai.
// - Sirf public anon key browser me jayegi. Service-role key kabhi frontend me nahi.
// - Paid data ki suraksha Supabase RLS + server scoring RPC se hai;
//   correct_key client ko kabhi nahi milta (supabase/hardening.sql dekho).

const env = (import.meta as { env?: Record<string, string | undefined> }).env || {};

export const SUPABASE_URL =
  env.VITE_SUPABASE_URL || 'https://meypapzdnrcadkdusimg.supabase.co';
const SUPABASE_ANON_KEY = env.VITE_SUPABASE_ANON_KEY || '';

export type BackendMode = 'firebase' | 'supabase';

export function backendMode(): BackendMode {
  return env.VITE_BACKEND === 'supabase' && SUPABASE_ANON_KEY ? 'supabase' : 'firebase';
}

export function isSupabaseActive(): boolean {
  return backendMode() === 'supabase';
}

export interface SupabaseUser {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

export interface SupabaseSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
  user: SupabaseUser;
}

const SESSION_KEY = 'omr_supabase_session';

// Request deadline: Supabase/server atke to browser latka na rahe (15s).
const SUPABASE_FETCH_TIMEOUT_MS = 15_000;
function fetchWithDeadline(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...init,
    signal: init.signal || AbortSignal.timeout(SUPABASE_FETCH_TIMEOUT_MS),
  });
}

function toUser(raw: any): SupabaseUser {
  const meta = raw?.user_metadata || {};
  return {
    id: String(raw?.id || ''),
    email: String(raw?.email || ''),
    displayName: String(meta.display_name || meta.full_name || raw?.email?.split('@')[0] || 'Student'),
    emailVerified: Boolean(raw?.email_confirmed_at || raw?.confirmed_at),
  };
}

export function getStoredSupabaseSession(): SupabaseSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SupabaseSession;
    if (!parsed?.accessToken || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function storeSession(session: SupabaseSession | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // storage fail = session persist nahi hoga, app chalti rahegi
  }
}

async function authFetch(path: string, init: RequestInit, accessToken?: string): Promise<any> {
  const res = await fetchWithDeadline(`${SUPABASE_URL}/auth/v1${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      data?.msg || data?.message || data?.error_description || data?.error ||
      `Supabase auth error (${res.status})`;
    throw new Error(String(message));
  }
  return data;
}

function sessionFromAuthResponse(data: any): SupabaseSession | null {
  if (!data?.access_token || !data?.user?.id) return null;
  const session: SupabaseSession = {
    accessToken: String(data.access_token),
    refreshToken: String(data.refresh_token || ''),
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
    user: toUser(data.user),
  };
  storeSession(session);
  return session;
}

export async function getValidSupabaseSession(
  forceRefresh = false,
): Promise<SupabaseSession | null> {
  if (!isSupabaseActive()) return null;
  const session = getStoredSupabaseSession();
  if (!session) return null;
  if (!forceRefresh && session.expiresAt > Date.now() + 60_000) return session;
  if (!session.refreshToken) {
    storeSession(null);
    return null;
  }
  try {
    const data = await authFetch('/token?grant_type=refresh_token', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    });
    return sessionFromAuthResponse(data);
  } catch {
    storeSession(null);
    return null;
  }
}

export async function supabaseSignInWithEmail(email: string, password: string): Promise<SupabaseSession> {
  const data = await authFetch('/token?grant_type=password', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  const session = sessionFromAuthResponse(data);
  if (!session) throw new Error('Login failed. Please try again.');
  return session;
}

/** Returns session if email confirmation is off, else null (confirm-mail gaya). */
/** Sirf apni site ka path. Bahari/protocol-relative/scheme URL reject. */
export function safeInternalPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const path = value.trim();
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return null;
  if (path.includes('\\')) return null;
  return path;
}

function authRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  // Wahi page par wapas aao jahan se signup/reset shuru hua tha
  // (buy-gate pending checkout sessionStorage me rehta hai, wahi resume hoga).
  return `${window.location.origin}${safeInternalPath(window.location.pathname) || '/login'}`;
}

export async function supabaseSignUpWithEmail(
  email: string,
  password: string,
  displayName?: string,
): Promise<SupabaseSession | null> {
  const redirectTo = authRedirectUrl();
  const data = await authFetch(`/signup${redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : ''}`, {
    method: 'POST',
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
      data: displayName ? { display_name: displayName } : undefined,
    }),
  });
  return sessionFromAuthResponse(data);
}

export async function supabaseSignOut(): Promise<void> {
  const session = getStoredSupabaseSession();
  storeSession(null);
  if (!session || !isSupabaseActive()) return;
  try {
    await authFetch('/logout', { method: 'POST' }, session.accessToken);
  } catch {
    // local session saaf ho gaya, wahi kaafi hai
  }
}

/** PostgREST read. RLS decide karega kya dikhega. */
export async function supabaseSelect<T = any>(
  table: string,
  query: string,
): Promise<T[]> {
  const session = await getValidSupabaseSession();
  const res = await fetchWithDeadline(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session?.accessToken || SUPABASE_ANON_KEY}`,
    },
  });
  if (!res.ok) throw new Error(`Supabase read failed (${res.status})`);
  return (await res.json()) as T[];
}

/** Server scoring RPC — correct_key browser me kabhi nahi aata. */
export async function supabaseScoreAttempt(params: {
  paperId: string;
  answers: Record<string, string>;
  mode?: string;
  timeTakenSeconds?: number;
}): Promise<any> {
  const session = await getValidSupabaseSession();
  const res = await fetchWithDeadline(`${SUPABASE_URL}/rest/v1/rpc/score_paper`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session?.accessToken || SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_paper_id: params.paperId, p_answers: params.answers, p_mode: params.mode === 'omr' || params.mode === 'pyq' ? 'omr' : 'cbt', p_time_taken_seconds: params.timeTakenSeconds ?? null, p_save: true }),
  });
  if (!res.ok) throw new Error(`Scoring failed (${res.status})`);
  return res.json();
}

/** Password reset mail (Supabase Auth /recover). */
export async function supabaseResetPassword(email: string): Promise<void> {
  const redirectTo = authRedirectUrl();
  await authFetch(`/recover${redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : ''}`, {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

/**
 * Profile display_name update — RLS sirf apni row + sirf ye column allow
 * karta hai (hardening.sql). Baaki profile fields local cache me rehte hain
 * jab tak Supabase profiles table me unke column nahi bante.
 */
export async function supabaseUpdateDisplayName(userId: string, displayName: string): Promise<void> {
  const session = await getValidSupabaseSession();
  if (!session) throw new Error('Not signed in.');
  const res = await fetchWithDeadline(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session.accessToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ display_name: displayName.trim().slice(0, 100) }),
  });
  if (!res.ok) throw new Error(`Profile update failed (${res.status})`);
}

export interface SupabasePaperQuestion {
  q_no: number;
  text_en: string | null;
  text_hi: string | null;
  options: Array<{ key: string; en: string | null; hi: string | null }>;
  image_path: string | null;
}

export class SupabaseRpcError extends Error {
  code?: string;
  status: number;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Generic RPC call (user session ho to usi token se, warna anon/demo). */
export async function supabaseRpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const session = await getValidSupabaseSession();
  const res = await fetchWithDeadline(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session?.accessToken || SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new SupabaseRpcError(
      String(data?.message || `Supabase RPC ${fn} failed (${res.status})`),
      res.status,
      typeof data?.code === 'string' ? data.code : undefined,
    );
  }
  return data as T;
}

/**
 * Question content ka EKmatra client path. Response me correct_key /
 * explanation kabhi nahi hota (RPC whitelist karta hai). Paid paper par
 * bina active pass ke SupabaseRpcError code 42501 ('pass_required') aayega
 * — UI usi par lock/paywall dikhaye. Demo paper guest ko bhi milega, par
 * product ka register gate UI layer par pehle lagega.
 */
export async function supabaseGetPaperQuestions(
  paperId: string,
): Promise<SupabasePaperQuestion[]> {
  const rows = await supabaseRpc<any[]>('get_paper_questions', { p_paper_id: paperId });
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({
    q_no: Number(row?.q_no) || 0,
    text_en: row?.text_en ?? null,
    text_hi: row?.text_hi ?? null,
    options: Array.isArray(row?.options)
      ? row.options.map((opt: any) => ({
          key: String(opt?.key || '').toUpperCase(),
          en: opt?.en ?? null,
          hi: opt?.hi ?? null,
        }))
      : [],
    image_path: row?.image_path ?? null,
  }));
}

/** Demo ya active pass — paper khul sakta hai ya nahi (lock UI ke liye). */
export async function supabaseCanAccessPaper(paperId: string): Promise<boolean> {
  const result = await supabaseRpc<boolean>('can_access_paper', { p_paper_id: paperId });
  return result === true;
}

/**
 * Supabase Google OAuth (redirect flow). OAuth client Supabase dashboard me
 * configure hone ke baad hi kaam karega; tab tak AuthContext
 * VITE_SUPABASE_GOOGLE_OAUTH flag ke bina isey call nahi karta (Firebase
 * Google fallback chalta rehta hai). Redirect ke baad session hash
 * consumeSupabaseAuthHash() pakadta hai.
 */
export function supabaseGoogleOAuthEnabled(): boolean {
  return isSupabaseActive() && env.VITE_SUPABASE_GOOGLE_OAUTH === 'enabled';
}

const PKCE_VERIFIER_KEY = 'omr_pkce_verifier';

function base64Url(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createPkcePair(): Promise<{ verifier: string; challenge: string } | null> {
  try {
    if (!window.crypto?.getRandomValues || !window.crypto?.subtle) return null;
    const verifier = base64Url(window.crypto.getRandomValues(new Uint8Array(32)));
    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return { verifier, challenge: base64Url(new Uint8Array(digest)) };
  } catch {
    return null;
  }
}

export async function supabaseSignInWithGoogle(): Promise<void> {
  if (!isSupabaseActive()) {
    throw new Error('Google sign-in abhi uplabdh nahi hai. Email se sign in karein.');
  }
  const redirectTo = authRedirectUrl();
  const params = new URLSearchParams({ provider: 'google', redirect_to: redirectTo });
  // PKCE: verifier sirf sessionStorage me, challenge authorize URL me.
  // Crypto na mile to purana implicit flow (login tootte nahi).
  const pkce = await createPkcePair();
  if (pkce) {
    try {
      sessionStorage.setItem(PKCE_VERIFIER_KEY, pkce.verifier);
      params.set('code_challenge', pkce.challenge);
      params.set('code_challenge_method', 's256');
    } catch {
      // storage band hai to implicit flow chalega
    }
  }
  window.location.assign(`${SUPABASE_URL}/auth/v1/authorize?${params.toString()}`);
}

export interface SupabaseAuthHashResult {
  session: SupabaseSession | null;
  /** 'recovery' | 'signup' | 'magiclink' | null (OAuth return par aksar null) */
  type: string | null;
  provider: string | null;
  error: string | null;
}

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json) as Record<string, any>;
  } catch {
    return null;
  }
}

/**
 * OAuth / email-confirm / password-recovery redirect ke hash se session
 * banao. Hash hamesha URL se saaf kar diya jata hai taaki token history /
 * share me na jaye. Hash me auth params na hon to null.
 */
export async function consumeSupabaseAuthHash(): Promise<SupabaseAuthHashResult | null> {
  if (typeof window === 'undefined') return null;
  // PKCE return: ?code=... + sessionStorage verifier se session exchange.
  try {
    const search = new URLSearchParams(window.location.search);
    const code = search.get('code');
    if (code) {
      const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY) || '';
      sessionStorage.removeItem(PKCE_VERIFIER_KEY);
      search.delete('code');
      const cleanSearch = search.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`);
      if (!verifier) {
        return { session: null, type: null, provider: 'google', error: 'Sign-in session verify nahi ho saka. Dobara sign in karein.' };
      }
      const data = await authFetch('/token?grant_type=pkce', {
        method: 'POST',
        body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
      });
      const session = sessionFromAuthResponse(data);
      if (!session) {
        return { session: null, type: null, provider: 'google', error: 'Sign-in session verify nahi ho saka. Dobara sign in karein.' };
      }
      return { session, type: null, provider: 'google', error: null };
    }
  } catch {
    return { session: null, type: null, provider: 'google', error: 'Sign-in link kaam nahi kiya. Dobara try karein.' };
  }
  if (!window.location.hash) return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  const errorDescription = params.get('error_description') || params.get('error');
  if (!accessToken && !errorDescription) return null;
  const type = params.get('type');
  try {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  } catch {
    // ignore
  }
  if (!accessToken) {
    return {
      session: null,
      type,
      provider: null,
      error: 'Sign-in link kaam nahi kiya (link expire ho sakta hai). Dobara try karein.',
    };
  }
  const refreshToken = params.get('refresh_token') || '';
  const expiresIn = Number(params.get('expires_in') || 3600);
  let rawUser: any = null;
  try {
    rawUser = await authFetch('/user', { method: 'GET' }, accessToken);
  } catch {
    const payload = decodeJwtPayload(accessToken);
    if (payload?.sub) {
      rawUser = {
        id: payload.sub,
        email: payload.email || '',
        user_metadata: payload.user_metadata || {},
        app_metadata: payload.app_metadata || {},
        email_confirmed_at: payload.email ? new Date().toISOString() : null,
      };
    }
  }
  if (!rawUser?.id) {
    return { session: null, type, provider: null, error: 'Sign-in session verify nahi ho saka. Dobara sign in karein.' };
  }
  const session: SupabaseSession = {
    accessToken,
    refreshToken,
    expiresAt: Date.now() + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000,
    user: toUser(rawUser),
  };
  storeSession(session);
  const provider = String(rawUser?.app_metadata?.provider || '') || null;
  return { session, type, provider, error: null };
}

/** Recovery session se naya password set karo (PUT /auth/v1/user). */
export async function supabaseUpdatePassword(newPassword: string): Promise<void> {
  const session = getStoredSupabaseSession();
  if (!session?.accessToken) throw new Error('Session expire ho gaya hai. Reset link dobara mangayein.');
  await authFetch('/user', {
    method: 'PUT',
    body: JSON.stringify({ password: newPassword }),
  }, session.accessToken);
}

/**
 * Firebase -> Supabase session bridge (client side).
 * Firebase ID token server (/api/auth/bridge) ko bhejo; server verified
 * email ke Supabase user ke liye one-time magiclink hashed token deta hai;
 * yahan verifyOtp(token_hash) se asli Supabase session banta hai aur
 * omr_supabase_session me save hota hai. Token kabhi log nahi hota.
 */
export async function bridgeFirebaseSessionToSupabase(
  firebaseIdToken: string,
): Promise<SupabaseSession> {
  if (!isSupabaseActive()) throw new Error('Supabase mode active nahi hai.');
  const res = await fetchWithDeadline('/api/auth/bridge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${firebaseIdToken}`,
    },
    body: JSON.stringify({}),
  });
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    tokenHash?: string;
    type?: string;
    error?: string;
  } | null;
  if (!res.ok || !data?.ok || !data.tokenHash) {
    throw new Error(
      data?.error ||
        'Session bridge nahi ho saka. Pass unlock ke liye email / forgot-password se sign in karein.',
    );
  }
  // GoTrue verify: type 'magiclink' primary; kuch versions 'email' mangte
  // hain — pehla fail ho to dusra try (token success par hi consume hota hai).
  let lastError: unknown = null;
  for (const type of ['magiclink', 'email']) {
    try {
      const verified = await authFetch('/verify', {
        method: 'POST',
        body: JSON.stringify({ type, token_hash: data.tokenHash }),
      });
      const session = sessionFromAuthResponse(verified);
      if (session) return session;
      lastError = new Error('Bridge session verify nahi ho saka.');
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Bridge session verify nahi ho saka. Email / forgot-password se sign in karein.');
}

// ---------------------------------------------------------------------------
// Central session helper (2026-12-30 session-verification fix).
//
// Problem: navbar signed-in dikhta tha (Firebase user) par Supabase session
// missing/expired hone par My Purchases / Account Pass Check 401 dete the —
// kahin Firebase token API ko chala jata tha (server Supabase mode me sirf
// Supabase token verify karta hai), kahin bina token request jati thi, aur
// AuthContext bridge one-shot tha (transient fail = hamesha ke liye band).
//
// ensureSupabaseAccessToken: valid Supabase session ho to wahi token; na ho
// aur Firebase token mile to bridge se naya Supabase session. In-flight
// dedupe (parallel callers ek hi bridge share karte hain), fail par cooldown
// ke baad retry allowed. Supabase mode me Firebase token API ko KABHI nahi
// jata — bridge endpoint hi uska ekmatra istemal hai.
// ---------------------------------------------------------------------------

const BRIDGE_FAIL_COOLDOWN_MS = 30_000;
let bridgeInFlight: Promise<string | null> | null = null;
let bridgeCooldownUntil = 0;

export type FirebaseTokenGetter = () => Promise<string | null | undefined>;

export async function ensureSupabaseAccessToken(
  getFirebaseToken?: FirebaseTokenGetter,
  options?: { force?: boolean },
): Promise<string | null> {
  if (!isSupabaseActive()) return null;
  const force = options?.force === true;
  if (!force) {
    const session = await getValidSupabaseSession().catch(() => null);
    if (session?.accessToken) return session.accessToken;
  }
  if (bridgeInFlight) return bridgeInFlight;
  if (!force && Date.now() < bridgeCooldownUntil) return null;
  if (!getFirebaseToken && !force) return null;
  bridgeInFlight = (async (): Promise<string | null> => {
    try {
      if (force) {
        // 401 ke baad pehle stored session refresh try karo (pure Supabase
        // login par Firebase bridge hai hi nahi); refresh fail ho to bridge.
        const refreshed = await getValidSupabaseSession(true).catch(() => null);
        if (refreshed?.accessToken) {
          bridgeCooldownUntil = 0;
          return refreshed.accessToken;
        }
      }
      if (!getFirebaseToken) return null;
      const firebaseToken = await getFirebaseToken().catch(() => null);
      if (!firebaseToken) return null;
      const session = await bridgeFirebaseSessionToSupabase(firebaseToken);
      bridgeCooldownUntil = 0;
      return session.accessToken;
    } catch {
      bridgeCooldownUntil = Date.now() + BRIDGE_FAIL_COOLDOWN_MS;
      return null;
    } finally {
      bridgeInFlight = null;
    }
  })();
  return bridgeInFlight;
}

/**
 * Generic PostgREST table write (admin banner jaise config ke liye).
 * Session token jata hai; RLS decide karega likh sakte ho ya nahi
 * (hero_banners par sirf profiles.role='admin'). Anon key header me
 * rehti hai, service-role kabhi nahi.
 */
export async function supabaseTableRequest(
  method: 'POST' | 'PATCH' | 'DELETE',
  table: string,
  query: string,
  body?: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Promise<void> {
  if (!isSupabaseActive()) throw new Error('Supabase active nahi hai.');
  const session = await getValidSupabaseSession();
  if (!session) throw new Error('Sign in zaroori hai.');
  const res = await fetchWithDeadline(`${SUPABASE_URL}/rest/v1/${table}${query ? `?${query}` : ''}`, {
    method,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session.accessToken}`,
      'Content-Type': 'application/json',
      ...(extraHeaders || {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Supabase ${method} ${table} failed (${res.status}) ${detail.slice(0, 160)}`);
  }
}
