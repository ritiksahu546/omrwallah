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
  const res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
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

export async function getValidSupabaseSession(): Promise<SupabaseSession | null> {
  if (!isSupabaseActive()) return null;
  const session = getStoredSupabaseSession();
  if (!session) return null;
  if (session.expiresAt > Date.now() + 60_000) return session;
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
export async function supabaseSignUpWithEmail(
  email: string,
  password: string,
  displayName?: string,
): Promise<SupabaseSession | null> {
  const data = await authFetch('/signup', {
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
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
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
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/score_paper`, {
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
  await authFetch('/recover', {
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
  const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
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
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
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
