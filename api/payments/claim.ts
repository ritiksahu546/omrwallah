import {
  FetchLike,
  checkRateLimit,
  extractBearerToken,
  getClientIp,
  parseJsonBodySafe,
} from '../_lib/firebaseServerAuth.js';
import {
  RazorpayConfigResult,
  addCalendarMonthsUtc,
  buildRazorpayBasicAuthHeader,
  getRazorpayConfig,
  isValidRazorpayOrderId,
  isValidRazorpayPaymentId,
  resolvePaidPlanForOrder,
} from '../_lib/razorpay.js';
import {
  claimSupabaseOrderForUser,
  isSupabaseServerConfigured,
  isSupabaseUuid,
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

interface ClaimBody {
  orderId?: unknown;
  paymentId?: unknown;
  // Aliases bhi accept hote hain (recovery forms yahi naam use karte hain);
  // contract ka primary shape { orderId, paymentId } hai.
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  // Client-sent planId/amount/userId deliberately ignored — product sirf
  // Razorpay order notes + amount se pehchana jata hai.
}

export interface ClaimHandlerDeps {
  getRazorpayConfig?: () => RazorpayConfigResult;
  verifySupabaseToken?: typeof verifySupabaseAccessToken;
  claimOrder?: typeof claimSupabaseOrderForUser;
  isSupabaseConfigured?: () => boolean;
  fetchFn?: FetchLike;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
  uidRateLimitPerMin?: number;
}

const GENERIC_CLAIM_ERROR =
  'Yeh Order ID aur Payment ID verify nahi ho sake. Kripya dono IDs sahi check karke dobara try karein, ya omrwallah@gmail.com par sampark karein.';
const CLAIM_UNAVAILABLE_ERROR =
  'Purchase link karna abhi uplabdh nahi hai. Kripya thodi der baad dobara try karein.';

function readNoteString(notes: unknown, key: string): string | null {
  if (!notes || typeof notes !== 'object' || Array.isArray(notes)) return null;
  const val = (notes as Record<string, unknown>)[key];
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

function unixSecondsToIso(value: unknown): string | null {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const date = new Date(seconds * 1000);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

/**
 * POST /api/payments/claim
 * Signed-in (Supabase Bearer) user apni guest purchase ko account se link
 * karta hai: body { orderId, paymentId }.
 *
 * Server Razorpay se order + payment fetch karke captured +
 * amount_refunded=0 + amount/currency + notes product/planId verify karta
 * hai (₹149 teaching/complete collision notes se sulajhta hai, amount se
 * kabhi guess nahi). Order pehle se kisi aur account se linked ho to
 * 403 CLAIM_OWNERSHIP_CONFLICT; same account par dobara claim idempotent
 * ok (alreadyLinked: true). Test Pass entitlement payment date se
 * +6 calendar months par banti hai — claim karne se pass extend nahi hota.
 * Galat IDs par ek hi generic error milta hai (enumeration rokne ke liye).
 *
 * Success: { ok: true, product, planId, expiresAt, alreadyLinked }
 *   product = 'test-pass' | 'exam-planner'
 *   planId  = 'teaching' | 'all-govt' | 'basic' | 'complete'
 *   expiresAt = Test Pass expiry ISO, planner par null.
 */
export function createClaimPaymentHandler(deps: ClaimHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 10;
  const uidRateLimitPerMin = deps.uidRateLimitPerMin ?? 10;

  return async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed. Use POST.' });
      return;
    }

    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const clientIp = getClientIp(req.headers);
    const ipLimit = checkRateLimit(`claim:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada claim attempts ho gaye hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<ClaimBody>(req.body, 4 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(403).json({ ok: false, code: 'CLAIM_VERIFICATION_FAILED', error: GENERIC_CLAIM_ERROR });
      return;
    }

    const orderIdRaw = parsedBody.data.orderId ?? parsedBody.data.razorpay_order_id;
    const paymentIdRaw = parsedBody.data.paymentId ?? parsedBody.data.razorpay_payment_id;
    if (!isValidRazorpayOrderId(orderIdRaw) || !isValidRazorpayPaymentId(paymentIdRaw)) {
      res.status(403).json({ ok: false, code: 'CLAIM_VERIFICATION_FAILED', error: GENERIC_CLAIM_ERROR });
      return;
    }
    const orderId = orderIdRaw.trim();
    const paymentId = paymentIdRaw.trim();

    // Claim sirf signed-in Supabase account ke liye hai.
    const supabaseConfigured = deps.isSupabaseConfigured
      ? deps.isSupabaseConfigured()
      : isSupabaseServerConfigured();
    if (!supabaseConfigured) {
      res.status(503).json({ ok: false, code: 'CLAIM_UNAVAILABLE', error: CLAIM_UNAVAILABLE_ERROR });
      return;
    }
    const rawBearer = extractBearerToken(req.headers?.authorization ?? req.headers?.Authorization);
    if (!rawBearer) {
      res.status(401).json({
        ok: false,
        code: 'AUTH_REQUIRED',
        error: 'Purchase link karne ke liye pehle sign in karein.',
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

    const uidLimit = checkRateLimit(`claim:uid:${supabaseUser.id}`, uidRateLimitPerMin, 60_000, nowMs);
    if (!uidLimit.allowed) {
      res.setHeader('Retry-After', String(uidLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada claim attempts ho gaye hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const rzpConfig = deps.getRazorpayConfig ? deps.getRazorpayConfig() : getRazorpayConfig();
    if (!rzpConfig.configured || !rzpConfig.keyId || !rzpConfig.keySecret) {
      res.status(503).json({ ok: false, code: 'CLAIM_UNAVAILABLE', error: CLAIM_UNAVAILABLE_ERROR });
      return;
    }

    const authHeader = buildRazorpayBasicAuthHeader(rzpConfig.keyId, rzpConfig.keySecret);
    let order: Record<string, any>;
    let payment: Record<string, any>;
    try {
      const [orderRes, paymentRes] = await Promise.all([
        fetchFn(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, {
          method: 'GET',
          headers: { Authorization: authHeader },
        }),
        fetchFn(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
          method: 'GET',
          headers: { Authorization: authHeader },
        }),
      ]);
      if (!orderRes.ok || !paymentRes.ok) {
        const notFound = [orderRes.status, paymentRes.status].some(
          (status) => status === 400 || status === 404,
        );
        if (notFound) {
          res.status(403).json({ ok: false, code: 'CLAIM_VERIFICATION_FAILED', error: GENERIC_CLAIM_ERROR });
        } else {
          res.status(503).json({ ok: false, code: 'CLAIM_UNAVAILABLE', error: CLAIM_UNAVAILABLE_ERROR });
        }
        return;
      }
      order = (await orderRes.json()) as Record<string, any>;
      payment = (await paymentRes.json()) as Record<string, any>;
    } catch {
      res.status(503).json({ ok: false, code: 'CLAIM_UNAVAILABLE', error: CLAIM_UNAVAILABLE_ERROR });
      return;
    }

    const genericFail = () => {
      res.status(403).json({ ok: false, code: 'CLAIM_VERIFICATION_FAILED', error: GENERIC_CLAIM_ERROR });
    };

    if (
      String(order?.id || '').trim() !== orderId ||
      String(payment?.id || '').trim() !== paymentId ||
      String(payment?.order_id || '').trim() !== orderId
    ) {
      genericFail();
      return;
    }

    if (String(payment?.status || '').trim().toLowerCase() !== 'captured') {
      genericFail();
      return;
    }

    const amountRefunded = Number(payment?.amount_refunded ?? 0);
    if (!Number.isFinite(amountRefunded) || amountRefunded !== 0) {
      genericFail();
      return;
    }

    const paymentAmount = Number(payment?.amount);
    const orderAmount = Number(order?.amount);
    const paymentCurrency = String(payment?.currency || '').trim().toUpperCase();
    const orderCurrency = String(order?.currency || '').trim().toUpperCase();
    if (
      paymentCurrency !== 'INR' ||
      orderCurrency !== 'INR' ||
      !Number.isInteger(paymentAmount) ||
      !Number.isInteger(orderAmount) ||
      paymentAmount !== orderAmount
    ) {
      genericFail();
      return;
    }

    // Product sirf notes se: order/payment dono jagah jo product note hai wo
    // ek hi family ka hona chahiye aur kam se kam ek jagah hona chahiye —
    // warna ₹149 wala order teaching hai ya planner complete, guess nahi
    // karenge. PYQ bundle launch nahi hua, uska claim bhi nahi hoga.
    const productNotes = [
      readNoteString(order?.notes, 'product'),
      readNoteString(payment?.notes, 'product'),
    ]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.toLowerCase());
    if (
      productNotes.length === 0 ||
      productNotes.some((value) => value !== productNotes[0]) ||
      (productNotes[0] !== 'test-pass' &&
        productNotes[0] !== 'exam-planner' &&
        productNotes[0] !== 'handwritten-notes')
    ) {
      genericFail();
      return;
    }
    const planNotes = [
      readNoteString(order?.notes, 'planId'),
      readNoteString(payment?.notes, 'planId'),
    ]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.toLowerCase());
    if (planNotes.some((value) => value !== planNotes[0])) {
      genericFail();
      return;
    }

    const plan = resolvePaidPlanForOrder({
      amountPaise: paymentAmount,
      currency: paymentCurrency,
      productFamily: productNotes[0],
      planId: planNotes[0],
      strictAmbiguous14900: true,
    });
    if (!plan || plan.productFamily === 'pyq-bundle') {
      genericFail();
      return;
    }

    // Order banate waqt signed-in Supabase user notes me gaya tha to claim
    // sirf wahi account kar sakta hai. Firebase-era uid (UUID nahi) par ye
    // check lagu nahi — wahan DB ownership hi authoritative hai.
    const noteUserId =
      readNoteString(order?.notes, 'userId') || readNoteString(payment?.notes, 'userId');
    if (noteUserId && isSupabaseUuid(noteUserId) && noteUserId !== supabaseUser.id) {
      res.status(403).json({
        ok: false,
        code: 'CLAIM_OWNERSHIP_CONFLICT',
        error: 'Yeh purchase pehle se kisi aur account se linked hai.',
      });
      return;
    }

    const paidAtIso =
      unixSecondsToIso(payment?.created_at) ||
      unixSecondsToIso(order?.created_at) ||
      new Date(nowMs).toISOString();
    const expiresAtIso =
      plan.productFamily === 'test-pass'
        ? addCalendarMonthsUtc(paidAtIso, plan.durationMonths || 6)
        : null;

    const claimOrder = deps.claimOrder || claimSupabaseOrderForUser;
    const claimResult = await claimOrder({
      userId: supabaseUser.id,
      productFamily: plan.productFamily,
      planId: plan.planId,
      amountPaise: plan.amountPaise,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      paidAtIso,
      expiresAtIso,
      fetchFn: fetchFn as typeof fetch,
    }).catch(() => ({ ok: false as const, reason: 'exception' }));

    if ('reason' in claimResult) {
      if (claimResult.reason === 'ownership_conflict') {
        res.status(403).json({
          ok: false,
          code: 'CLAIM_OWNERSHIP_CONFLICT',
          error: 'Yeh purchase pehle se kisi aur account se linked hai.',
        });
        return;
      }
      if (
        claimResult.reason === 'product_mismatch' ||
        claimResult.reason === 'order_not_paid' ||
        claimResult.reason === 'order_record_conflict' ||
        claimResult.reason === 'unknown_plan'
      ) {
        genericFail();
        return;
      }
      console.warn(`[claim] link failed order=${orderId} reason=${claimResult.reason}`);
      res.status(503).json({ ok: false, code: 'CLAIM_UNAVAILABLE', error: CLAIM_UNAVAILABLE_ERROR });
      return;
    }

    res.status(200).json({
      ok: true,
      product: plan.productFamily,
      planId: plan.planId,
      expiresAt: plan.productFamily === 'test-pass' ? claimResult.expiresAt : null,
      alreadyLinked: claimResult.alreadyLinked,
    });
  };
}

export default createClaimPaymentHandler();
