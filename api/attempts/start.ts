import crypto from 'node:crypto';
import {
  AppCheckEnforcementMode,
  AppCheckVerificationResult,
  DecodedFirebaseIdToken,
  FetchLike,
  RevocationCheckResult,
  ServerProjectConfig,
  checkDistributedRateLimit,
  checkRateLimit,
  extractBearerToken,
  firestoreRequest,
  fromFirestoreDoc,
  getClientIp,
  getServerAccessToken,
  getServerProjectConfig,
  parseJsonBodySafe,
  toFirestoreFields,
  verifyFirebaseAppCheckToken,
  verifyFirebaseIdToken,
  verifyFirebaseTokenNotRevoked,
} from '../_lib/firebaseServerAuth.js';
import { buildScoringQuotaId } from '../scoring/evaluate.js';
import {
  canAccessSupabasePaperAsUser,
  ensurePlayTesterEntitlement,
  countSupabaseResultsForPaper,
  fetchSupabasePaperMeta,
  isSupabaseBackendEnabled,
  isSupabaseServerConfigured,
  isSupabaseUuid,
  signSupabaseAttemptToken,
  verifySupabaseAccessToken,
  type SupabasePaperMeta,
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

interface StartAttemptRequestBody {
  paperId?: string;
  mode?: 'pyq' | 'cbt' | 'mock';
}

export interface StartAttemptHandlerDeps {
  getConfig?: () => ServerProjectConfig;
  getAccessToken?: () => Promise<string | null>;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  verifyNotRevoked?: (params: {
    projectId: string;
    uid: string;
    iat: number;
    accessToken: string;
  }) => Promise<RevocationCheckResult>;
  verifyAppCheck?: (params: {
    headers: Record<string, string | string[] | undefined>;
    projectId: string;
    projectNumber: string;
    enforcementMode?: AppCheckEnforcementMode;
  }) => Promise<AppCheckVerificationResult>;
  fetchFn?: FetchLike;
  enforcementMode?: AppCheckEnforcementMode;
  nowMs?: () => number;
  maxCompetitiveAttemptsPerPaper?: number;
  maxPublishedAttemptsPerPaper?: number;
  ipRateLimitPerMin?: number;
  uidRateLimitPerMin?: number;
  /** Supabase mode overrides (tests). Default: env flag + real helpers. */
  supabaseEnabled?: boolean;
  verifySupabaseToken?: (token: string) => Promise<{ id: string; email: string } | null>;
  fetchSupabasePaper?: (paperId: string) => Promise<SupabasePaperMeta | null>;
  canAccessSupabasePaper?: (params: {
    accessToken: string | null;
    paperId: string;
  }) => Promise<boolean | null>;
  countSupabaseResults?: (params: {
    userId: string;
    paperId: string;
  }) => Promise<number | null>;
  signSupabaseAttempt?: typeof signSupabaseAttemptToken;
  ensureTesterEntitlement?: typeof ensurePlayTesterEntitlement;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_MODES = new Set(['pyq', 'cbt', 'mock']);
const SUBMISSION_GRACE_SECONDS = 120; // 2-minute network/clock grace after exam timer

/**
 * Server-authorized exam attempt creation endpoint (/api/attempts/start).
 *
 * Required for locked competitive exams before /api/scoring/evaluate will accept
 * a submission:
 *  - Verifies Firebase ID token + revocation + staged App Check + distributed rate limit.
 *  - Verifies paper exists, is published, and is eligible (non-private-org).
 *  - Verifies the user has not exceeded the competitive submission limit in scoringQuotas.
 *  - Resumes an existing active unexpired server-authorized attempt if present, or
 *    atomically creates a new server-controlled attempt document with `serverAuthorized: true`,
 *    server `startedAt`, and server `deadlineAt`.
 */
export function createStartAttemptHandler(deps: StartAttemptHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const maxCompetitiveAttempts =
    deps.maxCompetitiveAttemptsPerPaper ??
    Math.max(1, Number(process.env.MAX_SERVER_EVALS_PER_COMPETITIVE_PAPER || 3));
  const maxPublishedAttempts =
    deps.maxPublishedAttemptsPerPaper ??
    Math.max(1, Number(process.env.MAX_SERVER_EVALS_PER_PAPER || 10));
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 30;
  const uidRateLimitPerMin = deps.uidRateLimitPerMin ?? 15;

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
    const ipLimit = checkRateLimit(`attempt_start:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Too many attempt start requests from this network. Please wait a minute.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<StartAttemptRequestBody>(req.body, 8 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        code: parsedBody.code || 'INVALID_BODY',
        error: parsedBody.error || 'Invalid request payload.',
      });
      return;
    }

    const paperId = typeof parsedBody.data.paperId === 'string' ? parsedBody.data.paperId.trim() : '';
    const mode = typeof parsedBody.data.mode === 'string' ? parsedBody.data.mode.trim().toLowerCase() : 'cbt';
    if (!SAFE_ID_REGEX.test(paperId) || !ALLOWED_MODES.has(mode)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PARAMETERS',
        error: 'Valid paperId and exam mode (pyq, cbt, or mock) are required.',
      });
      return;
    }

    const idToken = extractBearerToken(req.headers.authorization || req.headers.Authorization);
    if (!idToken) {
      res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', error: 'Missing Authorization Bearer token.' });
      return;
    }

    // Supabase mode: attempt yahin authorize hota hai (signed token), koi
    // Firestore/App Check/Firebase token nahi chahiye. Flag off = neeche
    // purana Firebase flow bilkul same.
    const supabaseMode = deps.supabaseEnabled ?? isSupabaseBackendEnabled();
    if (supabaseMode) {
      await handleSupabaseStartAttempt({
        req,
        res,
        deps,
        fetchFn: fetchFn as typeof fetch,
        paperId,
        mode,
        accessToken: idToken,
        nowMs,
        maxAttempts: maxPublishedAttempts,
        uidRateLimitPerMin,
      });
      return;
    }

    const config = deps.getConfig ? deps.getConfig() : getServerProjectConfig();

    const appCheckResult = deps.verifyAppCheck
      ? await deps.verifyAppCheck({
          headers: req.headers,
          projectId: config.projectId,
          projectNumber: config.projectNumber,
          enforcementMode: deps.enforcementMode,
        })
      : await verifyFirebaseAppCheckToken({
          headers: req.headers,
          projectId: config.projectId,
          projectNumber: config.projectNumber,
          enforcementMode: deps.enforcementMode,
          fetchFn,
        });

    if (!appCheckResult.allowed) {
      res.status(appCheckResult.status || 401).json({
        ok: false,
        code: appCheckResult.code || 'APP_CHECK_REQUIRED',
        error: appCheckResult.error || 'Valid Firebase App Check token is required.',
      });
      return;
    }

    let decoded: DecodedFirebaseIdToken;
    try {
      decoded = deps.verifyIdToken
        ? await deps.verifyIdToken(idToken, config.projectId)
        : await verifyFirebaseIdToken(idToken, config.projectId, { fetchFn });
    } catch (err) {
      res.status(401).json({
        ok: false,
        code: 'INVALID_TOKEN',
        error: err instanceof Error ? err.message : 'Invalid authentication token.',
      });
      return;
    }

    let accessToken: string | null;
    try {
      accessToken = deps.getAccessToken
        ? await deps.getAccessToken()
        : await getServerAccessToken(fetchFn);
    } catch {
      res.status(503).json({
        ok: false,
        code: 'SERVER_ATTEMPTS_UNAVAILABLE',
        error: 'Server credentials failed to initialize.',
      });
      return;
    }
    if (!accessToken) {
      res.status(503).json({
        ok: false,
        code: 'SERVER_ATTEMPTS_UNCONFIGURED',
        error: 'Server-authorized attempts are not configured in this environment.',
      });
      return;
    }

    // Distributed per-UID rate limit (Upstash REST if configured, otherwise Firestore atomic bucket)
    const distUidLimit = await checkDistributedRateLimit({
      key: `attempt_start:uid:${decoded.uid}`,
      maxRequests: uidRateLimitPerMin,
      windowMs: 60_000,
      nowMs,
      config,
      accessToken,
      fetchFn,
      failClosed: true,
    });
    if (!distUidLimit.allowed) {
      res.setHeader('Retry-After', String(distUidLimit.retryAfterSeconds));
      res.status(distUidLimit.error ? 503 : 429).json({
        ok: false,
        code: distUidLimit.error ? 'RATE_LIMIT_UNAVAILABLE' : 'RATE_LIMITED',
        error: distUidLimit.error
          ? 'Rate-limit service temporarily unavailable. Please retry shortly.'
          : 'Too many attempt start requests for this account. Please wait a minute.',
      });
      return;
    }

    // Verify token has not been revoked
    const revocationResult = deps.verifyNotRevoked
      ? await deps.verifyNotRevoked({
          projectId: config.projectId,
          uid: decoded.uid,
          iat: decoded.iat,
          accessToken,
        })
      : await verifyFirebaseTokenNotRevoked({
          projectId: config.projectId,
          uid: decoded.uid,
          iat: decoded.iat,
          accessToken,
          fetchFn,
        });
    if (!revocationResult.ok) {
      res.status(revocationResult.status || 401).json({
        ok: false,
        code: revocationResult.code || 'TOKEN_REVOKED',
        error: revocationResult.error || 'Authentication token is no longer valid.',
      });
      return;
    }

    // Verify paper exists, is published, and is eligible
    let paperDoc: Record<string, any> | null = null;
    try {
      let paperRes = await firestoreRequest(
        config,
        accessToken,
        `documents/papers/${encodeURIComponent(paperId)}`,
        { method: 'GET' },
        fetchFn
      );
      if (paperRes.status === 404) {
        paperRes = await firestoreRequest(
          config,
          accessToken,
          `documents/mockTests/${encodeURIComponent(paperId)}`,
          { method: 'GET' },
          fetchFn
        );
      }
      if (paperRes.status === 404) {
        res.status(404).json({ ok: false, code: 'PAPER_NOT_FOUND', error: 'Exam paper does not exist.' });
        return;
      }
      if (!paperRes.ok) {
        res.status(502).json({ ok: false, code: 'PAPER_LOOKUP_FAILED', error: 'Failed to load exam metadata.' });
        return;
      }
      paperDoc = fromFirestoreDoc(await paperRes.json());
    } catch {
      res.status(502).json({ ok: false, code: 'PAPER_LOOKUP_FAILED', error: 'Failed to load exam metadata.' });
      return;
    }

    if (paperDoc.status !== 'published') {
      res.status(403).json({
        ok: false,
        code: 'PAPER_NOT_PUBLISHED',
        error: 'Only published exams can start a server-authorized attempt.',
      });
      return;
    }
    if (typeof paperDoc.organizationId === 'string' && paperDoc.organizationId.trim() !== '') {
      res.status(403).json({
        ok: false,
        code: 'EXAM_NOT_ELIGIBLE',
        error: 'This private organization exam requires explicit roster authorization.',
      });
      return;
    }

    const isCompetitiveLocked = Boolean(
      paperDoc.competitiveLocked === true || paperDoc.scoringMode === 'server_only'
    );
    const maxAttemptsForPaper = isCompetitiveLocked
      ? maxCompetitiveAttempts
      : maxPublishedAttempts;

    // Fail-closed quota pre-check before authorizing a new competitive attempt
    const quotaId = buildScoringQuotaId(decoded.uid, paperId);
    try {
      const quotaRes = await firestoreRequest(
        config,
        accessToken,
        `documents/scoringQuotas/${encodeURIComponent(quotaId)}`,
        { method: 'GET' },
        fetchFn
      );
      if (quotaRes.ok) {
        const quotaDoc = fromFirestoreDoc(await quotaRes.json());
        const count = Number(quotaDoc.count);
        if (!Number.isInteger(count) || count < 0) {
          res.status(503).json({
            ok: false,
            code: 'QUOTA_CHECK_UNAVAILABLE',
            error: 'Could not verify submission quota.',
          });
          return;
        }
        if (count >= maxAttemptsForPaper) {
          res.status(429).json({
            ok: false,
            code: 'EVALUATION_ATTEMPT_LIMIT_REACHED',
            error: 'Maximum allowed exam attempts reached for this paper.',
          });
          return;
        }
      } else if (quotaRes.status !== 404) {
        res.status(503).json({
          ok: false,
          code: 'QUOTA_CHECK_UNAVAILABLE',
          error: 'Could not verify submission quota.',
        });
        return;
      }
    } catch {
      res.status(503).json({
        ok: false,
        code: 'QUOTA_CHECK_UNAVAILABLE',
        error: 'Could not verify submission quota.',
      });
      return;
    }

    // Create new server-authorized attempt record atomically
    const durationMinutes = Math.max(
      1,
      Math.min(720, Number(paperDoc.durationMinutes || 60))
    );
    const attemptId = `att_${crypto.randomBytes(12).toString('hex')}`;
    const startedAtIso = new Date(nowMs).toISOString();
    const deadlineAtIso = new Date(
      nowMs + (durationMinutes * 60 + SUBMISSION_GRACE_SECONDS) * 1000
    ).toISOString();

    const attemptRecord = {
      id: attemptId,
      userId: decoded.uid,
      paperId,
      mode,
      status: 'in_progress',
      serverAuthorized: true,
      createdBy: 'server',
      competitiveLocked: isCompetitiveLocked,
      startedAt: startedAtIso,
      deadlineAt: deadlineAtIso,
      updatedAt: startedAtIso,
    };

    try {
      const createRes = await firestoreRequest(
        config,
        accessToken,
        `documents/attempts?documentId=${encodeURIComponent(attemptId)}`,
        {
          method: 'POST',
          body: JSON.stringify({ fields: toFirestoreFields(attemptRecord) }),
        },
        fetchFn
      );
      if (!createRes.ok) {
        res.status(502).json({
          ok: false,
          code: 'ATTEMPT_CREATE_FAILED',
          error: 'Failed to create server-authorized exam attempt.',
        });
        return;
      }
    } catch {
      res.status(502).json({
        ok: false,
        code: 'ATTEMPT_CREATE_FAILED',
        error: 'Failed to create server-authorized exam attempt.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      attemptId,
      paperId,
      mode,
      status: 'in_progress',
      serverAuthorized: true,
      startedAt: startedAtIso,
      deadlineAt: deadlineAtIso,
      durationMinutes,
    });
  };
}


/**
 * Supabase-mode attempt start. Register gate product rule hai, isliye auth
 * hamesha chahiye (demo bhi) — guest demo RPC allow karta hai par practice
 * register-first hai. Access ka faisla can_access_paper RPC (user token)
 * karta hai: demo = sab registered, paid = active pass. Answer key is
 * response me kabhi nahi jata; questions get_paper_questions se milte hain.
 */
async function handleSupabaseStartAttempt(params: {
  req: VercelLikeRequest;
  res: VercelLikeResponse;
  deps: StartAttemptHandlerDeps;
  fetchFn: typeof fetch;
  paperId: string;
  mode: string;
  accessToken: string;
  nowMs: number;
  maxAttempts: number;
  uidRateLimitPerMin: number;
}): Promise<void> {
  const { res, deps, paperId, mode, accessToken, nowMs } = params;

  if (!isSupabaseUuid(paperId)) {
    res.status(400).json({
      ok: false,
      code: 'SUPABASE_PAPER_ID_REQUIRED',
      error: 'This paper is not available in the current catalog. Please refresh and try again.',
    });
    return;
  }
  if (!deps.verifySupabaseToken && !isSupabaseServerConfigured()) {
    res.status(503).json({
      ok: false,
      code: 'SERVER_ATTEMPTS_UNCONFIGURED',
      error: 'Server-authorized attempts are not configured in this environment.',
    });
    return;
  }

  const user = deps.verifySupabaseToken
    ? await deps.verifySupabaseToken(accessToken)
    : await verifySupabaseAccessToken(accessToken, params.fetchFn);
  if (!user?.id) {
    res.status(401).json({
      ok: false,
      code: 'INVALID_TOKEN',
      error: 'Please sign in again to start this exam.',
    });
    return;
  }

  const uidLimit = checkRateLimit(
    `attempt_start:supabase_uid:${user.id}`,
    params.uidRateLimitPerMin,
    60_000,
    nowMs,
  );
  if (!uidLimit.allowed) {
    res.setHeader('Retry-After', String(uidLimit.retryAfterSeconds));
    res.status(429).json({
      ok: false,
      code: 'RATE_LIMITED',
      error: 'Too many attempt start requests for this account. Please wait a minute.',
    });
    return;
  }

  let paper: SupabasePaperMeta | null;
  try {
    paper = deps.fetchSupabasePaper
      ? await deps.fetchSupabasePaper(paperId)
      : await fetchSupabasePaperMeta(paperId, params.fetchFn);
  } catch {
    res.status(502).json({
      ok: false,
      code: 'PAPER_LOOKUP_FAILED',
      error: 'Failed to load exam metadata.',
    });
    return;
  }
  if (!paper) {
    res.status(404).json({ ok: false, code: 'PAPER_NOT_FOUND', error: 'Exam paper does not exist.' });
    return;
  }
  if (!paper.isPublished || !paper.examIsActive) {
    res.status(403).json({
      ok: false,
      code: 'PAPER_NOT_PUBLISHED',
      error: 'Only published exams can start a server-authorized attempt.',
    });
    return;
  }

  // Play tester ka DB entitlement yahin bhi ensure karo (seedha attempt
  // start ho to status API pehle call nahi hua hoga); non-tester par no-op.
  const ensureTester = deps.ensureTesterEntitlement || ensurePlayTesterEntitlement;
  await ensureTester({
    userId: user.id,
    email: user.email,
    fetchFn: params.fetchFn,
    nowMs,
  }).catch(() => ({ ok: false }));

  const canAccess = deps.canAccessSupabasePaper
    ? await deps.canAccessSupabasePaper({ accessToken, paperId })
    : await canAccessSupabasePaperAsUser({ accessToken, paperId, fetchFn: params.fetchFn });
  if (canAccess === null) {
    res.status(503).json({
      ok: false,
      code: 'ACCESS_CHECK_UNAVAILABLE',
      error: 'Could not verify exam access. Please retry shortly.',
    });
    return;
  }
  if (!canAccess) {
    res.status(403).json({
      ok: false,
      code: 'TEST_PASS_REQUIRED',
      locked: true,
      isDemo: paper.isDemo,
      error: 'An active Test Pass is required to start this exam.',
    });
    return;
  }

  const priorResults = deps.countSupabaseResults
    ? await deps.countSupabaseResults({ userId: user.id, paperId })
    : await countSupabaseResultsForPaper({ userId: user.id, paperId, fetchFn: params.fetchFn });
  if (priorResults === null) {
    res.status(503).json({
      ok: false,
      code: 'QUOTA_CHECK_UNAVAILABLE',
      error: 'Could not verify submission quota.',
    });
    return;
  }
  if (priorResults >= params.maxAttempts) {
    res.status(429).json({
      ok: false,
      code: 'EVALUATION_ATTEMPT_LIMIT_REACHED',
      error: 'Maximum allowed exam attempts reached for this paper.',
    });
    return;
  }

  const durationMinutes = paper.durationMinutes;
  const startedAtIso = new Date(nowMs).toISOString();
  const deadlineMs = nowMs + (durationMinutes * 60 + SUBMISSION_GRACE_SECONDS) * 1000;
  const deadlineAtIso = new Date(deadlineMs).toISOString();
  const sign = deps.signSupabaseAttempt || signSupabaseAttemptToken;
  const attemptId = sign({
    uid: user.id,
    paperId,
    mode,
    startedAtMs: nowMs,
    deadlineAtMs: deadlineMs,
    nonce: crypto.randomBytes(12).toString('hex'),
  });
  if (!attemptId) {
    res.status(503).json({
      ok: false,
      code: 'SERVER_ATTEMPTS_UNCONFIGURED',
      error: 'Server-authorized attempts are not configured in this environment.',
    });
    return;
  }

  res.status(200).json({
    ok: true,
    backend: 'supabase',
    attemptId,
    paperId,
    mode,
    status: 'in_progress',
    serverAuthorized: true,
    isDemo: paper.isDemo,
    startedAt: startedAtIso,
    deadlineAt: deadlineAtIso,
    durationMinutes,
  });
}

export default createStartAttemptHandler();
