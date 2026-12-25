import { createHash } from 'node:crypto';
import { get as vercelBlobGet, put as vercelBlobPut } from '@vercel/blob';

export const PUBLIC_CATALOG_SNAPSHOT_PATHNAME = 'system-cache/public-catalog-snapshot.json';

export interface PublicCatalogPayloadLike {
  ok?: boolean;
  categories?: unknown[];
  exams?: unknown[];
  pyqPapers?: unknown[];
  cbtPapers?: unknown[];
  mockTests?: unknown[];
  settings?: Record<string, unknown> | null;
  catalogVersion?: number;
  catalogUpdatedAt?: string | null;
  generatedAt?: string;
  [key: string]: unknown;
}

export interface PublicCatalogSnapshot {
  version: 1;
  savedAt: string;
  contentHash: string;
  payload: PublicCatalogPayloadLike;
}

export interface PublicCatalogSnapshotDeps {
  blobToken?: string | null;
  getFn?: (pathname: string, options: {
    access: 'private';
    token: string;
  }) => Promise<{
    statusCode: number;
    stream: ReadableStream<Uint8Array> | null;
  } | null>;
  putFn?: (pathname: string, body: string, options: {
    access: 'private';
    addRandomSuffix: false;
    allowOverwrite: true;
    contentType: 'application/json';
    token: string;
  }) => Promise<unknown>;
  nowFn?: () => number;
  minIntervalMs?: number;
  logError?: (error: unknown) => void;
}

export type SnapshotWriteResult =
  | { written: true; savedAt: string; contentHash: string }
  | { written: false; reason: 'unconfigured' | 'unchanged_recent' | 'throttled' | 'failure' };

const CATEGORY_FIELDS = [
  'id', 'name', 'hindiName', 'slug', 'description', 'icon', 'color', 'order',
  'displayOrder', 'seoTitle', 'metaDescription', 'status', 'createdAt', 'updatedAt',
] as const;

const EXAM_FIELDS = [
  'id', 'name', 'englishName', 'hindiName', 'shortName', 'slug', 'categoryId',
  'description', 'status', 'order', 'displayOrder', 'icon', 'featuredImage', 'badge',
  'tags', 'supportedModes', 'subjects', 'defaultDurationMinutes', 'defaultMarkingCorrect',
  'defaultMarkingWrong', 'totalQuestions', 'seoTitle', 'metaDescription', 'createdAt', 'updatedAt',
] as const;

const PAPER_FIELDS = [
  'id', 'slug', 'examId', 'examSlug', 'examName', 'categoryId', 'paperType', 'examMode',
  'title', 'hindiTitle', 'englishTitle', 'paperCode', 'year', 'examDate', 'shift', 'language',
  'totalQuestions', 'totalMarks', 'durationMinutes', 'marksPerCorrect', 'negativeMarks',
  'optionsCount', 'optionLabels', 'droppedPolicy', 'sections', 'instructions', 'tags',
  'pdfSourceType', 'pdfUrl', 'externalPdfUrl', 'officialSourceUrl', 'sourceAttribution',
  'allowPdfDownload', 'pdfFileName', 'pdfPageCount', 'pdfSizeBytes', 'isDemonstration',
  'competitiveLocked', 'scoringMode', 'status', 'publishedVersionNumber', 'currentVersion',
  'canonicalPath', 'seoTitle', 'metaDescription', 'createdAt', 'updatedAt', '__catalogSummary',
] as const;

const MOCK_FIELDS = [
  'id', 'slug', 'examId', 'examSlug', 'examName', 'categoryId', 'mockType', 'title',
  'hindiTitle', 'englishTitle', 'subjects', 'chapters', 'topics', 'language', 'questionCount',
  'totalMarks', 'durationMinutes', 'marksPerCorrect', 'negativeMarks', 'droppedPolicy',
  'sections', 'visibilityMode', 'publishWindowStart', 'publishWindowEnd', 'officialSourceUrl',
  'sourceAttribution', 'tags', 'isDemonstration', 'competitiveLocked', 'scoringMode', 'status',
  'publishedVersionNumber', 'currentVersion', 'seoTitle', 'metaDescription', 'createdAt',
  'updatedAt', '__catalogSummary',
] as const;

const SETTINGS_FIELDS = [
  'siteTitle', 'tagline', 'defaultSeoTitle', 'defaultMetaDescription', 'canonicalBaseUrl',
  'supportEmail', 'announcementBanner', 'announcementEnabled', 'updatedAt',
  'catalogVersion', 'catalogUpdatedAt',
] as const;

const FORBIDDEN_KEYS = [
  'isPremium', 'premium', 'isPaid', 'paid', 'price', 'private', 'isPrivate',
  'organizationId', 'answerKey', 'solution', 'explanations',
  'questions', 'questionList', 'correctAnswer', 'token', 'secret', 'password',
  'apiKey', 'firebaseKey', 'accessToken', 'refreshToken', 'clientSecret', 'privateKey',
  'user', 'userId', 'ownerId', 'studentId', 'admin', 'uid', 'email',
] as const;

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function rejectForbiddenItem(item: Record<string, unknown>, requirePublished: boolean): boolean {
  if (item.isPremium === true || item.premium === true || item.isPaid === true || item.paid === true) return true;
  if (item.price !== undefined && item.price !== null && item.price !== 0 && item.price !== '') return true;
  if (item.private === true || item.isPrivate === true) return true;
  if (item.visibilityMode === 'private' || item.visibilityMode === 'organization') return true;
  if (typeof item.organizationId === 'string' && item.organizationId.trim()) return true;
  if ((requirePublished && item.status !== 'published') || item.status === 'draft' ||
    item.status === 'unpublished' || item.isPublished === false) return true;
  return false;
}

function sanitizeNested(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeNested).filter((item) => item !== undefined);
  if (!isObject(value)) return value;
  if (value.status === 'draft' || value.status === 'unpublished' ||
    value.visibilityMode === 'private' || value.visibilityMode === 'organization' ||
    value.private === true || value.isPrivate === true) return undefined;
  const forbidden = new Set(FORBIDDEN_KEYS.map((key) => key.toLowerCase()));
  const clean: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (forbidden.has(normalizedKey) ||
      /^(?:user|owner|student|admin|organization|private)/.test(normalizedKey) ||
      /(?:token|secret|password|apikey|firebasekey|answerkey|correctanswer|solution|explanation|questions?|email|phone)/.test(normalizedKey)) {
      continue;
    }
    const sanitized = sanitizeNested(nested);
    if (sanitized !== undefined) clean[key] = sanitized;
  }
  return clean;
}

function allowFields(
  item: unknown,
  fields: readonly string[],
  requirePublished = true
): Record<string, unknown> | null {
  if (!isObject(item) || rejectForbiddenItem(item, requirePublished)) return null;
  const out: Record<string, unknown> = {};
  for (const key of fields) {
    if (Object.prototype.hasOwnProperty.call(item, key)) out[key] = sanitizeNested(item[key]);
  }
  for (const key of FORBIDDEN_KEYS) delete out[key];
  return out;
}

function sanitizeList(
  value: unknown,
  fields: readonly string[]
): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  const out: Record<string, unknown>[] = [];
  for (const item of value) {
    const safe = allowFields(item, fields);
    if (safe) out.push(safe);
  }
  return out;
}

export function sanitizePublicCatalogPayload(input: unknown): PublicCatalogPayloadLike {
  const source = isObject(input) ? input : {};
  const settings = isObject(source.settings)
    ? allowFields(source.settings, SETTINGS_FIELDS, false)
    : null;

  return {
    ok: true,
    categories: sanitizeList(source.categories, CATEGORY_FIELDS),
    exams: sanitizeList(source.exams, EXAM_FIELDS),
    pyqPapers: sanitizeList(source.pyqPapers, PAPER_FIELDS),
    cbtPapers: sanitizeList(source.cbtPapers, PAPER_FIELDS),
    mockTests: sanitizeList(source.mockTests, MOCK_FIELDS),
    settings,
    catalogVersion: typeof source.catalogVersion === 'number' ? source.catalogVersion : 0,
    catalogUpdatedAt: typeof source.catalogUpdatedAt === 'string' ? source.catalogUpdatedAt : null,
    generatedAt: typeof source.generatedAt === 'string' ? source.generatedAt : new Date(0).toISOString(),
  };
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!isObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) out[key] = canonicalize(value[key]);
  return out;
}

export function computePublicCatalogContentHash(payload: unknown): string {
  const sanitized = sanitizePublicCatalogPayload(payload);
  return createHash('sha256').update(JSON.stringify(canonicalize(sanitized))).digest('hex');
}

export function shouldUpdateCatalogSnapshot(
  previous: PublicCatalogSnapshot | null,
  payload: unknown,
  nowMs: number,
  minIntervalMs = 30 * 60 * 1000
): boolean {
  if (!previous) return true;
  const previousTime = Date.parse(previous.savedAt);
  if (!Number.isFinite(previousTime)) return true;
  const hash = computePublicCatalogContentHash(payload);
  const unchangedAndRecent = hash === previous.contentHash && nowMs - previousTime < minIntervalMs;
  if (unchangedAndRecent) return false;
  return nowMs - previousTime >= minIntervalMs;
}

let memoizedSnapshotHash: string | null = null;
let memoizedSnapshotTime = 0;
let memoizedSnapshotLoaded = false;

export function resetPublicCatalogSnapshotMemoForTests(): void {
  memoizedSnapshotHash = null;
  memoizedSnapshotTime = 0;
  memoizedSnapshotLoaded = false;
}

export function isCatalogQuotaError(errorOrStatus: unknown, bodyText?: unknown): boolean {
  if (typeof errorOrStatus === 'number' && errorOrStatus === 429) return true;
  const status = typeof errorOrStatus === 'number' ? errorOrStatus : 0;
  const extra = typeof bodyText === 'string' ? bodyText : '';
  const source = errorOrStatus && typeof errorOrStatus === 'object'
    ? `${String((errorOrStatus as { code?: unknown }).code || '')} ${String((errorOrStatus as { message?: unknown }).message || '')}`
    : typeof errorOrStatus === 'string'
      ? errorOrStatus
      : '';
  const text = `${status ? `status ${status}` : ''} ${source} ${extra}`.toLowerCase();
  return text.includes('429') ||
    text.includes('resource-exhausted') ||
    text.includes('resource_exhausted') ||
    text.includes('quota exceeded') ||
    text.includes('quota limit exceeded') ||
    text.includes('free daily read units');
}

export async function readPublicCatalogSnapshot(
  deps: PublicCatalogSnapshotDeps = {}
): Promise<PublicCatalogSnapshot | null> {
  const token = deps.blobToken !== undefined
    ? deps.blobToken
    : (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
  if (!token) return null;
  const getFn = deps.getFn || vercelBlobGet as unknown as NonNullable<PublicCatalogSnapshotDeps['getFn']>;
  try {
    const result = await getFn(PUBLIC_CATALOG_SNAPSHOT_PATHNAME, {
      access: 'private',
      token,
    });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    const reader = result.stream.getReader();
    const chunks: Uint8Array[] = [];
    let done = false;
    while (!done) {
      const next = await reader.read();
      done = next.done;
      if (next.value) chunks.push(next.value);
    }
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    if (!isObject(parsed) || parsed.version !== 1 || typeof parsed.savedAt !== 'string' ||
      typeof parsed.contentHash !== 'string' || !isObject(parsed.payload)) return null;
    const payload = sanitizePublicCatalogPayload(parsed.payload);
    const expectedHash = computePublicCatalogContentHash(payload);
    if (parsed.contentHash !== expectedHash) return null;
    if (!Number.isFinite(Date.parse(parsed.savedAt))) return null;
    return {
      version: 1,
      savedAt: parsed.savedAt,
      contentHash: expectedHash,
      payload,
    };
  } catch {
    return null;
  }
}

export async function writePublicCatalogSnapshotIfNeeded(
  payload: unknown,
  deps: PublicCatalogSnapshotDeps = {}
): Promise<SnapshotWriteResult> {
  const token = deps.blobToken !== undefined
    ? deps.blobToken
    : (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
  if (!token) return { written: false, reason: 'unconfigured' };

  const nowFn = deps.nowFn || (() => Date.now());
  const nowMs = nowFn();
  const minIntervalMs = deps.minIntervalMs ?? 30 * 60 * 1000;
  const sanitized = sanitizePublicCatalogPayload(payload);
  const contentHash = computePublicCatalogContentHash(sanitized);

  if (!memoizedSnapshotLoaded) {
    const previous = await readPublicCatalogSnapshot(deps);
    memoizedSnapshotHash = previous?.contentHash || null;
    memoizedSnapshotTime = previous ? Date.parse(previous.savedAt) : 0;
    memoizedSnapshotLoaded = true;
  }

  const previous = memoizedSnapshotHash && memoizedSnapshotTime > 0
    ? {
        version: 1 as const,
        savedAt: new Date(memoizedSnapshotTime).toISOString(),
        contentHash: memoizedSnapshotHash,
        payload: {},
      }
    : null;
  if (!shouldUpdateCatalogSnapshot(previous, sanitized, nowMs, minIntervalMs)) {
    return {
      written: false,
      reason: memoizedSnapshotHash === contentHash ? 'unchanged_recent' : 'throttled',
    };
  }

  const putFn = deps.putFn || vercelBlobPut as unknown as NonNullable<PublicCatalogSnapshotDeps['putFn']>;
  const savedAt = new Date(nowMs).toISOString();
  const envelope: PublicCatalogSnapshot = {
    version: 1,
    savedAt,
    contentHash,
    payload: sanitized,
  };
  try {
    await putFn(PUBLIC_CATALOG_SNAPSHOT_PATHNAME, JSON.stringify(envelope), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      token,
    });
    memoizedSnapshotHash = contentHash;
    memoizedSnapshotTime = nowMs;
    memoizedSnapshotLoaded = true;
    return { written: true, savedAt, contentHash };
  } catch (error) {
    if (deps.logError) deps.logError(error);
    else console.error('Public catalog snapshot write failed:', error instanceof Error ? error.message : 'unknown error');
    return { written: false, reason: 'failure' };
  }
}
