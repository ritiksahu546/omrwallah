import crypto from 'node:crypto';
import { fetchWithDeadline } from './fetchDeadline.js';
import { isPlayTesterEmail } from './testerAccess.js';

// Supabase server helper — OMRWallah shift, Phase 1.
// Sirf Vercel API (server) me chalega. Service-role key env se aayegi,
// Ritik khud Vercel me dalega — chat/code me kabhi nahi.
// Env absent = har function fail-closed (null/false), Firebase flow untouched.

export interface SupabaseServerConfig {
  url: string;
  serviceRoleKey: string;
}

export function getSupabaseServerConfig(): SupabaseServerConfig | null {
  const url = (process.env.SUPABASE_URL || 'https://meypapzdnrcadkdusimg.supabase.co').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceRoleKey) return null;
  return { url: url.replace(/\/+$/, ''), serviceRoleKey };
}

export function isSupabaseServerConfigured(): boolean {
  return getSupabaseServerConfig() !== null;
}

/** Health deep-check ke liye sabse sasti DB ping. Error/env bahar nahi jata. */
export async function pingSupabaseDb(
  fetchFn: typeof fetch = fetch,
): Promise<{ configured: boolean; reachable: boolean; latencyMs: number | null }> {
  const config = getSupabaseServerConfig();
  if (!config) return { configured: false, reachable: false, latencyMs: null };
  const started = Date.now();
  try {
    const res = await fetchWithDeadline(fetchFn, `${config.url}/rest/v1/exams?select=id&limit=1`, {
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
      },
    }, 2500);
    return { configured: true, reachable: res.ok, latencyMs: res.ok ? Date.now() - started : null };
  } catch {
    return { configured: true, reachable: false, latencyMs: null };
  }
}

async function serviceFetch(
  config: SupabaseServerConfig,
  path: string,
  init: RequestInit,
  fetchFn: typeof fetch = fetch,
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

/** Browser se aaya Supabase access token verify karke user id deta hai. */
export async function verifySupabaseAccessToken(
  accessToken: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ id: string; email: string } | null> {
  const config = getSupabaseServerConfig();
  if (!config || !accessToken) return null;
  try {
    const res = await fetchWithDeadline(fetchFn, `${config.url}/auth/v1/user`, {
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) return null;
    const user = await res.json().catch(() => null);
    if (!user?.id) return null;
    return { id: String(user.id), email: String(user.email || '') };
  } catch {
    return null;
  }
}

/**
 * Payment verify/webhook ke baad entitlement dena — idempotent.
 * razorpay_payment_id unique hai: dobara call par wahi order milega,
 * dusri entitlement nahi banegi.
 */
export async function grantTestPassEntitlement(params: {
  userId: string;
  passType: 'teaching' | 'all_govt';
  amountPaise: number;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  months?: number;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; reason?: string }> {
  const config = getSupabaseServerConfig();
  if (!config) return { ok: false, reason: 'supabase_not_configured' };
  const fetchFn = params.fetchFn || fetch;
  try {
    // Order upsert (payment id par idempotent)
    const orderRes = await serviceFetch(
      config,
      '/rest/v1/orders?on_conflict=razorpay_payment_id',
      {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          user_id: params.userId,
          product: params.passType === 'teaching' ? 'teaching_pass' : 'all_govt_pass',
          amount_paise: params.amountPaise,
          razorpay_order_id: params.razorpayOrderId,
          razorpay_payment_id: params.razorpayPaymentId,
          status: 'paid',
          paid_at: new Date().toISOString(),
        }),
      },
      fetchFn,
    );
    if (!orderRes.ok) return { ok: false, reason: `order_upsert_${orderRes.status}` };
    const orders = await orderRes.json().catch(() => []);
    const orderId = Array.isArray(orders) ? orders[0]?.id : null;
    if (!orderId) return { ok: false, reason: 'order_id_missing' };

    // Is order ki entitlement pehle se hai to dobara mat banao
    const existingRes = await serviceFetch(
      config,
      `/rest/v1/entitlements?order_id=eq.${encodeURIComponent(orderId)}&select=id`,
      { method: 'GET' },
      fetchFn,
    );
    const existing = existingRes.ok ? await existingRes.json().catch(() => []) : [];
    if (Array.isArray(existing) && existing.length > 0) return { ok: true };

    const starts = new Date();
    const expires = new Date(starts);
    expires.setMonth(expires.getMonth() + (params.months ?? 6));
    const entRes = await serviceFetch(
      config,
      '/rest/v1/entitlements',
      {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          user_id: params.userId,
          pass_type: params.passType,
          order_id: orderId,
          starts_at: starts.toISOString(),
          expires_at: expires.toISOString(),
        }),
      },
      fetchFn,
    );
    if (!entRes.ok) return { ok: false, reason: `entitlement_insert_${entRes.status}` };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'network_error' };
  }
}


/**
 * Play closed-test tester ko asal DB entitlement (manual grant, order_id
 * NULL, koi fake payment/order nahi). Zaroori isliye hai kyunki paper
 * questions / can_access / scoring Supabase RPC se jaate hain aur RPC
 * sirf entitlements table dekhta hai — sirf API-layer allowlist se pass
 * ACTIVE dikhta tha par paid paper lock rehta tha (1 Jan 2027 bug).
 * Idempotent: active all_govt row pehle se ho to dobara insert nahi.
 * Non-tester email par kuch nahi hota (fetch bhi nahi).
 */
export async function ensurePlayTesterEntitlement(params: {
  userId: string;
  email: string | null | undefined;
  fetchFn?: typeof fetch;
  nowMs?: number;
  months?: number;
  /** Test override; undefined = env config. */
  config?: SupabaseServerConfig | null;
}): Promise<{ ok: boolean; granted?: boolean; reason?: string }> {
  if (!isPlayTesterEmail(params.email)) return { ok: false, reason: 'not_tester' };
  const config = params.config === undefined ? getSupabaseServerConfig() : params.config;
  if (!config) return { ok: false, reason: 'supabase_not_configured' };
  const userId = String(params.userId || '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    return { ok: false, reason: 'invalid_user_id' };
  }
  const fetchFn = params.fetchFn || fetch;
  const nowMs = params.nowMs ?? Date.now();
  try {
    const existingRes = await serviceFetch(
      config,
      `/rest/v1/entitlements?user_id=eq.${encodeURIComponent(userId)}` +
        '&pass_type=eq.all_govt&select=id,starts_at,expires_at&order=expires_at.desc&limit=5',
      { method: 'GET' },
      fetchFn,
    );
    if (!existingRes.ok) return { ok: false, reason: `entitlements_read_${existingRes.status}` };
    const rows = await existingRes.json().catch(() => null);
    if (!Array.isArray(rows)) return { ok: false, reason: 'entitlements_bad_shape' };
    const hasActive = rows.some((r: any) => {
      const starts = Date.parse(String(r?.starts_at || ''));
      const expires = Date.parse(String(r?.expires_at || ''));
      return Number.isFinite(starts) && Number.isFinite(expires) && starts <= nowMs && nowMs < expires;
    });
    if (hasActive) return { ok: true, granted: false };

    const starts = new Date(nowMs);
    const expires = new Date(nowMs);
    expires.setMonth(expires.getMonth() + (params.months ?? 6));
    const insertRes = await serviceFetch(
      config,
      '/rest/v1/entitlements',
      {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          pass_type: 'all_govt',
          order_id: null,
          starts_at: starts.toISOString(),
          expires_at: expires.toISOString(),
        }),
      },
      fetchFn,
    );
    if (!insertRes.ok) return { ok: false, reason: `entitlement_insert_${insertRes.status}` };
    return { ok: true, granted: true };
  } catch {
    return { ok: false, reason: 'network_error' };
  }
}

/** Paid PDF ka path sirf server ko — entitlement check RPC ke andar hai. */
export async function getPaperPdfPathForServer(params: {
  userId: string;
  paperId: string;
  fetchFn?: typeof fetch;
}): Promise<string | null> {
  const config = getSupabaseServerConfig();
  if (!config) return null;
  try {
    const res = await serviceFetch(
      config,
      '/rest/v1/rpc/get_paper_pdf_path_for_server',
      {
        method: 'POST',
        body: JSON.stringify({ p_user_id: params.userId, p_paper_id: params.paperId }),
      },
      params.fetchFn || fetch,
    );
    if (!res.ok) return null;
    const path = await res.json().catch(() => null);
    return typeof path === 'string' && path ? path : null;
  } catch {
    return null;
  }
}

/**
 * Server-side backend flag. Vercel env VITE_BACKEND server par bhi milta hai;
 * BACKEND alag se set karna ho to wo bhi chalega. Flag off = Firebase path.
 */
export function isSupabaseBackendEnabled(): boolean {
  return process.env.VITE_BACKEND === 'supabase' || process.env.BACKEND === 'supabase';
}

export interface SupabaseCatalogRows {
  exams: Record<string, any>[];
  papers: Record<string, any>[];
  /**
   * Jin papers ke questions me text_en/text_hi maujood hai unke paper_id
   * (2026-12-30 key-only label fix). null = jaankari uplabdh nahi (read
   * fail / limit hit) — caller flag omit karega, galat label kabhi nahi.
   * Sirf paper_id select hota hai; question text/key public response me
   * kabhi nahi jata.
   */
  questionTextPaperIds: string[] | null;
}

/**
 * Public catalog ke liye Supabase read (Phase 2 step 6). Sirf safe columns:
 * pdf_path / correct_key kabhi select nahi hota. Config absent = null
 * (caller Firestore/snapshot fallback lega), HTTP error = throw (caller log
 * karke fallback lega).
 */
export async function fetchSupabaseCatalogRows(
  fetchFn: typeof fetch = fetch,
): Promise<SupabaseCatalogRows | null> {
  const config = getSupabaseServerConfig();
  if (!config) return null;
  const [examsRes, papersRes] = await Promise.all([
    serviceFetch(
      config,
      '/rest/v1/exams?select=id,slug,name_en,name_hi,category,is_active,sort_order&is_active=eq.true&order=sort_order.asc',
      { method: 'GET' },
      fetchFn,
    ),
    serviceFetch(
      config,
      '/rest/v1/papers?select=id,exam_id,slug,title_en,title_hi,year,mode,is_demo,question_count,duration_minutes,marking,source_note,created_at,updated_at&is_published=eq.true&order=created_at.desc&limit=500',
      { method: 'GET' },
      fetchFn,
    ),
  ]);
  if (!examsRes.ok) throw new Error(`Supabase exams read failed (${examsRes.status})`);
  if (!papersRes.ok) throw new Error(`Supabase papers read failed (${papersRes.status})`);
  const exams = await examsRes.json().catch(() => null);
  const papers = await papersRes.json().catch(() => null);
  if (!Array.isArray(exams) || !Array.isArray(papers)) {
    throw new Error('Supabase catalog read returned unexpected shape');
  }
  const questionTextPaperIds = await fetchQuestionTextPaperIds(
    config,
    papers,
    fetchFn,
  ).catch(() => null);
  return { exams, papers, questionTextPaperIds };
}

// Key-only derivation ka in-memory cache: catalog version check har minute
// rows mangta hai, har baar questions scan mehenga padega. Cache sirf tab
// valid hai jab paper set (ids + latest updated_at) wahi ho — naya paper
// import hote hi fingerprint badal jata hai aur fresh read hota hai.
const QUESTION_TEXT_CACHE_TTL_MS = 10 * 60 * 1000;
// PostgREST ek response me max 1000 rows deta hai (server max-rows);
// limit=50000 maangne par bhi pehle 1000 question rows hi aate the, isliye
// sirf unke papers 'full' bane aur baaki full-text CBT bhi galat
// 'key-only' label ho gaye (2026-12-30, CTET Feb 2026 P1 demo par dikha).
// Isliye offset pagination: page bhar kar aaye to agla page.
const QUESTION_TEXT_PAGE_SIZE = 1000;
const QUESTION_TEXT_ROW_LIMIT = 200_000;
let questionTextCache: {
  fingerprint: string;
  expiresAt: number;
  ids: string[] | null;
} | null = null;
let questionTextInFlight: Promise<string[] | null> | null = null;

export async function fetchQuestionTextPaperIds(
  config: SupabaseServerConfig,
  papers: Record<string, any>[],
  fetchFn: typeof fetch,
): Promise<string[] | null> {
  const latestUpdatedAt = papers.reduce(
    (max, paper) =>
      typeof paper?.updated_at === 'string' && paper.updated_at > max
        ? paper.updated_at
        : max,
    '',
  );
  const fingerprint = `${papers.length}|${latestUpdatedAt}|${papers
    .map((paper) => String(paper?.id || ''))
    .sort()
    .join(',')}`;
  if (
    questionTextCache &&
    questionTextCache.fingerprint === fingerprint &&
    Date.now() < questionTextCache.expiresAt
  ) {
    return questionTextCache.ids;
  }
  if (questionTextInFlight) return questionTextInFlight;
  questionTextInFlight = (async (): Promise<string[] | null> => {
    try {
      // Sirf paper_id; text_en/text_hi non-null wali rows hi (import khaali
      // text ko null rakhta hai — key-only papers ke text dono null hote
      // hain). Offset pagination (order paper_id,id — stable), bounded
      // total; limit hit ho to set adhoora ho sakta hai, isliye null
      // (unknown) — galat 'key-only' label kabhi nahi.
      const idSet = new Set<string>();
      let offset = 0;
      for (;;) {
        const res = await serviceFetch(
          config,
          '/rest/v1/questions?select=paper_id' +
            '&or=(text_en.not.is.null,text_hi.not.is.null)' +
            `&order=paper_id.asc,id.asc&limit=${QUESTION_TEXT_PAGE_SIZE}&offset=${offset}`,
          { method: 'GET' },
          fetchFn,
        );
        if (!res.ok) return null;
        const rows = await res.json().catch(() => null);
        if (!Array.isArray(rows)) return null;
        for (const row of rows) {
          const id = String(row?.paper_id || '').trim();
          if (id) idSet.add(id);
        }
        offset += rows.length;
        if (rows.length < QUESTION_TEXT_PAGE_SIZE) break;
        if (offset >= QUESTION_TEXT_ROW_LIMIT) return null;
      }
      const ids = [...idSet];
      questionTextCache = {
        fingerprint,
        expiresAt: Date.now() + QUESTION_TEXT_CACHE_TTL_MS,
        ids,
      };
      return ids;
    } catch {
      return null;
    } finally {
      questionTextInFlight = null;
    }
  })();
  return questionTextInFlight;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Payment dual-write (Phase 2 step 7): Firebase entitlement ke saath-saath
 * Supabase entitlement bhi, taaki cutover par pass pehle se wahan mile.
 * FAIL-SAFE: kabhi throw nahi karta — Supabase fail ho to sirf log hota hai,
 * payment flow (verify/webhook response) bilkul nahi rukta.
 * Sirf Test Pass plans; Supabase user id (UUID) chahiye — guest/Firebase-uid
 * buyer ka entitlement claim flow (step 8) se account se judega, isliye
 * yahan skip + log. Config absent = chup-chaap skip (flag-off par zero asar).
 */
export async function dualWriteTestPassEntitlement(params: {
  planId: string;
  productFamily: string;
  amountPaise: number;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  userId: string | null | undefined;
  months?: number;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; skipped?: boolean; reason?: string }> {
  try {
    if (params.productFamily !== 'test-pass') return { ok: false, skipped: true, reason: 'not_test_pass' };
    const passType =
      params.planId === 'teaching' ? 'teaching' : params.planId === 'all-govt' ? 'all_govt' : null;
    if (!passType) return { ok: false, skipped: true, reason: 'unknown_plan' };
    if (!isSupabaseServerConfigured()) return { ok: false, skipped: true, reason: 'supabase_not_configured' };
    const userId = String(params.userId || '').trim();
    if (!UUID_RE.test(userId)) {
      console.warn(
        `[supabase-dual-write] skipped order=${params.razorpayOrderId} reason=no_supabase_user_id (guest/Firebase buyer, claim flow se judega)`,
      );
      return { ok: false, skipped: true, reason: 'no_supabase_user_id' };
    }
    const result = await grantTestPassEntitlement({
      userId,
      passType,
      amountPaise: params.amountPaise,
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: params.razorpayPaymentId,
      months: params.months ?? 6,
      fetchFn: params.fetchFn,
    });
    if (!result.ok) {
      console.warn(
        `[supabase-dual-write] FAILED order=${params.razorpayOrderId} reason=${result.reason || 'unknown'} — Firebase entitlement as-is, payment flow unaffected`,
      );
    }
    return result;
  } catch (err) {
    console.warn(
      `[supabase-dual-write] FAILED order=${params.razorpayOrderId} reason=exception — Firebase entitlement as-is, payment flow unaffected`,
      err instanceof Error ? err.message : err,
    );
    return { ok: false, reason: 'exception' };
  }
}

// ---------------------------------------------------------------------------
// Piece C: practice attempt/scoring helpers (Supabase mode).
// Attempts table nahi hai, isliye attempt = server-signed token (HMAC,
// service-role key se sign — key kabhi client ko nahi jati). Scoring
// score_paper RPC ko USER ke token se call karta hai taaki auth.uid() sahi
// ho: can_access_paper (demo/pass) aur results row dono RPC ke andar bante
// hain. correct_key sirf post-submit review me aata hai, attempt se pehle
// kabhi nahi.
// ---------------------------------------------------------------------------
export const SUPABASE_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSupabaseUuid(value: string): boolean {
  return SUPABASE_UUID_RE.test(String(value || '').trim());
}

function getSupabaseAnonKeyForServer(): string {
  return (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
}

export interface SupabaseRpcResult {
  ok: boolean;
  status: number;
  data: any;
  /** PostgREST/Postgres error code (e.g. 42501 pass_required, P0002 not found). */
  errorCode?: string;
  errorMessage?: string;
}

/**
 * RPC ko user ke access token se call karo (auth.uid() = user). Guest
 * (accessToken null) par anon key bearer banta hai — demo paper chalega,
 * paid par RPC khud 42501 dega. Config absent = ok:false status 503.
 */
export async function supabaseRpcAsUser(params: {
  accessToken: string | null;
  fn: string;
  args: Record<string, unknown>;
  fetchFn?: typeof fetch;
}): Promise<SupabaseRpcResult> {
  const config = getSupabaseServerConfig();
  if (!config) {
    return { ok: false, status: 503, data: null, errorCode: 'supabase_not_configured' };
  }
  const anonKey = getSupabaseAnonKeyForServer();
  const apiKey = anonKey || config.serviceRoleKey;
  const bearer = params.accessToken || anonKey;
  if (!bearer) {
    return { ok: false, status: 503, data: null, errorCode: 'supabase_anon_key_missing' };
  }
  try {
    const res = await (params.fetchFn || fetch)(
      `${config.url}/rest/v1/rpc/${params.fn}`,
      {
        method: 'POST',
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params.args),
      },
    );
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        errorCode: typeof data?.code === 'string' ? data.code : undefined,
        errorMessage: typeof data?.message === 'string' ? data.message : undefined,
      };
    }
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 502, data: null, errorCode: 'network_error' };
  }
}

export interface SupabasePaperMeta {
  id: string;
  isDemo: boolean;
  isPublished: boolean;
  durationMinutes: number;
  mode: string;
  questionCount: number;
  examCategory: string;
  examIsActive: boolean;
}

/** Paper metadata (service role, safe columns hi). null = paper nahi mila. */
export async function fetchSupabasePaperMeta(
  paperId: string,
  fetchFn: typeof fetch = fetch,
): Promise<SupabasePaperMeta | null> {
  const config = getSupabaseServerConfig();
  if (!config || !isSupabaseUuid(paperId)) return null;
  const res = await serviceFetch(
    config,
    `/rest/v1/papers?id=eq.${encodeURIComponent(paperId)}` +
      `&select=id,is_demo,is_published,duration_minutes,mode,question_count,exams(category,is_active)`,
    { method: 'GET' },
    fetchFn,
  );
  if (!res.ok) throw new Error(`Supabase paper read failed (${res.status})`);
  const rows = await res.json().catch(() => null);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return null;
  const exam = Array.isArray(row.exams) ? row.exams[0] : row.exams;
  return {
    id: String(row.id),
    isDemo: Boolean(row.is_demo),
    isPublished: Boolean(row.is_published),
    durationMinutes: Math.max(1, Math.min(720, Number(row.duration_minutes) || 60)),
    mode: String(row.mode || 'omr'),
    questionCount: Number(row.question_count) || 0,
    examCategory: String(exam?.category || ''),
    examIsActive: exam?.is_active !== false,
  };
}

/** can_access_paper RPC user ke token se — demo sabko, paid par active pass. */
export async function canAccessSupabasePaperAsUser(params: {
  accessToken: string | null;
  paperId: string;
  fetchFn?: typeof fetch;
}): Promise<boolean | null> {
  const result = await supabaseRpcAsUser({
    accessToken: params.accessToken,
    fn: 'can_access_paper',
    args: { p_paper_id: params.paperId },
    fetchFn: params.fetchFn,
  });
  if (!result.ok) return null;
  return result.data === true;
}

/**
 * User ke is paper par saved results ki ginti (attempt quota ke liye).
 * null = count verify nahi ho paya (caller fail-closed kare).
 */
export async function countSupabaseResultsForPaper(params: {
  userId: string;
  paperId: string;
  fetchFn?: typeof fetch;
}): Promise<number | null> {
  const config = getSupabaseServerConfig();
  if (!config) return null;
  try {
    const res = await serviceFetch(
      config,
      `/rest/v1/results?user_id=eq.${encodeURIComponent(params.userId)}` +
        `&paper_id=eq.${encodeURIComponent(params.paperId)}&select=id`,
      { method: 'GET', headers: { Prefer: 'count=exact', Range: '0-0' } },
      params.fetchFn || fetch,
    );
    if (!res.ok && res.status !== 206) return null;
    const range = res.headers.get('content-range') || '';
    const total = Number(range.split('/')[1]);
    if (Number.isFinite(total)) return total;
    const rows = await res.json().catch(() => null);
    return Array.isArray(rows) ? rows.length : null;
  } catch {
    return null;
  }
}

export interface SupabaseAttemptClaims {
  uid: string;
  paperId: string;
  mode: string;
  startedAtMs: number;
  deadlineAtMs: number;
  nonce: string;
}

function attemptSigningKey(): string | null {
  const config = getSupabaseServerConfig();
  return config ? config.serviceRoleKey : null;
}

/**
 * Server-authorized attempt token. Format: sba_<base64url payload>.<hmac>
 * Payload me sirf ids/timestamps hain — koi answer key nahi.
 */
export function signSupabaseAttemptToken(claims: SupabaseAttemptClaims): string | null {
  const key = attemptSigningKey();
  if (!key) return null;
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      uid: claims.uid,
      paperId: claims.paperId,
      mode: claims.mode,
      iat: claims.startedAtMs,
      exp: claims.deadlineAtMs,
      nonce: claims.nonce,
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', key)
    .update(`omrwallah:supabaseAttempt:${payload}`)
    .digest('base64url');
  return `sba_${payload}.${sig}`;
}

export function verifySupabaseAttemptToken(
  token: string,
): SupabaseAttemptClaims | null {
  const key = attemptSigningKey();
  if (!key || typeof token !== 'string' || !token.startsWith('sba_')) return null;
  const body = token.slice(4);
  const dot = body.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = body.slice(0, dot);
  const sig = body.slice(dot + 1);
  const expected = crypto
    .createHmac('sha256', key)
    .update(`omrwallah:supabaseAttempt:${payload}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      parsed?.v !== 1 ||
      typeof parsed.uid !== 'string' ||
      !isSupabaseUuid(String(parsed.paperId || '')) ||
      !Number.isFinite(parsed.iat) ||
      !Number.isFinite(parsed.exp)
    ) {
      return null;
    }
    return {
      uid: parsed.uid,
      paperId: String(parsed.paperId),
      mode: String(parsed.mode || 'cbt'),
      startedAtMs: Number(parsed.iat),
      deadlineAtMs: Number(parsed.exp),
      nonce: String(parsed.nonce || ''),
    };
  } catch {
    return null;
  }
}

/**
 * Idempotent retry pehchan: is attempt ke start ke baad same answers wala
 * result pehle se saved hai to wahi row do (dobara score/insert nahi).
 * null = koi prior result nahi / check fail (caller normal scoring karega;
 * quota count phir bhi pehle check hota hai).
 */
export async function findSupabaseResultForAttempt(params: {
  userId: string;
  paperId: string;
  answers: Record<string, string>;
  sinceMs: number;
  fetchFn?: typeof fetch;
}): Promise<Record<string, any> | null> {
  const config = getSupabaseServerConfig();
  if (!config) return null;
  try {
    const sinceIso = new Date(Math.max(0, params.sinceMs - 5000)).toISOString();
    const res = await serviceFetch(
      config,
      `/rest/v1/results?user_id=eq.${encodeURIComponent(params.userId)}` +
        `&paper_id=eq.${encodeURIComponent(params.paperId)}` +
        `&created_at=gte.${encodeURIComponent(sinceIso)}` +
        `&answers=eq.${encodeURIComponent(JSON.stringify(params.answers))}` +
        `&select=id,score,total_marks,correct,wrong,skipped,created_at` +
        `&order=created_at.desc&limit=1`,
      { method: 'GET' },
      params.fetchFn || fetch,
    );
    if (!res.ok) return null;
    const rows = await res.json().catch(() => null);
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Piece B: Test Pass entitlement/status server read (Supabase mode).
// Status/paper/PDF authorize path yahi padhta hai jab VITE_BACKEND=supabase
// ho — Firestore entitlement / FIREBASE_SERVICE_ACCOUNT_JSON par nirbhar
// nahi. Manual grant (order_id NULL, bina Razorpay order) bhi valid row hai:
// use reject mat karo, razorpay ids null aayengi.
// ---------------------------------------------------------------------------
export interface SupabaseTestPassEntitlementRow {
  id: string;
  userId: string;
  passType: string;
  /** orders.id (UUID) ya null = manual grant. */
  orderRowId: string | null;
  startsAt: string;
  expiresAt: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  orderStatus: string | null;
  orderProduct: string | null;
  /** Order row ka owner; entitlement owner se mismatch = caller reject kare. */
  orderUserId: string | null;
}

export type FetchSupabaseTestPassEntitlementsResult =
  | { ok: true; rows: SupabaseTestPassEntitlementRow[] }
  | { ok: false; reason: string };

/**
 * User ki saari Test Pass entitlements (service role) + unke orders ki
 * Razorpay ids/status. Orders alag query se aate hain (embed/FK naam par
 * nirbhar nahi). Config absent / HTTP error = ok:false (caller 503 de,
 * kabhi chup-chaap "no pass" mat mano — paid user lock ho jayega).
 */
export async function fetchSupabaseTestPassEntitlements(params: {
  userId: string;
  fetchFn?: typeof fetch;
}): Promise<FetchSupabaseTestPassEntitlementsResult> {
  const config = getSupabaseServerConfig();
  if (!config) return { ok: false, reason: 'supabase_not_configured' };
  const userId = String(params.userId || '').trim();
  if (!UUID_RE.test(userId)) return { ok: false, reason: 'invalid_user_id' };
  const fetchFn = params.fetchFn || fetch;
  try {
    const entRes = await serviceFetch(
      config,
      `/rest/v1/entitlements?user_id=eq.${encodeURIComponent(userId)}` +
        `&select=id,user_id,pass_type,order_id,starts_at,expires_at` +
        `&order=expires_at.desc&limit=25`,
      { method: 'GET' },
      fetchFn,
    );
    if (!entRes.ok) return { ok: false, reason: `entitlements_read_${entRes.status}` };
    const entRows = await entRes.json().catch(() => null);
    if (!Array.isArray(entRows)) return { ok: false, reason: 'entitlements_bad_shape' };

    const orderIds = Array.from(
      new Set(
        entRows
          .map((r: any) => (typeof r?.order_id === 'string' ? r.order_id.trim() : ''))
          .filter((id: string) => UUID_RE.test(id)),
      ),
    );
    const ordersById = new Map<string, Record<string, any>>();
    if (orderIds.length > 0) {
      const ordRes = await serviceFetch(
        config,
        `/rest/v1/orders?id=in.(${orderIds.map(encodeURIComponent).join(',')})` +
          `&select=id,user_id,product,status,razorpay_order_id,razorpay_payment_id`,
        { method: 'GET' },
        fetchFn,
      );
      // Order status (refund/cancel) verify na ho to fail-closed: bina
      // check unlock karna galat hoga, isliye caller ko 503 milega.
      if (!ordRes.ok) return { ok: false, reason: `orders_read_${ordRes.status}` };
      const ordRows = await ordRes.json().catch(() => null);
      if (!Array.isArray(ordRows)) return { ok: false, reason: 'orders_bad_shape' };
      for (const o of ordRows) {
        if (o && typeof o.id === 'string') ordersById.set(o.id, o);
      }
    }

    const rows: SupabaseTestPassEntitlementRow[] = entRows
      .filter((r: any) => r && typeof r === 'object')
      .map((r: any) => {
        const orderRowId =
          typeof r.order_id === 'string' && r.order_id.trim() ? r.order_id.trim() : null;
        const order = orderRowId ? ordersById.get(orderRowId) : undefined;
        return {
          id: String(r.id || ''),
          userId: String(r.user_id || ''),
          passType: String(r.pass_type || ''),
          orderRowId,
          startsAt: String(r.starts_at || ''),
          expiresAt: String(r.expires_at || ''),
          razorpayOrderId:
            typeof order?.razorpay_order_id === 'string' && order.razorpay_order_id.trim()
              ? order.razorpay_order_id.trim()
              : null,
          razorpayPaymentId:
            typeof order?.razorpay_payment_id === 'string' && order.razorpay_payment_id.trim()
              ? order.razorpay_payment_id.trim()
              : null,
          orderStatus:
            typeof order?.status === 'string' && order.status.trim()
              ? order.status.trim().toLowerCase()
              : null,
          orderProduct:
            typeof order?.product === 'string' && order.product.trim()
              ? order.product.trim().toLowerCase()
              : null,
          orderUserId:
            typeof order?.user_id === 'string' && order.user_id.trim()
              ? order.user_id.trim()
              : null,
        };
      });
    return { ok: true, rows };
  } catch {
    return { ok: false, reason: 'network_error' };
  }
}

export interface SupabasePaperAnswerKeyEntry {
  questionNo: number;
  /** 'A' | 'A/B' (multi any-of) | 'ALL (Bonus)' */
  answer: string;
}

/**
 * Branded PDF ke liye answer key (service role). Caller pehle
 * can_access_paper se demo/pass verify kare — ye function khud koi
 * entitlement decision nahi leta, sirf key rows laata hai.
 * accepted_keys column na ho (migration pending) to correct_key par fallback.
 * null = key laa nahi paaye (caller fail-closed kare).
 */
export async function fetchSupabasePaperAnswerKey(params: {
  paperId: string;
  fetchFn?: typeof fetch;
}): Promise<SupabasePaperAnswerKeyEntry[] | null> {
  const config = getSupabaseServerConfig();
  if (!config || !isSupabaseUuid(params.paperId)) return null;
  const fetchFn = params.fetchFn || fetch;
  const base =
    `/rest/v1/questions?paper_id=eq.${encodeURIComponent(params.paperId)}` +
    '&order=q_no.asc&limit=1000';
  try {
    let res = await serviceFetch(
      config,
      `${base}&select=q_no,correct_key,accepted_keys`,
      { method: 'GET' },
      fetchFn,
    );
    if (!res.ok) {
      // accepted_keys column abhi na ho to sirf correct_key se kaam chalao.
      res = await serviceFetch(
        config,
        `${base}&select=q_no,correct_key`,
        { method: 'GET' },
        fetchFn,
      );
      if (!res.ok) return null;
    }
    const rows = await res.json().catch(() => null);
    if (!Array.isArray(rows)) return null;
    const entries: SupabasePaperAnswerKeyEntry[] = [];
    for (const row of rows) {
      const questionNo = Number(row?.q_no);
      if (!Number.isFinite(questionNo) || questionNo <= 0) continue;
      const correct = String(row?.correct_key || '').trim().toUpperCase();
      const accepted = (Array.isArray(row?.accepted_keys) ? row.accepted_keys : [])
        .map((a: unknown) => String(a || '').trim().toUpperCase())
        .filter((a: string) => /^[A-F]$/.test(a));
      if (correct === 'ALL') {
        entries.push({ questionNo, answer: 'ALL (Bonus)' });
      } else if (accepted.length > 0) {
        entries.push({ questionNo, answer: [...new Set(accepted)].sort().join('/') });
      } else if (/^[A-F]$/.test(correct)) {
        entries.push({ questionNo, answer: correct });
      }
    }
    return entries;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Batch D: guest purchase claim (link) + my-purchases read (Supabase mode).
// Claim ka matlab: signed-in user apne guest Order ID + Payment ID se purani
// purchase apne account se jodta hai. Razorpay verification caller
// (api/payments/claim.ts) karta hai — yahan sirf DB ownership + insert hai.
// Ownership rule sakht hai: order pehle se kisi AUR user se linked hai to
// kabhi re-link nahi hoga (ownership_conflict). Same user = idempotent.
// ---------------------------------------------------------------------------

export type SupabaseClaimProductFamily = 'test-pass' | 'exam-planner' | 'handwritten-notes';

export interface SupabasePlanRef {
  productFamily: SupabaseClaimProductFamily;
  /** Frontend planId: teaching | all-govt | basic | complete */
  planId: string;
  /** orders.product column ki value. */
  dbProduct: string;
  /** entitlements.pass_type (sirf Test Pass; planner par null). */
  passType: 'teaching' | 'all_govt' | null;
}

const SUPABASE_PLAN_REFS: SupabasePlanRef[] = [
  { productFamily: 'test-pass', planId: 'teaching', dbProduct: 'teaching_pass', passType: 'teaching' },
  { productFamily: 'test-pass', planId: 'all-govt', dbProduct: 'all_govt_pass', passType: 'all_govt' },
  { productFamily: 'exam-planner', planId: 'basic', dbProduct: 'exam_planner_basic', passType: null },
  { productFamily: 'exam-planner', planId: 'complete', dbProduct: 'exam_planner_complete', passType: null },
  { productFamily: 'handwritten-notes', planId: 'ctet-paper-1-notes', dbProduct: 'ctet_paper1_notes', passType: null },
];

/** Plan (family + planId) se DB product/pass_type mapping. Unknown = null. */
export function supabasePlanRefForPlan(
  productFamily: string,
  planId: string,
): SupabasePlanRef | null {
  const family = String(productFamily || '').trim().toLowerCase();
  const plan = String(planId || '').trim().toLowerCase();
  return (
    SUPABASE_PLAN_REFS.find((r) => r.productFamily === family && r.planId === plan) || null
  );
}

/**
 * orders.product value se wapas family + planId (my-purchases ke liye).
 * Legacy/alternate spellings bhi pehchanta hai; unknown = null (caller raw
 * product dikhayega, planId null — kabhi guess nahi).
 */
export function planRefForSupabaseDbProduct(
  dbProduct: unknown,
): { productFamily: SupabaseClaimProductFamily; planId: string } | null {
  const value = String(dbProduct || '').trim().toLowerCase().replace(/-/g, '_');
  switch (value) {
    case 'teaching_pass':
    case 'teaching':
      return { productFamily: 'test-pass', planId: 'teaching' };
    case 'all_govt_pass':
    case 'all_govt':
      return { productFamily: 'test-pass', planId: 'all-govt' };
    case 'exam_planner_basic':
    case 'planner_basic':
    case 'basic':
      return { productFamily: 'exam-planner', planId: 'basic' };
    case 'exam_planner_complete':
    case 'planner_complete':
    case 'complete':
      return { productFamily: 'exam-planner', planId: 'complete' };
    case 'ctet_paper1_notes':
    case 'ctet_paper_1_notes':
      return { productFamily: 'handwritten-notes', planId: 'ctet-paper-1-notes' };
    default:
      return null;
  }
}

/** entitlements.pass_type se frontend planId. Unknown = null. */
export function planIdForSupabasePassType(passType: unknown): string | null {
  const value = String(passType || '').trim().toLowerCase().replace(/-/g, '_');
  if (value === 'teaching') return 'teaching';
  if (value === 'all_govt') return 'all-govt';
  return null;
}

export interface SupabaseOrderRow {
  id: string;
  userId: string | null;
  product: string;
  amountPaise: number | null;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  status: string;
  createdAt: string | null;
  paidAt: string | null;
}

export interface SupabaseEntitlementRow {
  id: string;
  userId: string;
  passType: string;
  orderRowId: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  createdAt: string | null;
}

const SUPABASE_ORDER_SELECT =
  'id,user_id,product,amount_paise,razorpay_order_id,razorpay_payment_id,status,created_at,paid_at';
const SUPABASE_ENTITLEMENT_SELECT =
  'id,user_id,pass_type,order_id,starts_at,expires_at,created_at';

function toSupabaseOrderRow(row: any): SupabaseOrderRow {
  return {
    id: String(row?.id || ''),
    userId:
      typeof row?.user_id === 'string' && row.user_id.trim() ? row.user_id.trim() : null,
    product: String(row?.product || ''),
    amountPaise: Number.isFinite(Number(row?.amount_paise)) ? Number(row.amount_paise) : null,
    razorpayOrderId:
      typeof row?.razorpay_order_id === 'string' && row.razorpay_order_id.trim()
        ? row.razorpay_order_id.trim()
        : null,
    razorpayPaymentId:
      typeof row?.razorpay_payment_id === 'string' && row.razorpay_payment_id.trim()
        ? row.razorpay_payment_id.trim()
        : null,
    status: String(row?.status || '').trim().toLowerCase(),
    createdAt: typeof row?.created_at === 'string' ? row.created_at : null,
    paidAt: typeof row?.paid_at === 'string' ? row.paid_at : null,
  };
}

function toSupabaseEntitlementRow(row: any): SupabaseEntitlementRow {
  return {
    id: String(row?.id || ''),
    userId: String(row?.user_id || ''),
    passType: String(row?.pass_type || ''),
    orderRowId:
      typeof row?.order_id === 'string' && row.order_id.trim() ? row.order_id.trim() : null,
    startsAt: typeof row?.starts_at === 'string' ? row.starts_at : null,
    expiresAt: typeof row?.expires_at === 'string' ? row.expires_at : null,
    createdAt: typeof row?.created_at === 'string' ? row.created_at : null,
  };
}

export type ClaimSupabaseOrderResult =
  | {
      ok: true;
      /** true = order (+ pass entitlement) pehle se isi user se fully linked tha. */
      alreadyLinked: boolean;
      orderRowId: string;
      startsAt: string | null;
      expiresAt: string | null;
    }
  | { ok: false; reason: string };

/**
 * Verified Razorpay purchase ko user ke account se link karo (idempotent).
 * Caller pehle Razorpay par captured + amount_refunded=0 + amount/currency/
 * notes-product verify kar chuka hota hai; paidAtIso payment ki date hai aur
 * expiresAtIso usi se +6 calendar months (claim par pass extend NAHI hota).
 * Existing guest row (user_id null) claim ho jati hai; dusre user ki row par
 * ownership_conflict; same user par dobara call safe hai.
 */
export async function claimSupabaseOrderForUser(params: {
  userId: string;
  productFamily: string;
  planId: string;
  amountPaise: number;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  paidAtIso: string;
  /** Test Pass ke liye paidAt + 6 calendar months; planner par null. */
  expiresAtIso: string | null;
  fetchFn?: typeof fetch;
}): Promise<ClaimSupabaseOrderResult> {
  const config = getSupabaseServerConfig();
  if (!config) return { ok: false, reason: 'supabase_not_configured' };
  const userId = String(params.userId || '').trim();
  if (!UUID_RE.test(userId)) return { ok: false, reason: 'invalid_user_id' };
  const ref = supabasePlanRefForPlan(params.productFamily, params.planId);
  if (!ref) return { ok: false, reason: 'unknown_plan' };
  const fetchFn = params.fetchFn || fetch;

  const lookupOrders = async (): Promise<
    { ok: true; rows: SupabaseOrderRow[] } | { ok: false; reason: string }
  > => {
    const res = await serviceFetch(
      config,
      `/rest/v1/orders?or=(razorpay_payment_id.eq.${encodeURIComponent(params.razorpayPaymentId)},` +
        `razorpay_order_id.eq.${encodeURIComponent(params.razorpayOrderId)})` +
        `&select=${SUPABASE_ORDER_SELECT}&limit=5`,
      { method: 'GET' },
      fetchFn,
    );
    if (!res.ok) return { ok: false, reason: `orders_read_${res.status}` };
    const rows = await res.json().catch(() => null);
    if (!Array.isArray(rows)) return { ok: false, reason: 'orders_bad_shape' };
    return { ok: true, rows: rows.map(toSupabaseOrderRow) };
  };

  // Existing row ko claim ke liye taiyaar karo: ownership/product/status
  // check + guest row (user_id null) ko is user se link.
  const adoptExistingOrder = async (
    row: SupabaseOrderRow,
  ): Promise<
    | { ok: true; row: SupabaseOrderRow; wasLinked: boolean }
    | { ok: false; reason: string }
  > => {
    if (row.userId && row.userId !== userId) {
      return { ok: false, reason: 'ownership_conflict' };
    }
    if (
      (row.razorpayPaymentId && row.razorpayPaymentId !== params.razorpayPaymentId) ||
      (row.razorpayOrderId && row.razorpayOrderId !== params.razorpayOrderId)
    ) {
      return { ok: false, reason: 'order_record_conflict' };
    }
    const existingRef = planRefForSupabaseDbProduct(row.product);
    if (
      !existingRef ||
      existingRef.productFamily !== ref.productFamily ||
      existingRef.planId !== ref.planId
    ) {
      return { ok: false, reason: 'product_mismatch' };
    }
    if (['refunded', 'cancelled', 'canceled', 'failed'].includes(row.status)) {
      return { ok: false, reason: 'order_not_paid' };
    }
    const wasLinked = row.userId === userId;
    const needsPatch =
      !wasLinked ||
      !row.razorpayPaymentId ||
      !row.razorpayOrderId ||
      !row.paidAt ||
      !['paid', 'captured', 'active'].includes(row.status);
    if (!needsPatch) return { ok: true, row, wasLinked };

    // Guest row par user_id=is.null guard: race me dusra user pehle claim
    // kar le to ye PATCH 0 rows dega aur hum ownership dobara check karenge.
    const filter = wasLinked
      ? `id=eq.${encodeURIComponent(row.id)}&user_id=eq.${encodeURIComponent(userId)}`
      : `id=eq.${encodeURIComponent(row.id)}&user_id=is.null`;
    const patchRes = await serviceFetch(
      config,
      `/rest/v1/orders?${filter}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          user_id: userId,
          product: ref.dbProduct,
          amount_paise: params.amountPaise,
          razorpay_order_id: params.razorpayOrderId,
          razorpay_payment_id: params.razorpayPaymentId,
          status: 'paid',
          paid_at: row.paidAt || params.paidAtIso,
        }),
      },
      fetchFn,
    );
    if (!patchRes.ok) return { ok: false, reason: `order_patch_${patchRes.status}` };
    const patched = await patchRes.json().catch(() => null);
    const patchedRow = Array.isArray(patched) && patched[0] ? toSupabaseOrderRow(patched[0]) : null;
    if (patchedRow) return { ok: true, row: patchedRow, wasLinked };

    // 0 rows = race haar gaye; fresh row padh kar ownership decide karo.
    const recheck = await lookupOrders();
    if ('reason' in recheck) return { ok: false, reason: recheck.reason };
    const fresh = recheck.rows.find((r) => r.id === row.id) || recheck.rows[0];
    if (!fresh) return { ok: false, reason: 'order_record_conflict' };
    if (fresh.userId && fresh.userId !== userId) {
      return { ok: false, reason: 'ownership_conflict' };
    }
    if (fresh.userId === userId) return { ok: true, row: fresh, wasLinked: true };
    return { ok: false, reason: 'order_patch_race' };
  };

  try {
    const lookup = await lookupOrders();
    if ('reason' in lookup) return { ok: false, reason: lookup.reason };
    if (lookup.rows.length > 1) {
      // Ek hi payment/order ke do alag rows = data inconsistency; kisi aur
      // ke naam par hai to conflict, warna generic fail-closed.
      if (lookup.rows.some((r) => r.userId && r.userId !== userId)) {
        return { ok: false, reason: 'ownership_conflict' };
      }
      return { ok: false, reason: 'order_record_conflict' };
    }

    let orderRow: SupabaseOrderRow;
    let wasLinked = false;
    if (lookup.rows.length === 1) {
      const adopted = await adoptExistingOrder(lookup.rows[0]);
      if ('reason' in adopted) return { ok: false, reason: adopted.reason };
      orderRow = adopted.row;
      wasLinked = adopted.wasLinked;
    } else {
      const insertRes = await serviceFetch(
        config,
        '/rest/v1/orders',
        {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            user_id: userId,
            product: ref.dbProduct,
            amount_paise: params.amountPaise,
            razorpay_order_id: params.razorpayOrderId,
            razorpay_payment_id: params.razorpayPaymentId,
            status: 'paid',
            paid_at: params.paidAtIso,
          }),
        },
        fetchFn,
      );
      if (insertRes.ok) {
        const inserted = await insertRes.json().catch(() => null);
        const insertedRow =
          Array.isArray(inserted) && inserted[0] ? toSupabaseOrderRow(inserted[0]) : null;
        if (!insertedRow) return { ok: false, reason: 'order_id_missing' };
        orderRow = insertedRow;
      } else if (insertRes.status === 409) {
        // Unique race: parallel claim/webhook ne row bana di; use adopt karo.
        const recheck = await lookupOrders();
        if ('reason' in recheck) return { ok: false, reason: recheck.reason };
        if (recheck.rows.length !== 1) return { ok: false, reason: 'order_record_conflict' };
        const adopted = await adoptExistingOrder(recheck.rows[0]);
        if ('reason' in adopted) return { ok: false, reason: adopted.reason };
        orderRow = adopted.row;
        wasLinked = adopted.wasLinked;
      } else {
        return { ok: false, reason: `order_insert_${insertRes.status}` };
      }
    }

    if (!ref.passType) {
      // Planner: sirf order link hota hai, entitlement row nahi banti.
      return { ok: true, alreadyLinked: wasLinked, orderRowId: orderRow.id, startsAt: null, expiresAt: null };
    }

    const readEntitlement = async (): Promise<
      { ok: true; row: SupabaseEntitlementRow | null } | { ok: false; reason: string }
    > => {
      const res = await serviceFetch(
        config,
        `/rest/v1/entitlements?order_id=eq.${encodeURIComponent(orderRow.id)}` +
          `&select=${SUPABASE_ENTITLEMENT_SELECT}&limit=5`,
        { method: 'GET' },
        fetchFn,
      );
      if (!res.ok) return { ok: false, reason: `entitlements_read_${res.status}` };
      const rows = await res.json().catch(() => null);
      if (!Array.isArray(rows)) return { ok: false, reason: 'entitlements_bad_shape' };
      if (rows.length > 1) return { ok: false, reason: 'order_record_conflict' };
      return { ok: true, row: rows[0] ? toSupabaseEntitlementRow(rows[0]) : null };
    };

    const existingEnt = await readEntitlement();
    if ('reason' in existingEnt) return { ok: false, reason: existingEnt.reason };
    if (existingEnt.row) {
      if (existingEnt.row.userId !== userId) return { ok: false, reason: 'ownership_conflict' };
      if (planIdForSupabasePassType(existingEnt.row.passType) !== ref.planId) {
        return { ok: false, reason: 'product_mismatch' };
      }
      return {
        ok: true,
        alreadyLinked: wasLinked,
        orderRowId: orderRow.id,
        startsAt: existingEnt.row.startsAt,
        expiresAt: existingEnt.row.expiresAt,
      };
    }

    if (!params.expiresAtIso) return { ok: false, reason: 'expiry_missing' };
    const entRes = await serviceFetch(
      config,
      '/rest/v1/entitlements',
      {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          user_id: userId,
          pass_type: ref.passType,
          order_id: orderRow.id,
          starts_at: params.paidAtIso,
          expires_at: params.expiresAtIso,
        }),
      },
      fetchFn,
    );
    if (entRes.ok) {
      const inserted = await entRes.json().catch(() => null);
      const insertedRow =
        Array.isArray(inserted) && inserted[0] ? toSupabaseEntitlementRow(inserted[0]) : null;
      return {
        ok: true,
        // Entitlement abhi bana = link abhi complete hua, chahe order row
        // pehle se isi user ki thi (partial dual-write repair).
        alreadyLinked: false,
        orderRowId: orderRow.id,
        startsAt: insertedRow?.startsAt || params.paidAtIso,
        expiresAt: insertedRow?.expiresAt || params.expiresAtIso,
      };
    }
    if (entRes.status === 409) {
      const recheck = await readEntitlement();
      if ('reason' in recheck) return { ok: false, reason: recheck.reason };
      if (!recheck.row) return { ok: false, reason: 'entitlement_insert_race' };
      if (recheck.row.userId !== userId) return { ok: false, reason: 'ownership_conflict' };
      return {
        ok: true,
        alreadyLinked: wasLinked,
        orderRowId: orderRow.id,
        startsAt: recheck.row.startsAt,
        expiresAt: recheck.row.expiresAt,
      };
    }
    return { ok: false, reason: `entitlement_insert_${entRes.status}` };
  } catch {
    return { ok: false, reason: 'network_error' };
  }
}

export type FetchSupabasePurchasesResult =
  | { ok: true; orders: SupabaseOrderRow[]; entitlements: SupabaseEntitlementRow[] }
  | { ok: false; reason: string };

/**
 * Sirf is user ke orders + entitlements (my-purchases). Dono queries
 * user_id par scoped hain — dusre user ka data kabhi nahi aayega.
 * Config absent / HTTP error = ok:false (caller 503 de, khaali list ka
 * jhootha "koi purchase nahi" mat dikhao).
 */
export async function fetchSupabasePurchasesForUser(params: {
  userId: string;
  fetchFn?: typeof fetch;
}): Promise<FetchSupabasePurchasesResult> {
  const config = getSupabaseServerConfig();
  if (!config) return { ok: false, reason: 'supabase_not_configured' };
  const userId = String(params.userId || '').trim();
  if (!UUID_RE.test(userId)) return { ok: false, reason: 'invalid_user_id' };
  const fetchFn = params.fetchFn || fetch;
  try {
    const [ordersRes, entRes] = await Promise.all([
      serviceFetch(
        config,
        `/rest/v1/orders?user_id=eq.${encodeURIComponent(userId)}` +
          `&select=${SUPABASE_ORDER_SELECT}&order=created_at.desc&limit=100`,
        { method: 'GET' },
        fetchFn,
      ),
      serviceFetch(
        config,
        `/rest/v1/entitlements?user_id=eq.${encodeURIComponent(userId)}` +
          `&select=${SUPABASE_ENTITLEMENT_SELECT}&order=starts_at.desc&limit=100`,
        { method: 'GET' },
        fetchFn,
      ),
    ]);
    if (!ordersRes.ok) return { ok: false, reason: `orders_read_${ordersRes.status}` };
    if (!entRes.ok) return { ok: false, reason: `entitlements_read_${entRes.status}` };
    const orderRows = await ordersRes.json().catch(() => null);
    const entRows = await entRes.json().catch(() => null);
    if (!Array.isArray(orderRows) || !Array.isArray(entRows)) {
      return { ok: false, reason: 'purchases_bad_shape' };
    }
    return {
      ok: true,
      orders: orderRows.map(toSupabaseOrderRow),
      entitlements: entRows.map(toSupabaseEntitlementRow),
    };
  } catch {
    return { ok: false, reason: 'network_error' };
  }
}
