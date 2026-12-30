import { TestResult } from '../types/omr';
import { UnifiedAttemptResult } from '../types/pyq';
import { listUnifiedPYQResults } from './pyqDataService';
import { listUnifiedCBTResults } from './cbtDataService';
import { resolveAnswerKeyStatus } from '../utils/unifiedScoringEngine';
import { canonicalSubjectName, normalizeSubjectKey } from '../utils/subjectNormalization';

export type BookmarkItemType = 'pyq' | 'cbt' | 'mock';
export type AttemptSourceMode = 'omr' | 'pyq' | 'cbt' | 'mock';

export interface StudentBookmark {
  id: string; // `${itemType}:${itemId}`
  itemType: BookmarkItemType;
  itemId: string;
  examSlug: string;
  examName: string;
  slug: string;
  title: string;
  route: string;
  attemptRoute: string;
  questionCount: number;
  durationMinutes: number;
  language?: string;
  isDemonstration?: boolean;
  bookmarkedAt: string;
}

export interface StudentDownloadRecord {
  id: string;
  resultId: string;
  attemptId?: string;
  title: string;
  examName: string;
  mode: AttemptSourceMode;
  fileName: string;
  scoreSummary: string;
  downloadedAt: string;
}

export interface UnifiedDashboardAttempt {
  id: string;
  attemptId?: string;
  title: string;
  examName: string;
  mode: AttemptSourceMode;
  /** Compact display badge (e.g. 'Custom', 'Daily', 'Mock', 'CBT', 'PYQ', 'OMR') */
  modeLabel?: string;
  date: string;
  timestamp: number;
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  unattempted: number;
  dropped: number;
  notEvaluated?: number;
  evaluatedQuestionsCount?: number;
  answerKeyStatus?: 'complete' | 'partial' | 'missing';
  score: number;
  maxScore: number;
  percentage: number;
  accuracy: number;
  timeTaken: string;
  timeTakenSeconds: number;
  isDemonstration?: boolean;
  /** Backing unified result when available (PYQ / CBT / Mock) */
  unifiedResult?: UnifiedAttemptResult;
  /** Backing TestResult when available in App state */
  testResult?: TestResult;
}

export interface SubjectPerformanceAggregate {
  subject: string;
  attemptsCount: number;
  correct: number;
  evaluated: number;
  totalScore: number;
  totalMaxScore: number;
  percentage: number;
  accuracy: number;
}

export interface SectionPerformanceAggregate {
  sectionName: string;
  attemptsCount: number;
  totalQuestions: number;
  correct: number;
  wrong: number;
  score: number;
  maxScore: number;
  accuracy: number;
  percentage: number;
}

export interface DashboardTrendPoint {
  id: string;
  label: string;
  shortTitle: string;
  date: string;
  mode: AttemptSourceMode;
  modeLabel?: string;
  percentage: number;
  accuracy: number;
  score: number;
  maxScore: number;
}

export interface RecentActivityItem {
  id: string;
  kind: 'attempt' | 'bookmark' | 'download';
  title: string;
  subtitle: string;
  timestamp: number;
  dateLabel: string;
  mode?: AttemptSourceMode;
  route?: string;
  resultId?: string;
}

export interface StudentDashboardAnalytics {
  attempts: UnifiedDashboardAttempt[];
  totalTests: number;
  scoredTestsCount: number;
  totalQuestionsAttempted: number;
  overallAccuracy: number;
  averageScorePct: number;
  bestScorePct: number;
  latestScorePct: number;
  totalPracticeSeconds: number;
  practiceTimeLabel: string;
  modeCounts: Record<AttemptSourceMode, number>;
  trendSeries: DashboardTrendPoint[];
  subjectPerformance: SubjectPerformanceAggregate[];
  sectionPerformance: SectionPerformanceAggregate[];
}

const BOOKMARK_KEY_PREFIX = 'omrwallah_v23_student_bookmarks_';
const DOWNLOAD_KEY_PREFIX = 'omrwallah_v23_student_downloads_';

export function resolveOwnerScope(uid?: string | null): string {
  const cleaned = (uid || '').trim();
  return cleaned ? cleaned : 'guest';
}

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
    console.warn('Student workspace storage write failed:', err);
  }
}

// ============================================================================
// Bookmarks (Scoped per 'guest' or signed-in Firebase UID)
// ============================================================================

export function makeBookmarkId(itemType: BookmarkItemType, itemId: string): string {
  return `${itemType}:${itemId}`;
}

export function listStudentBookmarks(ownerScope = 'guest'): StudentBookmark[] {
  const scope = resolveOwnerScope(ownerScope);
  const items = readJson<StudentBookmark[]>(`${BOOKMARK_KEY_PREFIX}${scope}`, []);
  if (!Array.isArray(items)) return [];
  return [...items].sort(
    (a, b) => new Date(b.bookmarkedAt).getTime() - new Date(a.bookmarkedAt).getTime()
  );
}

export function isItemBookmarked(
  itemType: BookmarkItemType,
  itemId: string,
  ownerScope = 'guest'
): boolean {
  const id = makeBookmarkId(itemType, itemId);
  return listStudentBookmarks(ownerScope).some((b) => b.id === id);
}

export function toggleStudentBookmark(
  input: Omit<StudentBookmark, 'id' | 'bookmarkedAt'>,
  ownerScope = 'guest'
): { bookmarked: boolean; bookmarks: StudentBookmark[] } {
  const scope = resolveOwnerScope(ownerScope);
  const id = makeBookmarkId(input.itemType, input.itemId);
  const current = listStudentBookmarks(scope);
  const exists = current.some((b) => b.id === id);

  let next: StudentBookmark[];
  let bookmarked: boolean;

  if (exists) {
    next = current.filter((b) => b.id !== id);
    bookmarked = false;
  } else {
    const record: StudentBookmark = {
      ...input,
      id,
      bookmarkedAt: new Date().toISOString(),
    };
    next = [record, ...current].slice(0, 120);
    bookmarked = true;
  }

  writeJson(`${BOOKMARK_KEY_PREFIX}${scope}`, next);
  return { bookmarked, bookmarks: next };
}

export function removeStudentBookmark(bookmarkId: string, ownerScope = 'guest'): StudentBookmark[] {
  const scope = resolveOwnerScope(ownerScope);
  const next = listStudentBookmarks(scope).filter((b) => b.id !== bookmarkId);
  writeJson(`${BOOKMARK_KEY_PREFIX}${scope}`, next);
  return next;
}

// ============================================================================
// Result PDF Download History (Scoped per 'guest' or signed-in Firebase UID)
// ============================================================================

export function listStudentDownloads(ownerScope = 'guest'): StudentDownloadRecord[] {
  const scope = resolveOwnerScope(ownerScope);
  const items = readJson<StudentDownloadRecord[]>(`${DOWNLOAD_KEY_PREFIX}${scope}`, []);
  if (!Array.isArray(items)) return [];
  return [...items].sort(
    (a, b) => new Date(b.downloadedAt).getTime() - new Date(a.downloadedAt).getTime()
  );
}

export function recordStudentPdfDownload(
  input: Omit<StudentDownloadRecord, 'id' | 'downloadedAt'>,
  ownerScope = 'guest'
): StudentDownloadRecord {
  const scope = resolveOwnerScope(ownerScope);
  const current = listStudentDownloads(scope);
  const record: StudentDownloadRecord = {
    ...input,
    id: `dl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    downloadedAt: new Date().toISOString(),
  };

  // Deduplicate immediate repeat clicks for the exact same resultId & fileName while updating timestamp
  const filtered = current.filter(
    (d) => !(d.resultId === record.resultId && d.fileName === record.fileName)
  );
  const next = [record, ...filtered].slice(0, 100);
  writeJson(`${DOWNLOAD_KEY_PREFIX}${scope}`, next);
  return record;
}

export function removeStudentDownload(downloadId: string, ownerScope = 'guest'): StudentDownloadRecord[] {
  const scope = resolveOwnerScope(ownerScope);
  const next = listStudentDownloads(scope).filter((d) => d.id !== downloadId);
  writeJson(`${DOWNLOAD_KEY_PREFIX}${scope}`, next);
  return next;
}

// ============================================================================
// Unified Attempt Merging & Real Performance Analytics (Zero Fabricated Data)
// ============================================================================

function parseDurationToSeconds(timeTaken?: string, fallbackAttempted = 0): number {
  if (!timeTaken) return fallbackAttempted > 0 ? fallbackAttempted * 30 : 0;
  const parts = timeTaken
    .split(':')
    .map((p) => parseInt(p, 10))
    .filter((n) => !Number.isNaN(n));
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function parseTimestamp(dateStr?: string, isoStr?: string): number {
  if (isoStr) {
    const parsedIso = Date.parse(isoStr);
    if (!Number.isNaN(parsedIso)) return parsedIso;
  }
  if (dateStr) {
    const parsedDate = Date.parse(dateStr);
    if (!Number.isNaN(parsedDate)) return parsedDate;
  }
  return 0;
}

export function inferUnifiedAttemptMode(res: UnifiedAttemptResult): AttemptSourceMode {
  const pid = (res.paperId || '').toLowerCase();
  const title = (res.paperTitle || '').toLowerCase();
  if (
    res.paperType === 'mock' ||
    pid.startsWith('mock-') ||
    pid.startsWith('mock_') ||
    pid.startsWith('custom-') ||
    pid.startsWith('custom_') ||
    pid.startsWith('daily-') ||
    pid.startsWith('daily_') ||
    title.includes('custom test') ||
    title.includes('mock test') ||
    title.includes('daily practice')
  ) {
    return 'mock';
  }
  if (res.examMode === 'cbt') return 'cbt';
  if (res.paperType === 'pyq' || res.paperType === 'demonstration' || res.examMode === 'omr') {
    return 'pyq';
  }
  return 'omr';
}

export function inferTestResultMode(tr: TestResult): AttemptSourceMode {
  const sheetId = (tr.sheetId || '').toLowerCase();
  const name = (tr.testName || '').toLowerCase();
  if (
    sheetId.startsWith('mock-') ||
    sheetId.startsWith('mock_') ||
    sheetId.startsWith('custom-') ||
    sheetId.startsWith('custom_') ||
    sheetId.startsWith('daily-') ||
    sheetId.startsWith('daily_') ||
    name.includes('mock test') ||
    name.includes('daily practice') ||
    name.includes('custom test')
  ) {
    return 'mock';
  }
  if (sheetId.startsWith('cbt-') || sheetId.startsWith('cbt_') || name.includes('cbt')) {
    return 'cbt';
  }
  if (sheetId.startsWith('pyq-') || sheetId.startsWith('pyq_') || name.includes('pyq')) {
    return 'pyq';
  }
  return 'omr';
}

export function inferAttemptModeLabel(
  mode: AttemptSourceMode,
  paperOrSheetId?: string,
  title?: string
): string {
  const idLower = (paperOrSheetId || '').toLowerCase();
  const titleLower = (title || '').toLowerCase();
  if (mode === 'mock') {
    if (
      idLower.startsWith('custom_') ||
      idLower.startsWith('custom-') ||
      titleLower.includes('custom test')
    ) {
      return 'Custom';
    }
    if (
      idLower.startsWith('daily_') ||
      idLower.startsWith('daily-') ||
      titleLower.includes('daily practice')
    ) {
      return 'Daily';
    }
    return 'Mock';
  }
  if (mode === 'cbt') return 'CBT';
  if (mode === 'pyq') return 'PYQ';
  return 'OMR';
}

function buildAttemptFingerprint(params: {
  title: string;
  date: string;
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  totalQuestions: number;
}): string {
  return [
    params.title.trim().toLowerCase(),
    params.date.trim().toLowerCase(),
    Math.round(params.score * 100),
    Math.round(params.maxScore * 100),
    params.correct,
    params.wrong,
    params.totalQuestions,
  ].join('|');
}

export function formatPracticeTimeLabel(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0m';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.max(1, Math.round((totalSeconds % 3600) / 60));
  if (hrs <= 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

/**
 * Finds a stored UnifiedAttemptResult (PYQ, CBT, or Mock) by its result id or attemptId
 * strictly within the given ownerScope (authenticated UID or 'guest').
 */
export function findUnifiedResultById(
  idOrAttemptId: string,
  ownerScope = 'guest'
): UnifiedAttemptResult | null {
  if (!idOrAttemptId) return null;
  const scope = resolveOwnerScope(ownerScope);
  const allUnified = [...listUnifiedPYQResults(scope), ...listUnifiedCBTResults(scope)];
  return (
    allUnified.find((r) => r.id === idOrAttemptId || r.attemptId === idOrAttemptId) || null
  );
}

/**
 * Builds the student's unified attempt list and real analytics across OMR Practice,
 * PYQ, CBT, and Mock Tests strictly within the given ownerScope. Uses ONLY real attempt
 * records — never fabricates default subject bars, placeholder trends, or fake rankings.
 */
export function buildStudentDashboardAnalytics(
  testResults: TestResult[],
  unifiedPyqOverride?: UnifiedAttemptResult[],
  unifiedCbtOverride?: UnifiedAttemptResult[],
  ownerScope = 'guest'
): StudentDashboardAnalytics {
  const scope = resolveOwnerScope(ownerScope);
  const unifiedPyq = unifiedPyqOverride ?? listUnifiedPYQResults(scope);
  const unifiedCbt = unifiedCbtOverride ?? listUnifiedCBTResults(scope);
  const unifiedAll = [...unifiedPyq, ...unifiedCbt];

  const unifiedByKey = new Map<string, UnifiedAttemptResult>();
  const unifiedByFingerprint = new Map<string, UnifiedAttemptResult[]>();
  for (const u of unifiedAll) {
    if (u.attemptId) unifiedByKey.set(u.attemptId, u);
    if (u.id) unifiedByKey.set(u.id, u);
    const fp = buildAttemptFingerprint({
      title: u.paperTitle,
      date: u.date,
      score: u.finalScore,
      maxScore: u.maximumMarks,
      correct: u.correct,
      wrong: u.incorrect,
      totalQuestions: u.totalQuestions,
    });
    const bucket = unifiedByFingerprint.get(fp) || [];
    bucket.push(u);
    unifiedByFingerprint.set(fp, bucket);
  }

  const seenKeys = new Set<string>();
  const seenFingerprints = new Set<string>();
  const attempts: UnifiedDashboardAttempt[] = [];

  // 1. Add all bridged / OMR Practice TestResults, enriching with matching UnifiedAttemptResult if present
  for (const tr of testResults) {
    const primaryKey = tr.attemptId || tr.id;
    if (seenKeys.has(primaryKey) || (tr.id && seenKeys.has(tr.id))) continue;

    let matchedUnified =
      (tr.attemptId ? unifiedByKey.get(tr.attemptId) : undefined) || unifiedByKey.get(tr.id);

    // Fallback match when a Firestore-synced TestResult got a new doc ID and lacks attemptId
    if (!matchedUnified) {
      const trMaxScore = tr.maxScore || tr.totalQuestions * (tr.markingCorrect || 4) || 100;
      const trFp = buildAttemptFingerprint({
        title: tr.testName,
        date: tr.date,
        score: tr.score,
        maxScore: trMaxScore,
        correct: tr.correct,
        wrong: tr.wrong,
        totalQuestions: tr.totalQuestions,
      });
      const candidates = unifiedByFingerprint.get(trFp) || [];
      matchedUnified = candidates.find(
        (u) => !seenKeys.has(u.id) && !(u.attemptId && seenKeys.has(u.attemptId))
      );
    }

    const keyMeta = resolveAnswerKeyStatus(matchedUnified || tr);
    const maxScore =
      keyMeta.status === 'missing'
        ? 0
        : matchedUnified
        ? matchedUnified.maximumMarks
        : tr.maxScore || tr.totalQuestions * (tr.markingCorrect || 4) || 100;
    const score = keyMeta.status === 'missing' ? 0 : matchedUnified ? matchedUnified.finalScore : tr.score;
    const resolvedTitle = matchedUnified?.paperTitle || tr.testName;
    const resolvedDate = matchedUnified?.date || tr.date;
    const resolvedCorrect = matchedUnified?.correct ?? tr.correct;
    const resolvedWrong = matchedUnified?.incorrect ?? tr.wrong;
    const resolvedTotalQ = matchedUnified?.totalQuestions ?? tr.totalQuestions;

    const fp = buildAttemptFingerprint({
      title: resolvedTitle,
      date: resolvedDate,
      score,
      maxScore,
      correct: resolvedCorrect,
      wrong: resolvedWrong,
      totalQuestions: resolvedTotalQ,
    });

    // Skip exact duplicate record of the same attempt if it already entered without attemptId
    if (
      !tr.attemptId &&
      !matchedUnified?.attemptId &&
      seenFingerprints.has(`${fp}|${tr.timeTaken || ''}`)
    ) {
      continue;
    }

    seenKeys.add(primaryKey);
    if (tr.id) seenKeys.add(tr.id);
    if (matchedUnified?.id) seenKeys.add(matchedUnified.id);
    if (matchedUnified?.attemptId) seenKeys.add(matchedUnified.attemptId);
    seenFingerprints.add(`${fp}|${matchedUnified?.timeTakenFormatted || tr.timeTaken || ''}`);

    const rawPct =
      keyMeta.status === 'missing'
        ? 0
        : matchedUnified !== undefined
        ? matchedUnified.percentage
        : typeof tr.percentage === 'number'
        ? tr.percentage
        : maxScore > 0
        ? (score / maxScore) * 100
        : 0;
    const pct = Math.max(0, Math.min(100, Math.round(rawPct * 10) / 10));
    const accuracy =
      keyMeta.status === 'missing'
        ? 0
        : matchedUnified
        ? Math.round(matchedUnified.accuracy * 10) / 10
        : Math.round((tr.accuracy || 0) * 10) / 10;

    const mode = matchedUnified
      ? inferUnifiedAttemptMode(matchedUnified)
      : inferTestResultMode(tr);
    const modeLabel = inferAttemptModeLabel(
      mode,
      matchedUnified?.paperId || tr.sheetId,
      resolvedTitle
    );

    attempts.push({
      id: tr.id,
      attemptId: tr.attemptId || matchedUnified?.attemptId,
      title: resolvedTitle,
      examName: matchedUnified?.examName || (mode === 'omr' ? 'OMR Practice' : 'Practice Exam'),
      mode,
      modeLabel,
      date: resolvedDate,
      timestamp: parseTimestamp(resolvedDate, matchedUnified?.submittedAt),
      totalQuestions: resolvedTotalQ,
      attempted: matchedUnified?.attempted ?? tr.attempted,
      correct: resolvedCorrect,
      wrong: resolvedWrong,
      unattempted: matchedUnified?.unattempted ?? tr.unattempted,
      dropped: matchedUnified?.dropped ?? 0,
      notEvaluated: keyMeta.notEvaluatedCount,
      evaluatedQuestionsCount: keyMeta.evaluatedCount,
      answerKeyStatus: keyMeta.status,
      score,
      maxScore,
      percentage: pct,
      accuracy,
      timeTaken: matchedUnified?.timeTakenFormatted || tr.timeTaken || '00:00',
      timeTakenSeconds:
        matchedUnified?.timeTakenSeconds ?? parseDurationToSeconds(tr.timeTaken, tr.attempted),
      isDemonstration: matchedUnified?.isDemonstration,
      unifiedResult: matchedUnified,
      testResult: tr,
    });
  }

  // 2. Include any UnifiedAttemptResult stored locally that wasn't already bridged in testResults
  for (const u of unifiedAll) {
    const key = u.attemptId || u.id;
    if (seenKeys.has(key) || seenKeys.has(u.id)) continue;
    const fp = buildAttemptFingerprint({
      title: u.paperTitle,
      date: u.date,
      score: u.finalScore,
      maxScore: u.maximumMarks,
      correct: u.correct,
      wrong: u.incorrect,
      totalQuestions: u.totalQuestions,
    });
    if (seenFingerprints.has(`${fp}|${u.timeTakenFormatted}`)) continue;

    seenKeys.add(key);
    seenKeys.add(u.id);
    seenFingerprints.add(`${fp}|${u.timeTakenFormatted}`);

    const keyMeta = resolveAnswerKeyStatus(u);
    const mode = inferUnifiedAttemptMode(u);
    const modeLabel = inferAttemptModeLabel(mode, u.paperId, u.paperTitle);
    attempts.push({
      id: u.id,
      attemptId: u.attemptId,
      title: u.paperTitle,
      examName: u.examName,
      mode,
      modeLabel,
      date: u.date,
      timestamp: parseTimestamp(u.date, u.submittedAt),
      totalQuestions: u.totalQuestions,
      attempted: u.attempted,
      correct: u.correct,
      wrong: u.incorrect,
      unattempted: u.unattempted,
      dropped: u.dropped,
      notEvaluated: keyMeta.notEvaluatedCount,
      evaluatedQuestionsCount: keyMeta.evaluatedCount,
      answerKeyStatus: keyMeta.status,
      score: keyMeta.status === 'missing' ? 0 : u.finalScore,
      maxScore: keyMeta.status === 'missing' ? 0 : u.maximumMarks,
      percentage:
        keyMeta.status === 'missing'
          ? 0
          : Math.max(0, Math.min(100, Math.round(u.percentage * 10) / 10)),
      accuracy: keyMeta.status === 'missing' ? 0 : Math.round(u.accuracy * 10) / 10,
      timeTaken: u.timeTakenFormatted,
      timeTakenSeconds: u.timeTakenSeconds,
      isDemonstration: u.isDemonstration,
      unifiedResult: u,
    });
  }

  // Sort newest first (preserving original relative order when timestamps tie)
  attempts.sort((a, b) => b.timestamp - a.timestamp);

  const modeCounts: Record<AttemptSourceMode, number> = {
    omr: 0,
    pyq: 0,
    cbt: 0,
    mock: 0,
  };

  let totalQuestionsAttempted = 0;
  let totalCorrect = 0;
  let totalEvaluated = 0;
  let scoredTestsCount = 0;
  let sumPercentage = 0;
  let bestScorePct = 0;
  let totalPracticeSeconds = 0;

  // Real subject & section accumulators
  const subjectMap = new Map<
    string,
    {
      displayName: string;
      attemptsCount: number;
      totalScore: number;
      totalMaxScore: number;
      correct: number;
      evaluated: number;
      fallbackAccSum: number;
      fallbackAccCount: number;
    }
  >();

  const sectionMap = new Map<
    string,
    {
      displayName: string;
      attemptsCount: number;
      totalQuestions: number;
      correct: number;
      wrong: number;
      score: number;
      maxScore: number;
    }
  >();

  for (const att of attempts) {
    modeCounts[att.mode]++;
    totalQuestionsAttempted += att.attempted;
    totalPracticeSeconds += att.timeTakenSeconds;

    // Exclude no-answer-key (missing) attempts from accuracy, avg score, best score, and subject/section aggregations
    if (att.answerKeyStatus !== 'missing') {
      scoredTestsCount++;
      totalCorrect += att.correct;
      totalEvaluated += att.correct + att.wrong;
      sumPercentage += att.percentage;
      if (att.percentage > bestScorePct) bestScorePct = att.percentage;

      // Aggregate real subject-wise performance
      if (att.unifiedResult?.subjectPerformance && att.unifiedResult.subjectPerformance.length > 0) {
        for (const sub of att.unifiedResult.subjectPerformance) {
          const displayName = canonicalSubjectName(sub.subject);
          const key = normalizeSubjectKey(displayName);
          if (!key) continue;
          const curr = subjectMap.get(key) || {
            displayName,
            attemptsCount: 0,
            totalScore: 0,
            totalMaxScore: 0,
            correct: 0,
            evaluated: 0,
            fallbackAccSum: 0,
            fallbackAccCount: 0,
          };
          curr.attemptsCount += 1;
          curr.totalScore += sub.score;
          curr.totalMaxScore += sub.maxScore;
          curr.correct += sub.correct;
          curr.evaluated += sub.correct + sub.incorrect;
          subjectMap.set(key, curr);
        }
      } else if (att.testResult?.subjectWise && att.testResult.subjectWise.length > 0) {
        for (const sub of att.testResult.subjectWise) {
          const displayName = canonicalSubjectName(sub.subject);
          const key = normalizeSubjectKey(displayName);
          if (!key) continue;
          const curr = subjectMap.get(key) || {
            displayName,
            attemptsCount: 0,
            totalScore: 0,
            totalMaxScore: 0,
            correct: 0,
            evaluated: 0,
            fallbackAccSum: 0,
            fallbackAccCount: 0,
          };
          curr.attemptsCount += 1;
          curr.totalScore += sub.score;
          curr.totalMaxScore += sub.total;
          curr.fallbackAccSum += sub.percentage;
          curr.fallbackAccCount += 1;
          subjectMap.set(key, curr);
        }
      } else if (
        att.testResult?.sectionPerformance &&
        att.testResult.sectionPerformance.length > 0
      ) {
        for (const sec of att.testResult.sectionPerformance) {
          const displayName = canonicalSubjectName(sec.sectionName);
          const key = normalizeSubjectKey(displayName);
          if (!key) continue;
          const curr = subjectMap.get(key) || {
            displayName,
            attemptsCount: 0,
            totalScore: 0,
            totalMaxScore: 0,
            correct: 0,
            evaluated: 0,
            fallbackAccSum: 0,
            fallbackAccCount: 0,
          };
          curr.attemptsCount += 1;
          curr.totalScore += sec.score;
          curr.totalMaxScore += sec.maxScore;
          curr.correct += sec.correct;
          curr.evaluated += sec.correct + sec.wrong;
          subjectMap.set(key, curr);
        }
      }

      // Aggregate real section-wise performance
      const secRows = att.unifiedResult?.sectionPerformance
        ? att.unifiedResult.sectionPerformance.map((s) => ({
            sectionName: s.sectionName,
            totalQuestions: s.totalQuestions,
            correct: s.correct,
            wrong: s.incorrect,
            score: s.score,
            maxScore: s.maxScore,
          }))
        : (att.testResult?.sectionPerformance || []).map((s) => ({
            sectionName: s.sectionName,
            totalQuestions: s.totalQuestions,
            correct: s.correct,
            wrong: s.wrong,
            score: s.score,
            maxScore: s.maxScore,
          }));

      for (const sec of secRows) {
        const displayName = canonicalSubjectName(sec.sectionName);
        const key = normalizeSubjectKey(displayName);
        if (!key) continue;
        const curr = sectionMap.get(key) || {
          displayName,
          attemptsCount: 0,
          totalQuestions: 0,
          correct: 0,
          wrong: 0,
          score: 0,
          maxScore: 0,
        };
        curr.attemptsCount += 1;
        curr.totalQuestions += sec.totalQuestions;
        curr.correct += sec.correct;
        curr.wrong += sec.wrong;
        curr.score += sec.score;
        curr.maxScore += sec.maxScore;
        sectionMap.set(key, curr);
      }
    }
  }

  const totalTests = attempts.length;
  const scoredAttempts = attempts.filter((a) => a.answerKeyStatus !== 'missing');
  const overallAccuracy =
    totalEvaluated > 0
      ? Math.round((totalCorrect / totalEvaluated) * 100)
      : scoredTestsCount > 0
        ? Math.round(scoredAttempts.reduce((s, a) => s + a.accuracy, 0) / scoredTestsCount)
        : 0;
  const averageScorePct = scoredTestsCount > 0 ? Math.round(sumPercentage / scoredTestsCount) : 0;
  const latestScorePct = scoredAttempts.length > 0 ? Math.round(scoredAttempts[0].percentage) : 0;

  // Chronological trend (up to last 10 scored tests, oldest -> newest)
  const trendSeries: DashboardTrendPoint[] = [...scoredAttempts]
    .slice(0, 10)
    .reverse()
    .map((att, idx) => ({
      id: att.id,
      label: `#${idx + 1}`,
      shortTitle: att.title.length > 26 ? `${att.title.slice(0, 24)}…` : att.title,
      date: att.date,
      mode: att.mode,
      modeLabel: att.modeLabel,
      percentage: Math.round(att.percentage),
      accuracy: Math.round(att.accuracy),
      score: att.score,
      maxScore: att.maxScore,
    }));

  const subjectPerformance: SubjectPerformanceAggregate[] = Array.from(subjectMap.entries())
    .filter(([, data]) => data.totalMaxScore > 0)
    .map(([, data]) => {
      const pct =
        data.totalMaxScore > 0
          ? Math.max(0, Math.min(100, Math.round((data.totalScore / data.totalMaxScore) * 100)))
          : 0;
      const acc =
        data.evaluated > 0
          ? Math.round((data.correct / data.evaluated) * 100)
          : data.fallbackAccCount > 0
            ? Math.round(data.fallbackAccSum / data.fallbackAccCount)
            : pct;
      return {
        subject: data.displayName,
        attemptsCount: data.attemptsCount,
        correct: data.correct,
        evaluated: data.evaluated,
        totalScore: Math.round(data.totalScore * 100) / 100,
        totalMaxScore: Math.round(data.totalMaxScore * 100) / 100,
        percentage: pct,
        accuracy: acc,
      };
    })
    .sort((a, b) => b.accuracy - a.accuracy);

  const sectionPerformance: SectionPerformanceAggregate[] = Array.from(sectionMap.entries())
    .filter(([, data]) => data.maxScore > 0)
    .map(([, data]) => {
      const evaluated = data.correct + data.wrong;
      const accuracy = evaluated > 0 ? Math.round((data.correct / evaluated) * 100) : 0;
      const percentage =
        data.maxScore > 0
          ? Math.max(0, Math.min(100, Math.round((data.score / data.maxScore) * 100)))
          : 0;
      return {
        sectionName: data.displayName,
        attemptsCount: data.attemptsCount,
        totalQuestions: data.totalQuestions,
        correct: data.correct,
        wrong: data.wrong,
        score: Math.round(data.score * 100) / 100,
        maxScore: Math.round(data.maxScore * 100) / 100,
        accuracy,
        percentage,
      };
    })
    .sort((a, b) => b.attemptsCount - a.attemptsCount || b.accuracy - a.accuracy);

  return {
    attempts,
    totalTests,
    scoredTestsCount,
    totalQuestionsAttempted,
    overallAccuracy,
    averageScorePct,
    bestScorePct: Math.round(bestScorePct),
    latestScorePct,
    totalPracticeSeconds,
    practiceTimeLabel: formatPracticeTimeLabel(totalPracticeSeconds),
    modeCounts,
    trendSeries,
    subjectPerformance,
    sectionPerformance,
  };
}

/**
 * Builds a unified recent activity feed from real attempts, bookmarks, and PDF downloads.
 */
export function buildRecentActivity(
  attempts: UnifiedDashboardAttempt[],
  bookmarks: StudentBookmark[],
  downloads: StudentDownloadRecord[],
  limit = 8
): RecentActivityItem[] {
  const items: RecentActivityItem[] = [];

  for (const att of attempts.slice(0, limit)) {
    const badge = (att.modeLabel || att.mode).toUpperCase();
    const subtitle =
      att.answerKeyStatus === 'missing'
        ? `${badge} • Not Evaluated — answer key nahi di gayi • ${att.attempted}/${att.totalQuestions} answered`
        : att.answerKeyStatus === 'partial'
        ? `${badge} • ${att.score}/${att.maxScore} (${Math.round(att.percentage)}%) • Partial ${att.evaluatedQuestionsCount}/${att.totalQuestions} • ${Math.round(att.accuracy)}% accuracy`
        : `${badge} • ${att.score}/${att.maxScore} (${Math.round(att.percentage)}%) • ${Math.round(att.accuracy)}% accuracy`;
    items.push({
      id: `act_att_${att.id}`,
      kind: 'attempt',
      title: att.title,
      subtitle,
      timestamp: att.timestamp,
      dateLabel: att.date,
      mode: att.mode,
      resultId: att.id,
    });
  }

  for (const bm of bookmarks.slice(0, limit)) {
    const ts = Date.parse(bm.bookmarkedAt) || 0;
    items.push({
      id: `act_bm_${bm.id}`,
      kind: 'bookmark',
      title: bm.title,
      subtitle: `Bookmarked ${bm.itemType.toUpperCase()} • ${bm.examName} (${bm.questionCount} Qs)`,
      timestamp: ts,
      dateLabel: new Date(bm.bookmarkedAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      route: bm.route,
    });
  }

  for (const dl of downloads.slice(0, limit)) {
    const ts = Date.parse(dl.downloadedAt) || 0;
    items.push({
      id: `act_dl_${dl.id}`,
      kind: 'download',
      title: dl.title,
      subtitle: `Downloaded Result PDF • ${dl.scoreSummary}`,
      timestamp: ts,
      dateLabel: new Date(dl.downloadedAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      mode: dl.mode,
      resultId: dl.resultId,
    });
  }

  return items.sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
}
