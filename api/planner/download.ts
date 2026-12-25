import { Readable } from 'node:stream';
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
  BlobGetPrivateFn,
  DELIVERY_PENDING_HINGLISH_MESSAGE,
  authorizePlannerRecoveryRequest,
  authorizePlannerDownloadRequest,
  fetchPrivatePlannerBlobStream,
  isPlannerRecoveryRequest,
  normalizeRequestedProductKeys,
  resolveEntitledAssetsSelection,
} from '../_lib/plannerDelivery.js';
import { RazorpayConfigResult } from '../_lib/razorpay.js';

export interface VercelLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface VercelLikeStreamResponse {
  status: (code: number) => VercelLikeStreamResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
  write?: (chunk: Buffer | Uint8Array) => unknown;
  end?: (chunk?: Buffer | Uint8Array) => unknown;
  on?: (event: string, listener: (...args: any[]) => void) => unknown;
  statusCode?: number;
}

interface DownloadStreamBody {
  productKey?: unknown;
  product?: unknown;
  orderId?: unknown;
  paymentId?: unknown;
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
  planId?: unknown;
  // Client-supplied path/pathname/url/bucket/storeId/userId values are deliberately ignored.
}

export interface PlannerDownloadHandlerDeps {
  getConfig?: () => ServerProjectConfig;
  getRazorpayConfig?: () => RazorpayConfigResult;
  getAccessToken?: () => Promise<string | null>;
  getBlobToken?: () => string | null;
  getPrivateBlob?: BlobGetPrivateFn;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  fetchFn?: FetchLike;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
}

/**
 * POST /api/planner/download
 * Streams a single private Exam Planner PDF from Vercel Blob (`access: 'private'`)
 * after re-verifying buyer entitlement (signed-in ID token, guest Razorpay HMAC proof,
 * or server-verified captured payment IDs for recovery)
 * on EVERY download. Uses POST so tokens and payment proofs never appear in URL query strings.
 */
export function createPlannerDownloadHandler(deps: PlannerDownloadHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 30;

  return async function handler(req: VercelLikeRequest, res: VercelLikeStreamResponse): Promise<void> {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({
        ok: false,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method not allowed. Use POST.',
      });
      return;
    }

    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const clientIp = getClientIp(req.headers);
    const ipLimit = checkRateLimit(`planner_stream:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada download requests aayi hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<DownloadStreamBody>(req.body, 4 * 1024);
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
      ? checkRateLimit(`planner_stream_recovery:ip:${clientIp}`, 15, 60_000, nowMs)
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

    const rawProduct = body.productKey !== undefined ? body.productKey : body.product;
    const normalizedKeys = normalizeRequestedProductKeys(rawProduct);
    if (!normalizedKeys || normalizedKeys.length !== 1) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PRODUCT',
        error: 'Kripya valid PDF product chunein (basic, complete, ya cdp).',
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
    const selection = resolveEntitledAssetsSelection(entitlement.planId, normalizedKeys[0]);
    if (!selection.allowed || selection.assets.length !== 1) {
      res.status(403).json({
        ok: false,
        code: 'PRODUCT_ACCESS_DENIED',
        error: 'Aapka plan is PDF ko include nahi karta.',
      });
      return;
    }

    const asset = selection.assets[0];
    const blobRes = await fetchPrivatePlannerBlobStream({
      asset,
      blobToken: deps.getBlobToken ? deps.getBlobToken() : undefined,
      getFn: deps.getPrivateBlob,
    });

    if (!blobRes.ok) {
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

    res.status(200);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${blobRes.fileName}"`);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (blobRes.contentLength !== null && blobRes.contentLength > 0) {
      res.setHeader('Content-Length', String(blobRes.contentLength));
    }

    // Stream directly from Vercel Blob ReadableStream to HTTP response (no full-PDF buffering).
    if (typeof (res as any).pipe === 'function' || (typeof res.write === 'function' && typeof res.end === 'function')) {
      const nodeReadable = Readable.fromWeb(blobRes.stream as any);
      await new Promise<void>((resolve, reject) => {
        nodeReadable.on('data', (chunk: Buffer | Uint8Array) => {
          res.write?.(chunk);
        });
        nodeReadable.on('end', () => {
          res.end?.();
          resolve();
        });
        nodeReadable.on('error', () => {
          res.end?.();
          reject(new Error('Stream error'));
        });
      }).catch(() => {
        // Response headers already committed; ensure stream terminates cleanly.
      });
      return;
    }

    // Minimal fallback for non-stream mock responses
    res.json({
      ok: false,
      code: 'STREAM_UNSUPPORTED',
      error: 'Download streaming is unavailable in this runtime.',
    });
  };
}

export default createPlannerDownloadHandler();
