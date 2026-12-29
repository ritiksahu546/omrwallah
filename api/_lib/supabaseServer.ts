import crypto from 'node:crypto';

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

async function serviceFetch(
  config: SupabaseServerConfig,
  path: string,
  init: RequestInit,
  fetchFn: typeof fetch = fetch,
): Promise<Response> {
  return fetchFn(`${config.url}${path}`, {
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
    const res = await fetchFn(`${config.url}/auth/v1/user`, {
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
  return { exams, papers };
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
