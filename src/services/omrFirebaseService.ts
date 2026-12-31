import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
} from 'firebase/firestore';
import { ref as storageRef, listAll, deleteObject } from 'firebase/storage';
import { db, auth, storage, getAppCheckTokenSafe } from '../lib/firebase';
import { getValidSupabaseSession, isSupabaseActive } from '../lib/supabase';
import { OMRConfig, TestResult } from '../types/omr';
import { UnifiedAttemptResult } from '../types/pyq';
import { DEFAULT_OMR_CONFIG, TEMPLATES_DATA } from '../data/templates';

const VALID_FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

const SHARED_STATIC_SHEET_IDS = new Set<string>([
  DEFAULT_OMR_CONFIG.id,
  'omr-default-1',
  'default-omr',
  'neet-200-full',
  'jee-main-75',
  ...TEMPLATES_DATA.flatMap((t) => [t.id, t.config.id]),
]);

export const isSharedStaticSheetId = (id?: string | null): boolean => {
  if (!id || typeof id !== 'string') return true;
  if (!VALID_FIRESTORE_ID_REGEX.test(id)) return true;
  return SHARED_STATIC_SHEET_IDS.has(id);
};

export const generateUniqueSheetId = (userId?: string | null): string => {
  const prefix = (userId || 'local').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'local';
  const rand = Math.random().toString(36).slice(2, 8);
  return `sheet_${prefix}_${Date.now()}_${rand}`;
};

export const generateUniqueResultId = (userId?: string | null): string => {
  const prefix = (userId || 'local').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'local';
  const rand = Math.random().toString(36).slice(2, 8);
  return `res_${prefix}_${Date.now()}_${rand}`;
};

const isPermissionDeniedError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  const message = (error as { message?: string }).message || '';
  return code === 'permission-denied' || message.includes('Missing or insufficient permissions');
};

const sanitizeForFirestore = <T>(data: T): T => JSON.parse(JSON.stringify(data)) as T;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const QUOTA_COOLDOWN_MS = 10 * 60 * 1000;
const QUOTA_COOLDOWN_KEY = 'omrwallah_firestore_quota_cooldown_until';
let quotaCooldownUntilMem = 0;
let quotaWarnLogged = false;

export const isQuotaExceededError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const code = String((error as { code?: string }).code || '').toLowerCase();
  const message = String((error as { message?: string }).message || '').toLowerCase();
  return (
    code === 'resource-exhausted' ||
    message.includes('quota limit exceeded') ||
    message.includes('quota exceeded') ||
    message.includes('free daily read units')
  );
};

export const markFirestoreQuotaExceeded = (): void => {
  const until = Date.now() + QUOTA_COOLDOWN_MS;
  quotaCooldownUntilMem = until;
  if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(QUOTA_COOLDOWN_KEY, String(until));
    } catch {
      // Ignore storage access errors
    }
  }
};

export const isFirestoreQuotaCooldownActive = (): boolean => {
  const now = Date.now();
  if (quotaCooldownUntilMem > now) return true;
  if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(QUOTA_COOLDOWN_KEY);
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > now) {
          quotaCooldownUntilMem = parsed;
          return true;
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return false;
};

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  if (isQuotaExceededError(error)) {
    markFirestoreQuotaExceeded();
    if (!quotaWarnLogged) {
      quotaWarnLogged = true;
      console.warn(
        'Firestore daily free-tier read quota reached; using cached/local data until quota resets at midnight Pacific.'
      );
    }
    return errInfo;
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

const buildOMRSheetPayload = (sheet: OMRConfig, id: string, activeUid: string): OMRConfig => {
  const now = new Date().toISOString();
  const rawTitle = typeof sheet.title === 'string' ? sheet.title.trim() : '';
  const safeTitle = (rawTitle || 'Untitled OMR Sheet').slice(0, 200);
  const rawCount =
    typeof sheet.questionsCount === 'number' && Number.isFinite(sheet.questionsCount)
      ? Math.round(sheet.questionsCount)
      : 50;
  const safeQuestionsCount = Math.max(1, Math.min(300, rawCount));

  return sanitizeForFirestore<OMRConfig>({
    ...sheet,
    id,
    userId: activeUid,
    title: safeTitle,
    questionsCount: safeQuestionsCount,
    createdAt: sheet.createdAt || now,
    updatedAt: now,
  });
};

// Save or update OMR Sheet in Firestore (enforces authenticated user ownership & rules compatibility)
export const saveOMRSheetToFirestore = async (sheet: OMRConfig, userId: string): Promise<OMRConfig> => {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) {
    throw new Error('User must be authenticated to save OMR sheets to Firestore');
  }

  const needsNewId =
    isSharedStaticSheetId(sheet.id) || (Boolean(sheet.userId) && sheet.userId !== activeUid);
  const targetId = needsNewId ? generateUniqueSheetId(activeUid) : sheet.id;
  const payload = buildOMRSheetPayload(sheet, targetId, activeUid);
  const path = `omr_sheets/${targetId}`;

  try {
    const sheetDocRef = doc(db, 'omr_sheets', targetId);
    if (needsNewId) {
      await setDoc(sheetDocRef, payload);
    } else {
      await setDoc(sheetDocRef, payload, { merge: true });
    }
    return payload;
  } catch (error) {
    // If an older local sheet ID collided with a document owned by another user, mint a fresh user-scoped ID
    if (!needsNewId && isPermissionDeniedError(error)) {
      const fallbackId = generateUniqueSheetId(activeUid);
      const fallbackPayload = buildOMRSheetPayload(sheet, fallbackId, activeUid);
      const fallbackPath = `omr_sheets/${fallbackId}`;
      try {
        await setDoc(doc(db, 'omr_sheets', fallbackId), fallbackPayload);
        return fallbackPayload;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.WRITE, fallbackPath);
        throw retryError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
};

// Delete OMR Sheet from Firestore
export const deleteOMRSheetFromFirestore = async (sheetId: string): Promise<void> => {
  if (isSharedStaticSheetId(sheetId)) return;
  const path = `omr_sheets/${sheetId}`;
  try {
    const sheetDocRef = doc(db, 'omr_sheets', sheetId);
    await deleteDoc(sheetDocRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
};

// Fetch single OMR Sheet from Firestore (supports intentional public templates or owner access)
export const getOMRSheetFromFirestore = async (sheetId: string): Promise<OMRConfig | null> => {
  if (isFirestoreQuotaCooldownActive()) return null;
  const path = `omr_sheets/${sheetId}`;
  try {
    const sheetDocRef = doc(db, 'omr_sheets', sheetId);
    const snap = await getDoc(sheetDocRef);
    if (snap.exists()) {
      return snap.data() as OMRConfig;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    if (isQuotaExceededError(error)) return null;
    throw error;
  }
};

// Listen to user's saved OMR sheets in real-time (strictly bounded to owner UID)
export const subscribeToUserOMRSheets = (
  userId: string,
  callback: (sheets: OMRConfig[]) => void
) => {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid || isFirestoreQuotaCooldownActive()) {
    return () => {};
  }
  const path = 'omr_sheets';
  const q = query(
    collection(db, 'omr_sheets'),
    where('userId', '==', activeUid),
    limit(100)
  );

  return onSnapshot(q, (snapshot) => {
    const sheets: OMRConfig[] = [];
    snapshot.forEach((docSnap) => {
      sheets.push(docSnap.data() as OMRConfig);
    });
    // Sort by updatedAt descending
    sheets.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    callback(sheets);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, path);
  });
};

// Fetch user's saved OMR sheets one-shot (strictly bounded to owner UID)
export const getUserOMRSheets = async (userId: string): Promise<OMRConfig[]> => {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid || isFirestoreQuotaCooldownActive()) return [];
  const path = 'omr_sheets';
  try {
    const q = query(collection(db, 'omr_sheets'), where('userId', '==', activeUid), limit(100));
    const snap = await getDocs(q);
    const sheets: OMRConfig[] = [];
    snap.forEach((docSnap) => {
      sheets.push(docSnap.data() as OMRConfig);
    });
    sheets.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return sheets;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    if (isQuotaExceededError(error)) return [];
    throw error;
  }
};

// Listen to public OMR templates (preserves intentional public access)
export const subscribeToPublicOMRSheets = (
  callback: (sheets: OMRConfig[]) => void
) => {
  if (isFirestoreQuotaCooldownActive()) {
    return () => {};
  }
  const path = 'omr_sheets';
  const q = query(
    collection(db, 'omr_sheets'),
    where('isPublic', '==', true),
    limit(50)
  );

  return onSnapshot(q, (snapshot) => {
    const sheets: OMRConfig[] = [];
    snapshot.forEach((docSnap) => {
      sheets.push(docSnap.data() as OMRConfig);
    });
    sheets.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    callback(sheets);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, path);
  });
};

export const buildTestResultPayload = (
  result: TestResult,
  id: string,
  activeUid: string
): TestResult & { createdAt: string; updatedAt: string } => {
  const now = new Date().toISOString();
  const rawName = typeof result.testName === 'string' ? result.testName.trim() : '';
  const safeName = (rawName || 'Practice Test').slice(0, 200);
  const existingCreatedAt = (result as TestResult & { createdAt?: string }).createdAt;

  // Explicit allowlist matching firestore.rules hasAllowedTestResultKeys().
  // Intentionally EXCLUDES verifiedByServer, serverEvaluationId, scoringSource, and
  // any unknown/privileged keys so clients can never write server-verification claims.
  const payload: Partial<TestResult> & { createdAt: string; updatedAt: string } = {
    id,
    userId: activeUid,
    testName: safeName,
    date: typeof result.date === 'string' && result.date ? result.date : now,
    totalQuestions: Math.max(1, Math.min(300, Math.round(result.totalQuestions || 1))),
    attempted: Math.max(0, Math.round(result.attempted || 0)),
    correct: Math.max(0, Math.round(result.correct || 0)),
    wrong: Math.max(0, Math.round(result.wrong || 0)),
    unattempted: Math.max(0, Math.round(result.unattempted || 0)),
    score: typeof result.score === 'number' && Number.isFinite(result.score) ? result.score : 0,
    maxScore:
      typeof result.maxScore === 'number' && Number.isFinite(result.maxScore) ? result.maxScore : 0,
    accuracy:
      typeof result.accuracy === 'number' && Number.isFinite(result.accuracy) ? result.accuracy : 0,
    timeTaken: typeof result.timeTaken === 'string' ? result.timeTaken : '00:00',
    answers: result.answers && typeof result.answers === 'object' ? result.answers : {},
    answerKey: result.answerKey && typeof result.answerKey === 'object' ? result.answerKey : {},
    createdAt: typeof existingCreatedAt === 'string' && existingCreatedAt ? existingCreatedAt : now,
    updatedAt: now,
  };

  if (typeof result.attemptId === 'string' && result.attemptId) {
    payload.attemptId = result.attemptId;
  }
  if (typeof result.sheetId === 'string' && result.sheetId) {
    payload.sheetId = result.sheetId;
  }
  if (typeof result.paperId === 'string' && result.paperId) {
    payload.paperId = result.paperId;
  }
  if (result.examMode === 'cbt' || result.examMode === 'omr') {
    payload.examMode = result.examMode;
  }
  if (typeof result.markingCorrect === 'number' && Number.isFinite(result.markingCorrect)) {
    payload.markingCorrect = result.markingCorrect;
  }
  if (typeof result.markingWrong === 'number' && Number.isFinite(result.markingWrong)) {
    payload.markingWrong = result.markingWrong;
  }
  if (typeof result.percentage === 'number' && Number.isFinite(result.percentage)) {
    payload.percentage = result.percentage;
  }
  if (typeof result.evaluationPending === 'boolean') {
    payload.evaluationPending = result.evaluationPending;
  }
  if (
    typeof result.evaluatedQuestionsCount === 'number' &&
    Number.isFinite(result.evaluatedQuestionsCount)
  ) {
    payload.evaluatedQuestionsCount = Math.max(
      0,
      Math.min(300, Math.round(result.evaluatedQuestionsCount))
    );
  }
  if (typeof result.notEvaluated === 'number' && Number.isFinite(result.notEvaluated)) {
    payload.notEvaluated = Math.max(0, Math.min(300, Math.round(result.notEvaluated)));
  }
  if (
    result.answerKeyStatus === 'complete' ||
    result.answerKeyStatus === 'partial' ||
    result.answerKeyStatus === 'missing'
  ) {
    payload.answerKeyStatus = result.answerKeyStatus;
  }
  if (
    typeof result.optionsCount === 'number' &&
    Number.isInteger(result.optionsCount) &&
    result.optionsCount >= 2 &&
    result.optionsCount <= 6
  ) {
    payload.optionsCount = result.optionsCount;
  }
  if (Array.isArray(result.sectionPerformance)) {
    payload.sectionPerformance = result.sectionPerformance;
  }
  if (Array.isArray(result.subjectWise)) {
    payload.subjectWise = result.subjectWise;
  }
  if (Array.isArray(result.questionReviews)) {
    payload.questionReviews = result.questionReviews;
  }

  return sanitizeForFirestore<TestResult & { createdAt: string; updatedAt: string }>(
    payload as TestResult & { createdAt: string; updatedAt: string }
  );
};

// Save Test Result to Firestore (enforces authenticated user ownership & rules compatibility)
export const saveTestResultToFirestore = async (result: TestResult, userId: string): Promise<TestResult> => {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) {
    throw new Error('User must be authenticated to save test results to Firestore');
  }

  const needsNewId =
    !result.id ||
    !VALID_FIRESTORE_ID_REGEX.test(result.id) ||
    (Boolean(result.userId) && result.userId !== activeUid);
  const targetId = needsNewId ? generateUniqueResultId(activeUid) : result.id;
  const payload = buildTestResultPayload(result, targetId, activeUid);
  const path = `test_results/${targetId}`;

  const withLocalVerification = (saved: TestResult): TestResult => ({
    ...saved,
    ...(result.verifiedByServer === true && result.serverEvaluationId
      ? {
          verifiedByServer: true,
          serverEvaluationId: result.serverEvaluationId,
          scoringSource: 'server_verified' as const,
        }
      : {
          verifiedByServer: false,
          scoringSource: 'client_practice' as const,
        }),
  });

  try {
    const resultDocRef = doc(db, 'test_results', targetId);
    if (needsNewId) {
      await setDoc(resultDocRef, payload);
    } else {
      await setDoc(resultDocRef, payload, { merge: true });
    }
    return withLocalVerification(payload);
  } catch (error) {
    if (!needsNewId && isPermissionDeniedError(error)) {
      const fallbackId = generateUniqueResultId(activeUid);
      const fallbackPayload = buildTestResultPayload(result, fallbackId, activeUid);
      const fallbackPath = `test_results/${fallbackId}`;
      try {
        await setDoc(doc(db, 'test_results', fallbackId), fallbackPayload);
        return withLocalVerification(fallbackPayload);
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.WRITE, fallbackPath);
        throw retryError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
};

// Delete Test Result from Firestore
export const deleteTestResultFromFirestore = async (resultId: string): Promise<void> => {
  if (!resultId || !VALID_FIRESTORE_ID_REGEX.test(resultId)) return;
  const path = `test_results/${resultId}`;
  try {
    const resultDocRef = doc(db, 'test_results', resultId);
    await deleteDoc(resultDocRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
};

// Listen to user's test results in real-time (strictly bounded to owner UID)
export const subscribeToUserTestResults = (
  userId: string,
  callback: (results: TestResult[]) => void
) => {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid || isFirestoreQuotaCooldownActive()) {
    return () => {};
  }
  const path = 'test_results';
  const q = query(
    collection(db, 'test_results'),
    where('userId', '==', activeUid),
    limit(100)
  );

  return onSnapshot(q, (snapshot) => {
    const results: TestResult[] = [];
    snapshot.forEach((docSnap) => {
      results.push(docSnap.data() as TestResult);
    });
    callback(results);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, path);
  });
};

// Fetch user's test results one-shot (strictly bounded to owner UID)
export const getUserTestResults = async (userId: string): Promise<TestResult[]> => {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid || isFirestoreQuotaCooldownActive()) return [];
  const path = 'test_results';
  try {
    const q = query(collection(db, 'test_results'), where('userId', '==', activeUid), limit(100));
    const snap = await getDocs(q);
    const results: TestResult[] = [];
    snap.forEach((docSnap) => {
      results.push(docSnap.data() as TestResult);
    });
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    if (isQuotaExceededError(error)) return [];
    throw error;
  }
};

export interface CloudDeletionStepReport {
  step: string;
  ok: boolean;
  deletedCount: number;
  error?: string;
}

export interface FullCloudDeletionReport {
  ok: boolean;
  deletedSheets: number;
  deletedResults: number;
  deletedAttempts: number;
  deletedEvaluatedResults: number;
  deletedBookmarks: number;
  deletedStorageFiles: number;
  deletedProfile: boolean;
  failedSteps: string[];
  steps: CloudDeletionStepReport[];
}

const isMissingNotFoundError = (error: unknown): boolean => {
  const code = String((error as { code?: string })?.code || '').toLowerCase();
  return code === 'not-found' || code === 'storage/object-not-found';
};

async function deleteStoragePrefixRecursive(prefixPath: string): Promise<number> {
  const folderRef = storageRef(storage, prefixPath);
  const listed = await listAll(folderRef);
  let deleted = 0;

  for (const item of listed.items) {
    try {
      await deleteObject(item);
      deleted += 1;
    } catch (err) {
      if (!isMissingNotFoundError(err)) {
        throw err;
      }
    }
  }

  for (const subPrefix of listed.prefixes) {
    deleted += await deleteStoragePrefixRecursive(subPrefix.fullPath);
  }

  return deleted;
}

/**
 * Fail-closed deletion of all Firestore records and private Storage files owned by the
 * authenticated user: omr_sheets, test_results, attempts, results, bookmarks,
 * Storage users/{uid}/**, and users/{uid} profile.
 *
 * Never reports ok=true if any required cleanup step fails.
 */
export const deleteAllUserCloudData = async (userId: string): Promise<FullCloudDeletionReport> => {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) {
    return {
      ok: false,
      deletedSheets: 0,
      deletedResults: 0,
      deletedAttempts: 0,
      deletedEvaluatedResults: 0,
      deletedBookmarks: 0,
      deletedStorageFiles: 0,
      deletedProfile: false,
      failedSteps: ['auth'],
      steps: [{ step: 'auth', ok: false, deletedCount: 0, error: 'No authenticated user.' }],
    };
  }

  const steps: CloudDeletionStepReport[] = [];
  let deletedSheets = 0;
  let deletedResults = 0;
  let deletedAttempts = 0;
  let deletedEvaluatedResults = 0;
  let deletedBookmarks = 0;
  let deletedStorageFiles = 0;
  let deletedProfile = false;

  const deleteOwnedCollection = async (
    collectionName: 'omr_sheets' | 'test_results' | 'attempts' | 'results' | 'bookmarks',
    skipStaticSheets = false
  ): Promise<number> => {
    try {
      const q = query(collection(db, collectionName), where('userId', '==', activeUid), limit(250));
      const snap = await getDocs(q);
      let count = 0;
      for (const docSnap of snap.docs) {
        if (skipStaticSheets && isSharedStaticSheetId(docSnap.id)) {
          continue;
        }
        await deleteDoc(doc(db, collectionName, docSnap.id));
        count += 1;
      }
      steps.push({ step: collectionName, ok: true, deletedCount: count });
      return count;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${collectionName} (uid=${activeUid})`);
      steps.push({
        step: collectionName,
        ok: false,
        deletedCount: 0,
        error: error instanceof Error ? error.message : String(error),
      });
      return 0;
    }
  };

  deletedSheets = await deleteOwnedCollection('omr_sheets', true);
  deletedResults = await deleteOwnedCollection('test_results');
  deletedAttempts = await deleteOwnedCollection('attempts');
  deletedEvaluatedResults = await deleteOwnedCollection('results');
  deletedBookmarks = await deleteOwnedCollection('bookmarks');

  // Delete private Storage files under users/{uid}/**
  try {
    deletedStorageFiles = await deleteStoragePrefixRecursive(`users/${activeUid}`);
    steps.push({ step: 'storage_private_files', ok: true, deletedCount: deletedStorageFiles });
  } catch (error) {
    if (isMissingNotFoundError(error)) {
      steps.push({ step: 'storage_private_files', ok: true, deletedCount: 0 });
    } else {
      steps.push({
        step: 'storage_private_files',
        ok: false,
        deletedCount: 0,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Delete user profile document users/{uid} last
  try {
    await deleteDoc(doc(db, 'users', activeUid));
    deletedProfile = true;
    steps.push({ step: 'users_profile', ok: true, deletedCount: 1 });
  } catch (error) {
    if (isMissingNotFoundError(error)) {
      deletedProfile = true;
      steps.push({ step: 'users_profile', ok: true, deletedCount: 0 });
    } else {
      handleFirestoreError(error, OperationType.DELETE, `users/${activeUid}`);
      steps.push({
        step: 'users_profile',
        ok: false,
        deletedCount: 0,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const failedSteps = steps.filter((s) => !s.ok).map((s) => s.step);

  return {
    ok: failedSteps.length === 0,
    deletedSheets,
    deletedResults,
    deletedAttempts,
    deletedEvaluatedResults,
    deletedBookmarks,
    deletedStorageFiles,
    deletedProfile,
    failedSteps,
    steps,
  };
};

// Backward-compatible alias
export const deleteAllUserFirestoreData = deleteAllUserCloudData;

export interface ServerAccountDeletionResponse {
  ok: boolean;
  unavailable?: boolean;
  requiresReauth?: boolean;
  retryable?: boolean;
  failedSteps?: string[];
  message?: string;
  deletedCounts?: {
    omr_sheets?: number;
    test_results?: number;
    attempts?: number;
    results?: number;
    bookmarks?: number;
    storageFiles?: number;
  };
}

/**
 * Invokes the authenticated server-side account deletion endpoint (/api/account/delete).
 * Returns unavailable=true only when the serverless endpoint is not hosted in the current environment
 * (e.g. local Vite dev) or server credentials are not yet configured (HTTP 404/503).
 */
export const requestServerAccountDeletion = async (
  idToken: string
): Promise<ServerAccountDeletionResponse> => {
  if (typeof fetch === 'undefined') {
    return { ok: false, unavailable: true, message: 'Fetch unavailable in this runtime.' };
  }
  try {
    const appCheckToken = await getAppCheckTokenSafe();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (appCheckToken) {
      headers['X-Firebase-AppCheck'] = appCheckToken;
    }

    const res = await fetch('/api/account/delete', {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers,
      body: JSON.stringify({ confirm: 'DELETE' }),
    });

    if (res.status === 404 || res.status === 503) {
      return {
        ok: false,
        unavailable: true,
        message: 'Server-side account deletion endpoint is not configured in this environment.',
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        unavailable: true,
        message: 'Server account deletion route returned non-JSON response.',
      };
    }

    const payload = (await res.json()) as ServerAccountDeletionResponse;
    return {
      ...payload,
      ok: Boolean(res.ok && payload.ok),
    };
  } catch {
    return {
      ok: false,
      unavailable: true,
      message: 'Could not reach server-side account deletion endpoint.',
    };
  }
};

export interface ServerScoringRequest {
  paperId: string;
  attemptId: string;
  answers: Record<string, string>;
  timeTakenSeconds?: number;
}

export interface ServerScoringResponse {
  ok: boolean;
  unavailable?: boolean;
  idempotent?: boolean;
  verifiedByServer?: boolean;
  status?: number;
  code?: string;
  evaluationId?: string;
  score?: number;
  maxScore?: number;
  percentage?: number;
  accuracy?: number;
  correct?: number;
  wrong?: number;
  unattempted?: number;
  dropped?: number;
  attempted?: number;
  totalQuestions?: number;
  evaluatedAt?: string;
  error?: string;
  backend?: string;
  locked?: boolean;
  bonus?: number;
  marksPerQuestion?: number;
  /** Supabase mode: post-submit review (correct_key sirf yahin, submit ke baad). */
  review?: Array<{
    q_no: number;
    your_key: string | null;
    correct_key: string;
    accepted_keys?: string[];
    status: 'correct' | 'wrong' | 'skipped' | 'bonus';
    marks_awarded: number;
    explanation_en?: string | null;
    explanation_hi?: string | null;
  }>;
}

export interface ServerScoringEligiblePaper {
  id: string;
  status?: string;
  isDemonstration?: boolean;
  paperType?: string;
  competitiveLocked?: boolean;
  scoringMode?: 'client_practice' | 'server_only';
  isFreeDemo?: boolean;
}

const SUPABASE_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Supabase mode me har published uuid paper server-scored hai (answer key
 * client par hai hi nahi), demo samet — access ka faisla server RPC
 * (can_access_paper) karta hai. Workspace (PYQ/CBT) is predicate par
 * server start + server scoring primary chalata hai aur session
 * useOptionalAuth se leta hai; competitiveLocked flag isliye nahi badla
 * gaya taaki flag OFF par Firebase behaviour bilkul same rahe.
 * Register gate UI layer ka kaam hai.
 */
export const isSupabaseServerScoredPaper = (
  paper: ServerScoringEligiblePaper | null | undefined
): boolean => {
  if (!isSupabaseActive() || !paper?.id) return false;
  return paper.status === 'published' && SUPABASE_UUID_RE.test(paper.id);
};

/**
 * Attempt/scoring ke liye sahi bearer token: Supabase mode me Supabase
 * session token (caller ne Firebase token diya ho tab bhi), warna caller
 * ka token jaisa hai waisa. Session na mile to null — guest practice
 * register gate par rukegi, server bhi 401 dega.
 */
const resolvePracticeAuthToken = async (
  callerToken: string
): Promise<string | null> => {
  if (isSupabaseActive()) {
    try {
      const session = await getValidSupabaseSession();
      if (session?.accessToken) return session.accessToken;
    } catch {
      // neeche fallback
    }
    return callerToken || null;
  }
  return callerToken || null;
};

/**
 * Returns true if the paper is a protected competitive exam whose answer keys stay server-only.
 */
export const isCompetitiveServerOnlyPaper = (
  paper: ServerScoringEligiblePaper | null | undefined
): boolean => {
  if (!paper) return false;
  return Boolean(paper.competitiveLocked === true || paper.scoringMode === 'server_only');
};

/**
 * Returns true if a published, non-demo, non-local exam paper is eligible for trusted
 * server-side scoring via /api/scoring/evaluate.
 */
export const isPaperEligibleForServerScoring = (
  paper: ServerScoringEligiblePaper | null | undefined
): boolean => {
  if (!paper || !paper.id) return false;
  if (isSupabaseServerScoredPaper(paper)) return true;
  if (paper.status !== 'published') return false;
  if (paper.id.startsWith('local-pdf-')) return false;
  if (isCompetitiveServerOnlyPaper(paper)) return true;
  if (paper.isDemonstration || paper.paperType === 'demonstration') return false;
  return paper.paperType === 'pyq' || paper.paperType === 'mock';
};

/**
 * Safely merges a verified /api/scoring/evaluate response onto a UnifiedAttemptResult.
 * NEVER labels a result as server-verified unless response.ok && response.verifiedByServer === true
 * && a non-empty server evaluationId was returned.
 */
export const applyServerEvaluationToUnifiedResult = (
  base: UnifiedAttemptResult,
  serverRes: ServerScoringResponse | null | undefined
): UnifiedAttemptResult => {
  if (!serverRes || !serverRes.ok || serverRes.verifiedByServer !== true || !serverRes.evaluationId) {
    const { serverEvaluationId: _ignored, ...rest } = base;
    return {
      ...rest,
      verifiedByServer: false,
      scoringSource: 'client_practice',
    };
  }

  const evaluatedTotal =
    typeof serverRes.totalQuestions === 'number' && serverRes.totalQuestions > 0
      ? serverRes.totalQuestions
      : base.totalQuestions;

  // Client-side evaluated reviews me question text/options/section hota hai
  // (key nahi); server review me key/status/marks hota hai (text nahi).
  // Dono merge karo — pehle sirf server review rakha jata tha, isliye
  // review me Accepted "—" aur section analytics "Not Evaluated"/0%
  // dikhta tha, jabki headline score server ka sahi tha.
  const baseReviewByQ = new Map(
    (base.questionReviews || []).map((r) => [r.questionNo, r])
  );
  const marksPerQ =
    typeof serverRes.marksPerQuestion === 'number' && serverRes.marksPerQuestion > 0
      ? serverRes.marksPerQuestion
      : base.marksPerCorrect > 0
        ? base.marksPerCorrect
        : 1;

  const mappedReviews =
    Array.isArray(serverRes.review) && serverRes.review.length > 0
      ? serverRes.review.map((entry) => {
          const qNo = Number(entry.q_no) || 0;
          const baseRev = baseReviewByQ.get(qNo);
          const isBonus = entry.status === 'bonus' || entry.correct_key === 'ALL';
          const acceptedFromServer = (
            Array.isArray(entry.accepted_keys) && entry.accepted_keys.length > 0
              ? entry.accepted_keys
              : entry.correct_key && entry.correct_key !== 'ALL'
                ? [entry.correct_key]
                : []
          )
            .map((a) => String(a).trim().toUpperCase())
            .filter(Boolean);
          const acceptedAnswers = isBonus
            ? (baseRev?.options || []).map((o) => o.label.toUpperCase())
            : acceptedFromServer;
          const hasKey = isBonus || acceptedAnswers.length > 0;
          return {
            questionNo: qNo,
            sectionName: baseRev?.sectionName || '',
            subject: baseRev?.subject || '',
            studentAnswer: entry.your_key || baseRev?.studentAnswer || null,
            acceptedAnswers,
            answerType: isBonus
              ? ('bonus' as const)
              : acceptedAnswers.length > 1
                ? ('multi' as const)
                : ('single' as const),
            isBonus,
            isDropped: false,
            status: !hasKey
              ? ('not_evaluated' as const)
              : entry.status === 'correct'
                ? ('correct' as const)
                : entry.status === 'wrong'
                  ? ('incorrect' as const)
                  : entry.status === 'bonus'
                    ? (entry.your_key ? ('correct' as const) : ('bonus' as const))
                    : ('unattempted' as const),
            marksAwarded: hasKey ? Number(entry.marks_awarded) || 0 : 0,
            maxQuestionMarks: hasKey ? marksPerQ : 0,
            questionText: baseRev?.questionText,
            questionTextHi: baseRev?.questionTextHi,
            options: baseRev?.options,
            questionType: baseRev?.questionType || ('single_correct' as const),
            explanation: entry.explanation_en || baseRev?.explanation || undefined,
            explanationHi: entry.explanation_hi || baseRev?.explanationHi || undefined,
          };
        })
      : null;

  // Jhootha score kabhi nahi: server review aaya lekin kisi question ki
  // key hi nahi hai to score/accuracy mat dikhao — result ko
  // not-evaluated rakho, sirf attempted count sach hai.
  if (mappedReviews) {
    const evaluatedCount = mappedReviews.filter(
      (r) => r.status !== 'not_evaluated'
    ).length;
    if (evaluatedCount === 0) {
      const { serverEvaluationId: _ignored, ...rest } = base;
      return {
        ...rest,
        questionReviews: mappedReviews,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
        dropped: 0,
        notEvaluated: evaluatedTotal,
        evaluatedQuestionsCount: 0,
        answerKeyStatus: 'missing',
        positiveMarks: 0,
        negativeMarks: 0,
        bonusMarks: 0,
        finalScore: 0,
        maximumMarks: 0,
        percentage: 0,
        accuracy: 0,
        sectionPerformance: [],
        subjectPerformance: [],
        verifiedByServer: false,
        scoringSource: 'client_practice',
      };
    }
  }

  const reviews = mappedReviews || base.questionReviews || [];
  const correct = mappedReviews
    ? reviews.filter((r) => r.status === 'correct').length
    : typeof serverRes.correct === 'number'
      ? serverRes.correct
      : base.correct;
  const incorrect = mappedReviews
    ? reviews.filter((r) => r.status === 'incorrect').length
    : typeof serverRes.wrong === 'number'
      ? serverRes.wrong
      : base.incorrect;
  const notEvaluated = mappedReviews
    ? reviews.filter((r) => r.status === 'not_evaluated').length
    : 0;
  const evaluatedQuestionsCount = mappedReviews
    ? reviews.length - notEvaluated
    : evaluatedTotal;
  const attempted = mappedReviews
    ? reviews.filter((r) => Boolean(r.studentAnswer)).length
    : typeof serverRes.attempted === 'number'
      ? serverRes.attempted
      : base.attempted;
  const unattempted = mappedReviews
    ? reviews.filter((r) => r.status === 'unattempted').length
    : typeof serverRes.unattempted === 'number'
      ? serverRes.unattempted
      : base.unattempted;
  const positiveMarks = mappedReviews
    ? reviews
        .filter((r) => r.status === 'correct' && !r.isBonus)
        .reduce((sum, r) => sum + r.marksAwarded, 0)
    : base.positiveMarks;
  const bonusMarks = mappedReviews
    ? reviews
        .filter((r) => r.isBonus)
        .reduce((sum, r) => sum + r.marksAwarded, 0)
    : base.bonusMarks;
  const negativeMarks = mappedReviews
    ? Math.abs(
        reviews
          .filter((r) => r.status === 'incorrect')
          .reduce((sum, r) => sum + r.marksAwarded, 0)
      )
    : base.negativeMarks;
  const maximumMarks =
    typeof serverRes.maxScore === 'number' && serverRes.maxScore > 0
      ? serverRes.maxScore
      : mappedReviews
        ? reviews.reduce((sum, r) => sum + r.maxQuestionMarks, 0)
        : base.maximumMarks;
  const finalScore =
    typeof serverRes.score === 'number' ? serverRes.score : base.finalScore;
  const evaluatedAttempted = correct + incorrect;

  // Section/subject performance merged reviews se dobara banao — client
  // evaluation me key nahi thi, isliye purane section rows sab
  // not-evaluated (maxScore 0) the.
  const sectionPerformance = mappedReviews
    ? (base.sectionPerformance.length > 0
        ? base.sectionPerformance.map((sec) => ({
            sectionName: sec.sectionName,
            subject: sec.subject,
            startQ: sec.startQ,
            endQ: sec.endQ,
            rows: reviews.filter(
              (r) => r.questionNo >= sec.startQ && r.questionNo <= sec.endQ
            ),
          }))
        : Array.from(
            reviews.reduce((map, r) => {
              const name = r.sectionName || 'Full Paper';
              const bucket = map.get(name) || {
                sectionName: name,
                subject: r.subject || name,
                startQ: r.questionNo,
                endQ: r.questionNo,
                rows: [] as typeof reviews,
              };
              bucket.startQ = Math.min(bucket.startQ, r.questionNo);
              bucket.endQ = Math.max(bucket.endQ, r.questionNo);
              bucket.rows.push(r);
              map.set(name, bucket);
              return map;
            }, new Map<string, { sectionName: string; subject: string; startQ: number; endQ: number; rows: typeof reviews }>()).values()
          )
      ).map((sec) => {
        const sCorrect = sec.rows.filter((r) => r.status === 'correct').length;
        const sIncorrect = sec.rows.filter((r) => r.status === 'incorrect').length;
        const sBonusRows = sec.rows.filter((r) => r.isBonus);
        const sScore = sec.rows.reduce((sum, r) => sum + r.marksAwarded, 0);
        const sMax = sec.rows.reduce((sum, r) => sum + r.maxQuestionMarks, 0);
        const sEval = sCorrect + sIncorrect;
        return {
          sectionName: sec.sectionName,
          subject: sec.subject,
          startQ: sec.startQ,
          endQ: sec.endQ,
          totalQuestions: sec.rows.length,
          attempted: sec.rows.filter((r) => Boolean(r.studentAnswer)).length,
          correct: sCorrect,
          incorrect: sIncorrect,
          unattempted: sec.rows.filter((r) => r.status === 'unattempted').length,
          dropped: sec.rows.filter((r) => r.status === 'bonus').length,
          ...(sec.rows.some((r) => r.status === 'not_evaluated')
            ? {
                notEvaluated: sec.rows.filter(
                  (r) => r.status === 'not_evaluated'
                ).length,
              }
            : {}),
          positiveMarks: sec.rows
            .filter((r) => r.status === 'correct' && !r.isBonus)
            .reduce((sum, r) => sum + r.marksAwarded, 0),
          negativeMarks: Math.abs(
            sec.rows
              .filter((r) => r.status === 'incorrect')
              .reduce((sum, r) => sum + r.marksAwarded, 0)
          ),
          bonusMarks: sBonusRows.reduce((sum, r) => sum + r.marksAwarded, 0),
          score: Math.round(sScore * 100) / 100,
          maxScore: Math.round(sMax * 100) / 100,
          accuracy: sEval > 0 ? Math.round((sCorrect / sEval) * 10000) / 100 : 0,
          percentage: sMax > 0 ? Math.round((sScore / sMax) * 10000) / 100 : 0,
        };
      })
    : base.sectionPerformance;

  const subjectPerformance = mappedReviews
    ? Array.from(
        reviews
          .reduce((map, r) => {
            const subject = r.subject || r.sectionName || 'General';
            const bucket = map.get(subject) || ([] as typeof reviews);
            bucket.push(r);
            map.set(subject, bucket);
            return map;
          }, new Map<string, typeof reviews>())
          .entries()
      ).map(([subject, rows]) => {
        const sCorrect = rows.filter((r) => r.status === 'correct').length;
        const sIncorrect = rows.filter((r) => r.status === 'incorrect').length;
        const sScore = rows.reduce((sum, r) => sum + r.marksAwarded, 0);
        const sMax = rows.reduce((sum, r) => sum + r.maxQuestionMarks, 0);
        const sEval = sCorrect + sIncorrect;
        return {
          subject,
          totalQuestions: rows.length,
          attempted: rows.filter((r) => Boolean(r.studentAnswer)).length,
          correct: sCorrect,
          incorrect: sIncorrect,
          unattempted: rows.filter((r) => r.status === 'unattempted').length,
          dropped: rows.filter((r) => r.status === 'bonus').length,
          ...(rows.some((r) => r.status === 'not_evaluated')
            ? {
                notEvaluated: rows.filter((r) => r.status === 'not_evaluated')
                  .length,
              }
            : {}),
          score: Math.round(sScore * 100) / 100,
          maxScore: Math.round(sMax * 100) / 100,
          accuracy: sEval > 0 ? Math.round((sCorrect / sEval) * 10000) / 100 : 0,
          percentage: sMax > 0 ? Math.round((sScore / sMax) * 10000) / 100 : 0,
        };
      })
    : base.subjectPerformance;

  return {
    ...base,
    ...(mappedReviews ? { questionReviews: mappedReviews } : {}),
    totalQuestions: evaluatedTotal,
    attempted,
    correct,
    incorrect,
    unattempted,
    dropped: mappedReviews
      ? reviews.filter((r) => r.status === 'bonus').length
      : typeof serverRes.dropped === 'number'
        ? serverRes.dropped
        : base.dropped,
    notEvaluated,
    evaluatedQuestionsCount,
    answerKeyStatus:
      evaluatedQuestionsCount === 0
        ? 'missing'
        : evaluatedQuestionsCount < evaluatedTotal
          ? 'partial'
          : 'complete',
    positiveMarks: Math.round(positiveMarks * 100) / 100,
    negativeMarks: Math.round(negativeMarks * 100) / 100,
    bonusMarks: Math.round(bonusMarks * 100) / 100,
    finalScore,
    maximumMarks,
    percentage:
      maximumMarks > 0
        ? Math.round((finalScore / maximumMarks) * 10000) / 100
        : typeof serverRes.percentage === 'number'
          ? serverRes.percentage
          : base.percentage,
    accuracy:
      evaluatedAttempted > 0
        ? Math.round((correct / evaluatedAttempted) * 10000) / 100
        : 0,
    sectionPerformance,
    subjectPerformance,
    verifiedByServer: true,
    serverEvaluationId: serverRes.evaluationId,
    scoringSource: 'server_verified',
  };
};

/**
 * Submits an eligible exam attempt to the trusted server-side scoring endpoint (/api/scoring/evaluate)
 * so competitive answer keys stay server-side.
 * Attaches X-Firebase-AppCheck when App Check is initialized.
 * Never fabricates verifiedByServer=true when the server is unavailable or rejects the request.
 */
export const requestServerSideScoring = async (
  idToken: string,
  payload: ServerScoringRequest
): Promise<ServerScoringResponse> => {
  if (typeof fetch === 'undefined') {
    return {
      ok: false,
      unavailable: true,
      verifiedByServer: false,
      error: 'Fetch unavailable in this runtime.',
    };
  }

  try {
    const authToken = await resolvePracticeAuthToken(idToken);
    if (!authToken) {
      return {
        ok: false,
        unavailable: true,
        verifiedByServer: false,
        code: 'AUTH_REQUIRED',
        error: 'Please sign in to submit this exam for server-verified scoring.',
      };
    }
    // App Check sirf Firebase mode ke liye hai; Supabase mode me server
    // Supabase token verify karta hai.
    const appCheckToken = isSupabaseActive() ? null : await getAppCheckTokenSafe();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    };
    if (appCheckToken) {
      headers['X-Firebase-AppCheck'] = appCheckToken;
    }

    const res = await fetch('/api/scoring/evaluate', {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers,
      body: JSON.stringify(payload),
    });

    if (res.status === 404 || res.status === 503) {
      return {
        ok: false,
        unavailable: true,
        verifiedByServer: false,
        status: res.status,
        error: 'Server-side scoring endpoint is not configured in this environment.',
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        unavailable: true,
        verifiedByServer: false,
        status: res.status,
        error: 'Server scoring route returned a non-JSON response.',
      };
    }

    const data = (await res.json().catch(() => ({}))) as ServerScoringResponse;
    const isOk = Boolean(res.ok && data.ok);
    return {
      ...data,
      ok: isOk,
      status: res.status,
      verifiedByServer: Boolean(isOk && data.verifiedByServer === true && data.evaluationId),
    };
  } catch {
    return {
      ok: false,
      unavailable: true,
      verifiedByServer: false,
      error: 'Could not reach server-side scoring endpoint.',
    };
  }
};

export interface ServerStartAttemptResponse {
  ok: boolean;
  unavailable?: boolean;
  status?: number;
  code?: string;
  attemptId?: string;
  paperId?: string;
  startedAt?: string;
  deadlineAt?: string;
  durationMinutes?: number;
  error?: string;
  backend?: string;
  locked?: boolean;
  isDemo?: boolean;
  serverAuthorized?: boolean;
}

/**
 * Requests a server-authorized attempt record via /api/attempts/start for locked competitive exams.
 * Attaches Authorization Bearer ID token and X-Firebase-AppCheck header when available.
 */
export const requestStartServerAttempt = async (
  idToken: string,
  payload: { paperId: string; mode: 'pyq' | 'cbt' | 'mock' }
): Promise<ServerStartAttemptResponse> => {
  if (typeof fetch === 'undefined') {
    return {
      ok: false,
      unavailable: true,
      error: 'Fetch unavailable in this runtime.',
    };
  }

  try {
    const authToken = await resolvePracticeAuthToken(idToken);
    if (!authToken) {
      return {
        ok: false,
        unavailable: true,
        code: 'AUTH_REQUIRED',
        error: 'Please sign in to start this exam.',
      };
    }
    const appCheckToken = isSupabaseActive() ? null : await getAppCheckTokenSafe();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    };
    if (appCheckToken) {
      headers['X-Firebase-AppCheck'] = appCheckToken;
    }

    const res = await fetch('/api/attempts/start', {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers,
      body: JSON.stringify(payload),
    });

    if (res.status === 404 || res.status === 503) {
      return {
        ok: false,
        unavailable: true,
        status: res.status,
        error: 'Server attempt authorization is not configured in this environment.',
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        unavailable: true,
        status: res.status,
        error: 'Server attempt endpoint returned a non-JSON response.',
      };
    }

    const data = (await res.json().catch(() => ({}))) as ServerStartAttemptResponse;
    return {
      ...data,
      ok: Boolean(res.ok && data.ok && data.attemptId),
      status: res.status,
    };
  } catch {
    return {
      ok: false,
      unavailable: true,
      error: 'Could not reach server attempt authorization endpoint.',
    };
  }
};
