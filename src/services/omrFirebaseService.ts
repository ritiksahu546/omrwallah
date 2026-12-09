import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { OMRConfig, TestResult } from '../types/omr';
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
    throw error;
  }
};

// Listen to user's saved OMR sheets in real-time (strictly bounded to owner UID)
export const subscribeToUserOMRSheets = (
  userId: string,
  callback: (sheets: OMRConfig[]) => void
) => {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) {
    callback([]);
    return () => {};
  }
  const path = 'omr_sheets';
  const q = query(
    collection(db, 'omr_sheets'),
    where('userId', '==', activeUid)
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
  if (!activeUid) return [];
  const path = 'omr_sheets';
  try {
    const q = query(collection(db, 'omr_sheets'), where('userId', '==', activeUid));
    const snap = await getDocs(q);
    const sheets: OMRConfig[] = [];
    snap.forEach((docSnap) => {
      sheets.push(docSnap.data() as OMRConfig);
    });
    sheets.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return sheets;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    throw error;
  }
};

// Listen to public OMR templates (preserves intentional public access)
export const subscribeToPublicOMRSheets = (
  callback: (sheets: OMRConfig[]) => void
) => {
  const path = 'omr_sheets';
  const q = query(
    collection(db, 'omr_sheets'),
    where('isPublic', '==', true)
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

const buildTestResultPayload = (result: TestResult, id: string, activeUid: string): TestResult => {
  const rawName = typeof result.testName === 'string' ? result.testName.trim() : '';
  const safeName = (rawName || 'Practice Test').slice(0, 200);

  return sanitizeForFirestore<TestResult & { createdAt: string }>({
    ...result,
    id,
    userId: activeUid,
    testName: safeName,
    createdAt: new Date().toISOString(),
  });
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

  try {
    const resultDocRef = doc(db, 'test_results', targetId);
    if (needsNewId) {
      await setDoc(resultDocRef, payload);
    } else {
      await setDoc(resultDocRef, payload, { merge: true });
    }
    return payload;
  } catch (error) {
    if (!needsNewId && isPermissionDeniedError(error)) {
      const fallbackId = generateUniqueResultId(activeUid);
      const fallbackPayload = buildTestResultPayload(result, fallbackId, activeUid);
      const fallbackPath = `test_results/${fallbackId}`;
      try {
        await setDoc(doc(db, 'test_results', fallbackId), fallbackPayload);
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
  if (!activeUid) {
    callback([]);
    return () => {};
  }
  const path = 'test_results';
  const q = query(
    collection(db, 'test_results'),
    where('userId', '==', activeUid)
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
  if (!activeUid) return [];
  const path = 'test_results';
  try {
    const q = query(collection(db, 'test_results'), where('userId', '==', activeUid));
    const snap = await getDocs(q);
    const results: TestResult[] = [];
    snap.forEach((docSnap) => {
      results.push(docSnap.data() as TestResult);
    });
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    throw error;
  }
};

/**
 * Deletes all Firestore records owned by the authenticated user
 * (omr_sheets, test_results, and users/{uid}) as part of self-service account deletion.
 */
export const deleteAllUserFirestoreData = async (
  userId: string
): Promise<{ deletedSheets: number; deletedResults: number; deletedProfile: boolean }> => {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) {
    return { deletedSheets: 0, deletedResults: 0, deletedProfile: false };
  }

  let deletedSheets = 0;
  let deletedResults = 0;
  let deletedProfile = false;

  // 1. Delete user's omr_sheets
  try {
    const sheetsQuery = query(collection(db, 'omr_sheets'), where('userId', '==', activeUid));
    const sheetsSnap = await getDocs(sheetsQuery);
    for (const docSnap of sheetsSnap.docs) {
      if (!isSharedStaticSheetId(docSnap.id)) {
        await deleteDoc(doc(db, 'omr_sheets', docSnap.id));
        deletedSheets += 1;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `omr_sheets (uid=${activeUid})`);
  }

  // 2. Delete user's test_results
  try {
    const resultsQuery = query(collection(db, 'test_results'), where('userId', '==', activeUid));
    const resultsSnap = await getDocs(resultsQuery);
    for (const docSnap of resultsSnap.docs) {
      await deleteDoc(doc(db, 'test_results', docSnap.id));
      deletedResults += 1;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `test_results (uid=${activeUid})`);
  }

  // 3. Delete user profile document users/{uid}
  try {
    await deleteDoc(doc(db, 'users', activeUid));
    deletedProfile = true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${activeUid}`);
  }

  return { deletedSheets, deletedResults, deletedProfile };
};


