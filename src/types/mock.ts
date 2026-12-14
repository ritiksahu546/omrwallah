import { PublicationStatus } from './admin';
import {
  CBTPaperQuestionSnapshot,
  CBTPaperSectionConfig,
  QuestionDifficulty,
} from './cbt';
import { DroppedQuestionPolicy, PaperLanguage } from './pyq';

export type MockTestType =
  | 'full_length'
  | 'subject_wise'
  | 'chapter_wise'
  | 'topic_wise'
  | 'daily_practice'
  | 'custom';

export type AdminMockTestType = Exclude<MockTestType, 'custom'>;

export type MockFilterType = AdminMockTestType | 'mini_mock';

export type MockVisibilityMode = 'always' | 'scheduled';

export type MockQuestionSourceMode =
  | 'question_bank_filter'
  | 'question_bank_manual'
  | 'paper_reuse';

export const MOCK_TYPE_LABELS: Record<MockTestType, string> = {
  full_length: 'Full-Length Mock',
  subject_wise: 'Subject-Wise Test',
  chapter_wise: 'Chapter-Wise Test',
  topic_wise: 'Topic-Wise Test',
  daily_practice: 'Daily Practice',
  custom: 'Custom Test',
};

export const MOCK_FILTER_TYPE_LABELS: Record<MockFilterType, string> = {
  full_length: MOCK_TYPE_LABELS.full_length,
  mini_mock: 'Mini Mock',
  subject_wise: MOCK_TYPE_LABELS.subject_wise,
  chapter_wise: MOCK_TYPE_LABELS.chapter_wise,
  topic_wise: MOCK_TYPE_LABELS.topic_wise,
  daily_practice: MOCK_TYPE_LABELS.daily_practice,
};

/**
 * Single source of truth for the count-derived effective mock type used by BOTH
 * card badges and /mock-tests type filtering.
 * Short (< 50 Qs), demonstration, or explicitly titled "Mini" mocks resolve to
 * 'mini_mock' rather than 'full_length', while genuinely full-length mocks keep 'full_length'.
 */
export function getEffectiveMockType(
  mock: Pick<MockTestRecord, 'mockType' | 'questionCount'> & {
    questions?: ReadonlyArray<unknown>;
    title?: string;
    isDemonstration?: boolean;
  }
): MockFilterType {
  if (mock.mockType !== 'full_length') {
    return mock.mockType;
  }
  const effectiveCount =
    Array.isArray(mock.questions) && mock.questions.length > 0
      ? mock.questions.length
      : mock.questionCount;
  const isMiniTitled = typeof mock.title === 'string' && /\bmini\b/i.test(mock.title);
  if (effectiveCount < 50 || Boolean(mock.isDemonstration) || isMiniTitled) {
    return 'mini_mock';
  }
  return 'full_length';
}

/**
 * Derives an accurate user-facing badge label for a mock test using the same
 * count-derived mock type as /mock-tests filtering.
 */
export function getMockTypeBadgeLabel(
  mock: Pick<MockTestRecord, 'mockType' | 'questionCount'> & {
    questions?: ReadonlyArray<unknown>;
    title?: string;
    isDemonstration?: boolean;
  }
): string {
  return MOCK_FILTER_TYPE_LABELS[getEffectiveMockType(mock)];
}

export interface MockTestVersionSnapshot {
  versionNumber: number;
  publishedAt: string;
  publishedByUid: string;
  publishedByEmail: string;
  title: string;
  hindiTitle: string;
  englishTitle: string;
  mockType: AdminMockTestType;
  subjects: string[];
  chapters: string[];
  topics: string[];
  language: PaperLanguage;
  questionCount: number;
  totalMarks: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number;
  droppedPolicy: DroppedQuestionPolicy;
  sections: CBTPaperSectionConfig[];
  instructions: string[];
  visibilityMode: MockVisibilityMode;
  publishWindowStart?: string;
  publishWindowEnd?: string;
  officialSourceUrl: string;
  sourceAttribution: string;
  questions: CBTPaperQuestionSnapshot[];
}

/**
 * Admin-managed Mock Test entity (isolated local test adapter in Phase 4;
 * maps cleanly to Firestore `mockTests/{mockTestId}`).
 */
export interface MockTestRecord {
  id: string;
  title: string;
  hindiTitle: string;
  englishTitle: string;
  mockType: AdminMockTestType;
  categoryId: string;
  examId: string;
  examSlug: string;
  examName: string;
  subjects: string[];
  chapters: string[];
  topics: string[];

  sourceMode: MockQuestionSourceMode;
  sourcePaperId?: string;

  /** Configured target question count (validated against published pool before publish) */
  questionCount: number;
  totalMarks: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number; // <= 0
  droppedPolicy: DroppedQuestionPolicy;
  language: PaperLanguage;
  examMode: 'cbt';

  sections: CBTPaperSectionConfig[];
  instructions: string[];

  visibilityMode: MockVisibilityMode;
  publishWindowStart?: string; // ISO string
  publishWindowEnd?: string; // ISO string

  isDemonstration: boolean;
  officialSourceUrl: string;
  sourceAttribution: string;

  /** Ordered working question snapshots (1..N) */
  questions: CBTPaperQuestionSnapshot[];

  // SEO
  slug: string;
  seoTitle: string;
  metaDescription: string;
  tags: string[];
  canonicalPath: string;

  // Publishing workflow & immutable versions
  status: PublicationStatus;
  currentVersion: number;
  publishedVersionNumber?: number;
  versions: MockTestVersionSnapshot[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface MockValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  publishedQuestionCount: number;
  nonPublishedQuestionIds: string[];
}

export interface DifficultyMixConfig {
  Easy: number; // percentage 0..100
  Medium: number;
  Hard: number;
}

/**
 * Student-generated private Custom Test (guest: stored locally; signed-in: scoped by uid).
 * NEVER appears in the public Mock Test library.
 */
export interface CustomMockTestRecord {
  id: string;
  /** 'guest' or Firebase user UID */
  ownerScope: string;
  title: string;
  examId: string;
  examSlug: string;
  examName: string;
  selectedSubjects: string[];
  selectedTopics: string[];
  difficultyMix: DifficultyMixConfig;
  requestedCount: number;
  questionCount: number;
  totalMarks: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number;
  isDemonstration: boolean;
  sourceAttribution: string;
  sections: CBTPaperSectionConfig[];
  questions: CBTPaperQuestionSnapshot[];
  createdAt: string;
}

export interface CustomTestGenerationParams {
  ownerScope: string;
  title?: string;
  examId: string;
  subjects: string[];
  topics: string[];
  difficultyMix: DifficultyMixConfig;
  questionCount: number;
  durationMinutes: number;
  marksPerCorrect?: number;
  negativeMarks?: number;
}

export interface DailyPracticeMockMeta {
  dateKey: string; // YYYY-MM-DD (local calendar day)
  formattedDate: string; // e.g. "07 Dec 2026"
  mock: MockTestRecord;
}

export interface MockPoolSummary {
  publishedCount: number;
  draftCount: number;
  archivedCount: number;
  byDifficulty: Record<QuestionDifficulty, number>;
  subjects: string[];
  chapters: string[];
  topics: string[];
}
