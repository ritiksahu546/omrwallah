import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { get as blobGet } from '@vercel/blob';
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
import { RazorpayConfigResult } from '../_lib/razorpay.js';
import {
  TestPassAuthBody,
  authorizeTestPassRequest,
  doesPlanCoverPaper,
  getRequiredPassPlanForPaper,
} from '../_lib/testPass.js';
import { loadPublishedPaperWithDemoStatus } from '../public/catalog.js';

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
}

interface TestPassPaperPdfBody extends TestPassAuthBody {
  kind?: unknown;
  examSlug?: unknown;
  slug?: unknown;
}

export type BlobGetPrivateFn = (
  pathname: string,
  options: { access: 'private'; token: string; useCache?: boolean }
) => Promise<{
  statusCode?: number;
  stream?: ReadableStream<Uint8Array> | null;
  blob?: { contentType?: string | null; size?: number | null };
} | null>;

export interface TestPassPaperPdfHandlerDeps {
  getConfig?: () => ServerProjectConfig;
  getRazorpayConfig?: () => RazorpayConfigResult;
  getAccessToken?: () => Promise<string | null>;
  getBlobToken?: () => string | null;
  getPrivateBlob?: BlobGetPrivateFn;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  fetchFn?: FetchLike;
  nowMs?: () => number;
  ipRateLimitPerMin?: number;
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

function sanitizeDownloadFilename(raw: unknown, fallback: string): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = s.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  if (!cleaned) return fallback;
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

function isBlockedSsrfHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  if (h === '0.0.0.0' || h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function extractActivePdfSource(paper: Record<string, any>): {
  privateBlobPathname: string | null;
  pdfUrl: string | null;
  fileName: string;
} {
  const versions = Array.isArray(paper.versions) ? paper.versions : [];
  const activeSnap =
    paper.publishedVersionNumber && versions.length > 0
      ? versions.find((v: any) => v?.versionNumber === paper.publishedVersionNumber) ||
        versions[versions.length - 1]
      : null;
  const source = activeSnap ? { ...paper, ...activeSnap } : paper;
  const fileName = sanitizeDownloadFilename(
    source.pdfFileName,
    `${String(paper.slug || 'omrwallah-paper').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
  );

  if (source.pdfSourceType === 'none') {
    return { privateBlobPathname: null, pdfUrl: null, fileName };
  }

  const privateBlobPathname =
    typeof source.privatePdfPathname === 'string' && source.privatePdfPathname.trim()
      ? source.privatePdfPathname.trim()
      : typeof source.blobPathname === 'string' && source.blobPathname.trim()
        ? source.blobPathname.trim()
        : null;

  const rawUrl =
    source.pdfSourceType === 'external'
      ? source.externalPdfUrl || source.pdfUrl
      : source.pdfUrl || source.externalPdfUrl;
  const pdfUrl = typeof rawUrl === 'string' && rawUrl.trim() ? rawUrl.trim() : null;

  return { privateBlobPathname, pdfUrl, fileName };
}

/**
 * POST /api/test-pass/paper-pdf
 * Streams a paper PDF through the server after verifying:
 *  - Free demo paper (1 per exam): allowed without auth/payment.
 *  - Paid/pass-locked paper: strictly requires unexpired Test Pass covering the exam category.
 * NEVER returns raw Blob/source URLs in JSON. Rejects GET (405) so proofs never appear in URLs.
 */
export function createTestPassPaperPdfHandler(deps: TestPassPaperPdfHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 30;

  return async function handler(req: VercelLikeRequest, res: VercelLikeStreamResponse): Promise<void> {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed. Use POST.' });
      return;
    }

    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const clientIp = getClientIp(req.headers);
    const ipLimit = checkRateLimit(`tp_pdf:ip:${clientIp}`, ipRateLimitPerMin, 60_000, nowMs);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Bahut zyada download requests aayi hain. Kripya 1 minute baad dobara try karein.',
      });
      return;
    }

    const parsedBody = parseJsonBodySafe<TestPassPaperPdfBody>(req.body, 4 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        code: parsedBody.code || 'INVALID_BODY',
        error: 'Invalid PDF download request.',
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

    const projectConfig = deps.getConfig ? deps.getConfig() : getServerProjectConfig();
    const loaded = deps.loadPaper
      ? await deps.loadPaper({ kind, examSlug: body.examSlug.trim(), slug: body.slug.trim() })
      : await loadPublishedPaperWithDemoStatus({
          kind,
          examSlug: body.examSlug.trim(),
          slug: body.slug.trim(),
          config: projectConfig,
          fetchFn,
          nowFn: () => nowMs,
        });

    if (!loaded.paper) {
      res.status(404).json({ ok: false, code: 'PAPER_NOT_FOUND', error: 'Paper not found.' });
      return;
    }

    if (!loaded.isFreeDemo) {
      const requiredPassPlan = getRequiredPassPlanForPaper(loaded.paper);
      const authResult = await authorizeTestPassRequest({
        headers: req.headers,
        body,
        projectConfig,
        getRazorpayConfig: deps.getRazorpayConfig,
        getAccessToken: () => (deps.getAccessToken ? deps.getAccessToken() : getServerAccessToken(fetchFn)),
        verifyIdToken: deps.verifyIdToken,
        fetchFn,
        nowMs,
      });

      if (!authResult.ok) {
        const failure = authResult as { ok: false; code: string; error: string };
        res.status(403).json({
          ok: false,
          locked: true,
          code: failure.code,
          requiredPassPlan,
          error: failure.error,
        });
        return;
      }

      if (!doesPlanCoverPaper(authResult.entitlement.planId, loaded.paper)) {
        res.status(403).json({
          ok: false,
          locked: true,
          code: 'PLAN_DOES_NOT_COVER_EXAM',
          requiredPassPlan,
          error:
            'Aapka Teaching Pass sirf teaching exams ke liye valid hai. Is PDF ke liye All Govt Exam Pass (₹299 / 6 months) chahiye.',
        });
        return;
      }
    }

    const pdfSource = extractActivePdfSource(loaded.paper);
    const streamPdf = async (stream: ReadableStream<Uint8Array>, contentLength?: number | null) => {
      res.status(200);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${pdfSource.fileName}"`);
      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (contentLength && contentLength > 0) {
        res.setHeader('Content-Length', String(contentLength));
      }

      if (typeof res.write === 'function' && typeof res.end === 'function') {
        const nodeReadable = Readable.fromWeb(stream as any);
        await new Promise<void>((resolve, reject) => {
          nodeReadable.on('data', (chunk: Buffer | Uint8Array) => res.write?.(chunk));
          nodeReadable.on('end', () => {
            res.end?.();
            resolve();
          });
          nodeReadable.on('error', () => {
            res.end?.();
            reject(new Error('Stream error'));
          });
        }).catch(() => {});
        return;
      }

      res.json({ ok: false, code: 'STREAM_UNSUPPORTED', error: 'Streaming unavailable.' });
    };

    // Source 1: Private Vercel Blob (`access: 'private'`)
    if (pdfSource.privateBlobPathname) {
      const token =
        deps.getBlobToken !== undefined
          ? deps.getBlobToken()
          : (process.env.BLOB_READ_WRITE_TOKEN || '').trim() || null;
      if (!token) {
        res.status(503).json({
          ok: false,
          code: 'DELIVERY_NOT_READY',
          error: 'PDF storage abhi configure ho raha hai. Kripya thodi der baad dobara try karein.',
        });
        return;
      }
      const getFn: BlobGetPrivateFn = deps.getPrivateBlob || (blobGet as unknown as BlobGetPrivateFn);
      try {
        const blobRes = await getFn(pdfSource.privateBlobPathname, {
          access: 'private',
          token,
          useCache: false,
        });
        if (!blobRes || !blobRes.stream) {
          res.status(503).json({
            ok: false,
            code: 'DELIVERY_NOT_READY',
            error: 'Yeh PDF abhi storage mein uplabdh nahi hai.',
          });
          return;
        }
        await streamPdf(blobRes.stream, blobRes.blob?.size ?? null);
        return;
      } catch {
        res.status(503).json({
          ok: false,
          code: 'DELIVERY_NOT_READY',
          error: 'PDF download abhi uplabdh nahi hai. Kripya dobara try karein.',
        });
        return;
      }
    }

    // Source 2: Local static PDF inside /public (strict containment check)
    if (pdfSource.pdfUrl && pdfSource.pdfUrl.startsWith('/')) {
      const publicRoot = path.resolve(process.cwd(), 'public');
      const cleanedRel = decodeURIComponent(pdfSource.pdfUrl.split('?')[0]).replace(/^\/+/, '');
      const resolved = path.resolve(publicRoot, cleanedRel);
      if (!resolved.startsWith(publicRoot + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).json({ ok: false, code: 'PDF_NOT_AVAILABLE', error: 'PDF file not available.' });
        return;
      }
      const buf = fs.readFileSync(resolved);
      res.status(200);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${pdfSource.fileName}"`);
      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Length', String(buf.byteLength));
      if (typeof res.write === 'function' && typeof res.end === 'function') {
        res.write(buf);
        res.end();
        return;
      }
      res.json({ ok: false, code: 'STREAM_UNSUPPORTED', error: 'Streaming unavailable.' });
      return;
    }

    // Source 3: Server-proxied external HTTPS URL (SSRF-guarded)
    if (pdfSource.pdfUrl && /^https:\/\//i.test(pdfSource.pdfUrl)) {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(pdfSource.pdfUrl);
      } catch {
        res.status(404).json({ ok: false, code: 'PDF_NOT_AVAILABLE', error: 'PDF URL is invalid.' });
        return;
      }
      if (parsedUrl.protocol !== 'https:' || isBlockedSsrfHost(parsedUrl.hostname)) {
        res.status(403).json({ ok: false, code: 'PDF_SOURCE_BLOCKED', error: 'PDF source is not permitted.' });
        return;
      }
      try {
        const upstream = await fetchFn(parsedUrl.toString(), { method: 'GET', redirect: 'error' });
        if (!upstream.ok || !upstream.body) {
          res.status(502).json({
            ok: false,
            code: 'PDF_FETCH_FAILED',
            error: 'PDF file abhi fetch nahi ho saki. Kripya thodi der baad dobara try karein.',
          });
          return;
        }
        const lenHeader = upstream.headers.get('content-length');
        const len = lenHeader ? Number.parseInt(lenHeader, 10) : null;
        await streamPdf(upstream.body as ReadableStream<Uint8Array>, Number.isFinite(len) ? len : null);
        return;
      } catch {
        res.status(502).json({
          ok: false,
          code: 'PDF_FETCH_FAILED',
          error: 'PDF file abhi fetch nahi ho saki. Kripya thodi der baad dobara try karein.',
        });
        return;
      }
    }

    res.status(404).json({
      ok: false,
      code: 'PDF_NOT_AVAILABLE',
      error: 'Is paper ke liye downloadable PDF abhi uplabdh nahi hai.',
    });
  };
}

export default createTestPassPaperPdfHandler();
