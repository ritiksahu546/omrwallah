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
