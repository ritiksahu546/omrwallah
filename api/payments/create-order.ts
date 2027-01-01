import crypto from 'node:crypto';
import {
  DecodedFirebaseIdToken,
  FetchLike,
  ServerProjectConfig,
  checkRateLimit,
  extractBearerToken,
  firestoreRequest,
  getClientIp,
  getServerAccessToken,
  getServerProjectConfig,
  parseJsonBodySafe,
  toFirestoreFields,
  verifyFirebaseIdToken,
} from '../_lib/firebaseServerAuth.js';
import {
  RazorpayConfigResult,
  buildRazorpayBasicAuthHeader,
  getPaidPlanForOrderCreation,
  getRazorpayConfig,
  isValidRazorpayOrderId,
  sanitizeEmail,
  sanitizePhone,
} from '../_lib/razorpay.js';
import {
  checkPlannerAssetsAvailability,
  getEntitledAssetsForPlan,
} from '../_lib/plannerDelivery.js';
import {
  fetchSupabaseTestPassEntitlements,
  isSupabaseBackendEnabled,
  isSupabaseUuid,
  planIdForSupabasePassType,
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

interface CreateOrderBody {
  planId?: unknown;
  buyerEmail?: unknown;
  buyerPhone?: unknown;
  // Client-sent amount/currency/price/userId fields are deliberately ignored.
}

/** Android TWA app se aaya checkout request pehchano (client header).
 * Play policy: app ke andar Razorpay se digital goods nahi bech sakte,
 * isliye app context me order banta hi nahi. Website/PWA par header
 * nahi aata, wahan checkout bilkul pehle jaisa chalta hai. */
export function isAndroidAppCheckoutRequest(
  headers: Record<string, string | string[] | undefined> | undefined,
): boolean {
  const raw = headers?.['x-omr-app'] ?? headers?.['X-OMR-App'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && value.trim().toLowerCase() === 'android-twa';
}

export interface CreateOrderHandlerDeps {
  getConfig?: () => ServerProjectConfig;
  getRazorpayConfig?: () => RazorpayConfigResult;
  getAccessToken?: () => Promise<string | null>;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  fetchFn?: FetchLike;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
  checkNotesAssets?: typeof checkPlannerAssetsAvailability;
}

/**
 * POST /api/payments/create-order
 * Creates a Razorpay order using strictly server-defined pricing
 * (basic = 7900 paise, complete = 14900 paise,
 * teaching = 14900 paise [6m], all-govt = 29900 paise [6m], INR).
 * New Year Offer window (1-3 Jan 2027 IST) me server date ke hisaab se
 * teaching = 9900, all-govt = 19900 banta hai.
 * Never trusts client amounts or currencies.
 */
export function createRazorpayOrderHandler(deps: CreateOrderHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 20;

  return async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed. Use POST.' });
      return;
    }

    if (isAndroidAppCheckoutRequest(req.headers)) {
      res.status(403).json({
        ok: false,
        code: 'APP_CHECKOUT_UNAVAILABLE',
        error: 'App me kharidari uplabdh nahi hai.',
      });
      return;
    }

    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const clientIp = getClientIp(req.headers);
    const ipLimit = checkRateLimit(`rzp_create:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Too many checkout requests. Please wait a minute and try again.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<CreateOrderBody>(req.body, 4 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        code: parsedBody.code || 'INVALID_BODY',
        error: parsedBody.error || 'Invalid request payload.',
      });
      return;
    }

    // Server date hi authoritative hai: offer window me Test Pass offer price lagega.
    const plan = getPaidPlanForOrderCreation(parsedBody.data.planId, nowMs);
    if (!plan) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PLAN',
        error: 'Please select a valid plan (basic, complete, teaching, all-govt, or ctet-paper-1-notes).',
      });
      return;
    }

    // PYQ Bundle abhi launch nahi hua hai — iska order create mat karo.
    if (plan.productFamily === 'pyq-bundle') {
      res.status(400).json({
        ok: false,
        code: 'PLAN_NOT_LAUNCHED',
        error: 'PYQ Bundle is not available yet. Full PYQ/CBT access ke liye Test Pass dekhein.',
      });
      return;
    }

    // Notes fail-closed: dono PDF private storage me hone par hi order
    // banega. Asset missing ho to payment hi nahi lagega — paid-but-
    // undelivered kabhi nahi.
    if (plan.productFamily === 'handwritten-notes') {
      const checkAssets = deps.checkNotesAssets || checkPlannerAssetsAvailability;
      const availability = await checkAssets({
        assets: getEntitledAssetsForPlan('ctet-paper-1-notes'),
      }).catch(() => ({ ok: false as const }));
      if (!availability.ok) {
        res.status(503).json({
          ok: false,
          code: 'DELIVERY_NOT_READY',
          error:
            'CTET Paper 1 Notes abhi upload ho rahe hain — payment abhi nahi lagega. Free Sample dekhein aur kuch der baad dobara try karein.',
        });
        return;
      }
    }

    const projectConfig = deps.getConfig ? deps.getConfig() : getServerProjectConfig();

    // Optional auth: if the caller sends a Bearer token, verify it cryptographically.
    // Never trust a client-supplied userId in the request body. Supabase mode
    // (VITE_BACKEND/BACKEND=supabase) me bearer Supabase access token bhi ho
    // sakta hai — verified UUID notes.userId me jata hai taaki webhook
    // dual-write entitlement grant kar sake. Guest (no bearer) as-is.
    let verifiedUid: string | null = null;
    let verifiedEmail: string | null = null;
    const rawBearer = extractBearerToken(req.headers?.authorization ?? req.headers?.Authorization);
    if (rawBearer) {
      try {
        const decoded = deps.verifyIdToken
          ? await deps.verifyIdToken(rawBearer, projectConfig.projectId)
          : await verifyFirebaseIdToken(rawBearer, projectConfig.projectId, { fetchFn });
        verifiedUid = decoded.uid;
        verifiedEmail = sanitizeEmail(decoded.email);
      } catch {
        // Firebase verify fail = Supabase mode me Supabase access token try karo
        // (verify.ts jaisa hi pattern). Flag off par ye branch bilkul nahi
        // chalta — purana Firebase-only behaviour, wahi 401.
        const supabaseUser = isSupabaseBackendEnabled()
          ? await verifySupabaseAccessToken(rawBearer, fetchFn as typeof fetch).catch(() => null)
          : null;
        if (supabaseUser) {
          verifiedUid = supabaseUser.id;
          verifiedEmail = sanitizeEmail(supabaseUser.email);
        } else {
          res.status(401).json({
            ok: false,
            code: 'INVALID_AUTH_TOKEN',
            error: 'Your login session expired. Please sign in again or continue as guest.',
          });
          return;
        }
      }
    }

    // Duplicate purchase guard (server-side): signed-in user ka active
    // pass is plan ko already cover karta ho to naya order mat banao.
    // Entitlement read fail ho to checkout roko mat (fail-open) — client
    // guard + webhook idempotency peeche hai.
    if (
      plan.productFamily === 'test-pass' &&
      verifiedUid &&
      isSupabaseBackendEnabled() &&
      isSupabaseUuid(verifiedUid)
    ) {
      const ent = await fetchSupabaseTestPassEntitlements({
        userId: verifiedUid,
        fetchFn: fetchFn as typeof fetch,
      }).catch(() => null);
      if (ent && ent.ok) {
        const active = ent.rows.find((row) => {
          const rowPlanId = planIdForSupabasePassType(row.passType);
          const covered = rowPlanId === plan.planId || rowPlanId === 'all-govt';
          const notExpired = Date.parse(row.expiresAt || '') > nowMs;
          const orderOk = !['refunded', 'cancelled', 'canceled', 'failed'].includes(
            row.orderStatus || ''
          );
          return covered && notExpired && orderOk;
        });
        if (active) {
          res.status(409).json({
            ok: false,
            code: 'ALREADY_ACTIVE',
            error:
              'Aapka Test Pass pehle se active hai — dobara kharidne ki zaroorat nahi hai. My Purchases me validity dekhein.',
          });
          return;
        }
      }
    }

    const rzpConfig = deps.getRazorpayConfig ? deps.getRazorpayConfig() : getRazorpayConfig();
    if (!rzpConfig.configured || !rzpConfig.keyId || !rzpConfig.keySecret) {
      res.status(503).json({
        ok: false,
        code: 'PAYMENTS_NOT_CONFIGURED',
        error: 'Online payment is temporarily unavailable. Please try again later.',
      });
      return;
    }

    const buyerEmail = verifiedEmail || sanitizeEmail(parsedBody.data.buyerEmail);
    const buyerPhone = sanitizePhone(parsedBody.data.buyerPhone);
    const receiptPrefix =
      plan.productFamily === 'test-pass' ? 'tp' : plan.productFamily === 'handwritten-notes' ? 'nt' : 'ep';
    const receipt = `${receiptPrefix}_${plan.planId}_${nowMs}_${crypto.randomBytes(4).toString('hex')}`.slice(0, 40);

    const notes: Record<string, string> = {
      product: plan.productFamily,
      planId: plan.planId,
    };
    if (verifiedUid) {
      notes.userId = verifiedUid;
    }

    let rzpRes: Response;
    try {
      rzpRes = await fetchFn('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: buildRazorpayBasicAuthHeader(rzpConfig.keyId, rzpConfig.keySecret),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: plan.amountPaise,
          currency: plan.currency,
          receipt,
          notes,
        }),
      });
    } catch {
      res.status(502).json({
        ok: false,
        code: 'GATEWAY_UNAVAILABLE',
        error: 'Could not reach the payment gateway. Please try again in a moment.',
      });
      return;
    }

    if (!rzpRes.ok) {
      res.status(502).json({
        ok: false,
        code: 'ORDER_CREATION_FAILED',
        error: 'Unable to start payment right now. Please try again.',
      });
      return;
    }

    const rzpOrder = (await rzpRes.json().catch(() => null)) as {
      id?: unknown;
      amount?: unknown;
      currency?: unknown;
    } | null;

    if (
      !rzpOrder ||
      !isValidRazorpayOrderId(rzpOrder.id) ||
      Number(rzpOrder.amount) !== plan.amountPaise ||
      String(rzpOrder.currency || '').toUpperCase() !== plan.currency
    ) {
      res.status(502).json({
        ok: false,
        code: 'ORDER_VALIDATION_FAILED',
        error: 'Payment gateway returned an unexpected order response. Please try again.',
      });
      return;
    }

    const orderId = rzpOrder.id;
    const nowIso = new Date(nowMs).toISOString();

    // Best-effort pending order record in server-only plannerOrders/{orderId}.
    // Even if Firestore server creds are absent, /api/payments/verify re-checks the
    // authoritative order directly from Razorpay before granting any entitlement.
    try {
      const accessToken = deps.getAccessToken
        ? await deps.getAccessToken()
        : await getServerAccessToken(fetchFn);
      if (accessToken) {
        await firestoreRequest(
          projectConfig,
          accessToken,
          `documents/plannerOrders?documentId=${encodeURIComponent(orderId)}`,
          {
            method: 'POST',
            body: JSON.stringify({
              fields: toFirestoreFields({
                id: orderId,
                orderId,
                receipt,
                productFamily: plan.productFamily,
                planId: plan.planId,
                planName: plan.name,
                amountPaise: plan.amountPaise,
                currency: plan.currency,
                userId: verifiedUid || null,
                buyerEmail: buyerEmail || null,
                buyerPhone: buyerPhone || null,
                status: 'created',
                deliveryStatus: 'pending_assets',
                createdAt: nowIso,
                updatedAt: nowIso,
              }),
            }),
          },
          fetchFn
        );
      }
    } catch {
      // Non-fatal: verify endpoint cross-checks authoritative order with Razorpay API.
    }

    res.status(200).json({
      ok: true,
      orderId,
      amount: plan.amountPaise,
      currency: plan.currency,
      keyId: rzpConfig.keyId,
      planId: plan.planId,
      productFamily: plan.productFamily,
      planName: plan.name,
      description: plan.description,
      ...(plan.durationMonths ? { durationMonths: plan.durationMonths } : {}),
    });
  };
}

export default createRazorpayOrderHandler();
