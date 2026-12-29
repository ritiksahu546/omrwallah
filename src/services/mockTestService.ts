import {
  CBTPaperQuestionSnapshot,
  CBTPaperRecord,
  CBTPaperSectionConfig,
  QuestionBankRecord,
  QuestionDifficulty,
} from '../types/cbt';
import {
  AdminMockTestType,
  CustomMockTestRecord,
  CustomTestGenerationParams,
  DailyPracticeMockMeta,
  DifficultyMixConfig,
  MOCK_TYPE_LABELS,
  MockFilterType,
  MockPoolSummary,
  MockTestRecord,
  MockTestVersionSnapshot,
  MockValidationResult,
  getEffectiveMockType,
  getMockTypeBadgeLabel,
} from '../types/mock';
import { DEMO_FULL_LENGTH_MOCK_RECORD } from '../data/demoMockTest';
import { appendAuditLog, listExams, slugifyText } from './adminDataService';
import { listQuestions } from './questionBankService';
import { getCBTPaperById, snapshotQuestionForCBTPaper } from './cbtDataService';
import {
  getCachedMockTests,
  setCachedMockTests,
  writeMockTestToFirestore,
  deleteMockTestFromFirestore,
} from './cmsFirestoreService';

export const MOCK_STORAGE_KEYS = {
  mockTests: 'omrwallah_v23_isolated_mock_tests',
  customTestsPrefix: 'omrwallah_v23_private_custom_tests_',
} as const;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('Mock Test local storage write failed:', err);
  }
}

function cloneDeep<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function ensureDemoMockSeeded(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  const raw = localStorage.getItem(MOCK_STORAGE_KEYS.mockTests);
  if (!raw) {
    writeJson(MOCK_STORAGE_KEYS.mockTests, [DEMO_FULL_LENGTH_MOCK_RECORD]);
    return;
  }
  try {
    const list = JSON.parse(raw) as MockTestRecord[];
    if (Array.isArray(list)) {
      let migrated = false;
      const updated = list.map((m) => {
        if (
          m.id === DEMO_FULL_LENGTH_MOCK_RECORD.id ||
          m.slug === DEMO_FULL_LENGTH_MOCK_RECORD.slug ||
          (m.isDemonstration && typeof m.title === 'string' && m.title.includes('Full-Length'))
        ) {
          migrated = true;
          return {
            ...m,
            title: DEMO_FULL_LENGTH_MOCK_RECORD.title,
            hindiTitle: DEMO_FULL_LENGTH_MOCK_RECORD.hindiTitle,
            englishTitle: DEMO_FULL_LENGTH_MOCK_RECORD.englishTitle,
            seoTitle: DEMO_FULL_LENGTH_MOCK_RECORD.seoTitle,
            tags: DEMO_FULL_LENGTH_MOCK_RECORD.tags,
            versions: DEMO_FULL_LENGTH_MOCK_RECORD.versions,
          };
        }
        return m;
      });
      if (migrated) {
        writeJson(MOCK_STORAGE_KEYS.mockTests, updated);
      }
    }
  } catch {
    // Ignore parse error
  }
}

/**
 * Deterministic PRNG (Mulberry32) used so Daily Practice is reproducible per calendar day
 * and rotates cleanly across dates without mutating bank order.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStringToSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  const rand = mulberry32(hashStringToSeed(seedStr));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ============================================================================
// Published-Only Question Bank Pool Queries (NEVER silently includes Draft/Archived)
// ============================================================================

export interface QuestionPoolFilter {
  examId?: string;
  subjects?: string[];
  chapters?: string[];
  topics?: string[];
  difficulty?: QuestionDifficulty | 'All';
}

export function getPublishedQuestionPool(filter?: QuestionPoolFilter): QuestionBankRecord[] {
  const published = listQuestions({ status: 'published' });
  if (!filter) return published;

  return published.filter((q) => {
    if (filter.examId && filter.examId !== 'all' && q.examId !== filter.examId) return false;
    if (filter.subjects && filter.subjects.length > 0 && !filter.subjects.includes(q.subject)) {
      return false;
    }
    if (filter.chapters && filter.chapters.length > 0 && !filter.chapters.includes(q.chapter)) {
      return false;
    }
    if (filter.topics && filter.topics.length > 0 && !filter.topics.includes(q.topic)) {
      return false;
    }
    if (filter.difficulty && filter.difficulty !== 'All' && q.difficulty !== filter.difficulty) {
      return false;
    }
    return true;
  });
}

export function summarizeQuestionPool(filter?: QuestionPoolFilter): MockPoolSummary {
  const allMatchingScope = listQuestions().filter((q) => {
    if (filter?.examId && filter.examId !== 'all' && q.examId !== filter.examId) return false;
    if (filter?.subjects && filter.subjects.length > 0 && !filter.subjects.includes(q.subject)) {
      return false;
    }
    if (filter?.chapters && filter.chapters.length > 0 && !filter.chapters.includes(q.chapter)) {
      return false;
    }
    if (filter?.topics && filter.topics.length > 0 && !filter.topics.includes(q.topic)) {
      return false;
    }
    if (filter?.difficulty && filter.difficulty !== 'All' && q.difficulty !== filter.difficulty) {
      return false;
    }
    return true;
  });

  const published = allMatchingScope.filter((q) => q.status === 'published');
  const draft = allMatchingScope.filter((q) => q.status === 'draft');
  const archived = allMatchingScope.filter((q) => q.status === 'archived');

  const byDifficulty: Record<QuestionDifficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
  for (const q of published) {
    byDifficulty[q.difficulty] = (byDifficulty[q.difficulty] || 0) + 1;
  }

  return {
    publishedCount: published.length,
    draftCount: draft.length,
    archivedCount: archived.length,
    byDifficulty,
    subjects: Array.from(new Set(published.map((q) => q.subject))).sort(),
    chapters: Array.from(new Set(published.map((q) => q.chapter).filter(Boolean))).sort(),
    topics: Array.from(new Set(published.map((q) => q.topic).filter(Boolean))).sort(),
  };
}

/**
 * Auto-groups ordered snapshots into contiguous subject sections so any mock
 * (Full-Length, Subject-Wise, Chapter-Wise, Topic-Wise, Daily, Custom) has
 * accurate section tabs and section-wise scoring breakdowns.
 */
export function buildContiguousSectionsFromQuestions(
  questions: CBTPaperQuestionSnapshot[],
  defaultMarks: number,
  defaultNeg: number
): { sections: CBTPaperSectionConfig[]; questions: CBTPaperQuestionSnapshot[] } {
  if (questions.length === 0) {
    return { sections: [], questions: [] };
  }

  // Group by subject preserving first-seen subject order
  const subjectOrder: string[] = [];
  const grouped = new Map<string, CBTPaperQuestionSnapshot[]>();
  for (const q of questions) {
    const sub = (q.subject || 'General').trim() || 'General';
    if (!grouped.has(sub)) {
      subjectOrder.push(sub);
      grouped.set(sub, []);
    }
    grouped.get(sub)!.push(q);
  }

  const sections: CBTPaperSectionConfig[] = [];
  const orderedQuestions: CBTPaperQuestionSnapshot[] = [];
  let cursor = 1;

  subjectOrder.forEach((sub, idx) => {
    const items = grouped.get(sub) || [];
    const secId = `mock-sec-${idx + 1}-${slugifyText(sub).slice(0, 20) || 'part'}`;
    const startQ = cursor;
    const endQ = cursor + items.length - 1;
    const first = items[0];
    const secMarks = first?.marks > 0 ? first.marks : defaultMarks;
    const secNeg =
      typeof first?.negativeMarks === 'number' && first.negativeMarks <= 0
        ? first.negativeMarks
        : defaultNeg;

    sections.push({
      id: secId,
      name: sub,
      subject: sub,
      startQ,
      endQ,
      marksPerCorrect: secMarks,
      negativeMarks: secNeg,
    });

    items.forEach((q) => {
      orderedQuestions.push({
        ...q,
        questionNo: cursor++,
        sectionId: secId,
      });
    });
  });

  return { sections, questions: orderedQuestions };
}

/**
 * Builds detached question snapshots from matching PUBLISHED Question Bank items.
 */
export function buildMockQuestionsFromFilter(params: {
  filter: QuestionPoolFilter;
  count: number;
  marksPerCorrect: number;
  negativeMarks: number;
  seedKey?: string;
}): {
  questions: CBTPaperQuestionSnapshot[];
  sections: CBTPaperSectionConfig[];
  availablePublishedCount: number;
  hasDemoQuestions: boolean;
} {
  const pool = getPublishedQuestionPool(params.filter);
  const ordered = params.seedKey ? deterministicShuffle(pool, params.seedKey) : pool;
  const chosen = ordered.slice(0, Math.max(0, params.count));
  const rawSnaps = chosen.map((q, idx) =>
    snapshotQuestionForCBTPaper(q, idx + 1, 'mock-sec-1', {
      marks: params.marksPerCorrect,
      negativeMarks: params.negativeMarks,
    })
  );
  const { sections, questions } = buildContiguousSectionsFromQuestions(
    rawSnaps,
    params.marksPerCorrect,
    params.negativeMarks
  );
  return {
    questions,
    sections,
    availablePublishedCount: pool.length,
    hasDemoQuestions: chosen.some((q) => Boolean(q.isDemonstration)),
  };
}

/**
 * Reuses questions from an existing Published CBT paper as detached snapshots.
 */
export function buildMockQuestionsFromPaper(paperId: string): {
  ok: boolean;
  reason?: string;
  questions: CBTPaperQuestionSnapshot[];
  sections: CBTPaperSectionConfig[];
  paperTitle?: string;
  examId?: string;
  examSlug?: string;
  examName?: string;
  categoryId?: string;
  isDemonstration?: boolean;
} {
  const paper = getCBTPaperById(paperId);
  if (!paper) {
    return { ok: false, reason: 'Selected source CBT paper not found.', questions: [], sections: [] };
  }
  if (paper.status !== 'published') {
    return {
      ok: false,
      reason: `Source CBT paper "${paper.title}" is ${paper.status}. Only published papers can be reused for Mock Tests.`,
      questions: [],
      sections: [],
    };
  }
  return {
    ok: true,
    questions: cloneDeep(paper.questions),
    sections: cloneDeep(paper.sections),
    paperTitle: paper.title,
    examId: paper.examId,
    examSlug: paper.examSlug,
    examName: paper.examName,
    categoryId: paper.categoryId,
    isDemonstration: paper.isDemonstration,
  };
}

// ============================================================================
// Schedule / Visibility Check
// ============================================================================

export function isMockCurrentlyVisible(mock: MockTestRecord, nowMs: number = Date.now()): boolean {
  if (mock.visibilityMode !== 'scheduled') return true;
  if (mock.publishWindowStart) {
    const startMs = Date.parse(mock.publishWindowStart);
    if (Number.isFinite(startMs) && nowMs < startMs) return false;
  }
  if (mock.publishWindowEnd) {
    const endMs = Date.parse(mock.publishWindowEnd);
    if (Number.isFinite(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export function getMockScheduleBadge(
  mock: MockTestRecord,
  nowMs: number = Date.now()
): 'always' | 'live_window' | 'upcoming' | 'expired' {
  if (mock.visibilityMode !== 'scheduled') return 'always';
  if (mock.publishWindowStart) {
    const startMs = Date.parse(mock.publishWindowStart);
    if (Number.isFinite(startMs) && nowMs < startMs) return 'upcoming';
  }
  if (mock.publishWindowEnd) {
    const endMs = Date.parse(mock.publishWindowEnd);
    if (Number.isFinite(endMs) && nowMs > endMs) return 'expired';
  }
  return 'live_window';
}

// ============================================================================
// Admin CRUD, Strict Validation & Immutable Versioning
// ============================================================================

export function listAllMockTests(): MockTestRecord[] {
  ensureDemoMockSeeded();
  const rows = getCachedMockTests();
  return [...rows].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function getMockTestById(id: string): MockTestRecord | null {
  return listAllMockTests().find((m) => m.id === id) || null;
}

export function resolveImmutablePublishedMockTest(
  mock: MockTestRecord,
  nowMs: number = Date.now()
): MockTestRecord | null {
  if (mock.status !== 'published') return null;
  if (
    (mock as MockTestRecord & { __catalogSummary?: boolean }).__catalogSummary === true &&
    mock.publishedVersionNumber
  ) {
    if (!isMockCurrentlyVisible(mock, nowMs)) {
      return null;
    }
    return mock;
  }
  if (!mock.publishedVersionNumber || !Array.isArray(mock.versions) || mock.versions.length === 0) {
    return null;
  }
  const snap =
    mock.versions.find((v) => v.versionNumber === mock.publishedVersionNumber) ||
    mock.versions[mock.versions.length - 1];
  if (!snap) return null;

  const resolved: MockTestRecord = {
    ...mock,
    title: typeof snap.title === 'string' ? snap.title : '',
    hindiTitle: typeof snap.hindiTitle === 'string' ? snap.hindiTitle : '',
    englishTitle: typeof snap.englishTitle === 'string' ? snap.englishTitle : '',
    mockType: snap.mockType || mock.mockType,
    subjects: Array.isArray(snap.subjects) ? [...snap.subjects] : [],
    chapters: Array.isArray(snap.chapters) ? [...snap.chapters] : [],
    topics: Array.isArray(snap.topics) ? [...snap.topics] : [],
    language: snap.language || 'Bilingual',
    questionCount:
      typeof snap.questionCount === 'number'
        ? snap.questionCount
        : Array.isArray(snap.questions)
          ? snap.questions.length
          : 0,
    totalMarks: typeof snap.totalMarks === 'number' ? snap.totalMarks : 0,
    durationMinutes: typeof snap.durationMinutes === 'number' ? snap.durationMinutes : 60,
    marksPerCorrect: typeof snap.marksPerCorrect === 'number' ? snap.marksPerCorrect : 1,
    negativeMarks: typeof snap.negativeMarks === 'number' ? snap.negativeMarks : 0,
    droppedPolicy: snap.droppedPolicy,
    sections: Array.isArray(snap.sections) ? cloneDeep(snap.sections) : [],
    instructions: Array.isArray(snap.instructions) ? [...snap.instructions] : [],
    visibilityMode: snap.visibilityMode,
    publishWindowStart: snap.publishWindowStart,
    publishWindowEnd: snap.publishWindowEnd,
    officialSourceUrl: snap.officialSourceUrl,
    sourceAttribution: typeof snap.sourceAttribution === 'string' ? snap.sourceAttribution : '',
    questions: Array.isArray(snap.questions) ? cloneDeep(snap.questions) : [],
  };

  if (
    mock.id === DEMO_FULL_LENGTH_MOCK_RECORD.id ||
    mock.slug === DEMO_FULL_LENGTH_MOCK_RECORD.slug ||
    (mock.isDemonstration &&
      ((resolved.title || '').includes('Full-Length') ||
        (typeof snap.title === 'string' && snap.title.includes('Full-Length'))))
  ) {
    resolved.title = DEMO_FULL_LENGTH_MOCK_RECORD.title;
    resolved.hindiTitle = DEMO_FULL_LENGTH_MOCK_RECORD.hindiTitle;
    resolved.englishTitle = DEMO_FULL_LENGTH_MOCK_RECORD.englishTitle;
    resolved.seoTitle = DEMO_FULL_LENGTH_MOCK_RECORD.seoTitle;
  }

  if (!isMockCurrentlyVisible(resolved, nowMs)) {
    return null;
  }
  return resolved;
}

export function listPublishedMockTests(filters?: {
  examSlug?: string;
  subject?: string;
  mockType?: MockFilterType | 'all';
  search?: string;
  nowMs?: number;
}): MockTestRecord[] {
  const nowMs = filters?.nowMs ?? Date.now();
  const all = listAllMockTests();
  const published = all
    .map((m) => resolveImmutablePublishedMockTest(m, nowMs))
    .filter((m): m is MockTestRecord => m !== null);

  return published.filter((m) => {
    if (filters?.examSlug && m.examSlug !== filters.examSlug) return false;
    if (
      filters?.subject &&
      filters.subject !== 'All' &&
      !(Array.isArray(m.subjects) ? m.subjects : []).some(
        (s) => typeof s === 'string' && s.toLowerCase() === filters.subject!.toLowerCase()
      )
    ) {
      return false;
    }
    if (
      filters?.mockType &&
      filters.mockType !== 'all' &&
      getEffectiveMockType(m) !== filters.mockType
    ) {
      return false;
    }
    if (filters?.search && filters.search.trim()) {
      const needle = filters.search.trim().toLowerCase();
      const hay = [
        m.title,
        m.hindiTitle,
        m.englishTitle,
        m.examName,
        MOCK_TYPE_LABELS[m.mockType],
        getMockTypeBadgeLabel(m),
        ...(Array.isArray(m.subjects) ? m.subjects : []),
        ...(Array.isArray(m.chapters) ? m.chapters : []),
        ...(Array.isArray(m.topics) ? m.topics : []),
        ...(Array.isArray(m.tags) ? m.tags : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const squash = (s: string) => s.toLowerCase().replace(/[\s\-_]+/g, '');
      if (!(hay.includes(needle) || squash(hay).includes(squash(needle)))) return false;
    }
    return true;
  });
}

export function getPublishedMockTestBySlug(
  examSlug: string,
  mockSlug: string,
  nowMs: number = Date.now()
): MockTestRecord | null {
  return (
    listPublishedMockTests({ examSlug, nowMs }).find((m) => m.slug === mockSlug) || null
  );
}

/**
 * Strict pre-publish validation:
 * - Blocks if question pool / attached published questions < configured questionCount
 * - Blocks if ANY question sourced from Question Bank is currently Draft, Archived, or missing
 *   (NEVER silently includes Draft/Archived questions!)
 * - Validates sections, marking rules, and scheduled publish window
 */
export function validateMockTestBeforePublish(mock: MockTestRecord): MockValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const nonPublishedQuestionIds: string[] = [];

  if (!(mock.title || '').trim()) errors.push('Mock test title is required.');
  if (!(mock.examId || '').trim() || !(mock.examSlug || '').trim()) {
    errors.push('Exam selection is required.');
  }
  if (!Number.isFinite(mock.questionCount) || mock.questionCount < 1) {
    errors.push('Configured question count must be at least 1.');
  }
  if (!Number.isFinite(mock.durationMinutes) || mock.durationMinutes < 1) {
    errors.push('Duration must be at least 1 minute.');
  }
  if (!Number.isFinite(mock.marksPerCorrect) || mock.marksPerCorrect <= 0) {
    errors.push('Marks per correct answer must be greater than 0.');
  }
  if (!Number.isFinite(mock.negativeMarks) || mock.negativeMarks > 0) {
    errors.push('Negative marks must be 0 or negative (e.g. -0.5).');
  }

  // Validate schedule window if scheduled
  if (mock.visibilityMode === 'scheduled') {
    if (!mock.publishWindowStart && !mock.publishWindowEnd) {
      errors.push('Scheduled visibility requires a start date/time and/or end date/time.');
    } else if (mock.publishWindowStart && mock.publishWindowEnd) {
      const startMs = Date.parse(mock.publishWindowStart);
      const endMs = Date.parse(mock.publishWindowEnd);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
        errors.push('Scheduled publish window dates must be valid timestamps.');
      } else if (endMs <= startMs) {
        errors.push('Scheduled publish window end time must be after start time.');
      }
    }
  }

  // Verify Question Bank status for every referenced question — NEVER allow Draft/Archived!
  const allBankQuestions = listQuestions();
  const bankById = new Map<string, QuestionBankRecord>();
  allBankQuestions.forEach((q) => bankById.set(q.id, q));

  const questions = Array.isArray(mock.questions) ? mock.questions : [];
  let publishedQuestionCount = 0;

  questions.forEach((q, idx) => {
    const qNo = idx + 1;
    if (q.sourceQuestionId) {
      const bankRec = bankById.get(q.sourceQuestionId);
      if (!bankRec) {
        // Only flag missing bank record if NOT reusing an already-published CBT paper snapshot
        if (mock.sourceMode !== 'paper_reuse') {
          nonPublishedQuestionIds.push(q.sourceQuestionId);
          errors.push(
            `Q${qNo} (${q.sourceQuestionId}): Question no longer exists in the Central Question Bank.`
          );
        } else {
          publishedQuestionCount++;
        }
      } else if (bankRec.status !== 'published') {
        nonPublishedQuestionIds.push(bankRec.id);
        errors.push(
          `Q${qNo} (${bankRec.id}): Cannot publish mock test containing ${bankRec.status.toUpperCase()} question. Publish or remove it first.`
        );
      } else {
        publishedQuestionCount++;
      }
    } else {
      publishedQuestionCount++;
    }

    if (!(q.questionEn || '').trim() && !(q.questionHi || '').trim()) {
      errors.push(`Q${qNo}: Question text (English or Hindi) is required.`);
    }
    if (!Array.isArray(q.options) || q.options.length < 2) {
      errors.push(`Q${qNo}: At least 2 options are required.`);
    }
    if (!q.isDropped && (!Array.isArray(q.correctAnswers) || q.correctAnswers.length === 0)) {
      errors.push(`Q${qNo}: Correct answer is required (or mark Dropped).`);
    }
  });

  // Pool-size check: block if fewer valid published questions than configured questionCount
  if (questions.length < mock.questionCount) {
    const matchingPool = getPublishedQuestionPool({
      examId: mock.examId,
      subjects: mock.subjects,
      chapters: mock.chapters,
      topics: mock.topics,
    });
    errors.push(
      `Insufficient published question pool: configured for ${mock.questionCount} questions, but only ${questions.length} attached (${matchingPool.length} published question(s) currently match this exam/scope in the Question Bank). Reduce question count or publish more matching questions.`
    );
  } else if (publishedQuestionCount < mock.questionCount) {
    errors.push(
      `Only ${publishedQuestionCount} of ${mock.questionCount} configured questions are Published in the Question Bank. Draft and Archived questions cannot be published in a mock test.`
    );
  }

  // Validate sections cover 1..N without overlap
  if (Array.isArray(mock.sections) && mock.sections.length > 0 && questions.length > 0) {
    const sorted = [...mock.sections].sort((a, b) => a.startQ - b.startQ);
    let expectedStart = 1;
    for (const sec of sorted) {
      if (sec.startQ > sec.endQ) {
        errors.push(`Section "${sec.name}": Start Q (${sec.startQ}) exceeds End Q (${sec.endQ}).`);
      }
      if (sec.startQ < expectedStart) {
        errors.push(`Section "${sec.name}" overlaps with a previous section.`);
      } else if (sec.startQ > expectedStart) {
        errors.push(`Gap in sections between Q${expectedStart} and Q${sec.startQ - 1}.`);
      }
      expectedStart = sec.endQ + 1;
    }
    if (expectedStart - 1 !== questions.length) {
      errors.push(
        `Sections end at Q${expectedStart - 1}, which does not match attached question count (${questions.length}).`
      );
    }
  }

  if (mock.isDemonstration && !(mock.sourceAttribution || '').toLowerCase().includes('demonstration')) {
    warnings.push('Demonstration mock tests should include a "Demonstration / Sample" note in attribution.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    publishedQuestionCount,
    nonPublishedQuestionIds,
  };
}

export function saveMockTestDraft(
  input: Omit<
    MockTestRecord,
    'id' | 'createdAt' | 'updatedAt' | 'currentVersion' | 'versions' | 'status'
  > & { id?: string; status?: MockTestRecord['status'] },
  actor: { uid: string; email: string }
): MockTestRecord {
  const all = listAllMockTests();
  const now = new Date().toISOString();
  const existing = input.id ? all.find((m) => m.id === input.id) : undefined;

  const cleanSlug =
    slugifyText(input.slug || input.title) || `mock-test-${Date.now().toString(36)}`;
  const negSigned = input.negativeMarks > 0 ? -Math.abs(input.negativeMarks) : input.negativeMarks;

  const normalizedQuestions = (input.questions || []).map((q, idx) => ({
    ...q,
    questionNo: idx + 1,
    negativeMarks: q.negativeMarks > 0 ? -Math.abs(q.negativeMarks) : q.negativeMarks,
  }));

  const computedTotalMarks =
    normalizedQuestions.length > 0
      ? Number(
          normalizedQuestions
            .reduce((acc, q) => acc + (q.marks > 0 ? q.marks : input.marksPerCorrect), 0)
            .toFixed(2)
        )
      : Number((input.questionCount * input.marksPerCorrect).toFixed(2));

  const record: MockTestRecord = existing
    ? {
        ...existing,
        ...input,
        id: existing.id,
        slug: cleanSlug,
        negativeMarks: negSigned === 0 ? 0 : negSigned,
        totalMarks: computedTotalMarks,
        canonicalPath: input.canonicalPath || `/mock-tests/${input.examSlug}/${cleanSlug}`,
        questions: normalizedQuestions,
        // Preserve live status & frozen versions while updating working draft
        status: existing.status,
        currentVersion: existing.currentVersion,
        publishedVersionNumber: existing.publishedVersionNumber,
        versions: existing.versions,
        createdAt: existing.createdAt,
        updatedAt: now,
      }
    : {
        ...input,
        id: input.id || `mock-${cleanSlug}-${Date.now().toString(36).slice(-4)}`,
        slug: cleanSlug,
        negativeMarks: negSigned === 0 ? 0 : negSigned,
        totalMarks: computedTotalMarks,
        canonicalPath: input.canonicalPath || `/mock-tests/${input.examSlug}/${cleanSlug}`,
        questions: normalizedQuestions,
        status: 'draft',
        currentVersion: 0,
        versions: [],
        createdAt: now,
        updatedAt: now,
      };

  const next = existing
    ? all.map((m) => (m.id === record.id ? record : m))
    : [record, ...all];
  setCachedMockTests(next);

  // Persist to Firestore backend
  writeMockTestToFirestore(record, actor).catch((err) => {
    console.warn('Firestore mock test draft write failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: existing ? 'mock_test.update' : 'mock_test.create',
    entityType: 'mock_test',
    entityId: record.id,
    summary: `${existing ? 'Updated' : 'Created'} ${MOCK_TYPE_LABELS[record.mockType]} draft "${record.title}" (${record.questions.length}/${record.questionCount} Qs)`,
  });

  return record;
}

export function publishMockTest(
  mockId: string,
  actor: { uid: string; email: string }
): { ok: boolean; mock?: MockTestRecord; validation: MockValidationResult } {
  const all = listAllMockTests();
  const target = all.find((m) => m.id === mockId);
  if (!target) {
    return {
      ok: false,
      validation: {
        valid: false,
        errors: ['Mock test not found.'],
        warnings: [],
        publishedQuestionCount: 0,
        nonPublishedQuestionIds: [],
      },
    };
  }

  const validation = validateMockTestBeforePublish(target);
  if (!validation.valid) {
    return { ok: false, validation };
  }

  const now = new Date().toISOString();
  const nextVersion = (target.currentVersion || 0) + 1;
  const snapshot: MockTestVersionSnapshot = {
    versionNumber: nextVersion,
    publishedAt: now,
    publishedByUid: actor.uid,
    publishedByEmail: actor.email,
    title: target.title,
    hindiTitle: target.hindiTitle,
    englishTitle: target.englishTitle,
    mockType: target.mockType,
    subjects: [...target.subjects],
    chapters: [...target.chapters],
    topics: [...target.topics],
    language: target.language,
    questionCount: target.questions.length,
    totalMarks: target.totalMarks,
    durationMinutes: target.durationMinutes,
    marksPerCorrect: target.marksPerCorrect,
    negativeMarks: target.negativeMarks,
    droppedPolicy: target.droppedPolicy,
    sections: cloneDeep(target.sections),
    instructions: [...target.instructions],
    visibilityMode: target.visibilityMode,
    publishWindowStart: target.publishWindowStart,
    publishWindowEnd: target.publishWindowEnd,
    officialSourceUrl: target.officialSourceUrl,
    sourceAttribution: target.sourceAttribution,
    questions: cloneDeep(target.questions),
  };

  const updated: MockTestRecord = {
    ...target,
    status: 'published',
    currentVersion: nextVersion,
    publishedVersionNumber: nextVersion,
    versions: [...(target.versions || []), snapshot],
    publishedAt: now,
    updatedAt: now,
  };

  const next = all.map((m) => (m.id === mockId ? updated : m));
  setCachedMockTests(next);

  // Persist published mock test to Firestore backend
  writeMockTestToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore mock test publish failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'mock_test.publish',
    entityType: 'mock_test',
    entityId: updated.id,
    summary: `Published immutable v${nextVersion} of ${MOCK_TYPE_LABELS[updated.mockType]} "${updated.title}" (${updated.questions.length} Qs)`,
  });

  return { ok: true, mock: updated, validation };
}

export function unpublishMockTest(
  mockId: string,
  actor: { uid: string; email: string }
): MockTestRecord | null {
  const all = listAllMockTests();
  const target = all.find((m) => m.id === mockId);
  if (!target) return null;

  const updated: MockTestRecord = {
    ...target,
    status: 'draft',
    updatedAt: new Date().toISOString(),
  };

  const next = all.map((m) => (m.id === mockId ? updated : m));
  setCachedMockTests(next);

  // Persist unpublish to Firestore backend
  writeMockTestToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore mock test unpublish failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'mock_test.unpublish',
    entityType: 'mock_test',
    entityId: updated.id,
    summary: `Unpublished mock test "${updated.title}" back to draft`,
  });

  return updated;
}

export function archiveMockTest(
  mockId: string,
  actor: { uid: string; email: string }
): MockTestRecord | null {
  const all = listAllMockTests();
  const target = all.find((m) => m.id === mockId);
  if (!target) return null;

  const updated: MockTestRecord = {
    ...target,
    status: 'archived',
    updatedAt: new Date().toISOString(),
  };

  const next = all.map((m) => (m.id === mockId ? updated : m));
  setCachedMockTests(next);

  // Persist archive to Firestore backend
  writeMockTestToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore mock test archive failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'mock_test.archive',
    entityType: 'mock_test',
    entityId: updated.id,
    summary: `Archived mock test "${updated.title}" (historical snapshots preserved)`,
  });

  return updated;
}

export function deleteDraftMockTest(
  mockId: string,
  actor: { uid: string; email: string }
): { ok: boolean; reason?: string } {
  const all = listAllMockTests();
  const target = all.find((m) => m.id === mockId);
  if (!target) return { ok: false, reason: 'Mock test not found.' };
  if ((target.versions || []).length > 0 || target.status === 'published') {
    return {
      ok: false,
      reason: 'Published or versioned mock tests cannot be hard-deleted. Use Archive instead.',
    };
  }

  const next = all.filter((m) => m.id !== mockId);
  setCachedMockTests(next);

  // Persist delete to Firestore backend
  deleteMockTestFromFirestore(mockId).catch((err) => {
    console.warn('Firestore mock test delete failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'mock_test.delete',
    entityType: 'mock_test',
    entityId: mockId,
    summary: `Deleted unpublished draft mock test "${target.title}"`,
  });

  return { ok: true };
}

// ============================================================================
// Daily Practice Generator (Fresh Short Test Surfaced Daily — Clearly Dated)
// ============================================================================

export function formatLocalDateKey(date: Date = new Date()): {
  dateKey: string;
  formattedDate: string;
} {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const dateKey = `${yyyy}-${mm}-${dd}`;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const formattedDate = `${dd} ${months[date.getMonth()]} ${yyyy}`;
  return { dateKey, formattedDate };
}

/**
 * Generates today's Daily Practice Test deterministically from published Question Bank items
 * (or uses an admin-published scheduled daily_practice mock if one matches today's window).
 * Clearly dated "Daily Practice — <today's date>" and labeled "Demonstration / Sample"
 * whenever demonstration questions are included. Never presented as official PYQ.
 */
export function getDailyPracticeMock(dateOverride?: Date): DailyPracticeMockMeta | null {
  const targetDate = dateOverride || new Date();
  const { dateKey, formattedDate } = formatLocalDateKey(targetDate);

  // First check if an admin explicitly published a scheduled daily_practice mock for today
  const adminDaily = listPublishedMockTests({
    mockType: 'daily_practice',
    nowMs: targetDate.getTime(),
  })[0];
  if (adminDaily) {
    const adminTitle = typeof adminDaily.title === 'string' ? adminDaily.title : 'Daily Practice';
    const datedTitle = adminTitle.includes(formattedDate)
      ? adminTitle
      : `Daily Practice — ${formattedDate} (${adminTitle})`;
    return {
      dateKey,
      formattedDate,
      mock: {
        ...adminDaily,
        title: datedTitle,
      },
    };
  }

  // Otherwise surface a fresh deterministic short test from published Question Bank questions
  const publishedPool = getPublishedQuestionPool();
  if (publishedPool.length === 0) return null;

  const dailyCount = Math.min(8, publishedPool.length);
  const shuffled = deterministicShuffle(publishedPool, `omrwallah-daily-${dateKey}`);
  const picked = shuffled.slice(0, dailyCount);
  const hasDemo = picked.some((q) => Boolean(q.isDemonstration));

  const rawSnaps = picked.map((q, idx) => snapshotQuestionForCBTPaper(q, idx + 1, 'daily-sec-1'));
  const { sections, questions } = buildContiguousSectionsFromQuestions(rawSnaps, 2, -0.5);
  const totalMarks = Number(
    questions.reduce((acc, q) => acc + (q.marks > 0 ? q.marks : 2), 0).toFixed(2)
  );
  const subjects = Array.from(new Set(questions.map((q) => q.subject)));
  const durationMinutes = Math.max(8, Math.ceil(questions.length * 1.25));

  const demoTag = hasDemo ? ' (Demonstration / Sample)' : '';
  const mock: MockTestRecord = {
    id: `mock-daily-${dateKey}`,
    title: `Daily Practice — ${formattedDate}${demoTag}`,
    hindiTitle: `दैनिक अभ्यास — ${formattedDate}`,
    englishTitle: `Daily Practice — ${formattedDate}`,
    mockType: 'daily_practice',
    categoryId: picked[0].categoryId,
    examId: picked[0].examId,
    examSlug: 'ssc-cgl',
    examName: picked[0].examName || 'Competitive Exam',
    subjects,
    chapters: Array.from(new Set(questions.map((q) => q.chapter).filter(Boolean))),
    topics: Array.from(new Set(questions.map((q) => q.topic).filter(Boolean))),
    sourceMode: 'question_bank_filter',
    questionCount: questions.length,
    totalMarks,
    durationMinutes,
    marksPerCorrect: 2,
    negativeMarks: -0.5,
    droppedPolicy: 'bonus_all',
    language: 'Bilingual',
    examMode: 'cbt',
    sections,
    instructions: [
      hasDemo
        ? `DAILY PRACTICE (${formattedDate}) — Demonstration / Sample questions generated from the published Question Bank (NOT an official exam PYQ).`
        : `DAILY PRACTICE (${formattedDate}) — Fresh short timed drill generated from the published Question Bank.`,
      `Contains ${questions.length} mixed-subject questions (${totalMarks} marks) in ${durationMinutes} minutes.`,
      'Use English / Hindi toggle per question and track status with the 5-state CBT palette.',
    ],
    visibilityMode: 'always',
    isDemonstration: hasDemo,
    officialSourceUrl: hasDemo ? 'https://ssc.gov.in/' : '',
    sourceAttribution: hasDemo
      ? 'Demonstration / Sample — Daily Practice generated from original published Question Bank items (Not an Official PYQ).'
      : 'Generated daily from published OMRWallah Question Bank items.',
    questions,
    slug: `daily-practice-${dateKey}`,
    seoTitle: `Daily Practice Test — ${formattedDate} (Free) | OMRWallah`,
    metaDescription: `Attempt OMRWallah Daily Practice for ${formattedDate} with instant scorecard and bilingual explanations.`,
    tags: ['Daily Practice', formattedDate, 'Free', ...(hasDemo ? ['Demonstration'] : [])],
    canonicalPath: '/mock-tests/daily',
    status: 'published',
    currentVersion: 1,
    publishedVersionNumber: 1,
    versions: [],
    createdAt: targetDate.toISOString(),
    updatedAt: targetDate.toISOString(),
    publishedAt: targetDate.toISOString(),
  };

  return { dateKey, formattedDate, mock };
}

// ============================================================================
// Private Student Custom Test Builder & Storage (NEVER in Public Library)
// ============================================================================

function getCustomTestsStorageKey(ownerScope: string): string {
  const safe = (ownerScope || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${MOCK_STORAGE_KEYS.customTestsPrefix}${safe}`;
}

export function listPrivateCustomTests(ownerScope: string = 'guest'): CustomMockTestRecord[] {
  const key = getCustomTestsStorageKey(ownerScope);
  const rows = readJson<CustomMockTestRecord[]>(key, []);
  return [...rows].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function getPrivateCustomTestById(
  customId: string,
  ownerScope: string = 'guest'
): CustomMockTestRecord | null {
  return listPrivateCustomTests(ownerScope).find((c) => c.id === customId) || null;
}

export function deletePrivateCustomTest(customId: string, ownerScope: string = 'guest'): boolean {
  const key = getCustomTestsStorageKey(ownerScope);
  const rows = listPrivateCustomTests(ownerScope);
  if (!rows.some((r) => r.id === customId)) return false;
  writeJson(
    key,
    rows.filter((r) => r.id !== customId)
  );
  return true;
}

/**
 * Generates a private student Custom Test strictly from matching PUBLISHED Question Bank items,
 * applying the requested difficulty mix (Easy/Medium/Hard percentages) and saving under the
 * student's private scope ('guest' or Firebase UID).
 */
export function generateCustomMockTest(params: CustomTestGenerationParams): {
  ok: boolean;
  customTest?: CustomMockTestRecord;
  error?: string;
  availableCount: number;
} {
  const requestedCount = Math.max(1, Math.min(200, Math.floor(params.questionCount || 10)));
  const durationMinutes = Math.max(1, Math.min(300, Math.floor(params.durationMinutes || 15)));

  const safeSubjects = Array.isArray(params.subjects) ? params.subjects : [];
  const safeTopics = Array.isArray(params.topics) ? params.topics : [];
  const matchingPool = getPublishedQuestionPool({
    examId: params.examId === 'all' ? undefined : params.examId,
    subjects: safeSubjects.length > 0 ? safeSubjects : undefined,
    topics: safeTopics.length > 0 ? safeTopics : undefined,
  });

  if (matchingPool.length === 0) {
    return {
      ok: false,
      availableCount: 0,
      error:
        'No published questions match your selected Exam, Subject(s), and Topic(s). Broaden your filters and try again.',
    };
  }

  if (matchingPool.length < requestedCount) {
    return {
      ok: false,
      availableCount: matchingPool.length,
      error: `Only ${matchingPool.length} published question(s) match your selected filters, which is fewer than the requested ${requestedCount}. Reduce question count to ${matchingPool.length} or broaden your filters.`,
    };
  }

  // Allocate by difficulty mix percentages
  const mix: DifficultyMixConfig = {
    Easy: Math.max(0, Number(params.difficultyMix.Easy) || 0),
    Medium: Math.max(0, Number(params.difficultyMix.Medium) || 0),
    Hard: Math.max(0, Number(params.difficultyMix.Hard) || 0),
  };
  const sumMix = mix.Easy + mix.Medium + mix.Hard;
  const normEasy = sumMix > 0 ? mix.Easy / sumMix : 1 / 3;
  const normMed = sumMix > 0 ? mix.Medium / sumMix : 1 / 3;

  const targetEasy = Math.round(requestedCount * normEasy);
  const targetMed = Math.round(requestedCount * normMed);
  const targetHard = Math.max(0, requestedCount - targetEasy - targetMed);

  const seedStr = `custom-${params.ownerScope}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const easyPool = deterministicShuffle(
    matchingPool.filter((q) => q.difficulty === 'Easy'),
    `${seedStr}-E`
  );
  const medPool = deterministicShuffle(
    matchingPool.filter((q) => q.difficulty === 'Medium'),
    `${seedStr}-M`
  );
  const hardPool = deterministicShuffle(
    matchingPool.filter((q) => q.difficulty === 'Hard'),
    `${seedStr}-H`
  );

  const chosen: QuestionBankRecord[] = [];
  const chosenIds = new Set<string>();

  const takeFrom = (arr: QuestionBankRecord[], n: number) => {
    for (const q of arr) {
      if (chosen.length >= requestedCount || n <= 0) break;
      if (!chosenIds.has(q.id)) {
        chosen.push(q);
        chosenIds.add(q.id);
        n--;
      }
    }
  };

  takeFrom(easyPool, targetEasy);
  takeFrom(medPool, targetMed);
  takeFrom(hardPool, targetHard);

  // Fill any remainder if a requested difficulty bucket had fewer available questions
  if (chosen.length < requestedCount) {
    const leftovers = deterministicShuffle(
      matchingPool.filter((q) => !chosenIds.has(q.id)),
      `${seedStr}-fill`
    );
    takeFrom(leftovers, requestedCount - chosen.length);
  }

  const examRecord = listExams().find((e) => e.id === params.examId);
  const marksPerCorrect =
    typeof params.marksPerCorrect === 'number' && params.marksPerCorrect > 0
      ? params.marksPerCorrect
      : examRecord?.defaultMarkingCorrect || 2;
  const rawNeg =
    typeof params.negativeMarks === 'number'
      ? params.negativeMarks
      : examRecord?.defaultMarkingWrong ?? -0.5;
  const negativeMarks = rawNeg > 0 ? -Math.abs(rawNeg) : rawNeg;

  const rawSnaps = chosen.map((q, idx) =>
    snapshotQuestionForCBTPaper(q, idx + 1, 'custom-sec-1', {
      marks: marksPerCorrect,
      negativeMarks,
    })
  );
  const { sections, questions } = buildContiguousSectionsFromQuestions(
    rawSnaps,
    marksPerCorrect,
    negativeMarks
  );
  const totalMarks = Number(
    questions.reduce((acc, q) => acc + (q.marks > 0 ? q.marks : marksPerCorrect), 0).toFixed(2)
  );
  const hasDemo = chosen.some((q) => Boolean(q.isDemonstration));

  const examName = examRecord?.name || chosen[0].examName || 'Custom Practice';
  const examSlug = examRecord?.slug || 'ssc-cgl';
  const defaultTitle = `${examName} Custom Test (${questions.length} Qs)${
    hasDemo ? ' — Demonstration / Sample' : ''
  }`;

  const customTest: CustomMockTestRecord = {
    id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ownerScope: params.ownerScope || 'guest',
    title: params.title?.trim() || defaultTitle,
    examId: params.examId,
    examSlug,
    examName,
    selectedSubjects:
      safeSubjects.length > 0
        ? [...safeSubjects]
        : Array.from(new Set(questions.map((q) => q.subject))),
    selectedTopics:
      safeTopics.length > 0
        ? [...safeTopics]
        : Array.from(new Set(questions.map((q) => q.topic).filter(Boolean))),
    difficultyMix: mix,
    requestedCount,
    questionCount: questions.length,
    totalMarks,
    durationMinutes,
    marksPerCorrect,
    negativeMarks: negativeMarks === 0 ? 0 : negativeMarks,
    isDemonstration: hasDemo,
    sourceAttribution: hasDemo
      ? 'Private Custom Test generated from Demonstration / Sample published Question Bank items (Not an Official PYQ).'
      : 'Private Custom Test generated from published Question Bank items.',
    sections,
    questions,
    createdAt: new Date().toISOString(),
  };

  const key = getCustomTestsStorageKey(customTest.ownerScope);
  const existing = listPrivateCustomTests(customTest.ownerScope);
  writeJson(key, [customTest, ...existing].slice(0, 50));

  return {
    ok: true,
    customTest,
    availableCount: matchingPool.length,
  };
}

// ============================================================================
// Adapters to Phase 3 CBT Exam Workspace & Unified Scoring Engine
// ============================================================================

export function mockTestToCBTPaper(mock: MockTestRecord): CBTPaperRecord {
  const year = new Date(mock.publishedAt || mock.createdAt || Date.now()).getFullYear();
  return {
    id: mock.id,
    title: mock.title,
    hindiTitle: mock.hindiTitle,
    englishTitle: mock.englishTitle,
    categoryId: mock.categoryId,
    examId: mock.examId,
    examSlug: mock.examSlug,
    examName: mock.examName,
    paperType: mock.isDemonstration ? 'demonstration' : 'mock',
    isDemonstration: mock.isDemonstration,
    year,
    examDate: '',
    shift: getMockTypeBadgeLabel(mock),
    paperCode: mock.mockType.toUpperCase(),
    language: mock.language,
    examMode: 'cbt',
    totalQuestions: Array.isArray(mock.questions) ? mock.questions.length : (mock.questionCount ?? 0),
    totalMarks: mock.totalMarks,
    durationMinutes: mock.durationMinutes,
    marksPerCorrect: mock.marksPerCorrect,
    negativeMarks: mock.negativeMarks,
    droppedPolicy: mock.droppedPolicy,
    sections: Array.isArray(mock.sections) ? cloneDeep(mock.sections) : [],
    instructions: Array.isArray(mock.instructions) ? [...mock.instructions] : [],
    officialSourceUrl: mock.officialSourceUrl,
    sourceAttribution: mock.sourceAttribution || '',
    questions: Array.isArray(mock.questions) ? cloneDeep(mock.questions) : [],
    slug: mock.slug,
    seoTitle: mock.seoTitle,
    metaDescription: mock.metaDescription,
    tags: Array.isArray(mock.tags) ? [...mock.tags] : [],
    featuredImage: '',
    canonicalPath: mock.canonicalPath,
    status: mock.status,
    currentVersion: mock.currentVersion || 1,
    publishedVersionNumber: mock.publishedVersionNumber || 1,
    versions: [],
    createdAt: mock.createdAt,
    updatedAt: mock.updatedAt,
    publishedAt: mock.publishedAt,
  };
}

export function customTestToCBTPaper(custom: CustomMockTestRecord): CBTPaperRecord {
  const customQuestions = Array.isArray(custom.questions) ? custom.questions : [];
  return {
    id: custom.id,
    title: custom.title,
    hindiTitle: '',
    englishTitle: custom.title,
    categoryId: 'custom',
    examId: custom.examId,
    examSlug: custom.examSlug,
    examName: custom.examName,
    paperType: custom.isDemonstration ? 'demonstration' : 'mock',
    isDemonstration: custom.isDemonstration,
    year: new Date(custom.createdAt).getFullYear(),
    examDate: '',
    shift: 'Private Custom Test',
    paperCode: 'CUSTOM',
    language: 'Bilingual',
    examMode: 'cbt',
    totalQuestions: customQuestions.length,
    totalMarks: custom.totalMarks,
    durationMinutes: custom.durationMinutes,
    marksPerCorrect: custom.marksPerCorrect,
    negativeMarks: custom.negativeMarks,
    droppedPolicy: 'bonus_all',
    sections: cloneDeep(custom.sections),
    instructions: [
      custom.isDemonstration
        ? 'PRIVATE CUSTOM TEST — Built from Demonstration / Sample Question Bank items (NOT an official exam PYQ).'
        : 'PRIVATE CUSTOM TEST — Built from published Question Bank items based on your custom selections.',
      `Subjects: ${custom.selectedSubjects.join(', ')} | Questions: ${custom.questionCount} | Duration: ${custom.durationMinutes} min.`,
      `Marking: +${custom.marksPerCorrect} correct, ${custom.negativeMarks < 0 ? custom.negativeMarks : '0'} wrong, 0 unattempted.`,
      'This custom test is private to your session/account and is never shown in the public library.',
    ],
    officialSourceUrl: '',
    sourceAttribution: custom.sourceAttribution,
    questions: cloneDeep(custom.questions),
    slug: custom.id,
    seoTitle: `${custom.title} | OMRWallah`,
    metaDescription: 'Private student-generated custom mock test on OMRWallah.',
    tags: ['Custom Test', custom.examName],
    featuredImage: '',
    canonicalPath: '/mock-tests/custom',
    status: 'published',
    currentVersion: 1,
    publishedVersionNumber: 1,
    versions: [],
    createdAt: custom.createdAt,
    updatedAt: custom.createdAt,
    publishedAt: custom.createdAt,
  };
}
