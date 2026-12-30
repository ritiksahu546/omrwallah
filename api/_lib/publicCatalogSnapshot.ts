import { createHash } from 'node:crypto';
import { get as blobGet, put as blobPut } from '@vercel/blob';
import {
  applyTestPassAccessFlagsToSlimPaper,
  getDemoSelectionMode,
  selectFreeDemoPaperIds,
} from './testPass.js';

export const PUBLIC_CATALOG_SNAPSHOT_PATHNAME = 'system-cache/public-catalog-snapshot.json';
export const PUBLIC_CATALOG_SNAPSHOT_SCHEMA_VERSION = 2;
export const DEFAULT_SNAPSHOT_MIN_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_SNAPSHOT_BYTES = 8 * 1024 * 1024; // 8 MiB safety cap

export interface SanitizedPublicCatalogPayload {
  categories: Record<string, any>[];
  exams: Record<string, any>[];
  pyqPapers: Record<string, any>[];
  cbtPapers: Record<string, any>[];
  mockTests: Record<string, any>[];
  settings: Record<string, any> | null;
  catalogVersion: number;
  catalogUpdatedAt: string | null;
  generatedAt: string;
}

export interface PublicCatalogSnapshotEnvelope {
  schemaVersion: 2;
  snapshotAt: string;
  contentHash: string;
  catalogVersion: number;
  payload: SanitizedPublicCatalogPayload;
}

export type BlobGetLike = (
  pathname: string,
  options: { access: 'private'; token: string; useCache?: boolean }
) => Promise<{ statusCode?: number; stream?: ReadableStream<Uint8Array> | null } | null>;

export type BlobPutLike = (
  pathname: string,
  body: string,
  options: {
    access: 'private';
    token: string;
    contentType: string;
    allowOverwrite: boolean;
    addRandomSuffix: boolean;
  }
) => Promise<unknown>;

export interface PublicCatalogSnapshotOptions {
  blobToken?: string | null;
  getFn?: BlobGetLike;
  putFn?: BlobPutLike;
  nowFn?: () => number;
  minIntervalMs?: number;
  logger?: { warn: (msg: string) => void };
}

export interface SnapshotWriteDecision {
  write: boolean;
  reason: 'missing' | 'unchanged' | 'version_bumped' | 'interval_elapsed' | 'throttled';
}

export interface SnapshotWriteResult {
  written: boolean;
  reason:
    | 'unconfigured'
    | 'written'
    | 'missing'
    | 'unchanged'
    | 'throttled'
    | 'write_error';
  contentHash: string;
  snapshotAt?: string;
}

const CATEGORY_ALLOWED_KEYS = [
  'id',
  'name',
  'hindiName',
  'slug',
  'description',
  'icon',
  'color',
  'order',
  'displayOrder',
  'seoTitle',
  'metaDescription',
  'status',
  'createdAt',
  'updatedAt',
] as const;

const EXAM_ALLOWED_KEYS = [
  'id',
  'name',
  'englishName',
  'hindiName',
  'shortName',
  'slug',
  'categoryId',
  'description',
  'status',
  'order',
  'displayOrder',
  'icon',
  'featuredImage',
  'badge',
  'tags',
  'supportedModes',
  'subjects',
  'defaultDurationMinutes',
  'defaultMarkingCorrect',
  'defaultMarkingWrong',
  'totalQuestions',
  'seoTitle',
  'metaDescription',
  'createdAt',
  'updatedAt',
] as const;

const PAPER_SUMMARY_ALLOWED_KEYS = [
  'id',
  'slug',
  'examId',
  'examSlug',
  'examName',
  'categoryId',
  'paperType',
  'mode',
  'examMode',
  'title',
  'hindiTitle',
  'englishTitle',
  'paperCode',
  'year',
  'examDate',
  'shift',
  'language',
  'totalQuestions',
  'totalMarks',
  'durationMinutes',
  'marksPerCorrect',
  'negativeMarks',
  'optionsCount',
  'optionLabels',
  'droppedPolicy',
  'sections',
  'instructions',
  'tags',
  'hasQuestionText',
  'contentType',
  'pdfSourceType',
  'pdfUrl',
  'externalPdfUrl',
  'officialSourceUrl',
  'sourceAttribution',
  'allowPdfDownload',
  'pdfFileName',
  'pdfPageCount',
  'pdfSizeBytes',
  'isDemonstration',
  'isFreeDemo',
  'locked',
  'accessTier',
  'requiredPassPlan',
  'competitiveLocked',
  'scoringMode',
  'status',
  'publishedVersionNumber',
  'currentVersion',
  'canonicalPath',
  'seoTitle',
  'metaDescription',
  'createdAt',
  'updatedAt',
  '__catalogSummary',
] as const;

const MOCK_SUMMARY_ALLOWED_KEYS = [
  'id',
  'slug',
  'examId',
  'examSlug',
  'examName',
  'categoryId',
  'mockType',
  'title',
  'hindiTitle',
  'englishTitle',
  'subjects',
  'chapters',
  'topics',
  'language',
  'questionCount',
  'totalMarks',
  'durationMinutes',
  'marksPerCorrect',
  'negativeMarks',
  'droppedPolicy',
  'sections',
  'visibilityMode',
  'publishWindowStart',
  'publishWindowEnd',
  'officialSourceUrl',
  'sourceAttribution',
  'tags',
  'isDemonstration',
  'competitiveLocked',
  'scoringMode',
  'status',
  'publishedVersionNumber',
  'currentVersion',
  'seoTitle',
  'metaDescription',
  'createdAt',
  'updatedAt',
  '__catalogSummary',
] as const;

const SETTINGS_ALLOWED_KEYS = [
  'siteTitle',
  'tagline',
  'defaultSeoTitle',
  'defaultMetaDescription',
  'canonicalBaseUrl',
  'supportEmail',
  'announcementBanner',
  'announcementEnabled',
  'catalogVersion',
  'catalogUpdatedAt',
  'updatedAt',
] as const;

const URL_KEYS = new Set([
  'pdfUrl',
  'externalPdfUrl',
  'officialSourceUrl',
  'canonicalPath',
  'canonicalBaseUrl',
  'featuredImage',
]);

// Defense-in-depth denylist applied to nested objects inside allowlisted arrays (e.g. sections)
const FORBIDDEN_NESTED_KEY_PATTERNS = [
  'answerkey',
  'correctoption',
  'correctanswer',
  'explanation',
  'solution',
  'questions',
  'versions',
  'organizationid',
  'secret',
  'token',
  'apikey',
  'password',
  'privatekey',
  'razorpay',
  'webhook',
  'bloburl',
  'downloadurl',
  'pathname',
  'ispremium',
  'ispaid',
  'paid',
  'price',
  'userid',
  'owneruid',
  'adminemail',
  'serviceaccount',
  '_internal',
];

function isForbiddenNestedKey(key: string): boolean {
  const lower = key.toLowerCase();
  if (lower.startsWith('_')) return true;
  return FORBIDDEN_NESTED_KEY_PATTERNS.some((pattern) => lower.includes(pattern));
}

function sanitizePublicUrlOrPath(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('private.blob.vercel-storage.com') ||
    lower.includes('blob_read_write_token') ||
    lower.includes('token=') ||
    lower.includes('signature=') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('data:')
  ) {
    return undefined;
  }
  if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function sanitizeNestedValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return undefined;
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeNestedValue(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (isForbiddenNestedKey(k)) continue;
      const clean = sanitizeNestedValue(v, depth + 1);
      if (clean !== undefined) out[k] = clean;
    }
    return out;
  }
  return undefined;
}

function pickAllowlisted(
  doc: Record<string, any>,
  allowedKeys: readonly string[]
): Record<string, any> {
  const out: Record<string, any> = {};
  for (const key of allowedKeys) {
    if (!(key in doc)) continue;
    const raw = doc[key];
    if (raw === undefined) continue;
    if (URL_KEYS.has(key)) {
      const safeUrl = sanitizePublicUrlOrPath(raw);
      if (safeUrl !== undefined) out[key] = safeUrl;
      continue;
    }
    const clean = sanitizeNestedValue(raw, 0);
    if (clean !== undefined) out[key] = clean;
  }
  return out;
}

function isDisallowedPaidOrPrivateDoc(doc: Record<string, any>): boolean {
  if (!doc || typeof doc !== 'object') return true;
  if (typeof doc.id !== 'string' || !doc.id.trim()) return true;
  if (doc.organizationId) return true;
  if (doc.isPremium === true || doc.premium === true) return true;
  if (doc.isPaid === true || doc.paid === true) return true;
  if (doc.private === true || doc.isPrivate === true) return true;
  if (doc.visibilityMode === 'private' || doc.visibilityMode === 'organization') return true;
  return false;
}

export function sanitizePublicCategory(doc: Record<string, any>): Record<string, any> | null {
  if (isDisallowedPaidOrPrivateDoc(doc)) return null;
  if (doc.status !== 'published') return null;
  return pickAllowlisted(doc, CATEGORY_ALLOWED_KEYS);
}

export function sanitizePublicExam(doc: Record<string, any>): Record<string, any> | null {
  if (isDisallowedPaidOrPrivateDoc(doc)) return null;
  if (doc.status !== 'published') return null;
  return pickAllowlisted(doc, EXAM_ALLOWED_KEYS);
}

export function sanitizePublicSlimPaper(doc: Record<string, any>): Record<string, any> | null {
  if (isDisallowedPaidOrPrivateDoc(doc)) return null;
  if (doc.status !== 'published') return null;
  if (!doc.publishedVersionNumber && doc.__catalogSummary !== true) return null;
  const out = pickAllowlisted(doc, PAPER_SUMMARY_ALLOWED_KEYS);
  out.status = 'published';
  out.__catalogSummary = true;
  const mode = getDemoSelectionMode(out);
  if (mode) {
    out.examMode = mode;
    out.mode = mode;
  } else {
    delete out.examMode;
    delete out.mode;
  }
  if (out.isFreeDemo === false || out.locked === true || out.accessTier === 'pass') {
    delete out.pdfUrl;
    delete out.externalPdfUrl;
    delete out.pdfFileName;
    delete out.pdfSizeBytes;
    out.allowPdfDownload = false;
  }
  return out;
}

export function sanitizePublicSlimMock(doc: Record<string, any>): Record<string, any> | null {
  if (isDisallowedPaidOrPrivateDoc(doc)) return null;
  if (doc.status !== 'published') return null;
  if (!doc.publishedVersionNumber && doc.__catalogSummary !== true) return null;
  const out = pickAllowlisted(doc, MOCK_SUMMARY_ALLOWED_KEYS);
  out.status = 'published';
  out.__catalogSummary = true;
  return out;
}

export function sanitizePublicPlatformSettings(
  doc: Record<string, any> | null | undefined
): Record<string, any> | null {
  if (!doc || typeof doc !== 'object') return null;
  const out = pickAllowlisted(doc, SETTINGS_ALLOWED_KEYS);
  return Object.keys(out).length > 0 ? out : null;
}

export function sanitizePublicCatalogPayload(
  payload: Partial<SanitizedPublicCatalogPayload> & Record<string, any>
): SanitizedPublicCatalogPayload {
  const categories = Array.isArray(payload.categories)
    ? payload.categories.map(sanitizePublicCategory).filter((x): x is Record<string, any> => x !== null)
    : [];
  const exams = Array.isArray(payload.exams)
    ? payload.exams.map(sanitizePublicExam).filter((x): x is Record<string, any> => x !== null)
    : [];
  const rawPyqPapers = Array.isArray(payload.pyqPapers)
    ? payload.pyqPapers.map(sanitizePublicSlimPaper).filter((x): x is Record<string, any> => x !== null)
    : [];
  const rawCbtPapers = Array.isArray(payload.cbtPapers)
    ? payload.cbtPapers.map(sanitizePublicSlimPaper).filter((x): x is Record<string, any> => x !== null)
    : [];
  const demoIds = selectFreeDemoPaperIds([...rawPyqPapers, ...rawCbtPapers]);
  const pyqPapers = rawPyqPapers.map((p) =>
    applyTestPassAccessFlagsToSlimPaper(p, demoIds.has(String(p.id || '')))
  );
  const cbtPapers = rawCbtPapers.map((p) =>
    applyTestPassAccessFlagsToSlimPaper(p, demoIds.has(String(p.id || '')))
  );
  const mockTests = Array.isArray(payload.mockTests)
    ? payload.mockTests.map(sanitizePublicSlimMock).filter((x): x is Record<string, any> => x !== null)
    : [];
  const settings = sanitizePublicPlatformSettings(payload.settings);
  const catalogVersion =
    typeof payload.catalogVersion === 'number' && Number.isFinite(payload.catalogVersion)
      ? payload.catalogVersion
      : 0;
  const catalogUpdatedAt =
    typeof payload.catalogUpdatedAt === 'string' && payload.catalogUpdatedAt
      ? payload.catalogUpdatedAt
      : null;
  const generatedAt =
    typeof payload.generatedAt === 'string' && payload.generatedAt
      ? payload.generatedAt
      : new Date().toISOString();

  return {
    categories,
    exams,
    pyqPapers,
    cbtPapers,
    mockTests,
    settings,
    catalogVersion,
    catalogUpdatedAt,
    generatedAt,
  };
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export function computeCatalogContentHash(payload: SanitizedPublicCatalogPayload): string {
  const hashable = {
    categories: payload.categories,
    exams: payload.exams,
    pyqPapers: payload.pyqPapers,
    cbtPapers: payload.cbtPapers,
    mockTests: payload.mockTests,
    settings: payload.settings,
    catalogVersion: payload.catalogVersion,
    catalogUpdatedAt: payload.catalogUpdatedAt,
  };
  return createHash('sha256').update(stableStringify(hashable)).digest('hex');
}

export function shouldUpdateCatalogSnapshot(params: {
  existing: { contentHash: string; catalogVersion: number; snapshotAt: string } | null;
  incomingHash: string;
  incomingVersion: number;
  nowMs: number;
  minIntervalMs?: number;
}): SnapshotWriteDecision {
  const minIntervalMs = params.minIntervalMs ?? DEFAULT_SNAPSHOT_MIN_INTERVAL_MS;
  if (!params.existing) {
    return { write: true, reason: 'missing' };
  }
  if (params.existing.contentHash === params.incomingHash) {
    return { write: false, reason: 'unchanged' };
  }
  if (params.incomingVersion > params.existing.catalogVersion) {
    return { write: true, reason: 'version_bumped' };
  }
  const existingMs = Date.parse(params.existing.snapshotAt);
  if (!Number.isFinite(existingMs) || params.nowMs - existingMs >= minIntervalMs) {
    return { write: true, reason: 'interval_elapsed' };
  }
  return { write: false, reason: 'throttled' };
}

interface SnapshotMemo {
  contentHash: string;
  catalogVersion: number;
  snapshotAt: string;
}

let lastSnapshotMemo: SnapshotMemo | null = null;

export function resetPublicCatalogSnapshotMemoForTests(): void {
  lastSnapshotMemo = null;
}

function resolveBlobToken(explicit?: string | null): string | null {
  if (explicit === null) return null;
  const raw = explicit !== undefined ? explicit : process.env.BLOB_READ_WRITE_TOKEN;
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  return trimmed || null;
}

async function readStreamTextBounded(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number
): Promise<string | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder('utf-8').decode(merged);
}

/**
 * Reads and re-sanitizes the permanent private public-catalog snapshot from Vercel Blob.
 * Never returns blob URL, pathname, downloadUrl, or token. Returns null on any error/miss.
 */
export async function readPublicCatalogSnapshot(
  options: PublicCatalogSnapshotOptions = {}
): Promise<PublicCatalogSnapshotEnvelope | null> {
  const token = resolveBlobToken(options.blobToken);
  if (!token) return null;

  const getFn: BlobGetLike = options.getFn || (blobGet as unknown as BlobGetLike);
  const logger = options.logger || console;

  try {
    const result = await getFn(PUBLIC_CATALOG_SNAPSHOT_PATHNAME, {
      access: 'private',
      token,
      useCache: false,
    });
    if (!result || result.statusCode === 304 || !result.stream) {
      return null;
    }
    const text = await readStreamTextBounded(result.stream, MAX_SNAPSHOT_BYTES);
    if (!text) return null;

    const parsed = JSON.parse(text) as Partial<PublicCatalogSnapshotEnvelope>;
    if (
      !parsed ||
      parsed.schemaVersion !== PUBLIC_CATALOG_SNAPSHOT_SCHEMA_VERSION ||
      typeof parsed.snapshotAt !== 'string' ||
      !parsed.snapshotAt ||
      typeof parsed.contentHash !== 'string' ||
      !parsed.contentHash ||
      !parsed.payload ||
      typeof parsed.payload !== 'object'
    ) {
      return null;
    }

    const sanitizedPayload = sanitizePublicCatalogPayload(parsed.payload);
    const catalogVersion =
      typeof parsed.catalogVersion === 'number' && Number.isFinite(parsed.catalogVersion)
        ? parsed.catalogVersion
        : sanitizedPayload.catalogVersion;

    const envelope: PublicCatalogSnapshotEnvelope = {
      schemaVersion: PUBLIC_CATALOG_SNAPSHOT_SCHEMA_VERSION,
      snapshotAt: parsed.snapshotAt,
      contentHash: parsed.contentHash,
      catalogVersion,
      payload: sanitizedPayload,
    };

    lastSnapshotMemo = {
      contentHash: envelope.contentHash,
      catalogVersion: envelope.catalogVersion,
      snapshotAt: envelope.snapshotAt,
    };

    return envelope;
  } catch {
    logger.warn('Public catalog snapshot read failed; continuing without snapshot.');
    return null;
  }
}

/**
 * Throttled private snapshot writer. Never throws and never fails caller requests.
 */
export async function writePublicCatalogSnapshotIfNeeded(
  payload: SanitizedPublicCatalogPayload,
  options: PublicCatalogSnapshotOptions = {}
): Promise<SnapshotWriteResult> {
  const sanitized = sanitizePublicCatalogPayload(payload);
  const contentHash = computeCatalogContentHash(sanitized);

  const token = resolveBlobToken(options.blobToken);
  if (!token) {
    return { written: false, reason: 'unconfigured', contentHash };
  }

  const nowFn = options.nowFn || (() => Date.now());
  const nowMs = nowFn();
  const minIntervalMs = options.minIntervalMs ?? DEFAULT_SNAPSHOT_MIN_INTERVAL_MS;
  const putFn: BlobPutLike = options.putFn || (blobPut as unknown as BlobPutLike);
  const logger = options.logger || console;

  try {
    let existingMeta: SnapshotMemo | null = lastSnapshotMemo;
    if (!existingMeta) {
      const existing = await readPublicCatalogSnapshot(options);
      if (existing) {
        existingMeta = {
          contentHash: existing.contentHash,
          catalogVersion: existing.catalogVersion,
          snapshotAt: existing.snapshotAt,
        };
      }
    }

    const decision = shouldUpdateCatalogSnapshot({
      existing: existingMeta,
      incomingHash: contentHash,
      incomingVersion: sanitized.catalogVersion,
      nowMs,
      minIntervalMs,
    });

    if (!decision.write) {
      return {
        written: false,
        reason: decision.reason === 'unchanged' ? 'unchanged' : 'throttled',
        contentHash,
        snapshotAt: existingMeta?.snapshotAt,
      };
    }

    const snapshotAt = new Date(nowMs).toISOString();
    const envelope: PublicCatalogSnapshotEnvelope = {
      schemaVersion: PUBLIC_CATALOG_SNAPSHOT_SCHEMA_VERSION,
      snapshotAt,
      contentHash,
      catalogVersion: sanitized.catalogVersion,
      payload: sanitized,
    };

    const body = JSON.stringify(envelope);
    if (Buffer.byteLength(body, 'utf8') > MAX_SNAPSHOT_BYTES) {
      logger.warn('Public catalog snapshot skipped: payload exceeds size cap.');
      return { written: false, reason: 'write_error', contentHash };
    }

    await putFn(PUBLIC_CATALOG_SNAPSHOT_PATHNAME, body, {
      access: 'private',
      token,
      contentType: 'application/json',
      allowOverwrite: true,
      addRandomSuffix: false,
    });

    lastSnapshotMemo = {
      contentHash,
      catalogVersion: sanitized.catalogVersion,
      snapshotAt,
    };

    return {
      written: true,
      reason: 'written',
      contentHash,
      snapshotAt,
    };
  } catch {
    logger.warn('Public catalog snapshot write failed; serving live response normally.');
    return { written: false, reason: 'write_error', contentHash };
  }
}
