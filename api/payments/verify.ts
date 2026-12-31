import {
  DecodedFirebaseIdToken,
  FetchLike,
  ServerProjectConfig,
  checkRateLimit,
  extractBearerToken,
  firestoreRequest,
  fromFirestoreDoc,
  getClientIp,
  getServerAccessToken,
  getServerProjectConfig,
  parseJsonBodySafe,
  verifyFirebaseIdToken,
} from '../_lib/firebaseServerAuth.js';
import {
  BlobHeadFn,
  DELIVERY_PENDING_HINGLISH_MESSAGE,
  DELIVERY_READY_HINGLISH_MESSAGE,
  checkPlannerAssetsAvailability,
  getEntitledAssetsForPlan,
} from '../_lib/plannerDelivery.js';
import {
  PaidPlan,
  RazorpayConfigResult,
  buildRazorpayBasicAuthHeader,
  getPaidPlan,
  getRazorpayConfig,
  isValidHexSignature,
  isValidRazorpayOrderId,
  isValidRazorpayPaymentId,
  recordPlannerEntitlementIdempotent,
  resolvePaidPlanForOrder,
  sanitizeEmail,
  sanitizePhone,
  verifyRazorpayPaymentSignature,
} from '../_lib/razorpay.js';
import {
  dualWriteTestPassEntitlement,
  isSupabaseBackendEnabled,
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

interface VerifyPaymentBody {
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
  planId?: unknown;
  buyerEmail?: unknown;
  buyerPhone?: unknown;
}

export interface VerifyPaymentHandlerDeps {
  getConfig?: () => ServerProjectConfig;
  getRazorpayConfig?: () => RazorpayConfigResult;
  getAccessToken?: () => Promise<string | null>;
  getBlobToken?: () => string | null;
  headBlob?: BlobHeadFn;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  dualWriteTestPass?: typeof dualWriteTestPassEntitlement;
  fetchFn?: FetchLike;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
}

/**
 * POST /api/payments/verify
 * Verifies Razorpay Checkout signature via HMAC-SHA256 + timing-safe comparison,
 * resolves the authoritative plan from server order / Razorpay API (never trusting
 * client-sent planId or amount), and idempotently records entitlement in Firestore.
 */
export function createVerifyRazorpayPaymentHandler(deps: VerifyPaymentHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 30;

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
    const ipLimit = checkRateLimit(`rzp_verify:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Too many verification attempts. Please wait a minute.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<VerifyPaymentBody>(req.body, 4 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        code: parsedBody.code || 'INVALID_BODY',
        error: parsedBody.error || 'Invalid verification payload.',
      });
      return;
    }

    const orderId = parsedBody.data.razorpay_order_id;
    const paymentId = parsedBody.data.razorpay_payment_id;
    const signature = parsedBody.data.razorpay_signature;

    if (!isValidRazorpayOrderId(orderId) || !isValidRazorpayPaymentId(paymentId) || !isValidHexSignature(signature)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PAYMENT_PARAMS',
        error: 'Invalid payment verification details.',
      });
      return;
    }

    const projectConfig = deps.getConfig ? deps.getConfig() : getServerProjectConfig();

    // Optional Firebase Auth verification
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
        // Supabase mode me bearer Supabase access token bhi ho sakta hai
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
            error: 'Authentication session could not be verified.',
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
        error: 'Online payment verification is temporarily unavailable.',
      });
      return;
    }

    const signatureOk = verifyRazorpayPaymentSignature({
      orderId,
      paymentId,
      signature,
      keySecret: rzpConfig.keySecret,
    });

    if (!signatureOk) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PAYMENT_SIGNATURE',
        error: 'Payment signature verification failed. No charge has been granted.',
      });
      return;
    }

    let accessToken: string | null = null;
    try {
      accessToken = deps.getAccessToken
        ? await deps.getAccessToken()
        : await getServerAccessToken(fetchFn);
    } catch {
      accessToken = null;
    }

    // Resolve authoritative plan from server-stored plannerOrders/{orderId} first,
    // never trusting a client-supplied planId or amount.
    let authoritativePlan: PaidPlan | null = null;
    let orderOwnerUid: string | null = null;
    let storedEmail: string | null = null;
    let storedPhone: string | null = null;

    if (accessToken) {
      try {
        const orderDocRes = await firestoreRequest(
          projectConfig,
          accessToken,
          `documents/plannerOrders/${encodeURIComponent(orderId)}`,
          { method: 'GET' },
          fetchFn
        );
        if (orderDocRes.ok) {
          const orderDoc = fromFirestoreDoc(await orderDocRes.json());
          orderOwnerUid = typeof orderDoc.userId === 'string' && orderDoc.userId ? orderDoc.userId : null;
          storedEmail = sanitizeEmail(orderDoc.buyerEmail);
          storedPhone = sanitizePhone(orderDoc.buyerPhone);
          const storedAmount = Number(orderDoc.amountPaise);
          const storedCurrency = String(orderDoc.currency || 'INR');
          const storedFamily =
            typeof orderDoc.productFamily === 'string' ? orderDoc.productFamily.trim().toLowerCase() : '';
          authoritativePlan = resolvePaidPlanForOrder({
            amountPaise: storedAmount,
            currency: storedCurrency,
            productFamily: storedFamily || undefined,
            planId: orderDoc.planId,
            strictAmbiguous14900: true,
          });
        }
      } catch {
        // Fall through to Razorpay authoritative order lookup below
      }
    }

    if (orderOwnerUid && verifiedUid && orderOwnerUid !== verifiedUid) {
      res.status(403).json({
        ok: false,
        code: 'ORDER_OWNERSHIP_MISMATCH',
        error: 'This payment order belongs to a different account.',
      });
      return;
    }

    // Cross-check authoritative order directly from Razorpay if not found in Firestore
    if (!authoritativePlan) {
      try {
        const rzpOrderRes = await fetchFn(
          `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`,
          {
            method: 'GET',
            headers: {
              Authorization: buildRazorpayBasicAuthHeader(rzpConfig.keyId, rzpConfig.keySecret),
            },
          }
        );
        if (rzpOrderRes.ok) {
          const rzpOrder = (await rzpOrderRes.json()) as {
            amount?: unknown;
            currency?: unknown;
            notes?: Record<string, unknown>;
          };
          const amountPaise = Number(rzpOrder?.amount);
          const currency = String(rzpOrder?.currency || '');
          const noteProduct =
            typeof rzpOrder?.notes?.product === 'string'
              ? rzpOrder.notes.product.trim().toLowerCase()
              : '';
          const notePlanId =
            typeof rzpOrder?.notes?.planId === 'string'
              ? rzpOrder.notes.planId.trim().toLowerCase()
              : undefined;
          authoritativePlan = resolvePaidPlanForOrder({
            amountPaise,
            currency,
            productFamily: noteProduct || undefined,
            planId: notePlanId,
            strictAmbiguous14900: true,
          });
          const noteUid = rzpOrder?.notes?.userId;
          if (!orderOwnerUid && typeof noteUid === 'string' && noteUid) {
            orderOwnerUid = noteUid;
            if (verifiedUid && orderOwnerUid !== verifiedUid) {
              res.status(403).json({
                ok: false,
                code: 'ORDER_OWNERSHIP_MISMATCH',
                error: 'This payment order belongs to a different account.',
              });
              return;
            }
          }
        }
      } catch {
        // Handled cleanly below
      }
    }

    if (!authoritativePlan) {
      res.status(400).json({
        ok: false,
        code: 'ORDER_AMOUNT_MISMATCH',
        error: 'Could not confirm the plan amount for this order. Please contact omrwallah@gmail.com with your Payment ID.',
      });
      return;
    }

    // Reject if client claims a different or unrecognized plan than the authoritative order amount
    if (parsedBody.data.planId !== undefined && parsedBody.data.planId !== null && parsedBody.data.planId !== '') {
      const claimedPlan = getPaidPlan(parsedBody.data.planId);
      if (!claimedPlan || claimedPlan.planId !== authoritativePlan.planId) {
        res.status(400).json({
          ok: false,
          code: 'PLAN_MISMATCH',
          error: 'Selected plan does not match the verified payment order.',
        });
        return;
      }
    }

    // PYQ Bundle abhi launch nahi hua hai — bundle order verify/deliver nahi hoga.
    if (authoritativePlan.productFamily === 'pyq-bundle') {
      res.status(400).json({
        ok: false,
        code: 'PLAN_NOT_LAUNCHED',
        error: 'PYQ Bundle is not available yet. Agar payment kat gaya hai to apne Payment ID ke saath omrwallah@gmail.com par sampark karein.',
      });
      return;
    }

    // Signature sahi hona kaafi nahi hai: Razorpay se payment entity fetch
    // karke captured + amount/currency + order link + refund-na-hua confirm
    // karo (recovery paths wala hi pattern). Koi bhi check fail = entitlement
    // nahi milega.
    let paymentEntity: Record<string, any>;
    try {
      const rzpPaymentRes = await fetchFn(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: buildRazorpayBasicAuthHeader(rzpConfig.keyId, rzpConfig.keySecret),
          },
        }
      );
      if (!rzpPaymentRes.ok) {
        const notFound = rzpPaymentRes.status === 400 || rzpPaymentRes.status === 404;
        res.status(notFound ? 403 : 502).json({
          ok: false,
          code: notFound ? 'PAYMENT_NOT_FOUND' : 'PAYMENT_VERIFICATION_UNAVAILABLE',
          error: notFound
            ? 'Yeh payment Razorpay par verify nahi ho saka.'
            : 'Payment verification abhi uplabdh nahi hai. Kripya thodi der baad dobara try karein ya "Already bought? Recover" se recover karein.',
        });
        return;
      }
      paymentEntity = (await rzpPaymentRes.json()) as Record<string, any>;
    } catch {
      res.status(502).json({
        ok: false,
        code: 'PAYMENT_VERIFICATION_UNAVAILABLE',
        error: 'Payment verification abhi uplabdh nahi hai. Kripya thodi der baad dobara try karein ya "Already bought? Recover" se recover karein.',
      });
      return;
    }

    if (
      String(paymentEntity?.id || '').trim() !== paymentId ||
      String(paymentEntity?.order_id || '').trim() !== orderId
    ) {
      res.status(403).json({
        ok: false,
        code: 'PAYMENT_ORDER_MISMATCH',
        error: 'Yeh Payment ID is Order ID se nahi juda hai.',
      });
      return;
    }

    if (String(paymentEntity?.status || '').trim().toLowerCase() !== 'captured') {
      res.status(403).json({
        ok: false,
        code: 'PAYMENT_NOT_CAPTURED',
        error: 'Yeh payment abhi captured/completed nahi hai (ya refund ho chuka hai).',
      });
      return;
    }

    const amountRefunded = Number(paymentEntity?.amount_refunded ?? 0);
    if (!Number.isFinite(amountRefunded) || amountRefunded > 0) {
      res.status(403).json({
        ok: false,
        code: 'PAYMENT_REFUNDED',
        error: 'Is payment ka refund ho chuka hai, isliye access nahi diya ja sakta.',
      });
      return;
    }

    if (
      Number(paymentEntity?.amount) !== authoritativePlan.amountPaise ||
      String(paymentEntity?.currency || '').trim().toUpperCase() !== authoritativePlan.currency
    ) {
      res.status(403).json({
        ok: false,
        code: 'PAYMENT_AMOUNT_MISMATCH',
        error: 'Payment amount ya currency order ke plan se match nahi karta.',
      });
      return;
    }

    const nowIso = new Date(nowMs).toISOString();
    const recordRes = await recordPlannerEntitlementIdempotent({
      config: projectConfig,
      accessToken,
      fetchFn,
      orderId,
      paymentId,
      plan: authoritativePlan,
      userId: orderOwnerUid || verifiedUid || null,
      buyerEmail: storedEmail || verifiedEmail || sanitizeEmail(parsedBody.data.buyerEmail),
      buyerPhone: storedPhone || sanitizePhone(parsedBody.data.buyerPhone),
      source: 'checkout_verify',
      nowIso,
    });

    if (recordRes.paymentIdMismatch) {
      res.status(409).json({
        ok: false,
        code: 'ORDER_ALREADY_VERIFIED_WITH_DIFFERENT_PAYMENT',
        error: 'This order is already verified with a different payment reference.',
      });
      return;
    }

    // Supabase dual-write (fail-safe: fail ho to sirf log, response nahi rukta)
    const dualWrite = deps.dualWriteTestPass || dualWriteTestPassEntitlement;
    const supabaseDualWrite = await dualWrite({
      planId: authoritativePlan.planId,
      productFamily: authoritativePlan.productFamily,
      amountPaise: authoritativePlan.amountPaise,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      userId: orderOwnerUid || verifiedUid || null,
      months: authoritativePlan.durationMonths || 6,
      fetchFn: fetchFn as typeof fetch,
    }).catch(() => ({ ok: false, reason: 'exception' }));

    if (authoritativePlan.productFamily === 'test-pass') {
      // Payment verified hai lekin entitlement kahin record nahi hua to
      // jhootha "Pass active" mat bolo — delivery pending batao.
      if (!recordRes.recorded && !supabaseDualWrite.ok) {
        res.status(202).json({
          ok: false,
          verified: true,
          code: 'ENTITLEMENT_RECORDING_PENDING',
          alreadyRecorded: recordRes.alreadyRecorded,
          entitlementRecorded: false,
          supabaseEntitlementRecorded: false,
          orderId,
          paymentId: recordRes.existingPaymentId || paymentId,
          planId: authoritativePlan.planId,
          productFamily: authoritativePlan.productFamily,
          planName: authoritativePlan.name,
          amount: authoritativePlan.amountPaise,
          currency: authoritativePlan.currency,
          durationMonths: authoritativePlan.durationMonths || 6,
          deliveryStatus: 'pending',
          error: 'Payment verify ho gaya hai, lekin Test Pass abhi activate nahi ho paaya hai. Kripya kuch der baad "Already bought? Recover Pass" se apna Order ID aur Payment ID daal kar dobara try karein, ya omrwallah@gmail.com par sampark karein.',
          message: 'Payment verify ho gaya hai, lekin Test Pass abhi activate nahi ho paaya hai. Kripya kuch der baad "Already bought? Recover Pass" se apna Order ID aur Payment ID daal kar dobara try karein, ya omrwallah@gmail.com par sampark karein.',
        });
        return;
      }
      res.status(200).json({
        ok: true,
        verified: true,
        alreadyRecorded: recordRes.alreadyRecorded,
        entitlementRecorded: recordRes.recorded,
        supabaseEntitlementRecorded: supabaseDualWrite.ok,
        orderId,
        paymentId: recordRes.existingPaymentId || paymentId,
        planId: authoritativePlan.planId,
        productFamily: authoritativePlan.productFamily,
        planName: authoritativePlan.name,
        amount: authoritativePlan.amountPaise,
        currency: authoritativePlan.currency,
        durationMonths: authoritativePlan.durationMonths || 6,
        ...(recordRes.existingGrantedAt ? { grantedAt: recordRes.existingGrantedAt } : {}),
        ...(recordRes.existingExpiresAt ? { expiresAt: recordRes.existingExpiresAt } : {}),
        deliveryStatus: 'active',
        message: 'Aapka Test Pass active ho gaya hai! Ab aap covered exams ke sabhi papers (PYQ PDF + OMR + CBT) 6 mahine tak istemal kar sakte hain.',
      });
      return;
    }

    // Only check private Vercel Blob availability when payment entitlement is actually recorded.
    const delivery = !recordRes.recorded
      ? ({ ok: false, deliveryStatus: 'pending_assets', reason: 'blob_not_configured' } as const)
      : await checkPlannerAssetsAvailability({
          assets: getEntitledAssetsForPlan(authoritativePlan.planId as 'basic' | 'complete' | 'ctet-paper-1-notes'),
          blobToken: deps.getBlobToken ? deps.getBlobToken() : undefined,
          headFn: deps.headBlob,
        });

    res.status(200).json({
      ok: true,
      verified: true,
      alreadyRecorded: recordRes.alreadyRecorded,
      entitlementRecorded: recordRes.recorded,
      orderId,
      paymentId: recordRes.existingPaymentId || paymentId,
      planId: authoritativePlan.planId,
      productFamily: authoritativePlan.productFamily,
      planName: authoritativePlan.name,
      amount: authoritativePlan.amountPaise,
      currency: authoritativePlan.currency,
      deliveryStatus: delivery.deliveryStatus,
      ...(delivery.ok
        ? {
            downloads: delivery.items,
            message: DELIVERY_READY_HINGLISH_MESSAGE,
          }
        : {
            downloads: [],
            message: DELIVERY_PENDING_HINGLISH_MESSAGE,
          }),
    });
  };
}

export default createVerifyRazorpayPaymentHandler();
