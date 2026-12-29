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
  doesPlanCoverPaper,
  getRequiredPassPlanForPaper,
  toLockedPaperMetadata,
} from './testPass.js';
import { loadPublishedPaperWithDemoStatus } from '../public/catalog.js';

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

interface TestPassPaperBody extends TestPassAuthBody {
  kind?: unknown;
  examSlug?: unknown;
  slug?: unknown;
}

export interface TestPassPaperHandlerDeps {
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
  loadPaper?: (params: {
    kind: 'pyq' | 'cbt';
    examSlug: string;
    slug: string;
  }) => Promise<{
    paper: Record<string, any> | null;
    isFreeDemo: boolean;
    requiredPassPlan: 'teaching' | 'all-govt' | null;
  }>;
}

function isValidSlug(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(raw.trim());
}

/**
 * POST /api/test-pass/paper
 * Server-enforced authorized paper detail endpoint.
 * - Free demo paper (1 per exam): returned without auth/payment.
 * - Locked paper: requires unexpired Test Pass covering the paper category
 *   (Teaching Pass -> teaching only; All Govt Pass -> everything).
 *   Otherwise returns HTTP 403 metadata-only (NO questions, versions, answerKey, or pdfUrl).
 */
export function createTestPassPaperHandler(deps: TestPassPaperHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 60;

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
    const ipLimit = checkRateLimit(`tp_paper:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada requests aayi hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<TestPassPaperBody>(req.body, 4 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        code: parsedBody.code || 'INVALID_BODY',
        error: parsedBody.error || 'Invalid request payload.',
      });
      return;
    }

    const body = parsedBody.data;
    const rawKind = typeof body.kind === 'string' ? body.kind.trim().toLowerCase() : 'pyq';
    const kind: 'pyq' | 'cbt' = rawKind === 'cbt' ? 'cbt' : 'pyq';
    if (!isValidSlug(body.examSlug) || !isValidSlug(body.slug)) {
      res.status(400).json({ ok: false, code: 'INVALID_PARAMS', error: 'Invalid examSlug or paper slug.' });
      return;
    }

    const examSlug = body.examSlug.trim();
    const slug = body.slug.trim();
    const projectConfig = deps.getConfig ? deps.getConfig() : getServerProjectConfig();

    const loaded = deps.loadPaper
      ? await deps.loadPaper({ kind, examSlug, slug })
      : await loadPublishedPaperWithDemoStatus({
          kind,
          examSlug,
          slug,
          config: projectConfig,
          fetchFn,
          nowFn: () => nowMs,
        });

    if (!loaded.paper) {
      res.status(404).json({ ok: false, code: 'PAPER_NOT_FOUND', error: 'Paper not found.' });
      return;
    }

    if (loaded.isFreeDemo) {
      res.status(200).json({
        ok: true,
        kind,
        isFreeDemo: true,
        locked: false,
        accessTier: 'free_demo',
        paper: {
          ...loaded.paper,
          isFreeDemo: true,
          locked: false,
          accessTier: 'free_demo',
          requiredPassPlan: null,
        },
      });
      return;
    }

    const requiredPassPlan = getRequiredPassPlanForPaper(loaded.paper);
    const authResult = await authorizeTestPassRequest({
      headers: req.headers,
      body,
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

    if (!authResult.ok) {
      const failure = authResult as { ok: false; code: string; error: string };
      res.status(403).json({
        ok: false,
        locked: true,
        code: failure.code,
        kind,
        requiredPassPlan,
        error: failure.error,
        paper: toLockedPaperMetadata(loaded.paper, kind === 'cbt'),
      });
      return;
    }

    if (!doesPlanCoverPaper(authResult.entitlement.planId, loaded.paper)) {
      res.status(403).json({
        ok: false,
        locked: true,
        code: 'PLAN_DOES_NOT_COVER_EXAM',
        kind,
        requiredPassPlan,
        activePlanId: authResult.entitlement.planId,
        error:
          'Aapka Teaching Pass sirf teaching exams (CTET, UPTET, REET, MPTET, BPSC TRE aadi) ke liye valid hai. Is exam ke liye All Govt Exam Pass (₹299 / 6 months) chahiye.',
        paper: toLockedPaperMetadata(loaded.paper, kind === 'cbt'),
      });
      return;
    }

    // Return authorized full paper WITHOUT exposing private blob pathname or raw external source URL
    const sanitizedAuthorizedPaper = { ...loaded.paper };
    delete sanitizedAuthorizedPaper.privatePdfPathname;
    delete sanitizedAuthorizedPaper.blobPathname;
    // Strip raw PDF URLs so paid PDFs ALWAYS flow through /api/test-pass/paper-pdf
    const hasPdfAsset = Boolean(
      loaded.paper.privatePdfPathname ||
        loaded.paper.blobPathname ||
        loaded.paper.pdfUrl ||
        loaded.paper.externalPdfUrl ||
        (Array.isArray(loaded.paper.versions) &&
          loaded.paper.versions.some((v: any) => v?.pdfUrl || v?.externalPdfUrl))
    );
    delete sanitizedAuthorizedPaper.pdfUrl;
    delete sanitizedAuthorizedPaper.externalPdfUrl;
    if (Array.isArray(sanitizedAuthorizedPaper.versions)) {
      sanitizedAuthorizedPaper.versions = sanitizedAuthorizedPaper.versions.map((v: any) => {
        if (!v || typeof v !== 'object') return v;
        const copy = { ...v };
        delete copy.pdfUrl;
        delete copy.externalPdfUrl;
        delete copy.privatePdfPathname;
        delete copy.blobPathname;
        return copy;
      });
    }

    res.status(200).json({
      ok: true,
      kind,
      isFreeDemo: false,
      locked: false,
      accessTier: 'pass',
      requiredPassPlan,
      hasAuthorizedPdf: hasPdfAsset && sanitizedAuthorizedPaper.pdfSourceType !== 'none',
      passExpiresAt: authResult.entitlement.expiresAt,
      paper: {
        ...sanitizedAuthorizedPaper,
        isFreeDemo: false,
        locked: false,
        accessTier: 'pass',
        requiredPassPlan,
        hasAuthorizedPdf: hasPdfAsset && sanitizedAuthorizedPaper.pdfSourceType !== 'none',
      },
    });
  };
}

export default createTestPassPaperHandler();
