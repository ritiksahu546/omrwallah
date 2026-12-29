import {
  DecodedFirebaseIdToken,
  FetchLike,
  ServerProjectConfig,
  checkRateLimit,
  getClientIp,
  getServerAccessToken,
  getServerProjectConfig,
  parseJsonBodySafe,
} from './firebaseServerAuth.js';
import { RazorpayConfigResult } from './razorpay.js';
import {
  TestPassAuthBody,
  AuthorizeTestPassRequestParams,
  authorizeTestPassRequest,
  isTestPassRecoveryRequest,
} from './testPass.js';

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

export interface TestPassStatusHandlerDeps {
  getConfig?: () => ServerProjectConfig;
  getRazorpayConfig?: () => RazorpayConfigResult;
  getAccessToken?: () => Promise<string | null>;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  fetchFn?: FetchLike;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
  backendMode?: AuthorizeTestPassRequestParams['backendMode'];
  verifySupabaseToken?: AuthorizeTestPassRequestParams['verifySupabaseToken'];
  fetchSupabaseEntitlements?: AuthorizeTestPassRequestParams['fetchSupabaseEntitlements'];
}

/**
 * POST /api/test-pass/status
 * Checks active Test Pass entitlement for a signed-in user (Firebase ID token)
 * or guest recovery (Order ID + Payment ID verified against Razorpay + Firestore).
 */
export function createTestPassStatusHandler(deps: TestPassStatusHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 30;

  return async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed. Use POST.' });
      return;
    }

    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const clientIp = getClientIp(req.headers);
    const ipLimit = checkRateLimit(`tp_status:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada requests aayi hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<TestPassAuthBody>(req.body, 4 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        code: parsedBody.code || 'INVALID_BODY',
        error: parsedBody.error || 'Invalid request payload.',
      });
      return;
    }

    if (isTestPassRecoveryRequest(parsedBody.data)) {
      const recoveryLimit = checkRateLimit(
        `tp_recovery:ip:${clientIp}`,
        Math.min(ipRateLimitPerMin, 12),
        60_000,
        nowMs
      );
      if (!recoveryLimit.allowed) {
        res.setHeader('Retry-After', String(recoveryLimit.retryAfterSeconds));
        res.status(429).json({
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Bahut zyada order recovery requests aayi hain. Kripya 1 minute baad dobara try karein.',
        });
        return;
      }
    }

    const projectConfig = deps.getConfig ? deps.getConfig() : getServerProjectConfig();
    const authResult = await authorizeTestPassRequest({
      headers: req.headers,
      body: parsedBody.data,
      projectConfig,
      getRazorpayConfig: deps.getRazorpayConfig,
      getAccessToken: () => (deps.getAccessToken ? deps.getAccessToken() : getServerAccessToken(fetchFn)),
      verifyIdToken: deps.verifyIdToken,
      backendMode: deps.backendMode,
      verifySupabaseToken: deps.verifySupabaseToken,
      fetchSupabaseEntitlements: deps.fetchSupabaseEntitlements,
      fetchFn,
      nowMs,
    });

    if (authResult.ok) {
      res.status(200).json({
        ok: true,
        hasActivePass: true,
        authMethod: authResult.authMethod,
        pass: {
          orderId: authResult.entitlement.orderId,
          paymentId: authResult.entitlement.paymentId,
          planId: authResult.entitlement.planId,
          planName: authResult.entitlement.planName,
          grantedAt: authResult.entitlement.grantedAt,
          expiresAt: authResult.entitlement.expiresAt,
          status: 'active',
        },
      });
      return;
    }

    const failure = authResult as {
      ok: false;
      status: number;
      code: string;
      error: string;
      expiredPass?: {
        orderId: string;
        paymentId: string;
        planId: 'teaching' | 'all-govt';
        planName: string;
        grantedAt: string;
        expiresAt: string;
      };
    };

    if (failure.code === 'TEST_PASS_EXPIRED') {
      res.status(200).json({
        ok: true,
        hasActivePass: false,
        expired: true,
        code: failure.code,
        pass: null,
        expiredPass: failure.expiredPass || null,
        error: failure.error,
      });
      return;
    }

    if (failure.code === 'TEST_PASS_REQUIRED') {
      res.status(200).json({
        ok: true,
        hasActivePass: false,
        expired: false,
        code: failure.code,
        pass: null,
      });
      return;
    }

    res.status(failure.status).json({
      ok: false,
      hasActivePass: false,
      code: failure.code,
      error: failure.error,
    });
  };
}

export default createTestPassStatusHandler();
