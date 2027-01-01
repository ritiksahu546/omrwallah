import {
  checkRateLimit,
  extractBearerToken,
  getClientIp,
  parseJsonBodySafe,
} from './firebaseServerAuth.js';
import {
  canAccessSupabasePaperAsUser,
  ensurePlayTesterEntitlement,
  fetchSupabasePaperAnswerKey,
  fetchSupabasePaperMeta,
  isSupabaseServerConfigured,
  isSupabaseUuid,
  verifySupabaseAccessToken,
  type SupabasePaperAnswerKeyEntry,
  type SupabasePaperMeta,
} from './supabaseServer.js';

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

interface TestPassPaperKeyBody {
  paperId?: unknown;
}

export interface TestPassPaperKeyHandlerDeps {
  fetchFn?: typeof fetch;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
  /** Test overrides; default env + real helpers. */
  supabaseConfigured?: boolean;
  verifySupabaseToken?: (token: string) => Promise<{ id: string; email: string } | null>;
  fetchPaperMeta?: (paperId: string) => Promise<SupabasePaperMeta | null>;
  canAccessPaper?: (params: {
    accessToken: string | null;
    paperId: string;
  }) => Promise<boolean | null>;
  fetchAnswerKey?: (paperId: string) => Promise<SupabasePaperAnswerKeyEntry[] | null>;
  ensureTesterEntitlement?: typeof ensurePlayTesterEntitlement;
}

/**
 * POST /api/test-pass/paper-key
 * OMRWallah-branded PDF ke liye answer key — sirf registered demo/pass user ko.
 * - Supabase access token zaroori hai (register gate server par bhi).
 * - can_access_paper RPC faisla karta hai: demo paper registered user ko,
 *   paid paper sirf active Test Pass par. Bina pass ke key kabhi nahi.
 * - Key service-role se aati hai; service key client ko kabhi nahi jati.
 * - Har failure fail-closed hai (key nahi to PDF questions-only / error).
 */
export function createTestPassPaperKeyHandler(deps: TestPassPaperKeyHandlerDeps = {}) {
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
    const ipLimit = checkRateLimit(`tp_paper_key:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada requests aayi hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const configured = deps.supabaseConfigured ?? isSupabaseServerConfigured();
    if (!configured) {
      res.status(503).json({
        ok: false,
        code: 'KEY_UNAVAILABLE',
        error: 'Answer key service abhi uplabdh nahi hai.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<TestPassPaperKeyBody>(req.body, 4 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        code: parsedBody.code || 'INVALID_BODY',
        error: parsedBody.error || 'Invalid request payload.',
      });
      return;
    }

    const paperId = typeof parsedBody.data.paperId === 'string' ? parsedBody.data.paperId.trim() : '';
    if (!isSupabaseUuid(paperId)) {
      res.status(400).json({ ok: false, code: 'INVALID_PARAMS', error: 'Invalid paperId.' });
      return;
    }

    // Register gate: bina valid Supabase login ke key nahi, demo par bhi nahi.
    const accessToken = extractBearerToken(req.headers.authorization ?? req.headers.Authorization);
    if (!accessToken) {
      res.status(401).json({
        ok: false,
        code: 'REGISTER_REQUIRED',
        error: 'Pehle free register karo, fir PDF download karo.',
      });
      return;
    }
    const user = deps.verifySupabaseToken
      ? await deps.verifySupabaseToken(accessToken)
      : await verifySupabaseAccessToken(accessToken, fetchFn);
    if (!user) {
      res.status(401).json({
        ok: false,
        code: 'INVALID_AUTH_TOKEN',
        error: 'Login session expire ho gaya hai. Kripya dobara sign in karein.',
      });
      return;
    }

    let meta: SupabasePaperMeta | null;
    try {
      meta = deps.fetchPaperMeta
        ? await deps.fetchPaperMeta(paperId)
        : await fetchSupabasePaperMeta(paperId, fetchFn);
    } catch {
      meta = null;
    }
    if (!meta || !meta.isPublished) {
      res.status(404).json({ ok: false, code: 'PAPER_NOT_FOUND', error: 'Paper not found.' });
      return;
    }

    // Play tester DB entitlement ensure (branded PDF seedha download ho to
    // bhi); non-tester par no-op, can_access RPC hi asal faisla karega.
    const ensureTester = deps.ensureTesterEntitlement || ensurePlayTesterEntitlement;
    await ensureTester({ userId: user.id, email: user.email, fetchFn, nowMs }).catch(() => ({
      ok: false,
    }));

    const canAccess = deps.canAccessPaper
      ? await deps.canAccessPaper({ accessToken, paperId })
      : await canAccessSupabasePaperAsUser({ accessToken, paperId, fetchFn });
    if (canAccess === null) {
      res.status(503).json({
        ok: false,
        code: 'KEY_UNAVAILABLE',
        error: 'Access verify nahi ho paaya. Kripya dobara try karein.',
      });
      return;
    }
    if (!canAccess) {
      res.status(403).json({
        ok: false,
        code: 'PASS_REQUIRED',
        locked: true,
        error: 'Yeh paper Test Pass se khulta hai. Pass ke bina answer key nahi milegi.',
      });
      return;
    }

    const answerKey = deps.fetchAnswerKey
      ? await deps.fetchAnswerKey(paperId)
      : await fetchSupabasePaperAnswerKey({ paperId, fetchFn });
    if (!answerKey) {
      res.status(503).json({
        ok: false,
        code: 'KEY_UNAVAILABLE',
        error: 'Answer key abhi uplabdh nahi ho paayi.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      paperId,
      isFreeDemo: meta.isDemo,
      answerKey,
    });
  };
}

export default createTestPassPaperKeyHandler();
