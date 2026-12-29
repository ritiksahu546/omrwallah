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
  firestoreBeginTransaction,
  firestoreCommitTransaction,
  firestoreDocumentName,
  firestoreGetInTransaction,
  firestoreRequest,
  firestoreRollbackTransaction,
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
import {
  countSupabaseResultsForPaper,
  findSupabaseResultForAttempt,
  isSupabaseBackendEnabled,
  isSupabaseServerConfigured,
  isSupabaseUuid,
  supabaseRpcAsUser,
  verifySupabaseAccessToken,
  verifySupabaseAttemptToken,
  type SupabaseAttemptClaims,
  type SupabaseRpcResult,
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

interface ScoreRequestBody {
  paperId?: string;
  attemptId?: string;
  answers?: Record<string, string>;
  timeTakenSeconds?: number;
}

interface NormalizedAnswerKeyEntry {
  acceptedAnswers: string[];
  answerType?: 'single' | 'multi' | 'bonus';
  isBonus?: boolean;
  questionType?: 'single_correct' | 'multiple_correct' | 'true_false';
  isDropped?: boolean;
  bonusMarks?: number;
  marks?: number;
  negativeMarks?: number;
}

export interface ScoringHandlerDeps {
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
  maxBodyBytes?: number;
  maxCompetitiveAttemptsPerPaper?: number;
  maxPublishedAttemptsPerPaper?: number;
  ipRateLimitPerMin?: number;
  uidRateLimitPerMin?: number;
  maxTxRetries?: number;
  /** Supabase mode overrides (tests). Default: env flag + real helpers. */
  supabaseEnabled?: boolean;
  verifySupabaseToken?: (token: string) => Promise<{ id: string; email: string } | null>;
  verifySupabaseAttempt?: (token: string) => SupabaseAttemptClaims | null;
  scoreSupabasePaper?: (params: {
    accessToken: string;
    paperId: string;
    answers: Record<string, string>;
    mode: 'omr' | 'cbt';
    timeTakenSeconds: number;
  }) => Promise<SupabaseRpcResult>;
  countSupabaseResults?: (params: {
    userId: string;
    paperId: string;
  }) => Promise<number | null>;
  findSupabasePriorResult?: (params: {
    userId: string;
    paperId: string;
    answers: Record<string, string>;
    sinceMs: number;
  }) => Promise<Record<string, any> | null>;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_OPTION_SET = new Set(['A', 'B', 'C', 'D', 'E']);
const MAX_QUESTIONS = 300;
const MAX_TIME_SECONDS = 12 * 3600;

/**
 * Derives a deterministic, cryptographically owner-bound server evaluation ID.
 * Because uid + paperId + attemptId are hashed together server-side, a different user
 * can NEVER collide with or overwrite another student's evaluation record, while
 * retries by the same owner for the same attemptId resolve idempotently.
 */
export function buildServerEvaluationId(uid: string, paperId: string, attemptId: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`omrwallah:v27.1:serverEvaluation:${uid}:${paperId}:${attemptId}`)
    .digest('hex')
    .slice(0, 32);
  return `se_${digest}`;
}

/**
 * Derives the server-only atomic submission quota counter document ID for (uid, paperId).
 * Stored in `scoringQuotas/{id}` (locked to server-only in firestore.rules) and updated
 * atomically inside a Firestore read-write transaction alongside `serverEvaluations` creation.
 */
export function buildScoringQuotaId(uid: string, paperId: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`omrwallah:v28.1:scoringQuota:${uid}:${paperId}`)
    .digest('hex')
    .slice(0, 32);
  return `sq_${digest}`;
}

function normalizeAnswerToken(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || cleaned.length > 15) return null;
  const parts = Array.from(
    new Set(
      cleaned
        .split(/[|,&/\s]+/)
        .map((p) => p.trim())
        .filter(Boolean)
    )
  ).sort();
  if (parts.length === 0 || parts.length > 5) return null;
  if (parts.some((p) => !VALID_OPTION_SET.has(p))) return null;
  return parts.join('|');
}

function normalizeAnswerKeyMap(rawKey: Record<string, any>): Record<string, NormalizedAnswerKeyEntry> {
  const out: Record<string, NormalizedAnswerKeyEntry> = {};
  if (!rawKey || typeof rawKey !== 'object') return out;

  for (const [k, raw] of Object.entries(rawKey)) {
    const qNo = String(k).replace(/^Q\.?/i, '').trim();
    if (!/^\d+$/.test(qNo)) continue;
    if (typeof raw === 'string') {
      const up = raw.trim().toUpperCase();
      if (['DROP', 'DROPPED', 'DELETED', 'CANCELLED'].includes(up)) {
        out[qNo] = { acceptedAnswers: [], isDropped: true };
      } else if (['ALL', 'ALL_CORRECT', 'BONUS', '*'].includes(up)) {
        out[qNo] = { acceptedAnswers: ['A', 'B', 'C', 'D', 'E'], answerType: 'bonus', isBonus: true, isDropped: false };
      } else {
        const parts = Array.from(
          new Set(
            up
              .split(/[|,&/\s]+/)
              .map((p) => p.trim())
              .filter((p) => VALID_OPTION_SET.has(p))
          )
        );
        out[qNo] = {
          acceptedAnswers: parts,
          answerType: parts.length > 1 ? 'multi' : 'single',
          isBonus: false,
          isDropped: false,
        };
      }
      continue;
    }
    if (raw && typeof raw === 'object') {
      const isBonus = Boolean(
        raw.isBonus === true ||
          String(raw.answerType || '').trim().toLowerCase() === 'bonus' ||
          (typeof raw.correctAnswer === 'string' &&
            ['ALL', 'ALL_CORRECT', 'BONUS', '*'].includes(raw.correctAnswer.trim().toUpperCase()))
      );
      const accepted = Array.isArray(raw.acceptedAnswers)
        ? raw.acceptedAnswers
            .map((x: unknown) => String(x).trim().toUpperCase())
            .filter((x: string) => VALID_OPTION_SET.has(x))
        : Array.isArray(raw.correctAnswers)
        ? raw.correctAnswers
            .map((x: unknown) => String(x).trim().toUpperCase())
            .filter((x: string) => VALID_OPTION_SET.has(x))
        : typeof raw.correctAnswer === 'string'
        ? raw.correctAnswer
            .trim()
            .toUpperCase()
            .split(/[|,&/\s]+/)
            .filter((x: string) => VALID_OPTION_SET.has(x))
        : [];
      const uniqueAccepted: string[] = Array.from(
        new Set<string>(accepted.map((x: unknown) => String(x)))
      );
      const answerType: 'single' | 'multi' | 'bonus' | undefined = isBonus
        ? 'bonus'
        : raw.answerType === 'multi' || raw.answerType === 'single'
        ? raw.answerType
        : undefined;
      out[qNo] = {
        acceptedAnswers: uniqueAccepted,
        answerType,
        isBonus,
        questionType:
          raw.questionType === 'multiple_correct' ||
          raw.questionType === 'true_false' ||
          raw.questionType === 'single_correct'
            ? raw.questionType
            : undefined,
        isDropped: Boolean(raw.isDropped || raw.dropped || raw.deleted),
        bonusMarks: typeof raw.bonusMarks === 'number' ? raw.bonusMarks : undefined,
        marks: typeof raw.marks === 'number' ? raw.marks : undefined,
        negativeMarks: typeof raw.negativeMarks === 'number' ? raw.negativeMarks : undefined,
      };
    }
  }
  return out;
}

function extractAnswerKeyFromPublishedPaper(paperDoc: Record<string, any>): {
  entries: Record<string, NormalizedAnswerKeyEntry>;
  marksPerCorrect: number;
  negativeMarks: number;
  droppedPolicy: 'bonus_all' | 'bonus_attempted' | 'exclude_from_max';
  totalQuestions: number;
} {
  const marksPerCorrect =
    typeof paperDoc.marksPerCorrect === 'number' && Number.isFinite(paperDoc.marksPerCorrect)
      ? paperDoc.marksPerCorrect
      : 1;
  const negativeMarks =
    typeof paperDoc.negativeMarks === 'number' && Number.isFinite(paperDoc.negativeMarks)
      ? -Math.abs(paperDoc.negativeMarks)
      : 0;
  const droppedPolicy =
    paperDoc.droppedPolicy === 'bonus_attempted' || paperDoc.droppedPolicy === 'exclude_from_max'
      ? paperDoc.droppedPolicy
      : 'bonus_all';

  let entries: Record<string, NormalizedAnswerKeyEntry> = {};
  if (paperDoc.answerKey && typeof paperDoc.answerKey === 'object') {
    entries = normalizeAnswerKeyMap(paperDoc.answerKey);
  }
  if (Object.keys(entries).length === 0 && Array.isArray(paperDoc.questions)) {
    for (let idx = 0; idx < paperDoc.questions.length; idx++) {
      const q = paperDoc.questions[idx];
      if (!q || typeof q !== 'object') continue;
      const qNo = String(Number(q.questionNo || idx + 1));
      const isBonus = Boolean(
        q.isBonus === true || String(q.answerType || '').trim().toLowerCase() === 'bonus'
      );
      const accepted = Array.isArray(q.acceptedAnswers)
        ? q.acceptedAnswers
            .map((x: unknown) => String(x).trim().toUpperCase())
            .filter((x: string) => VALID_OPTION_SET.has(x))
        : Array.isArray(q.correctAnswers)
        ? q.correctAnswers
            .map((x: unknown) => String(x).trim().toUpperCase())
            .filter((x: string) => VALID_OPTION_SET.has(x))
        : typeof q.correctOption === 'string'
        ? q.correctOption
            .trim()
            .toUpperCase()
            .split(/[|,&/\s]+/)
            .filter((x: string) => VALID_OPTION_SET.has(x))
        : [];
      entries[qNo] = {
        acceptedAnswers: Array.from(new Set(accepted)),
        answerType: isBonus
          ? 'bonus'
          : q.answerType === 'multi' || q.answerType === 'single'
          ? q.answerType
          : undefined,
        isBonus,
        questionType:
          q.questionType === 'multiple_correct' ||
          q.questionType === 'true_false' ||
          q.questionType === 'single_correct'
            ? q.questionType
            : 'single_correct',
        isDropped: Boolean(q.isDropped),
        bonusMarks: typeof q.bonusMarks === 'number' ? q.bonusMarks : undefined,
        marks: typeof q.marks === 'number' ? q.marks : undefined,
        negativeMarks: typeof q.negativeMarks === 'number' ? q.negativeMarks : undefined,
      };
    }
  }

  const totalQuestions = Math.max(
    1,
    Math.min(
      MAX_QUESTIONS,
      Number(paperDoc.totalQuestions || Object.keys(entries).length || 1)
    )
  );

  return { entries, marksPerCorrect, negativeMarks, droppedPolicy, totalQuestions };
}

function buildPublicEvaluationResponse(
  evalRecord: Record<string, any>,
  idempotent: boolean
) {
  // Strictly aggregate score metrics only — NEVER expose acceptedAnswers or per-question breakdown
  return {
    ok: true,
    idempotent,
    verifiedByServer: true,
    evaluationId: String(evalRecord.evaluationId || ''),
    attemptId: String(evalRecord.attemptId || ''),
    paperId: String(evalRecord.paperId || ''),
    score: Number(evalRecord.score || 0),
    maxScore: Number(evalRecord.maxScore || 0),
    percentage: Number(evalRecord.percentage || 0),
    accuracy: Number(evalRecord.accuracy || 0),
    correct: Number(evalRecord.correct || 0),
    wrong: Number(evalRecord.wrong || 0),
    unattempted: Number(evalRecord.unattempted || 0),
    dropped: Number(evalRecord.dropped || 0),
    attempted: Number(evalRecord.attempted || 0),
    totalQuestions: Number(evalRecord.totalQuestions || 0),
    evaluatedAt: String(evalRecord.evaluatedAt || ''),
  };
}

interface AttemptValidationError {
  status: number;
  code: string;
  error: string;
}

function validateAttemptDocument(params: {
  attemptDoc: Record<string, any> | null;
  uid: string;
  paperId: string;
  isCompetitiveLocked: boolean;
  nowMs: number;
}): AttemptValidationError | null {
  const { attemptDoc, uid, paperId, isCompetitiveLocked, nowMs } = params;

  if (!attemptDoc) {
    if (isCompetitiveLocked) {
      return {
        status: 403,
        code: 'ATTEMPT_NOT_AUTHORIZED',
        error: 'A valid server-authorized exam attempt is required to submit this competitive exam.',
      };
    }
    return null;
  }

  if (attemptDoc.userId !== uid) {
    return {
      status: 403,
      code: 'FORBIDDEN_ATTEMPT_OWNER',
      error: 'This attempt belongs to another user.',
    };
  }

  if (attemptDoc.paperId !== paperId) {
    return {
      status: 400,
      code: 'ATTEMPT_PAPER_MISMATCH',
      error: 'Attempt does not match the specified paper.',
    };
  }

  if (isCompetitiveLocked) {
    if (attemptDoc.serverAuthorized !== true) {
      return {
        status: 403,
        code: 'ATTEMPT_NOT_AUTHORIZED',
        error: 'Client-fabricated attempts are not permitted for locked competitive exams.',
      };
    }

    const status = String(attemptDoc.status || '').trim().toLowerCase();
    if (status === 'completed') {
      return {
        status: 409,
        code: 'ATTEMPT_ALREADY_COMPLETED',
        error: 'This competitive exam attempt has already been completed.',
      };
    }
    if (status !== 'in_progress') {
      return {
        status: 403,
        code: 'ATTEMPT_INVALID_STATE',
        error: 'This exam attempt is no longer active and cannot be scored.',
      };
    }

    if (typeof attemptDoc.deadlineAt === 'string' && attemptDoc.deadlineAt.trim()) {
      const deadlineMs = Date.parse(attemptDoc.deadlineAt);
      if (!Number.isFinite(deadlineMs)) {
        return {
          status: 403,
          code: 'ATTEMPT_INVALID_STATE',
          error: 'Exam attempt has an invalid deadline timestamp.',
        };
      }
      if (nowMs > deadlineMs) {
        return {
          status: 403,
          code: 'ATTEMPT_EXPIRED',
          error: 'The submission window for this competitive exam attempt has expired.',
        };
      }
    }
  }

  return null;
}

/**
 * Trusted server-side scoring endpoint for eligible published & competitive exams.
 *
 * Security invariants enforced (V28.1):
 *  1. Strict JSON parsing & payload size limits (400 malformed / 413 oversized).
 *  2. L1 in-memory burst filter + distributed rate limiting (Upstash REST or Firestore atomic bucket).
 *  3. Cryptographic Firebase ID token verification (RS256) + Identity Toolkit revocation check.
 *  4. Staged Firebase App Check verification (APPCHECK_ENFORCEMENT_MODE=off|monitor|enforce).
 *  5. Strict server-authorized attempt validation for locked competitive exams (existence,
 *     serverAuthorized === true, owner UID, paperId, status === 'in_progress', unexpired deadline).
 *  6. Paper identity, status === 'published', and non-private-org eligibility checks.
 *  7. Atomic Firestore read-write transaction uniting:
 *       - idempotency check (`serverEvaluations/{serverEvalId}`),
 *       - fail-closed quota verification & increment (`scoringQuotas/{quotaId}`),
 *       - create-only `serverEvaluations` persistence (`exists: false`), and
 *       - atomic `attempts/{attemptId}` transition to `status: 'completed'`.
 *     Prevents concurrent submissions from EVER exceeding the attempt cap or failing open.
 *  8. Zero answer-key leakage in API responses.
 */
export function createScoringHandler(deps: ScoringHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const maxBodyBytes = deps.maxBodyBytes ?? 64 * 1024;
  const maxCompetitiveAttempts =
    deps.maxCompetitiveAttemptsPerPaper ??
    Math.max(1, Number(process.env.MAX_SERVER_EVALS_PER_COMPETITIVE_PAPER || 3));
  const maxPublishedAttempts =
    deps.maxPublishedAttemptsPerPaper ??
    Math.max(1, Number(process.env.MAX_SERVER_EVALS_PER_PAPER || 10));
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 30;
  const uidRateLimitPerMin = deps.uidRateLimitPerMin ?? 15;
  const maxTxRetries = deps.maxTxRetries ?? 4;

  return async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed. Use POST.' });
      return;
    }

    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();

    // 1. L1 per-IP burst rate limit before auth/DB work
    const clientIp = getClientIp(req.headers);
    const ipLimit = checkRateLimit(`scoring:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Too many scoring requests from this network. Please wait and try again.',
      });
      return;
    }

    // 2. Safe body parsing with byte size cap
    const parsedBody = parseJsonBodySafe<ScoreRequestBody>(req.body, maxBodyBytes);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        code: parsedBody.code || 'INVALID_BODY',
        error: parsedBody.error || 'Invalid request payload.',
      });
      return;
    }
    const body = parsedBody.data;

    // 3. Authenticate caller via Firebase ID Token
    const idToken = extractBearerToken(req.headers.authorization || req.headers.Authorization);
    if (!idToken) {
      res.status(401).json({
        ok: false,
        code: 'AUTH_REQUIRED',
        error: 'Missing Authorization Bearer token.',
      });
      return;
    }

    // Supabase mode: signed attempt token + score_paper RPC (user token se,
    // taaki can_access/results RPC ke andar sahi bane). Koi Firestore/App
    // Check/Firebase token nahi. Flag off = neeche purana flow same.
    const supabaseMode = deps.supabaseEnabled ?? isSupabaseBackendEnabled();
    if (supabaseMode) {
      await handleSupabaseScoring({
        res,
        deps,
        fetchFn: fetchFn as typeof fetch,
        body,
        accessToken: idToken,
        nowMs,
        maxAttempts: maxPublishedAttempts,
        uidRateLimitPerMin,
      });
      return;
    }

    const config = deps.getConfig ? deps.getConfig() : getServerProjectConfig();

    // 4. Staged Firebase App Check verification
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

    // 5. Strict input validation
    const paperId = typeof body.paperId === 'string' ? body.paperId.trim() : '';
    const attemptId = typeof body.attemptId === 'string' ? body.attemptId.trim() : '';
    if (!SAFE_ID_REGEX.test(paperId) || !SAFE_ID_REGEX.test(attemptId)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_IDENTIFIERS',
        error: 'Invalid or missing paperId / attemptId.',
      });
      return;
    }

    if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_ANSWERS',
        error: 'Missing or invalid answers map.',
      });
      return;
    }

    const answerEntries = Object.entries(body.answers);
    if (answerEntries.length > MAX_QUESTIONS) {
      res.status(400).json({
        ok: false,
        code: 'TOO_MANY_ANSWERS',
        error: `Answers map exceeds maximum of ${MAX_QUESTIONS} questions.`,
      });
      return;
    }

    const normalizedAnswers: Record<string, string> = {};
    for (const [rawKey, rawVal] of answerEntries) {
      const key = String(rawKey).trim();
      if (!/^\d+$/.test(key)) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_ANSWER_KEY',
          error: 'Answer question keys must be positive integers.',
        });
        return;
      }
      const qNum = Number(key);
      if (qNum < 1 || qNum > MAX_QUESTIONS) {
        res.status(400).json({
          ok: false,
          code: 'QUESTION_OUT_OF_RANGE',
          error: `Question number ${qNum} is out of allowed range (1..${MAX_QUESTIONS}).`,
        });
        return;
      }
      if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
      if (typeof rawVal !== 'string') {
        res.status(400).json({
          ok: false,
          code: 'INVALID_ANSWER_VALUE',
          error: `Answer value for question ${qNum} must be a string.`,
        });
        return;
      }
      const norm = normalizeAnswerToken(rawVal);
      if (!norm) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_ANSWER_OPTION',
          error: `Invalid option token for question ${qNum}. Allowed options: A-E.`,
        });
        return;
      }
      normalizedAnswers[String(qNum)] = norm;
    }

    const timeTakenSeconds =
      body.timeTakenSeconds === undefined
        ? 0
        : Number(body.timeTakenSeconds);
    if (
      !Number.isFinite(timeTakenSeconds) ||
      timeTakenSeconds < 0 ||
      timeTakenSeconds > MAX_TIME_SECONDS
    ) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_DURATION',
        error: 'timeTakenSeconds must be a valid duration.',
      });
      return;
    }

    // 6. Mint server access token (fail closed if server credentials not configured)
    let accessToken: string | null;
    try {
      accessToken = deps.getAccessToken
        ? await deps.getAccessToken()
        : await getServerAccessToken(fetchFn);
    } catch {
      res.status(503).json({
        ok: false,
        code: 'SERVER_SCORING_UNAVAILABLE',
        error: 'Server scoring credentials failed to initialize.',
      });
      return;
    }

    if (!accessToken) {
      res.status(503).json({
        ok: false,
        code: 'SERVER_SCORING_UNCONFIGURED',
        error: 'Server-side scoring is not configured in this environment.',
      });
      return;
    }

    // 7. Distributed per-UID rate limit across all serverless instances (fail-closed)
    const distUidLimit = await checkDistributedRateLimit({
      key: `scoring:uid:${decoded.uid}`,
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
          ? 'Rate-limit verification temporarily unavailable. Please retry shortly.'
          : 'Too many scoring submissions for this account. Please wait a minute.',
      });
      return;
    }

    // 8. Verify token has not been revoked or user disabled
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

    // 9. Check legacy serverEvaluations/{attemptId} collision (fail CLOSED on errors)
    try {
      const legacyEvalRes = await firestoreRequest(
        config,
        accessToken,
        `documents/serverEvaluations/${encodeURIComponent(attemptId)}`,
        { method: 'GET' },
        fetchFn
      );
      if (legacyEvalRes.ok) {
        const legacyDoc = fromFirestoreDoc(await legacyEvalRes.json());
        if (legacyDoc.userId && legacyDoc.userId !== decoded.uid) {
          res.status(403).json({
            ok: false,
            code: 'FORBIDDEN_ATTEMPT_OWNER',
            error: 'This attempt ID is already associated with another user.',
          });
          return;
        }
        if (legacyDoc.userId === decoded.uid && legacyDoc.paperId === paperId) {
          res.status(200).json(
            buildPublicEvaluationResponse(
              { ...legacyDoc, evaluationId: legacyDoc.evaluationId || attemptId },
              true
            )
          );
          return;
        }
      } else if (legacyEvalRes.status !== 404) {
        res.status(502).json({
          ok: false,
          code: 'EVALUATION_LOOKUP_FAILED',
          error: 'Could not verify existing evaluation state.',
        });
        return;
      }
    } catch {
      res.status(502).json({
        ok: false,
        code: 'EVALUATION_LOOKUP_FAILED',
        error: 'Could not verify existing evaluation state.',
      });
      return;
    }

    // 10. Fast idempotency check for deterministic owner-bound serverEvalId before scoring work
    const serverEvalId = buildServerEvaluationId(decoded.uid, paperId, attemptId);
    try {
      const existingEvalRes = await firestoreRequest(
        config,
        accessToken,
        `documents/serverEvaluations/${encodeURIComponent(serverEvalId)}`,
        { method: 'GET' },
        fetchFn
      );
      if (existingEvalRes.ok) {
        const existingDoc = fromFirestoreDoc(await existingEvalRes.json());
        if (existingDoc.userId !== decoded.uid || existingDoc.paperId !== paperId) {
          res.status(403).json({
            ok: false,
            code: 'FORBIDDEN_EVALUATION_ACCESS',
            error: 'Unauthorized access to existing evaluation.',
          });
          return;
        }
        res.status(200).json(
          buildPublicEvaluationResponse(
            { ...existingDoc, evaluationId: existingDoc.evaluationId || serverEvalId },
            true
          )
        );
        return;
      } else if (existingEvalRes.status !== 404) {
        res.status(502).json({
          ok: false,
          code: 'EVALUATION_LOOKUP_FAILED',
          error: 'Could not verify existing evaluation state.',
        });
        return;
      }
    } catch {
      res.status(502).json({
        ok: false,
        code: 'EVALUATION_LOOKUP_FAILED',
        error: 'Could not verify existing evaluation state.',
      });
      return;
    }

    // 11. Verify paper identity, publication status, and exam eligibility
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
        res.status(404).json({
          ok: false,
          code: 'PAPER_NOT_FOUND',
          error: 'Exam paper does not exist.',
        });
        return;
      }
      if (!paperRes.ok) {
        res.status(502).json({
          ok: false,
          code: 'PAPER_LOOKUP_FAILED',
          error: 'Failed to load exam paper metadata.',
        });
        return;
      }
      paperDoc = fromFirestoreDoc(await paperRes.json());
    } catch {
      res.status(502).json({
        ok: false,
        code: 'PAPER_LOOKUP_FAILED',
        error: 'Failed to load exam paper metadata.',
      });
      return;
    }

    if (paperDoc.status !== 'published') {
      res.status(403).json({
        ok: false,
        code: 'PAPER_NOT_PUBLISHED',
        error: 'Only published exams can be evaluated by the scoring service.',
      });
      return;
    }

    const isCompetitiveLocked = Boolean(
      paperDoc.competitiveLocked === true || paperDoc.scoringMode === 'server_only'
    );
    const isDemoOrLocal = Boolean(
      paperDoc.isDemonstration === true || paperId.startsWith('local-pdf-')
    );
    if (isDemoOrLocal && !isCompetitiveLocked) {
      res.status(403).json({
        ok: false,
        code: 'EXAM_NOT_ELIGIBLE',
        error: 'Demonstration or local practice papers are evaluated locally and are not eligible for server-verified scoring.',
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

    // 12. Pre-validate attempt authorization before fetching protected answer keys
    try {
      const attemptRes = await firestoreRequest(
        config,
        accessToken,
        `documents/attempts/${encodeURIComponent(attemptId)}`,
        { method: 'GET' },
        fetchFn
      );
      if (attemptRes.ok) {
        const attemptDoc = fromFirestoreDoc(await attemptRes.json());
        const validationErr = validateAttemptDocument({
          attemptDoc,
          uid: decoded.uid,
          paperId,
          isCompetitiveLocked,
          nowMs,
        });
        if (validationErr) {
          res.status(validationErr.status).json({
            ok: false,
            code: validationErr.code,
            error: validationErr.error,
          });
          return;
        }
      } else if (attemptRes.status === 404) {
        const validationErr = validateAttemptDocument({
          attemptDoc: null,
          uid: decoded.uid,
          paperId,
          isCompetitiveLocked,
          nowMs,
        });
        if (validationErr) {
          res.status(validationErr.status).json({
            ok: false,
            code: validationErr.code,
            error: validationErr.error,
          });
          return;
        }
      } else {
        res.status(502).json({
          ok: false,
          code: 'ATTEMPT_LOOKUP_FAILED',
          error: 'Could not verify attempt authorization.',
        });
        return;
      }
    } catch {
      res.status(502).json({
        ok: false,
        code: 'ATTEMPT_LOOKUP_FAILED',
        error: 'Could not verify attempt authorization.',
      });
      return;
    }

    // 13. Load protected server-side answer key (competitiveAnswerKeys/{paperId} preferred)
    let keyEntries: Record<string, NormalizedAnswerKeyEntry> = {};
    let marksPerCorrect = 1;
    let negativeMarks = 0;
    let droppedPolicy: 'bonus_all' | 'bonus_attempted' | 'exclude_from_max' = 'bonus_all';
    let totalQuestions = Number(paperDoc.totalQuestions || 0);

    try {
      const keyRes = await firestoreRequest(
        config,
        accessToken,
        `documents/competitiveAnswerKeys/${encodeURIComponent(paperId)}`,
        { method: 'GET' },
        fetchFn
      );
      if (keyRes.ok) {
        const keyDoc = fromFirestoreDoc(await keyRes.json());
        keyEntries = normalizeAnswerKeyMap(keyDoc.answerKey || {});
        marksPerCorrect =
          typeof keyDoc.marksPerCorrect === 'number'
            ? keyDoc.marksPerCorrect
            : typeof paperDoc.marksPerCorrect === 'number'
            ? paperDoc.marksPerCorrect
            : 1;
        negativeMarks =
          typeof keyDoc.negativeMarks === 'number'
            ? -Math.abs(keyDoc.negativeMarks)
            : typeof paperDoc.negativeMarks === 'number'
            ? -Math.abs(paperDoc.negativeMarks)
            : 0;
        droppedPolicy =
          keyDoc.droppedPolicy === 'bonus_attempted' || keyDoc.droppedPolicy === 'exclude_from_max'
            ? keyDoc.droppedPolicy
            : paperDoc.droppedPolicy === 'bonus_attempted' ||
              paperDoc.droppedPolicy === 'exclude_from_max'
            ? paperDoc.droppedPolicy
            : 'bonus_all';
        totalQuestions = Math.max(
          1,
          Math.min(
            MAX_QUESTIONS,
            Number(keyDoc.totalQuestions || paperDoc.totalQuestions || Object.keys(keyEntries).length || 1)
          )
        );
      } else if (keyRes.status === 404) {
        if (isCompetitiveLocked) {
          res.status(404).json({
            ok: false,
            code: 'ANSWER_KEY_NOT_FOUND',
            error: 'Server answer key is not configured for this competitive exam.',
          });
          return;
        }
        const extracted = extractAnswerKeyFromPublishedPaper(paperDoc);
        keyEntries = extracted.entries;
        marksPerCorrect = extracted.marksPerCorrect;
        negativeMarks = extracted.negativeMarks;
        droppedPolicy = extracted.droppedPolicy;
        totalQuestions = extracted.totalQuestions;
      } else {
        res.status(502).json({
          ok: false,
          code: 'ANSWER_KEY_FETCH_FAILED',
          error: 'Could not load answer key for scoring.',
        });
        return;
      }
    } catch {
      res.status(502).json({
        ok: false,
        code: 'ANSWER_KEY_FETCH_FAILED',
        error: 'Could not load answer key for scoring.',
      });
      return;
    }

    if (Object.keys(keyEntries).length === 0) {
      res.status(404).json({
        ok: false,
        code: 'ANSWER_KEY_NOT_FOUND',
        error: 'No scoring key is available for this exam.',
      });
      return;
    }

    // 14. Compute verified score server-side (supports 5-option A-E, multi-key single choice, multi-correct & dropped policy)
    let correct = 0;
    let wrong = 0;
    let unattempted = 0;
    let dropped = 0;
    let score = 0;
    let maxScore = 0;

    for (let q = 1; q <= totalQuestions; q++) {
      const qKey = String(q);
      const entry = keyEntries[qKey];
      const studentNorm = normalizedAnswers[qKey] || '';
      const qPos = entry?.marks !== undefined ? entry.marks : marksPerCorrect;
      const qNeg =
        entry?.negativeMarks !== undefined ? -Math.abs(entry.negativeMarks) : negativeMarks;

      const isBonusQ = !entry?.isDropped && (entry?.isBonus === true || entry?.answerType === 'bonus');
      if (isBonusQ) {
        const bonusVal = entry?.bonusMarks !== undefined ? entry.bonusMarks : qPos;
        maxScore += qPos;
        score += bonusVal;
        if (studentNorm) {
          correct += 1;
        } else {
          dropped += 1;
        }
        continue;
      }

      if (entry?.isDropped) {
        dropped += 1;
        const bonusVal = entry.bonusMarks !== undefined ? entry.bonusMarks : qPos;
        if (droppedPolicy === 'bonus_all') {
          score += bonusVal;
          maxScore += qPos;
        } else if (droppedPolicy === 'bonus_attempted') {
          if (studentNorm) score += bonusVal;
          maxScore += qPos;
        }
        continue;
      }

      maxScore += qPos;

      if (!studentNorm) {
        unattempted += 1;
        continue;
      }

      const accepted = entry?.acceptedAnswers || [];
      if (accepted.length === 0) {
        continue;
      }

      const studentSet = studentNorm.split('|');
      let isCorrect = false;
      const isExactSetMulti =
        entry?.questionType === 'multiple_correct' && entry?.answerType !== 'multi';
      if (isExactSetMulti) {
        const sortedAccepted = [...accepted].sort();
        isCorrect =
          studentSet.length === sortedAccepted.length &&
          studentSet.every((opt, i) => opt === sortedAccepted[i]);
      } else {
        isCorrect = studentSet.length === 1 && accepted.includes(studentSet[0]);
      }

      if (isCorrect) {
        correct += 1;
        score += qPos;
      } else {
        wrong += 1;
        score += qNeg;
      }
    }

    const attempted = correct + wrong;
    const roundedScore = Math.round(score * 100) / 100;
    const roundedMaxScore = Math.round(maxScore * 100) / 100;
    const percentage =
      roundedMaxScore > 0 ? Math.round((roundedScore / roundedMaxScore) * 10000) / 100 : 0;
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 10000) / 100 : 0;
    const evaluatedAt = new Date(nowMs).toISOString();

    const evaluationRecord = {
      evaluationId: serverEvalId,
      attemptId,
      userId: decoded.uid,
      paperId,
      paperVersion: Number(paperDoc.publishedVersionNumber || paperDoc.currentVersion || 1),
      score: roundedScore,
      maxScore: roundedMaxScore,
      percentage,
      accuracy,
      correct,
      wrong,
      unattempted,
      dropped,
      attempted,
      totalQuestions,
      timeTakenSeconds: Math.round(timeTakenSeconds),
      evaluatedAt,
      verifiedByServer: true,
      competitiveLocked: isCompetitiveLocked,
      appCheckVerified: appCheckResult.verified,
    };

    // 15. Atomic Firestore Read-Write Transaction:
    //     Unites idempotency check, fail-closed quota check/increment (`scoringQuotas/{quotaId}`),
    //     create-only `serverEvaluations/{serverEvalId}`, and `attempts/{attemptId}` completion.
    //     Guarantees concurrent submissions can NEVER exceed maxAttemptsForPaper or overwrite records.
    const maxAttemptsForPaper = isCompetitiveLocked
      ? maxCompetitiveAttempts
      : maxPublishedAttempts;
    const quotaId = buildScoringQuotaId(decoded.uid, paperId);

    for (let txAttempt = 0; txAttempt < maxTxRetries; txAttempt++) {
      const txStart = await firestoreBeginTransaction(config, accessToken, fetchFn);
      if (!txStart.ok || !txStart.transaction) {
        res.status(503).json({
          ok: false,
          code: 'QUOTA_CHECK_UNAVAILABLE',
          error: 'Could not start atomic scoring transaction. Please retry.',
        });
        return;
      }
      const tx = txStart.transaction;

      // 15a. Transactional read of serverEvaluations/{serverEvalId}
      const txExistingEval = await firestoreGetInTransaction(
        config,
        accessToken,
        `serverEvaluations/${encodeURIComponent(serverEvalId)}`,
        tx,
        fetchFn
      );
      if (txExistingEval.status === 'error') {
        await firestoreRollbackTransaction(config, accessToken, tx, fetchFn);
        res.status(503).json({
          ok: false,
          code: 'QUOTA_CHECK_UNAVAILABLE',
          error: 'Could not verify existing evaluation inside transaction.',
        });
        return;
      }
      if (txExistingEval.status === 'found') {
        await firestoreRollbackTransaction(config, accessToken, tx, fetchFn);
        if (
          txExistingEval.data.userId !== decoded.uid ||
          txExistingEval.data.paperId !== paperId
        ) {
          res.status(403).json({
            ok: false,
            code: 'FORBIDDEN_EVALUATION_ACCESS',
            error: 'Unauthorized access to existing evaluation.',
          });
          return;
        }
        res.status(200).json(
          buildPublicEvaluationResponse(
            { ...txExistingEval.data, evaluationId: txExistingEval.data.evaluationId || serverEvalId },
            true
          )
        );
        return;
      }

      // 15b. Fail-closed transactional read of scoringQuotas/{quotaId}
      const txQuota = await firestoreGetInTransaction(
        config,
        accessToken,
        `scoringQuotas/${encodeURIComponent(quotaId)}`,
        tx,
        fetchFn
      );
      if (txQuota.status === 'error') {
        await firestoreRollbackTransaction(config, accessToken, tx, fetchFn);
        res.status(503).json({
          ok: false,
          code: 'QUOTA_CHECK_UNAVAILABLE',
          error: 'Could not verify submission quota safely. Scoring rejected.',
        });
        return;
      }

      let currentCount = 0;
      if (txQuota.status === 'found') {
        const parsedCount = Number(txQuota.data.count);
        if (!Number.isInteger(parsedCount) || parsedCount < 0) {
          await firestoreRollbackTransaction(config, accessToken, tx, fetchFn);
          res.status(503).json({
            ok: false,
            code: 'QUOTA_CHECK_UNAVAILABLE',
            error: 'Submission quota state is invalid. Scoring rejected safely.',
          });
          return;
        }
        currentCount = parsedCount;
      }

      if (currentCount >= maxAttemptsForPaper) {
        await firestoreRollbackTransaction(config, accessToken, tx, fetchFn);
        res.status(429).json({
          ok: false,
          code: 'EVALUATION_ATTEMPT_LIMIT_REACHED',
          error: 'Maximum verified scoring submissions reached for this exam.',
        });
        return;
      }

      // 15c. Transactional read & validation of attempts/{attemptId}
      const txAttemptDoc = await firestoreGetInTransaction(
        config,
        accessToken,
        `attempts/${encodeURIComponent(attemptId)}`,
        tx,
        fetchFn
      );
      if (txAttemptDoc.status === 'error') {
        await firestoreRollbackTransaction(config, accessToken, tx, fetchFn);
        res.status(503).json({
          ok: false,
          code: 'ATTEMPT_LOOKUP_FAILED',
          error: 'Could not verify attempt state inside scoring transaction.',
        });
        return;
      }

      const attemptValidationErr = validateAttemptDocument({
        attemptDoc: txAttemptDoc.status === 'found' ? txAttemptDoc.data : null,
        uid: decoded.uid,
        paperId,
        isCompetitiveLocked,
        nowMs,
      });
      if (attemptValidationErr) {
        await firestoreRollbackTransaction(config, accessToken, tx, fetchFn);
        res.status(attemptValidationErr.status).json({
          ok: false,
          code: attemptValidationErr.code,
          error: attemptValidationErr.error,
        });
        return;
      }

      // 15d. Atomic commit: create serverEvaluation + increment scoringQuota + mark attempt completed
      const writes: Array<Record<string, unknown>> = [
        {
          update: {
            name: firestoreDocumentName(config, `serverEvaluations/${serverEvalId}`),
            fields: toFirestoreFields(evaluationRecord),
          },
          currentDocument: { exists: false },
        },
        {
          update: {
            name: firestoreDocumentName(config, `scoringQuotas/${quotaId}`),
            fields: toFirestoreFields({
              quotaId,
              userId: decoded.uid,
              paperId,
              count: currentCount + 1,
              maxAllowed: maxAttemptsForPaper,
              lastEvaluationId: serverEvalId,
              lastAttemptId: attemptId,
              updatedAt: evaluatedAt,
            }),
          },
          currentDocument:
            txQuota.status === 'found' && txQuota.updateTime
              ? { updateTime: txQuota.updateTime }
              : txQuota.status === 'found'
              ? { exists: true }
              : { exists: false },
        },
      ];

      if (txAttemptDoc.status === 'found') {
        writes.push({
          update: {
            name: firestoreDocumentName(config, `attempts/${attemptId}`),
            fields: toFirestoreFields({
              ...txAttemptDoc.data,
              status: 'completed',
              submittedAt: evaluatedAt,
              evaluationId: serverEvalId,
              updatedAt: evaluatedAt,
            }),
          },
          updateMask: {
            fieldPaths: ['status', 'submittedAt', 'evaluationId', 'updatedAt'],
          },
          currentDocument: txAttemptDoc.updateTime
            ? { updateTime: txAttemptDoc.updateTime }
            : { exists: true },
        });
      }

      const commitRes = await firestoreCommitTransaction(config, accessToken, tx, writes, fetchFn);
      if (commitRes.ok) {
        res.status(200).json(buildPublicEvaluationResponse(evaluationRecord, false));
        return;
      }

      if (commitRes.conflict && txAttempt < maxTxRetries - 1) {
        // Optimistic concurrency conflict (parallel submission raced on quota or same attemptId)
        // Loop re-reads atomically to return idempotent 200 or 429 limit reached cleanly.
        const jitterMs = 2 + Math.floor(Math.random() * (6 + txAttempt * 4));
        await new Promise((resolve) => setTimeout(resolve, jitterMs));
        continue;
      }

      await firestoreRollbackTransaction(config, accessToken, tx, fetchFn);
      res.status(commitRes.conflict ? 409 : 503).json({
        ok: false,
        code: commitRes.conflict ? 'TRANSACTION_CONFLICT' : 'QUOTA_CHECK_UNAVAILABLE',
        error: commitRes.conflict
          ? 'Concurrent submission conflict detected. Please retry.'
          : 'Failed to commit verified evaluation atomically.',
      });
      return;
    }

    res.status(409).json({
      ok: false,
      code: 'TRANSACTION_CONFLICT',
      error: 'Concurrent submission conflict detected. Please retry.',
    });
  };
}


/**
 * Supabase-mode scoring. Attempt token /api/attempts/start ka signed token
 * hai (uid+paper+deadline bandha hua); bina valid token scoring nahi hoga,
 * chahe paper demo hi kyun na ho — register gate + quota yahin enforce
 * hote hain. score_paper RPC answer key sirf post-submit review me deta
 * hai; attempt se pehle client ko key kabhi nahi milta.
 */
async function handleSupabaseScoring(params: {
  res: VercelLikeResponse;
  deps: ScoringHandlerDeps;
  fetchFn: typeof fetch;
  body: ScoreRequestBody;
  accessToken: string;
  nowMs: number;
  maxAttempts: number;
  uidRateLimitPerMin: number;
}): Promise<void> {
  const { res, deps, body, accessToken, nowMs } = params;
  const fail = (status: number, code: string, error: string, extra?: Record<string, unknown>) => {
    res.status(status).json({ ok: false, code, error, ...(extra || {}) });
  };

  const paperId = typeof body.paperId === 'string' ? body.paperId.trim() : '';
  const attemptId = typeof body.attemptId === 'string' ? body.attemptId.trim() : '';
  if (!isSupabaseUuid(paperId)) {
    fail(400, 'SUPABASE_PAPER_ID_REQUIRED', 'This paper is not available in the current catalog. Please refresh and try again.');
    return;
  }
  if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) {
    fail(400, 'INVALID_ANSWERS', 'Missing or invalid answers map.');
    return;
  }
  const answerEntries = Object.entries(body.answers);
  if (answerEntries.length > MAX_QUESTIONS) {
    fail(400, 'TOO_MANY_ANSWERS', `Answers map exceeds maximum of ${MAX_QUESTIONS} questions.`);
    return;
  }
  const normalizedAnswers: Record<string, string> = {};
  for (const [rawKey, rawVal] of answerEntries) {
    const key = String(rawKey).trim();
    const qNum = Number(key);
    if (!/^\d+$/.test(key) || qNum < 1 || qNum > MAX_QUESTIONS) {
      fail(400, 'INVALID_ANSWER_KEY', 'Answer question keys must be positive integers.');
      return;
    }
    if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
    if (typeof rawVal !== 'string') {
      fail(400, 'INVALID_ANSWER_VALUE', `Answer value for question ${qNum} must be a string.`);
      return;
    }
    const norm = rawVal.trim().toUpperCase();
    if (!/^[A-F]$/.test(norm)) {
      fail(400, 'INVALID_ANSWER_OPTION', `Invalid option token for question ${qNum}. Allowed options: A-F.`);
      return;
    }
    normalizedAnswers[String(qNum)] = norm;
  }
  const timeTakenSeconds = body.timeTakenSeconds === undefined ? 0 : Number(body.timeTakenSeconds);
  if (!Number.isFinite(timeTakenSeconds) || timeTakenSeconds < 0 || timeTakenSeconds > MAX_TIME_SECONDS) {
    fail(400, 'INVALID_DURATION', 'timeTakenSeconds must be a valid duration.');
    return;
  }

  if (!deps.verifySupabaseToken && !isSupabaseServerConfigured()) {
    fail(503, 'SERVER_SCORING_UNCONFIGURED', 'Server-side scoring is not configured in this environment.');
    return;
  }
  const user = deps.verifySupabaseToken
    ? await deps.verifySupabaseToken(accessToken)
    : await verifySupabaseAccessToken(accessToken, params.fetchFn);
  if (!user?.id) {
    fail(401, 'INVALID_TOKEN', 'Please sign in again to submit this exam.');
    return;
  }

  const uidLimit = checkRateLimit(
    `scoring:supabase_uid:${user.id}`,
    params.uidRateLimitPerMin,
    60_000,
    nowMs,
  );
  if (!uidLimit.allowed) {
    res.setHeader('Retry-After', String(uidLimit.retryAfterSeconds));
    fail(429, 'RATE_LIMITED', 'Too many scoring submissions for this account. Please wait a minute.');
    return;
  }

  const verifyAttempt = deps.verifySupabaseAttempt || verifySupabaseAttemptToken;
  const claims = verifyAttempt(attemptId);
  if (!claims) {
    fail(403, 'ATTEMPT_NOT_AUTHORIZED', 'A valid server-authorized exam attempt is required. Please start the exam again.');
    return;
  }
  if (claims.uid !== user.id) {
    fail(403, 'FORBIDDEN_ATTEMPT_OWNER', 'This attempt belongs to another user.');
    return;
  }
  if (claims.paperId !== paperId) {
    fail(400, 'ATTEMPT_PAPER_MISMATCH', 'Attempt does not match the specified paper.');
    return;
  }
  if (nowMs > claims.deadlineAtMs) {
    fail(403, 'ATTEMPT_EXPIRED', 'The submission window for this exam attempt has expired.');
    return;
  }

  // Idempotent retry: same attempt + same answers pehle save ho chuka hai
  // to wahi result do, dobara RPC/insert nahi (quota bhi nahi katega).
  const prior = deps.findSupabasePriorResult
    ? await deps.findSupabasePriorResult({
        userId: user.id,
        paperId,
        answers: normalizedAnswers,
        sinceMs: claims.startedAtMs,
      })
    : await findSupabaseResultForAttempt({
        userId: user.id,
        paperId,
        answers: normalizedAnswers,
        sinceMs: claims.startedAtMs,
        fetchFn: params.fetchFn,
      });
  if (prior?.id) {
    const correct = Number(prior.correct || 0);
    const wrong = Number(prior.wrong || 0);
    const unattempted = Number(prior.skipped || 0);
    const score = Number(prior.score || 0);
    const maxScore = Number(prior.total_marks || 0);
    const attempted = correct + wrong;
    res.status(200).json({
      ok: true,
      backend: 'supabase',
      idempotent: true,
      verifiedByServer: true,
      evaluationId: String(prior.id),
      attemptId,
      paperId,
      score,
      maxScore,
      percentage: maxScore > 0 ? Math.round((score / maxScore) * 10000) / 100 : 0,
      accuracy: attempted > 0 ? Math.round((correct / attempted) * 10000) / 100 : 0,
      correct,
      wrong,
      unattempted,
      attempted,
      evaluatedAt: String(prior.created_at || new Date(nowMs).toISOString()),
    });
    return;
  }

  const priorCount = deps.countSupabaseResults
    ? await deps.countSupabaseResults({ userId: user.id, paperId })
    : await countSupabaseResultsForPaper({ userId: user.id, paperId, fetchFn: params.fetchFn });
  if (priorCount === null) {
    fail(503, 'QUOTA_CHECK_UNAVAILABLE', 'Could not verify submission quota safely. Scoring rejected.');
    return;
  }
  if (priorCount >= params.maxAttempts) {
    fail(429, 'EVALUATION_ATTEMPT_LIMIT_REACHED', 'Maximum allowed exam attempts reached for this paper.');
    return;
  }

  const rpcMode: 'omr' | 'cbt' = claims.mode === 'cbt' || claims.mode === 'mock' ? 'cbt' : 'omr';
  const rpc = deps.scoreSupabasePaper
    ? await deps.scoreSupabasePaper({
        accessToken,
        paperId,
        answers: normalizedAnswers,
        mode: rpcMode,
        timeTakenSeconds: Math.round(timeTakenSeconds),
      })
    : await supabaseRpcAsUser({
        accessToken,
        fn: 'score_paper',
        args: {
          p_paper_id: paperId,
          p_answers: normalizedAnswers,
          p_mode: rpcMode,
          p_time_taken_seconds: Math.round(timeTakenSeconds),
          p_save: true,
        },
        fetchFn: params.fetchFn,
      });

  if (!rpc.ok) {
    if (rpc.errorCode === '42501' || rpc.errorMessage === 'pass_required') {
      fail(403, 'TEST_PASS_REQUIRED', 'An active Test Pass is required to submit this exam.', { locked: true });
    } else if (rpc.errorCode === 'P0002') {
      fail(404, 'PAPER_NOT_FOUND', 'Exam paper does not exist or has no questions.');
    } else if (rpc.status === 401 || rpc.status === 403) {
      fail(401, 'INVALID_TOKEN', 'Please sign in again to submit this exam.');
    } else {
      fail(502, 'SCORING_FAILED', 'Server scoring failed. Please retry shortly.');
    }
    return;
  }

  const data = rpc.data || {};
  const correct = Number(data.correct || 0);
  const wrong = Number(data.wrong || 0);
  const unattempted = Number(data.skipped || 0);
  const bonus = Number(data.bonus_count || 0);
  const totalQuestions = Number(data.total_questions || 0);
  const score = Number(data.score || 0);
  const maxScore = Number(data.total_marks || 0);
  const attempted = correct + wrong;
  res.status(200).json({
    ok: true,
    backend: 'supabase',
    idempotent: false,
    verifiedByServer: true,
    evaluationId:
      typeof data.result_id === 'string' && data.result_id
        ? data.result_id
        : buildServerEvaluationId(user.id, paperId, attemptId),
    attemptId,
    paperId,
    score,
    maxScore,
    percentage: maxScore > 0 ? Math.round((score / maxScore) * 10000) / 100 : 0,
    accuracy: attempted > 0 ? Math.round((correct / attempted) * 10000) / 100 : 0,
    correct,
    wrong,
    unattempted,
    dropped: bonus,
    bonus,
    attempted,
    totalQuestions,
    marksPerQuestion: Number(data.marks_per_question || 0) || undefined,
    // Post-submit review hi ekmatra jagah hai jahan correct_key client ko
    // milta hai (score_paper RPC ka design). Attempt se pehle kabhi nahi.
    review: Array.isArray(data.review) ? data.review : undefined,
    evaluatedAt: new Date(nowMs).toISOString(),
  });
}

export default createScoringHandler();
