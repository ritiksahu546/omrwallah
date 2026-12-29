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
