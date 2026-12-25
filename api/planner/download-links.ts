import {
  DecodedFirebaseIdToken,
  FetchLike,
  ServerProjectConfig,
  checkRateLimit,
  getClientIp,
  getServerAccessToken,
  getServerProjectConfig,
  parseJsonBodySafe,
} from '../_lib/firebaseServerAuth.js';
import {
  BlobHeadFn,
  DELIVERY_PENDING_HINGLISH_MESSAGE,
  DELIVERY_READY_HINGLISH_MESSAGE,
  authorizePlannerRecoveryRequest,
  authorizePlannerDownloadRequest,
  checkPlannerAssetsAvailability,
  isPlannerRecoveryRequest,
  resolveEntitledAssetsSelection,
} from '../_lib/plannerDelivery.js';
import { RazorpayConfigResult } from '../_lib/razorpay.js';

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

interface DownloadLinksBody {
  orderId?: unknown;
  paymentId?: unknown;
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
  planId?: unknown;
  productKey?: unknown;
  products?: unknown;
  // Client-supplied path/pathname/url/bucket/storeId/userId values are deliberately ignored.
}

export interface DownloadLinksHandlerDeps {
  getConfig?: () => ServerProjectConfig;
  getRazorpayConfig?: () => RazorpayConfigResult;
  getAccessToken?: () => Promise<string | null>;
  getBlobToken?: () => string | null;
  headBlob?: BlobHeadFn;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  fetchFn?: FetchLike;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
}

/**
 * POST /api/planner/download-links
 * Verifies buyer entitlement (signed-in Firebase ID token, guest Razorpay HMAC proof,
 * or server-verified captured payment IDs for recovery)
 * and checks private Vercel Blob availability for all entitled PDFs.
 * Returns client-safe download descriptors ONLY (no blob URL, no pathname, no token).
 * Actual PDF bytes are streamed exclusively by POST /api/planner/download.
 */
export function createPlannerDownloadLinksHandler(deps: DownloadLinksHandlerDeps = {}) {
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
    const ipLimit = checkRateLimit(`planner_dl:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada download requests aayi hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<DownloadLinksBody>(req.body, 4 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        code: parsedBody.code || 'INVALID_BODY',
        error: 'Invalid download request.',
      });
      return;
    }

    const body = parsedBody.data;
    const recoveryRequest = isPlannerRecoveryRequest(body);
    const recoveryLimit = recoveryRequest
      ? checkRateLimit(`planner_dl_recovery:ip:${clientIp}`, 15, 60_000, nowMs)
      : { allowed: true, retryAfterSeconds: 0 };
    if (!recoveryLimit.allowed) {
      res.setHeader('Retry-After', String(recoveryLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada download requests aayi hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const projectConfig = deps.getConfig ? deps.getConfig() : getServerProjectConfig();

    const authResult = recoveryRequest
      ? await authorizePlannerRecoveryRequest({
          body,
          projectConfig,
          getRazorpayConfig: deps.getRazorpayConfig,
          getAccessToken: () => (deps.getAccessToken ? deps.getAccessToken() : getServerAccessToken(fetchFn)),
          fetchFn,
        })
      : await authorizePlannerDownloadRequest({
          headers: req.headers,
          body,
          projectConfig,
          getRazorpayConfig: deps.getRazorpayConfig,
          getAccessToken: () => (deps.getAccessToken ? deps.getAccessToken() : getServerAccessToken(fetchFn)),
          verifyIdToken: deps.verifyIdToken,
          fetchFn,
        });

    if (!('entitlement' in authResult)) {
      res.status(authResult.status).json({
        ok: false,
        code: authResult.code,
        ...(authResult.deliveryStatus ? { deliveryStatus: authResult.deliveryStatus } : {}),
        ...(authResult.orderId ? { orderId: authResult.orderId } : {}),
        ...(authResult.paymentId ? { paymentId: authResult.paymentId } : {}),
        error: authResult.error,
      });
      return;
    }

    const entitlement = authResult.entitlement;
    const rawProductSelection = body.products !== undefined ? body.products : body.productKey;
    const selection = resolveEntitledAssetsSelection(entitlement.planId, rawProductSelection);
    if (!selection.allowed) {
      res.status(403).json({
        ok: false,
        code: 'PRODUCT_ACCESS_DENIED',
        error: 'Aapka plan is PDF ko include nahi karta.',
      });
      return;
    }

    const availability = await checkPlannerAssetsAvailability({
      assets: selection.assets,
      blobToken: deps.getBlobToken ? deps.getBlobToken() : undefined,
      headFn: deps.headBlob,
    });

    if (!availability.ok) {
      res.status(503).json({
        ok: false,
        code: 'DELIVERY_NOT_READY',
        deliveryStatus: 'pending_assets',
        orderId: entitlement.orderId,
        paymentId: entitlement.paymentId,
        planId: entitlement.planId,
        planName: entitlement.planName,
        error: DELIVERY_PENDING_HINGLISH_MESSAGE,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      deliveryStatus: 'delivered',
      orderId: entitlement.orderId,
      paymentId: entitlement.paymentId,
      planId: entitlement.planId,
      planName: entitlement.planName,
      downloads: availability.items,
      message: DELIVERY_READY_HINGLISH_MESSAGE,
    });
  };
}

export default createPlannerDownloadLinksHandler();
