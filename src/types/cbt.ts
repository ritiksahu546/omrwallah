import { ExamMode, PublicationStatus } from './admin';
import {
  AnswerType,
  ContentLicenseType,
  CopyrightOwnership,
  DroppedQuestionPolicy,
  PaperLanguage,
  PaperType,
  RedistributionPermission,
} from './pyq';

export type { AnswerType };

export type QuestionType = 'single_correct' | 'multiple_correct' | 'true_false';

export type QuestionDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface QuestionOption {
  label: string; // 'A' | 'B' | 'C' | 'D' | 'E'
  textEn: string;
  textHi: string;
}

/**
 * Central Question Bank record (isolated local test adapter in Phase 3;
 * designed to map 1:1 to Firestore `questionBank/{questionId}`).
 */
export interface QuestionBankRecord {
  id: string;
  categoryId: string;
  examId: string;
  examName: string;
  subject: string;
  topic: string;
  chapter: string;
  questionEn: string;
  questionHi: string;
  questionType: QuestionType;
  /** Canonical answer model: 'single' (A-E), 'multi' (A|B any-of), or 'bonus' (ALL -> full marks to all) */
  answerType?: AnswerType;
  /** True when question is bonus/all-correct (ALL) */
  isBonus?: boolean;
  options: QuestionOption[];
  /** Uppercase option labels, e.g. ['A'], ['A', 'B'] (multi any-of), or all available options for bonus */
  correctAnswers: string[];
  explanationEn: string;
  explanationHi: string;
  difficulty: QuestionDifficulty;
  marks: number; // > 0
  negativeMarks: number; // <= 0, e.g. 0, -0.25, -0.5, -1
  tags: string[];
  sourceReference: string;
  status: PublicationStatus;
  isDemonstration?: boolean;
  importBatchId?: string;
  createdAt: string;
  updatedAt: string;
  createdByUid?: string;
  updatedByUid?: string;
}

/**
 * Immutable question snapshot embedded inside a CBT paper and frozen inside
 * every published CBTPaperVersionSnapshot so subsequent edits to the Central
 * Question Bank NEVER mutate or corrupt already-published CBT papers or
 * historical student attempts.
 */
export interface CBTPaperQuestionSnapshot {
  questionNo: number;
  sourceQuestionId?: string;
  sectionId: string;
  subject: string;
  topic: string;
  chapter: string;
  questionEn: string;
  questionHi: string;
  questionType: QuestionType;
  /** Canonical answer model: 'single' | 'multi' | 'bonus' */
  answerType?: AnswerType;
  /** True when question is bonus/all-correct (ALL) */
  isBonus?: boolean;
  options: QuestionOption[];
  correctAnswers: string[];
  isDropped?: boolean;
  bonusMarks?: number;
  explanationEn: string;
  explanationHi: string;
  difficulty: QuestionDifficulty;
  marks: number;
  negativeMarks: number; // <= 0
}

export interface CBTPaperSectionConfig {
  id: string;
  name: string;
  subject: string;
  startQ: number;
  endQ: number;
  marksPerCorrect: number;
  negativeMarks: number; // <= 0
}

export interface CBTPaperVersionSnapshot {
  versionNumber: number;
  publishedAt: string;
  publishedByUid: string;
  publishedByEmail: string;
  title: string;
  hindiTitle: string;
  englishTitle: string;
  paperCode: string;
  year: number;
  examDate: string;
  shift: string;
  language: PaperLanguage;
  examMode: ExamMode;
  totalQuestions: number;
  totalMarks: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number;
  droppedPolicy: DroppedQuestionPolicy;
  sections: CBTPaperSectionConfig[];
  instructions: string[];
  officialSourceUrl: string;
  sourceAttribution: string;
  copyrightOwnership?: CopyrightOwnership;
  permissionEvidence?: string;
  licenseType?: ContentLicenseType;
  redistributionPermission?: RedistributionPermission;
  questions: CBTPaperQuestionSnapshot[];
}

export interface CBTPaperRecord {
  id: string;
  title: string;
  hindiTitle: string;
  englishTitle: string;
  categoryId: string;
  examId: string;
  examSlug: string;
  examName: string;
  paperType: PaperType;
  isDemonstration: boolean;
  year: number;
  examDate: string;
  shift: string;
  paperCode: string;
  language: PaperLanguage;
  examMode: 'cbt';
  // Catalog content type (server-derived): 'key-only' = answer key + OMR
  // sheet only, question text nahi. Undefined = unknown.
  hasQuestionText?: boolean;
  contentType?: 'full' | 'key-only';

  totalQuestions: number;
  totalMarks: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number; // <= 0
  droppedPolicy: DroppedQuestionPolicy;
  sections: CBTPaperSectionConfig[];
  instructions: string[];
  officialSourceUrl: string;
  sourceAttribution: string;
  // Rights, Copyright & Redistribution Metadata
  copyrightOwnership?: CopyrightOwnership;
  permissionEvidence?: string;
  licenseType?: ContentLicenseType;
  redistributionPermission?: RedistributionPermission;

  /** Ordered working question snapshots (1..totalQuestions) */
  questions: CBTPaperQuestionSnapshot[];

  // SEO Fields
  slug: string;
  seoTitle: string;
  metaDescription: string;
  tags: string[];
  featuredImage: string;
  canonicalPath: string;

  // Competitive / Trusted Server-Side Scoring Governance (optional)
  competitiveLocked?: boolean;
  scoringMode?: 'client_practice' | 'server_only';

  // Publishing workflow & immutable versioning
  status: PublicationStatus;
  currentVersion: number;
  publishedVersionNumber?: number;
  versions: CBTPaperVersionSnapshot[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface CBTValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  questionCount: number;
}

/**
 * Standard Indian CBT (SSC / IBPS / NTA) 5-state Question Palette.
 */
export type CBTPaletteStatus =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked_for_review'
  | 'answered_and_marked';

export interface PersistedCBTSession {
  attemptId: string;
  paperId: string;
  paperVersion: number;
  status: 'in_progress' | 'completed';
  startedAt: number;
  deadlineAt: number;
  durationSeconds: number;
  /** Single-choice stored as 'A'; multiple-choice stored as sorted comma-separated 'A,C' */
  answers: Record<number, string>;
  visitedQuestions: number[];
  markedForReview: number[];
  currentQuestion: number;
  language: 'English' | 'Hindi';
  updatedAt: number;
}

export type BulkImportFormat = 'xlsx' | 'csv' | 'json' | 'txt';
export type BulkImportTarget = 'questions' | 'answer_key';

export interface BulkImportRowError {
  rowNumber: number;
  field?: string;
  reason: string;
}

export interface BulkImportPreviewRow<T> {
  rowNumber: number;
  valid: boolean;
  isDuplicate: boolean;
  duplicateReason?: string;
  errors: string[];
  data?: T;
  rawPreview: string;
}

export interface BulkImportPreviewResult<T> {
  format: BulkImportFormat;
  target: BulkImportTarget;
  totalRows: number;
  validRows: BulkImportPreviewRow<T>[];
  invalidRows: BulkImportPreviewRow<T>[];
  duplicateRows: BulkImportPreviewRow<T>[];
  errors: BulkImportRowError[];
  allRows: BulkImportPreviewRow<T>[];
  detectedColumns?: string[];
}

export interface BulkImportBatchRecord {
  id: string;
  target: BulkImportTarget;
  format: BulkImportFormat;
  fileName: string;
  createdAt: string;
  actorUid: string;
  actorEmail: string;
  totalRows: number;
  importedCount: number;
  skippedCount: number;
  importedIds: string[];
  rolledBack: boolean;
  rolledBackAt?: string;
}
