import {
  FetchLike,
  checkRateLimit,
  extractBearerToken,
  getClientIp,
} from '../_lib/firebaseServerAuth.js';
import {
  fetchSupabasePurchasesForUser,
  isSupabaseServerConfigured,
  planIdForSupabasePassType,
  planRefForSupabaseDbProduct,
  verifySupabaseAccessToken,
} from '../_lib/supabaseServer.js';

export interface VercelLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

export interface PurchasesHandlerDeps {
  verifySupabaseToken?: typeof verifySupabaseAccessToken;
  fetchPurchases?: typeof fetchSupabasePurchasesForUser;
  isSupabaseConfigured?: () => boolean;
  fetchFn?: FetchLike;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
  uidRateLimitPerMin?: number;
}

export interface PurchaseItem {
  /** 'test-pass' | 'exam-planner' (unknown legacy product par raw DB value). */
  product: string;
  /** 'teaching' | 'all-govt' | 'basic' | 'complete' | null (unknown product). */
  planId: string | null;
  /** Manual grant (bina order) par null. */
  amountPaise: number | null;
  currency: 'INR';
  /**
   * Test Pass entitlement ke saath 'active' | 'expired'; refunded order par
   * 'refunded'; baaki par order ka status (planner paid = 'paid').
   */
  status: string;
  purchasedAt: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  /** Razorpay order id (order_...); manual grant par null. */
  orderId: string | null;
}

const PURCHASES_UNAVAILABLE_ERROR =
  'Aapki purchases abhi load nahi ho sakin. Kripya thodi der baad dobara try karein.';

/**
 * GET /api/account/purchases
 * Signed-in (Supabase Bearer) user ki apni purchases: orders + unse judi
 * Test Pass entitlements join karke, newest pehle. Bina order wali manual
 * entitlement (owner grant) bhi dikhti hai (amountPaise/orderId null).
 * Sirf apna data — dono DB queries user_id par scoped hain, response
 * no-store hai.
 *
 * Success: { ok: true, purchases: PurchaseItem[] }
 */
export function createPurchasesHandler(deps: PurchasesHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 30;
  const uidRateLimitPerMin = deps.uidRateLimitPerMin ?? 30;

  return async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed. Use GET.' });
      return;
    }

    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const clientIp = getClientIp(req.headers);
    const ipLimit = checkRateLimit(`purchases:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada requests ho gayi hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const supabaseConfigured = deps.isSupabaseConfigured
      ? deps.isSupabaseConfigured()
      : isSupabaseServerConfigured();
    if (!supabaseConfigured) {
      res.status(503).json({ ok: false, code: 'PURCHASES_UNAVAILABLE', error: PURCHASES_UNAVAILABLE_ERROR });
      return;
    }
    const rawBearer = extractBearerToken(req.headers?.authorization ?? req.headers?.Authorization);
    if (!rawBearer) {
      res.status(401).json({
        ok: false,
        code: 'AUTH_REQUIRED',
        error: 'Purchases dekhne ke liye pehle sign in karein.',
      });
      return;
    }
    const verifyToken = deps.verifySupabaseToken || verifySupabaseAccessToken;
    const supabaseUser = await verifyToken(rawBearer, fetchFn as typeof fetch).catch(() => null);
    if (!supabaseUser) {
      res.status(401).json({
        ok: false,
        code: 'INVALID_AUTH_TOKEN',
        error: 'Aapka login session verify nahi ho saka. Kripya dobara sign in karein.',
      });
      return;
    }

    const uidLimit = checkRateLimit(`purchases:uid:${supabaseUser.id}`, uidRateLimitPerMin, 60_000, nowMs);
    if (!uidLimit.allowed) {
      res.setHeader('Retry-After', String(uidLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada requests ho gayi hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const fetchPurchases = deps.fetchPurchases || fetchSupabasePurchasesForUser;
    const result = await fetchPurchases({
      userId: supabaseUser.id,
      fetchFn: fetchFn as typeof fetch,
    }).catch(() => ({ ok: false as const, reason: 'exception' }));
    if ('reason' in result) {
      console.warn(`[purchases] read failed reason=${result.reason}`);
      res.status(503).json({ ok: false, code: 'PURCHASES_UNAVAILABLE', error: PURCHASES_UNAVAILABLE_ERROR });
      return;
    }

    const entitlementsByOrderRowId = new Map(
      result.entitlements
        .filter((ent) => ent.orderRowId)
        .map((ent) => [ent.orderRowId as string, ent]),
    );

    const purchases: PurchaseItem[] = result.orders.map((order) => {
      const ref = planRefForSupabaseDbProduct(order.product);
      const entitlement = entitlementsByOrderRowId.get(order.id) || null;
      let status = order.status || 'paid';
      if (entitlement && status !== 'refunded') {
        const expiresMs = entitlement.expiresAt ? Date.parse(entitlement.expiresAt) : NaN;
        status = Number.isFinite(expiresMs) && nowMs < expiresMs ? 'active' : 'expired';
      }
      return {
        product: ref ? ref.productFamily : order.product.trim().toLowerCase(),
        planId: ref
          ? ref.planId
          : entitlement
            ? planIdForSupabasePassType(entitlement.passType)
            : null,
        amountPaise: order.amountPaise,
        currency: 'INR',
        status,
        purchasedAt: order.paidAt || order.createdAt,
        startsAt: entitlement ? entitlement.startsAt : null,
        expiresAt: entitlement ? entitlement.expiresAt : null,
        orderId: order.razorpayOrderId,
      };
    });

    // Manual grant: entitlement hai, order nahi (order_id null). Jo
    // entitlement kisi aise order se judi hai jo is user ka nahi hai, wo
    // data inconsistency hai — use yahan kabhi mat dikhao.
    for (const entitlement of result.entitlements) {
      if (entitlement.orderRowId) continue;
      const expiresMs = entitlement.expiresAt ? Date.parse(entitlement.expiresAt) : NaN;
      purchases.push({
        product: 'test-pass',
        planId: planIdForSupabasePassType(entitlement.passType),
        amountPaise: null,
        currency: 'INR',
        status: Number.isFinite(expiresMs) && nowMs < expiresMs ? 'active' : 'expired',
        purchasedAt: entitlement.startsAt || entitlement.createdAt,
        startsAt: entitlement.startsAt,
        expiresAt: entitlement.expiresAt,
        orderId: null,
      });
    }

    purchases.sort((a, b) => {
      const aMs = a.purchasedAt ? Date.parse(a.purchasedAt) : 0;
      const bMs = b.purchasedAt ? Date.parse(b.purchasedAt) : 0;
      return (Number.isFinite(bMs) ? bMs : 0) - (Number.isFinite(aMs) ? aMs : 0);
    });

    res.status(200).json({ ok: true, purchases });
  };
}

export default createPurchasesHandler();
