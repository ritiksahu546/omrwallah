/**
 * Privacy-safe, 100% browser-local persistence store for OMRWallah's
 * expansion tools, brain games, daily learning, timers, countdowns, and
 * non-identifying kids game preferences / continue-playing state.
 *
 * ZERO Firebase Firestore or Storage reads/writes.
 * ZERO child-directed tracking, PII, or behavioural analytics.
 */

export interface RecentToolRecord {
  id: string;
  title: string;
  route: string;
  category: string;
  visitedAt: string;
}

export interface BrainGameBestScore {
  gameId: string;
  title: string;
  bestScore: number;
  bestAccuracy: number;
  difficulty: string;
  plays: number;
  updatedAt: string;
}

export interface DailyActivityRecord {
  dateKey: string;
  featureId: string;
  answered: number;
  correct: number;
  completedAt: string;
  selectedAnswers?: Record<number, number>;
}

export interface PersistedTimerState {
  mode: 'countdown' | 'stopwatch';
  isRunning: boolean;
  deadlineMs: number | null;
  remainingMs: number;
  startedAtMs: number | null;
  elapsedMs: number;
  durationSec: number;
}

export interface PersistedPomodoroState {
  phase: 'focus' | 'short' | 'long';
  isRunning: boolean;
  deadlineMs: number | null;
  remainingMs: number;
  focusMin: number;
  shortMin: number;
  longMin: number;
  cyclesCompleted: number;
}

export interface ExamCountdownItem {
  id: string;
  name: string;
  targetDate: string; // YYYY-MM-DD
  note?: string;
}

export interface KidsGamePrefs {
  soundEnabled: boolean;
  volume: number; // 0..1
  reducedMotion: boolean;
  language: 'en' | 'hi' | 'both';
}

export interface KidsContinueItem {
  gameId: string;
  difficulty: 'easy' | 'medium' | 'hard';
  updatedAt: string;
}

export const LOCAL_EXPANSION_STORAGE_KEYS = {
  recentTools: 'ow_local_recent_tools_v1',
  recentResources: 'ow_local_recent_resources_v1',
  brainScores: 'ow_local_brain_scores_v1',
  dailyProgress: 'ow_local_daily_progress_v1',
  studyTimer: 'ow_local_study_timer_v1',
  pomodoro: 'ow_local_pomodoro_v1',
  examCountdowns: 'ow_local_exam_countdowns_v1',
  kidsSound: 'ow_local_kids_sound_v1',
  kidsPrefs: 'ow_local_kids_prefs_v1',
  kidsContinue: 'ow_local_kids_continue_v1',
} as const;

export const LOCAL_EXPANSION_KEY_LIST: readonly string[] = Object.values(
  LOCAL_EXPANSION_STORAGE_KEYS
);

function hasUsableLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (!hasUsableLocalStorage()) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : (parsed as T);
  } catch {
    // Gracefully ignore corrupted JSON and remove the bad key so future writes stay clean
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore
    }
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): boolean {
  if (!hasUsableLocalStorage()) {
    return false;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Gracefully handle storage quota or disabled private mode
    return false;
  }
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function recordRecentTool(
  id: string,
  title: string,
  route: string,
  category: string
): void {
  if (category === 'kids') return; // Never log child-directed activity history
  const existing = safeReadJson<RecentToolRecord[]>(LOCAL_EXPANSION_STORAGE_KEYS.recentTools, []);
  const safeList = Array.isArray(existing) ? existing : [];
  const next: RecentToolRecord[] = [
    { id, title, route, category, visitedAt: new Date().toISOString() },
    ...safeList.filter((item) => item && (item.id !== id || item.category !== category)),
  ].slice(0, 12);
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.recentTools, next);
}

export function getRecentTools(): RecentToolRecord[] {
  const res = safeReadJson<RecentToolRecord[]>(LOCAL_EXPANSION_STORAGE_KEYS.recentTools, []);
  return Array.isArray(res) ? res : [];
}

export function recordRecentResource(id: string, title: string, route: string): void {
  const existing = safeReadJson<RecentToolRecord[]>(
    LOCAL_EXPANSION_STORAGE_KEYS.recentResources,
    []
  );
  const safeList = Array.isArray(existing) ? existing : [];
  const next: RecentToolRecord[] = [
    { id, title, route, category: 'resources', visitedAt: new Date().toISOString() },
    ...safeList.filter((item) => item && item.id !== id),
  ].slice(0, 10);
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.recentResources, next);
}

export function getRecentResources(): RecentToolRecord[] {
  const res = safeReadJson<RecentToolRecord[]>(LOCAL_EXPANSION_STORAGE_KEYS.recentResources, []);
  return Array.isArray(res) ? res : [];
}

export function saveBrainGameScore(
  gameId: string,
  title: string,
  score: number,
  accuracy: number,
  difficulty: string
): BrainGameBestScore[] {
  const raw = safeReadJson<Record<string, BrainGameBestScore>>(
    LOCAL_EXPANSION_STORAGE_KEYS.brainScores,
    {}
  );
  const all = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const prev = all[gameId];
  const isBetter =
    !prev ||
    score > prev.bestScore ||
    (score === prev.bestScore && accuracy > prev.bestAccuracy);
  all[gameId] = {
    gameId,
    title,
    bestScore: isBetter ? score : prev.bestScore,
    bestAccuracy: isBetter ? accuracy : prev.bestAccuracy,
    difficulty: isBetter ? difficulty : prev.difficulty,
    plays: (prev?.plays || 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.brainScores, all);
  return Object.values(all);
}

export function getBrainGameScores(): BrainGameBestScore[] {
  const raw = safeReadJson<Record<string, BrainGameBestScore>>(
    LOCAL_EXPANSION_STORAGE_KEYS.brainScores,
    {}
  );
  const all = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return Object.values(all)
    .filter((entry) => entry && typeof entry.gameId === 'string')
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export function saveDailyActivityResult(record: DailyActivityRecord): void {
  const raw = safeReadJson<DailyActivityRecord[]>(LOCAL_EXPANSION_STORAGE_KEYS.dailyProgress, []);
  const all = Array.isArray(raw) ? raw : [];
  const filtered = all.filter(
    (r) => r && !(r.dateKey === record.dateKey && r.featureId === record.featureId)
  );
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.dailyProgress, [record, ...filtered].slice(0, 60));
}

export function getDailyActivityResults(): DailyActivityRecord[] {
  const raw = safeReadJson<DailyActivityRecord[]>(LOCAL_EXPANSION_STORAGE_KEYS.dailyProgress, []);
  return Array.isArray(raw) ? raw : [];
}

export function getStudyTimerState(): PersistedTimerState | null {
  return safeReadJson<PersistedTimerState | null>(LOCAL_EXPANSION_STORAGE_KEYS.studyTimer, null);
}

export function saveStudyTimerState(state: PersistedTimerState): void {
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.studyTimer, state);
}

export function getPomodoroState(): PersistedPomodoroState | null {
  return safeReadJson<PersistedPomodoroState | null>(LOCAL_EXPANSION_STORAGE_KEYS.pomodoro, null);
}

export function savePomodoroState(state: PersistedPomodoroState): void {
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.pomodoro, state);
}

export function getExamCountdowns(): ExamCountdownItem[] {
  const raw = safeReadJson<ExamCountdownItem[]>(LOCAL_EXPANSION_STORAGE_KEYS.examCountdowns, []);
  return Array.isArray(raw) ? raw : [];
}

export function saveExamCountdowns(items: ExamCountdownItem[]): void {
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.examCountdowns, items.slice(0, 20));
}

export function getKidsSoundEnabled(): boolean {
  const prefs = getKidsGamePrefs();
  return prefs.soundEnabled;
}

export function setKidsSoundEnabled(enabled: boolean): void {
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.kidsSound, enabled);
  saveKidsGamePrefs({ ...getKidsGamePrefs(), soundEnabled: enabled });
}

const DEFAULT_KIDS_PREFS: KidsGamePrefs = {
  soundEnabled: true,
  volume: 0.65,
  reducedMotion: false,
  language: 'both',
};

export function getKidsGamePrefs(): KidsGamePrefs {
  const legacySound = safeReadJson<boolean | null>(LOCAL_EXPANSION_STORAGE_KEYS.kidsSound, null);
  const raw = safeReadJson<Partial<KidsGamePrefs> | null>(
    LOCAL_EXPANSION_STORAGE_KEYS.kidsPrefs,
    null
  );
  const systemReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    soundEnabled:
      typeof raw?.soundEnabled === 'boolean'
        ? raw.soundEnabled
        : typeof legacySound === 'boolean'
        ? legacySound
        : DEFAULT_KIDS_PREFS.soundEnabled,
    volume:
      typeof raw?.volume === 'number' && Number.isFinite(raw.volume)
        ? Math.max(0, Math.min(1, raw.volume))
        : DEFAULT_KIDS_PREFS.volume,
    reducedMotion:
      typeof raw?.reducedMotion === 'boolean' ? raw.reducedMotion : systemReduced,
    language:
      raw?.language === 'en' || raw?.language === 'hi' || raw?.language === 'both'
        ? raw.language
        : DEFAULT_KIDS_PREFS.language,
  };
}

export function saveKidsGamePrefs(prefs: KidsGamePrefs): void {
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.kidsSound, prefs.soundEnabled);
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.kidsPrefs, prefs);
}

/**
 * Non-identifying device-local Continue Playing list for Kids Games.
 * Stores ONLY gameId, difficulty, and timestamp — never child names, emails, or PII.
 */
export function recordKidsContinueGame(
  gameId: string,
  difficulty: 'easy' | 'medium' | 'hard'
): void {
  const existing = getKidsContinueGames();
  const next: KidsContinueItem[] = [
    { gameId, difficulty, updatedAt: new Date().toISOString() },
    ...existing.filter((item) => item.gameId !== gameId),
  ].slice(0, 4);
  safeWriteJson(LOCAL_EXPANSION_STORAGE_KEYS.kidsContinue, next);
}

export function getKidsContinueGames(): KidsContinueItem[] {
  const raw = safeReadJson<KidsContinueItem[]>(LOCAL_EXPANSION_STORAGE_KEYS.kidsContinue, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item) =>
      item &&
      typeof item.gameId === 'string' &&
      (item.difficulty === 'easy' || item.difficulty === 'medium' || item.difficulty === 'hard')
  );
}

export function clearKidsLocalData(): void {
  if (!hasUsableLocalStorage()) return;
  [
    LOCAL_EXPANSION_STORAGE_KEYS.kidsSound,
    LOCAL_EXPANSION_STORAGE_KEYS.kidsPrefs,
    LOCAL_EXPANSION_STORAGE_KEYS.kidsContinue,
  ].forEach((k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  });
}

export function clearAllLocalExpansionData(): void {
  if (!hasUsableLocalStorage()) return;
  LOCAL_EXPANSION_KEY_LIST.forEach((k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  });
}
