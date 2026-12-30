import { ExamMode, PublicationStatus } from './admin';

export type PaperType = 'pyq' | 'demonstration' | 'mock' | 'practice';

export type AnswerType = 'single' | 'multi' | 'bonus';

export type AnswerKeyStatus = 'complete' | 'partial' | 'missing';

export type PaperLanguage = 'English' | 'Hindi' | 'Bilingual';

export type PdfSourceType = 'hosted' | 'external' | 'none';

export type CopyrightOwnership =
  | 'omrwallah_original'
  | 'public_domain_official'
  | 'third_party_exam_body'
  | 'third_party_publisher';

export type ContentLicenseType =
  | 'original_omrwallah'
  | 'written_permission'
  | 'open_license_cc'
  | 'government_public_notice'
  | 'official_link_only'
  | 'unverified';

export type RedistributionPermission =
  | 'allowed_with_attribution'
  | 'official_link_only'
  | 'not_permitted';

/**
 * Defines how dropped questions affect score, maximum marks, and accuracy:
 * - 'bonus_all': All candidates receive bonusMarks (default = question positive marks);
 *   maximumMarks stays unchanged; dropped questions are excluded from accuracy denominator.
 * - 'bonus_attempted': Only candidates who attempted the dropped question receive bonusMarks;
 *   maximumMarks stays unchanged; dropped questions are excluded from accuracy denominator.
 * - 'exclude_from_max': Dropped questions award 0 marks and reduce maximumMarks by the
 *   question's positive mark value; excluded from accuracy denominator.
 */
export type DroppedQuestionPolicy = 'bonus_all' | 'bonus_attempted' | 'exclude_from_max';

export interface PaperSectionConfig {
  id: string;
  name: string;
  subject: string;
  startQ: number;
  endQ: number;
  /** Optional override for this section; falls back to paper marksPerCorrect */
  marksPerCorrect?: number;
  /** Optional override (<= 0, e.g. -1, -0.5, 0); falls back to paper negativeMarks */
  negativeMarks?: number;
}

export interface ReviewOptionSnapshot {
  label: string; // 'A' | 'B' | 'C' | 'D' | 'E'
  textEn?: string;
  textHi?: string;
}

export interface AnswerKeyEntry {
  questionNo: number;
  /** Supports single (['A']), multi any-of (['A', 'B']), or bonus (ALL options). Empty allowed when isDropped or isBonus is true. */
  acceptedAnswers: string[];
  /** Canonical answer model: 'single' (A-E), 'multi' (A|B any-of), or 'bonus' (ALL -> full marks to everyone) */
  answerType?: AnswerType;
  /** Explicit bonus flag: awards full positive marks to all candidates whether attempted or unattempted */
  isBonus?: boolean;
  /** Optional question type for CBT evaluation; defaults to single-choice accepted-set matching */
  questionType?: 'single_correct' | 'multiple_correct' | 'true_false';
  /** Optional per-question positive mark override (falls back to section/paper marksPerCorrect) */
  marks?: number;
  /** Optional per-question negative mark override (<= 0; falls back to section/paper negativeMarks) */
  negativeMarks?: number;
  isDropped?: boolean;
  /** Defaults to effective marksPerCorrect when isDropped or isBonus is true */
  bonusMarks?: number;
  explanation?: string;
  explanationHi?: string;
  questionText?: string;
  questionTextHi?: string;
  options?: ReviewOptionSnapshot[];
  subject?: string;
  topic?: string;
}

/**
 * Immutable snapshot frozen at publish time so subsequent edits or new versions
 * NEVER mutate or corrupt historical student attempts and results.
 */
export interface PaperVersionSnapshot {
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
  optionsCount: 4 | 5;
  optionLabels: string[];
  droppedPolicy: DroppedQuestionPolicy;
  sections: PaperSectionConfig[];
  instructions: string[];
  pdfSourceType: PdfSourceType;
  pdfUrl: string;
  externalPdfUrl: string;
  officialSourceUrl: string;
  sourceAttribution: string;
  copyrightOwnership?: CopyrightOwnership;
  permissionEvidence?: string;
  licenseType?: ContentLicenseType;
  redistributionPermission?: RedistributionPermission;
  allowPdfDownload: boolean;
  pdfFileName: string;
  pdfPageCount: number;
  pdfSizeBytes: number;
  answerKey: Record<number, AnswerKeyEntry>;
  answerKeySourceUrl: string;
  answerKeyPaperCode: string;
}

export interface PYQPaperRecord {
  id: string;
  // Basic Information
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
  examMode: ExamMode;

  // Examination Configuration
  totalQuestions: number;
  totalMarks: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number; // <= 0, e.g., 0, -0.25, -0.5, -1
  optionsCount: 4 | 5 | 6;
  optionLabels: string[];
  droppedPolicy: DroppedQuestionPolicy;
  sections: PaperSectionConfig[];
  instructions: string[];

  // Question Paper PDF Management
  pdfSourceType: PdfSourceType;
  pdfUrl: string;
  externalPdfUrl: string;
  officialSourceUrl: string;
  sourceAttribution: string;
  // Rights, Copyright & Redistribution Metadata
  copyrightOwnership?: CopyrightOwnership;
  permissionEvidence?: string;
  licenseType?: ContentLicenseType;
  redistributionPermission?: RedistributionPermission;
  allowPdfDownload: boolean;
  pdfFileName: string;
  pdfPageCount: number;
  pdfSizeBytes: number;

  // Answer Key Management
  answerKey: Record<number, AnswerKeyEntry>;
  answerKeySourceUrl: string;
  answerKeyPaperCode: string;

  // SEO Fields
  slug: string;
  seoTitle: string;
  metaDescription: string;
  tags: string[];
  featuredImage: string;
  canonicalPath: string;

  // Catalog content type (server-derived, 2026-12-30): 'key-only' = sirf
  // answer key + OMR sheet, question text nahi. Undefined = unknown
  // (label mat dikhao).
  hasQuestionText?: boolean;
  contentType?: 'full' | 'key-only';

  // Competitive / Trusted Server-Side Scoring Governance (optional)
  competitiveLocked?: boolean;
  scoringMode?: 'client_practice' | 'server_only';

  // Publishing Workflow & Immutable Versioning
  status: PublicationStatus;
  currentVersion: number;
  publishedVersionNumber?: number;
  versions: PaperVersionSnapshot[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface PYQValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  configuredCount: number;
  missingAnswerQuestions: number[];
}

export interface UnifiedQuestionReview {
  questionNo: number;
  sectionName: string;
  subject: string;
  studentAnswer: string | null;
  acceptedAnswers: string[];
  answerType?: AnswerType;
  isBonus?: boolean;
  isDropped: boolean;
  status: 'correct' | 'incorrect' | 'unattempted' | 'dropped' | 'bonus' | 'not_evaluated';
  marksAwarded: number;
  maxQuestionMarks: number;
  explanation?: string;
  explanationHi?: string;
  questionText?: string;
  questionTextHi?: string;
  options?: ReviewOptionSnapshot[];
  questionType?: 'single_correct' | 'multiple_correct' | 'true_false';
}

export interface UnifiedSectionScore {
  sectionName: string;
  subject: string;
  startQ: number;
  endQ: number;
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  dropped: number;
  notEvaluated?: number;
  positiveMarks: number;
  negativeMarks: number;
  bonusMarks: number;
  score: number;
  maxScore: number;
  accuracy: number;
  percentage: number;
}

export interface UnifiedSubjectScore {
  subject: string;
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  dropped: number;
  notEvaluated?: number;
  score: number;
  maxScore: number;
  accuracy: number;
  percentage: number;
}

export interface UnifiedAttemptResult {
  id: string;
  attemptId: string;
  paperId: string;
  paperVersion: number;
  paperSlug?: string;
  examId: string;
  examSlug: string;
  examName: string;
  examCategory: string;
  paperType: PaperType;
  examMode: ExamMode;
  isDemonstration: boolean;
  isLocalStudentPdf?: boolean;
  paperTitle: string;
  date: string;
  submittedAt: string;
  submissionReason?: 'manual' | 'auto_timer';

  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  dropped: number;
  notEvaluated?: number;
  evaluatedQuestionsCount?: number;
  answerKeyStatus?: AnswerKeyStatus;

  maximumMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  bonusMarks: number;
  finalScore: number;
  percentage: number;
  accuracy: number;

  timeTakenSeconds: number;
  timeTakenFormatted: string;
  durationMinutes: number;

  marksPerCorrect: number;
  negativeMarkingPerWrong: number;
  optionsCount?: 4 | 5 | 6;
  optionLabels?: string[];
  droppedPolicy: DroppedQuestionPolicy;
  droppedPolicyExplanation: string;

  answers: Record<number, string>;
  sectionPerformance: UnifiedSectionScore[];
  subjectPerformance: UnifiedSubjectScore[];
  questionReviews: UnifiedQuestionReview[];

  /** Strictly true ONLY when scored and persisted by /api/scoring/evaluate; client-evaluated practice results MUST be false */
  verifiedByServer?: boolean;
  serverEvaluationId?: string;
  scoringSource?: 'server_verified' | 'client_practice';
}

export interface PersistedPYQSession {
  attemptId: string;
  paperId: string;
  paperVersion: number;
  status: 'in_progress' | 'completed';
  startedAt: number;
  deadlineAt: number;
  durationSeconds: number;
  answers: Record<number, string>;
  currentQuestion: number;
  activeSectionIndex: number;
  pdfPage: number;
  pdfZoom: number;
  language: PaperLanguage;
  updatedAt: number;
}
