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
import { OperationType, handleFirestoreError } from './omrFirebaseService';
import {
  AuditLogEntry,
  CategoryRecord,
  ExamRecord,
  PlatformSettingsRecord,
} from '../types/admin';
import { PYQPaperRecord } from '../types/pyq';
import { CBTPaperRecord, QuestionBankRecord } from '../types/cbt';
import { MockTestRecord } from '../types/mock';
import {
  DEFAULT_PLATFORM_SETTINGS,
  SEED_CATEGORIES,
  SEED_EXAMS,
} from '../data/seedCatalog';
import { DEMO_CTET_PAPER_RECORD } from '../data/demoPyqPaper';
import {
  DEMO_SSC_CBT_PAPER_RECORD,
  DEMO_SSC_QUESTION_BANK_SEED,
} from '../data/demoCbtPaper';
import { DEMO_FULL_LENGTH_MOCK_RECORD } from '../data/demoMockTest';
import PUBLISHED_CMS_SNAPSHOT from '../data/publishedCmsSnapshot.json';

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeFirestoreId(rawId: string, fallbackPrefix: string): string {
  if (rawId && VALID_ID_REGEX.test(rawId)) {
    return rawId;
  }
  const cleaned = (rawId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export function cleanForFirestore<T>(data: T): Record<string, any> {
  const json = JSON.parse(JSON.stringify(data));
  if ('organizationId' in json && (!json.organizationId || json.organizationId === '')) {
    delete json.organizationId;
  }
  return json;
}

// Storage keys for cache and rescue sync
export const CMS_STORAGE_KEYS = {
  categories: 'omrwallah_v23_isolated_admin_categories',
  exams: 'omrwallah_v23_isolated_admin_exams',
  pyqPapers: 'omrwallah_v23_isolated_pyq_papers',
  cbtPapers: 'omrwallah_v23_isolated_cbt_papers',
  questions: 'omrwallah_v23_isolated_question_bank',
  mockTests: 'omrwallah_v23_isolated_mock_tests',
  settings: 'omrwallah_v23_isolated_admin_settings',
  auditLogs: 'omrwallah_v23_isolated_admin_audit_logs',

  // Legacy keys from earlier builds to inspect during rescue sync
  legacyPapers: 'omrwallah_papers_v1',
  legacyQuestions: 'omrwallah_question_bank_v1',
  legacyExams: 'omrwallah_exams_v1',
  legacyCategories: 'omrwallah_categories_v1',
  legacyMockTests: 'omrwallah_mock_tests_v1',
  legacySettings: 'omrwallah_website_settings_v1',
  legacyAuditLogs: 'omrwallah_audit_logs_v1',
} as const;

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`Local cache write failed for ${key}:`, err);
  }
}

export function sanitizeMockRecords(mocks: MockTestRecord[]): MockTestRecord[] {
  return mocks.map((m) => {
    if (
      m.id === DEMO_FULL_LENGTH_MOCK_RECORD.id ||
      m.slug === DEMO_FULL_LENGTH_MOCK_RECORD.slug ||
      (m.isDemonstration && m.title?.includes('Full-Length'))
    ) {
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
}

const defaultPYQPapers: PYQPaperRecord[] =
  Array.isArray(PUBLISHED_CMS_SNAPSHOT?.pyqPapers) && PUBLISHED_CMS_SNAPSHOT.pyqPapers.length > 0
    ? (PUBLISHED_CMS_SNAPSHOT.pyqPapers as unknown as PYQPaperRecord[])
    : [DEMO_CTET_PAPER_RECORD];

const defaultCBTPapers: CBTPaperRecord[] =
  Array.isArray(PUBLISHED_CMS_SNAPSHOT?.cbtPapers) && PUBLISHED_CMS_SNAPSHOT.cbtPapers.length > 0
    ? (PUBLISHED_CMS_SNAPSHOT.cbtPapers as unknown as CBTPaperRecord[])
    : [DEMO_SSC_CBT_PAPER_RECORD];

const defaultMockTests: MockTestRecord[] =
  Array.isArray(PUBLISHED_CMS_SNAPSHOT?.mockTests) && PUBLISHED_CMS_SNAPSHOT.mockTests.length > 0
    ? (PUBLISHED_CMS_SNAPSHOT.mockTests as unknown as MockTestRecord[])
    : [DEMO_FULL_LENGTH_MOCK_RECORD];

// In-Memory Read Cache initialized with localStorage / published CMS snapshot / bundled demo seeds
let cachedCategories: CategoryRecord[] = readStorage<CategoryRecord[]>(
  CMS_STORAGE_KEYS.categories,
  SEED_CATEGORIES
);
let cachedExams: ExamRecord[] = readStorage<ExamRecord[]>(
  CMS_STORAGE_KEYS.exams,
  SEED_EXAMS
);
let cachedPYQPapers: PYQPaperRecord[] = readStorage<PYQPaperRecord[]>(
  CMS_STORAGE_KEYS.pyqPapers,
  defaultPYQPapers
);
let cachedCBTPapers: CBTPaperRecord[] = readStorage<CBTPaperRecord[]>(
  CMS_STORAGE_KEYS.cbtPapers,
  defaultCBTPapers
);
let cachedQuestions: QuestionBankRecord[] = readStorage<QuestionBankRecord[]>(
  CMS_STORAGE_KEYS.questions,
  DEMO_SSC_QUESTION_BANK_SEED
);
let cachedMockTests: MockTestRecord[] = sanitizeMockRecords(
  readStorage<MockTestRecord[]>(CMS_STORAGE_KEYS.mockTests, defaultMockTests)
);
let cachedSettings: PlatformSettingsRecord = readStorage<PlatformSettingsRecord>(
  CMS_STORAGE_KEYS.settings,
  DEFAULT_PLATFORM_SETTINGS
);
let cachedAuditLogs: AuditLogEntry[] = readStorage<AuditLogEntry[]>(
  CMS_STORAGE_KEYS.auditLogs,
  []
);

const cmsListeners = new Set<() => void>();

export function subscribeToCMSUpdates(listener: () => void): () => void {
  cmsListeners.add(listener);
  return () => {
    cmsListeners.delete(listener);
  };
}

export function notifyCMSListeners(): void {
  cmsListeners.forEach((l) => {
    try {
      l();
    } catch (e) {
      console.error('Error in CMS listener:', e);
    }
  });
}

// Synchronous Cache Accessors (Instant load, zero layout shift)
export function getCachedCategories(): CategoryRecord[] {
  return cachedCategories;
}

export function getCachedExams(): ExamRecord[] {
  return cachedExams;
}

export function getCachedPYQPapers(): PYQPaperRecord[] {
  return cachedPYQPapers;
}

export function getCachedCBTPapers(): CBTPaperRecord[] {
  return cachedCBTPapers;
}

export function getCachedQuestions(): QuestionBankRecord[] {
  return cachedQuestions;
}

export function getCachedMockTests(): MockTestRecord[] {
  return cachedMockTests;
}

export function getCachedSettings(): PlatformSettingsRecord {
  return cachedSettings;
}

export function getCachedAuditLogs(): AuditLogEntry[] {
  return cachedAuditLogs;
}

// In-memory update helpers (updates memory + mirrors to localStorage cache)
export function setCachedCategories(categories: CategoryRecord[]): void {
  cachedCategories = categories;
  writeStorage(CMS_STORAGE_KEYS.categories, categories);
  notifyCMSListeners();
}

export function deduplicateExamsBySlug(exams: ExamRecord[]): ExamRecord[] {
  const seen = new Map<string, ExamRecord>();
  for (const e of exams) {
    const slug = (e.slug || e.id || '').trim().toLowerCase();
    if (!slug) {
      seen.set(e.id, e);
      continue;
    }
    if (!seen.has(slug)) {
      seen.set(slug, e);
    } else {
      const existing = seen.get(slug)!;
      // Prefer published or newer records
      if (existing.status !== 'published' && e.status === 'published') {
        seen.set(slug, e);
      }
    }
  }
  return Array.from(seen.values());
}

export function setCachedExams(exams: ExamRecord[]): void {
  const deduped = deduplicateExamsBySlug(exams);
  cachedExams = deduped;
  writeStorage(CMS_STORAGE_KEYS.exams, deduped);
  notifyCMSListeners();
}

export function setCachedPYQPapers(papers: PYQPaperRecord[]): void {
  cachedPYQPapers = papers;
  writeStorage(CMS_STORAGE_KEYS.pyqPapers, papers);
  notifyCMSListeners();
}

export function setCachedCBTPapers(papers: CBTPaperRecord[]): void {
  cachedCBTPapers = papers;
  writeStorage(CMS_STORAGE_KEYS.cbtPapers, papers);
  notifyCMSListeners();
}

export function setCachedQuestions(questions: QuestionBankRecord[]): void {
  cachedQuestions = questions;
  writeStorage(CMS_STORAGE_KEYS.questions, questions);
  notifyCMSListeners();
}

export function setCachedMockTests(mockTests: MockTestRecord[]): void {
  const sanitized = sanitizeMockRecords(mockTests);
  cachedMockTests = sanitized;
  writeStorage(CMS_STORAGE_KEYS.mockTests, sanitized);
  notifyCMSListeners();
}

export function setCachedSettings(settings: PlatformSettingsRecord): void {
  cachedSettings = settings;
  writeStorage(CMS_STORAGE_KEYS.settings, settings);
  notifyCMSListeners();
}

export function setCachedAuditLogs(logs: AuditLogEntry[]): void {
  cachedAuditLogs = logs;
  writeStorage(CMS_STORAGE_KEYS.auditLogs, logs);
  notifyCMSListeners();
}

// ============================================================================
// Firestore Fetchers (Public & Super Admin)
// ============================================================================

/**
 * Fetches all published CMS records from Firestore for public visitors.
 * If Firestore doesn't have a demo paper yet, it merges bundled seed so visitors always see
 * the complete demonstration catalog.
 */
export async function fetchPublishedCMSFromFirestore(): Promise<void> {
  try {
    // 1. Categories
    try {
      const q = query(collection(db, 'categories'), where('status', '==', 'published'));
      const snap = await getDocs(q);
      const list: CategoryRecord[] = [];
      snap.forEach((d) => list.push(d.data() as CategoryRecord));
      if (list.length > 0) {
        // Merge with seed categories missing from Firestore
        const ids = new Set(list.map((c) => c.id));
        const merged = [...list, ...SEED_CATEGORIES.filter((c) => !ids.has(c.id))];
        setCachedCategories(merged);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'categories');
    }

    // 2. Exams
    try {
      const q = query(collection(db, 'exams'), where('status', '==', 'published'));
      const snap = await getDocs(q);
      const list: ExamRecord[] = [];
      snap.forEach((d) => list.push(d.data() as ExamRecord));
      if (list.length > 0) {
        const merged = deduplicateExamsBySlug([...list, ...SEED_EXAMS]);
        setCachedExams(merged);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'exams');
    }

    // 3. Papers (PYQ and CBT)
    try {
      const q = query(collection(db, 'papers'), where('status', '==', 'published'));
      const snap = await getDocs(q);
      const pyqList: PYQPaperRecord[] = [];
      const cbtList: CBTPaperRecord[] = [];

      snap.forEach((d) => {
        const data = d.data() as any;
        if (data.examMode === 'cbt' || (Array.isArray(data.questions) && data.questions.length > 0)) {
          cbtList.push(data as CBTPaperRecord);
        } else {
          pyqList.push(data as PYQPaperRecord);
        }
      });

      // Merge CTET demo paper if not present in Firestore
      if (!pyqList.some((p) => p.id === DEMO_CTET_PAPER_RECORD.id || p.slug === DEMO_CTET_PAPER_RECORD.slug)) {
        pyqList.push(DEMO_CTET_PAPER_RECORD);
      }
      setCachedPYQPapers(pyqList);

      // Merge SSC CBT demo paper if not present in Firestore
      if (!cbtList.some((p) => p.id === DEMO_SSC_CBT_PAPER_RECORD.id || p.slug === DEMO_SSC_CBT_PAPER_RECORD.slug)) {
        cbtList.push(DEMO_SSC_CBT_PAPER_RECORD);
      }
      setCachedCBTPapers(cbtList);
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'papers');
    }

    // 4. Questions
    try {
      const q = query(collection(db, 'questions'), where('status', '==', 'published'));
      const snap = await getDocs(q);
      const list: QuestionBankRecord[] = [];
      snap.forEach((d) => list.push(d.data() as QuestionBankRecord));
      if (list.length > 0) {
        const ids = new Set(list.map((item) => item.id));
        const merged = [...list, ...DEMO_SSC_QUESTION_BANK_SEED.filter((item) => !ids.has(item.id))];
        setCachedQuestions(merged);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'questions');
    }

    // 5. Mock Tests
    try {
      const q = query(collection(db, 'mockTests'), where('status', '==', 'published'));
      const snap = await getDocs(q);
      const list: MockTestRecord[] = [];
      snap.forEach((d) => list.push(d.data() as MockTestRecord));
      if (!list.some((m) => m.id === DEMO_FULL_LENGTH_MOCK_RECORD.id || m.slug === DEMO_FULL_LENGTH_MOCK_RECORD.slug)) {
        list.push(DEMO_FULL_LENGTH_MOCK_RECORD);
      }
      setCachedMockTests(list);
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'mockTests');
    }

    // 6. Platform Settings
    try {
      const snap = await getDoc(doc(db, 'settings', 'platform'));
      if (snap.exists()) {
        setCachedSettings(snap.data() as PlatformSettingsRecord);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, 'settings/platform');
    }

    // In Node.js build environments, save the fetched snapshot to disk
    if (typeof window === 'undefined') {
      try {
        const fsMod = await import('node:fs');
        const pathMod = await import('node:path');
        const snapshotFile = pathMod.resolve(process.cwd(), 'src/data/publishedCmsSnapshot.json');
        const payload = {
          updatedAt: new Date().toISOString(),
          pyqPapers: getCachedPYQPapers(),
          cbtPapers: getCachedCBTPapers(),
          mockTests: getCachedMockTests(),
        };
        fsMod.writeFileSync(snapshotFile, JSON.stringify(payload, null, 2), 'utf-8');
      } catch {
        // Non-fatal if filesystem is read-only
      }
    }
  } catch (error) {
    console.warn('Public CMS fetch warning:', error);
  }
}

/**
 * Fetches ALL CMS records (including drafts and archived) from Firestore for Super Admin.
 */
export async function fetchAllCMSFromFirestoreForAdmin(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    // 1. Categories
    try {
      const snap = await getDocs(collection(db, 'categories'));
      if (!snap.empty) {
        const list: CategoryRecord[] = [];
        snap.forEach((d) => list.push(d.data() as CategoryRecord));
        setCachedCategories(list);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'categories');
    }

    // 2. Exams
    try {
      const snap = await getDocs(collection(db, 'exams'));
      if (!snap.empty) {
        const list: ExamRecord[] = [];
        snap.forEach((d) => list.push(d.data() as ExamRecord));
        setCachedExams(list);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'exams');
    }

    // 3. Papers (PYQ and CBT)
    try {
      const snap = await getDocs(collection(db, 'papers'));
      if (!snap.empty) {
        const pyqList: PYQPaperRecord[] = [];
        const cbtList: CBTPaperRecord[] = [];
        snap.forEach((d) => {
          const data = d.data() as any;
          if (data.examMode === 'cbt' || (Array.isArray(data.questions) && data.questions.length > 0)) {
            cbtList.push(data as CBTPaperRecord);
          } else {
            pyqList.push(data as PYQPaperRecord);
          }
        });
        setCachedPYQPapers(pyqList);
        setCachedCBTPapers(cbtList);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'papers');
    }

    // 4. Questions
    try {
      const snap = await getDocs(collection(db, 'questions'));
      if (!snap.empty) {
        const list: QuestionBankRecord[] = [];
        snap.forEach((d) => list.push(d.data() as QuestionBankRecord));
        setCachedQuestions(list);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'questions');
    }

    // 5. Mock Tests
    try {
      const snap = await getDocs(collection(db, 'mockTests'));
      if (!snap.empty) {
        const list: MockTestRecord[] = [];
        snap.forEach((d) => list.push(d.data() as MockTestRecord));
        setCachedMockTests(list);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'mockTests');
    }

    // 6. Settings
    try {
      const snap = await getDoc(doc(db, 'settings', 'platform'));
      if (snap.exists()) {
        setCachedSettings(snap.data() as PlatformSettingsRecord);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, 'settings/platform');
    }

    // 7. Audit Logs
    try {
      const snap = await getDocs(collection(db, 'auditLogs'));
      if (!snap.empty) {
        const list: AuditLogEntry[] = [];
        snap.forEach((d) => list.push(d.data() as AuditLogEntry));
        list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setCachedAuditLogs(list);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'auditLogs');
    }
  } catch (error) {
    console.warn('Super Admin CMS fetch warning:', error);
  }
}

// ============================================================================
// Centralized Admin Firestore Error Reporting & Event Bus
// ============================================================================

export interface FirestoreAdminErrorEvent {
  id: string;
  timestamp: string;
  operation: string;
  collection: string;
  error: string;
  code?: string;
}

const adminErrorListeners = new Set<(event: FirestoreAdminErrorEvent) => void>();
let latestAdminErrors: FirestoreAdminErrorEvent[] = [];

export function subscribeToAdminErrors(
  listener: (event: FirestoreAdminErrorEvent) => void
): () => void {
  adminErrorListeners.add(listener);
  return () => {
    adminErrorListeners.delete(listener);
  };
}

export function reportFirestoreAdminError(
  operation: string,
  collectionName: string,
  error: unknown
): FirestoreAdminErrorEvent {
  const errMsg = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string })?.code;
  const event: FirestoreAdminErrorEvent = {
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    operation,
    collection: collectionName,
    error: errMsg,
    code,
  };
  console.error(`[Firestore Super Admin Error] [${operation} ${collectionName}]`, error);
  latestAdminErrors = [event, ...latestAdminErrors].slice(0, 50);
  adminErrorListeners.forEach((l) => {
    try {
      l(event);
    } catch (e) {
      console.error('Error notifying admin error listener:', e);
    }
  });
  return event;
}

export function getLatestAdminErrors(): FirestoreAdminErrorEvent[] {
  return latestAdminErrors;
}

export function clearAdminErrors(): void {
  latestAdminErrors = [];
}

// ============================================================================
// Seeding Bundled Demo Catalog to Firestore
// ============================================================================

export interface SeedBundledResult {
  seededCount: number;
  categoriesSeeded: number;
  examsSeeded: number;
  papersSeeded: number;
  questionsSeeded: number;
  mocksSeeded: number;
  settingsSeeded: number;
  errors: string[];
}

export async function seedBundledContentToFirestore(actor: {
  uid: string;
  email: string;
}): Promise<SeedBundledResult> {
  let seededCount = 0;
  let categoriesSeeded = 0;
  let examsSeeded = 0;
  let papersSeeded = 0;
  let questionsSeeded = 0;
  let mocksSeeded = 0;
  let settingsSeeded = 0;
  const errors: string[] = [];

  // 1. Categories
  try {
    const catSnap = await getDocs(collection(db, 'categories'));
    if (catSnap.empty) {
      for (const cat of SEED_CATEGORIES) {
        try {
          await setDoc(doc(db, 'categories', cat.id), cleanForFirestore(cat));
          seededCount++;
          categoriesSeeded++;
        } catch (catErr) {
          const msg = `Category "${cat.name}" write failed: ${catErr instanceof Error ? catErr.message : String(catErr)}`;
          reportFirestoreAdminError('CREATE', `categories/${cat.id}`, catErr);
          errors.push(msg);
        }
      }
    }
  } catch (err) {
    const msg = `Categories collection inspection failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('LIST', 'categories', err);
    errors.push(msg);
  }

  // 2. Exams
  try {
    const examSnap = await getDocs(collection(db, 'exams'));
    if (examSnap.empty) {
      for (const exam of SEED_EXAMS) {
        try {
          await setDoc(doc(db, 'exams', exam.id), cleanForFirestore(exam));
          seededCount++;
          examsSeeded++;
        } catch (examErr) {
          const msg = `Exam "${exam.name}" write failed: ${examErr instanceof Error ? examErr.message : String(examErr)}`;
          reportFirestoreAdminError('CREATE', `exams/${exam.id}`, examErr);
          errors.push(msg);
        }
      }
    }
  } catch (err) {
    const msg = `Exams collection inspection failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('LIST', 'exams', err);
    errors.push(msg);
  }

  // 3. Papers (CTET PYQ Demo)
  try {
    const ctetDoc = await getDoc(doc(db, 'papers', DEMO_CTET_PAPER_RECORD.id));
    if (!ctetDoc.exists()) {
      await setDoc(
        doc(db, 'papers', DEMO_CTET_PAPER_RECORD.id),
        cleanForFirestore(DEMO_CTET_PAPER_RECORD)
      );
      seededCount++;
      papersSeeded++;

      if (
        Array.isArray(DEMO_CTET_PAPER_RECORD.versions) &&
        DEMO_CTET_PAPER_RECORD.versions.length > 0
      ) {
        for (const ver of DEMO_CTET_PAPER_RECORD.versions) {
          const verId = sanitizeFirestoreId(
            `${DEMO_CTET_PAPER_RECORD.id}_v${ver.versionNumber}`,
            'pv'
          );
          await setDoc(
            doc(db, 'paperVersions', verId),
            cleanForFirestore({
              id: verId,
              paperId: DEMO_CTET_PAPER_RECORD.id,
              versionNumber: ver.versionNumber,
              status: 'published',
              snapshot: ver,
              publishedAt: ver.publishedAt || new Date().toISOString(),
              publishedBy: ver.publishedByUid || actor.uid,
            })
          );
        }
      }
    }
  } catch (err) {
    const msg = `Demo CTET paper write failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('WRITE', `papers/${DEMO_CTET_PAPER_RECORD.id}`, err);
    errors.push(msg);
  }

  // 4. Papers (SSC CBT Demo)
  try {
    const sscDoc = await getDoc(doc(db, 'papers', DEMO_SSC_CBT_PAPER_RECORD.id));
    if (!sscDoc.exists()) {
      await setDoc(
        doc(db, 'papers', DEMO_SSC_CBT_PAPER_RECORD.id),
        cleanForFirestore(DEMO_SSC_CBT_PAPER_RECORD)
      );
      seededCount++;
      papersSeeded++;

      if (
        Array.isArray(DEMO_SSC_CBT_PAPER_RECORD.versions) &&
        DEMO_SSC_CBT_PAPER_RECORD.versions.length > 0
      ) {
        for (const ver of DEMO_SSC_CBT_PAPER_RECORD.versions) {
          const verId = sanitizeFirestoreId(
            `${DEMO_SSC_CBT_PAPER_RECORD.id}_v${ver.versionNumber}`,
            'pv'
          );
          await setDoc(
            doc(db, 'paperVersions', verId),
            cleanForFirestore({
              id: verId,
              paperId: DEMO_SSC_CBT_PAPER_RECORD.id,
              versionNumber: ver.versionNumber,
              status: 'published',
              snapshot: ver,
              publishedAt: ver.publishedAt || new Date().toISOString(),
              publishedBy: ver.publishedByUid || actor.uid,
            })
          );
        }
      }
    }
  } catch (err) {
    const msg = `Demo SSC CBT paper write failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('WRITE', `papers/${DEMO_SSC_CBT_PAPER_RECORD.id}`, err);
    errors.push(msg);
  }

  // 5. Questions (24 SSC bilingual demo questions)
  try {
    const qSnap = await getDocs(collection(db, 'questions'));
    if (qSnap.empty) {
      for (const q of DEMO_SSC_QUESTION_BANK_SEED) {
        try {
          await setDoc(doc(db, 'questions', q.id), cleanForFirestore(q));
          seededCount++;
          questionsSeeded++;
        } catch (qErr) {
          const msg = `Question "${q.id}" write failed: ${qErr instanceof Error ? qErr.message : String(qErr)}`;
          reportFirestoreAdminError('CREATE', `questions/${q.id}`, qErr);
          errors.push(msg);
        }
      }
    }
  } catch (err) {
    const msg = `Questions collection inspection failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('LIST', 'questions', err);
    errors.push(msg);
  }

  // 6. Mock Tests (Demo mini/demonstration mock)
  try {
    const mockDoc = await getDoc(doc(db, 'mockTests', DEMO_FULL_LENGTH_MOCK_RECORD.id));
    if (!mockDoc.exists()) {
      await setDoc(
        doc(db, 'mockTests', DEMO_FULL_LENGTH_MOCK_RECORD.id),
        cleanForFirestore(DEMO_FULL_LENGTH_MOCK_RECORD)
      );
      seededCount++;
      mocksSeeded++;
    } else {
      const existingData = mockDoc.data();
      if (existingData?.title?.includes('Full-Length') || !existingData?.title?.includes('Mini')) {
        await setDoc(
          doc(db, 'mockTests', DEMO_FULL_LENGTH_MOCK_RECORD.id),
          cleanForFirestore(DEMO_FULL_LENGTH_MOCK_RECORD),
          { merge: true }
        );
        mocksSeeded++;
      }
    }
  } catch (err) {
    const msg = `Demo mock test write failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('WRITE', `mockTests/${DEMO_FULL_LENGTH_MOCK_RECORD.id}`, err);
    errors.push(msg);
  }

  // 7. Platform Settings
  try {
    const setDocRef = await getDoc(doc(db, 'settings', 'platform'));
    if (!setDocRef.exists()) {
      await setDoc(doc(db, 'settings', 'platform'), cleanForFirestore(DEFAULT_PLATFORM_SETTINGS));
      seededCount++;
      settingsSeeded++;
    }
  } catch (err) {
    const msg = `Platform settings write failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('WRITE', 'settings/platform', err);
    errors.push(msg);
  }

  // 8. Record audit log for initial seeding
  if (seededCount > 0) {
    try {
      await writeAuditLogToFirestore({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'system.seed_initial',
        entityType: 'catalog',
        entityId: 'seed-v23',
        summary: `Seeded ${seededCount} bundled demo catalog records into Firestore (${categoriesSeeded} categories, ${examsSeeded} exams, ${papersSeeded} papers, ${questionsSeeded} questions, ${mocksSeeded} mocks, ${settingsSeeded} settings)`,
      });
    } catch (logErr) {
      reportFirestoreAdminError('CREATE', 'auditLogs', logErr);
    }
  }

  return {
    seededCount,
    categoriesSeeded,
    examsSeeded,
    papersSeeded,
    questionsSeeded,
    mocksSeeded,
    settingsSeeded,
    errors,
  };
}

// ============================================================================
// Rescue Sync for Super Admin (Initial Seeding + Local Drafts Migration)
// ============================================================================

export interface RescueSyncResult {
  performed: boolean;
  seededCount: number;
  rescuedPapers: number;
  rescuedQuestions: number;
  rescuedExams: number;
  rescuedCategories: number;
  rescuedMocks: number;
  rescuedLogs: number;
  totalUploaded: number;
  details: string[];
  errors: string[];
}

export async function runCMSRescueSync(actor: {
  uid: string;
  email: string;
}): Promise<RescueSyncResult> {
  const details: string[] = [];
  const errors: string[] = [];
  let rescuedPapers = 0;
  let rescuedQuestions = 0;
  let rescuedExams = 0;
  let rescuedCategories = 0;
  let rescuedMocks = 0;
  let rescuedLogs = 0;

  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return {
      performed: false,
      seededCount: 0,
      rescuedPapers: 0,
      rescuedQuestions: 0,
      rescuedExams: 0,
      rescuedCategories: 0,
      rescuedMocks: 0,
      rescuedLogs: 0,
      totalUploaded: 0,
      details: ['Window/localStorage unavailable'],
      errors: ['Window/localStorage unavailable'],
    };
  }

  // 1. Seed bundled demo catalog into Firestore first
  const seedRes = await seedBundledContentToFirestore(actor);
  if (seedRes.errors.length > 0) {
    errors.push(...seedRes.errors);
  }
  if (seedRes.seededCount > 0) {
    details.push(
      `Seeded ${seedRes.seededCount} bundled demo catalog records (${seedRes.categoriesSeeded} categories, ${seedRes.examsSeeded} exams, ${seedRes.papersSeeded} papers, ${seedRes.questionsSeeded} questions, ${seedRes.mocksSeeded} mocks, ${seedRes.settingsSeeded} settings).`
    );
  }

  // 2. Fetch existing IDs from Firestore to deduplicate local rescue writes
  const existingCatIds = new Set<string>();
  const existingCatSlugs = new Set<string>();
  const existingExamIds = new Set<string>();
  const existingExamSlugs = new Set<string>();
  const existingPaperIds = new Set<string>();
  const existingPaperSlugs = new Set<string>();
  const existingQIds = new Set<string>();
  const existingMockIds = new Set<string>();
  const existingMockSlugs = new Set<string>();

  try {
    const [catSnap, examSnap, paperSnap, qSnap, mockSnap] = await Promise.all([
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'exams')),
      getDocs(collection(db, 'papers')),
      getDocs(collection(db, 'questions')),
      getDocs(collection(db, 'mockTests')),
    ]);

    catSnap.forEach((d) => {
      existingCatIds.add(d.id);
      const s = d.data().slug;
      if (s) existingCatSlugs.add(s);
    });

    examSnap.forEach((d) => {
      existingExamIds.add(d.id);
      const s = d.data().slug;
      if (s) existingExamSlugs.add(s);
    });

    paperSnap.forEach((d) => {
      existingPaperIds.add(d.id);
      const s = d.data().slug;
      if (s) existingPaperSlugs.add(s);
    });

    qSnap.forEach((d) => existingQIds.add(d.id));

    mockSnap.forEach((d) => {
      existingMockIds.add(d.id);
      const s = d.data().slug;
      if (s) existingMockSlugs.add(s);
    });
  } catch (inspectErr) {
    const msg = `Catalog deduplication fetch failed: ${inspectErr instanceof Error ? inspectErr.message : String(inspectErr)}`;
    reportFirestoreAdminError('LIST', 'catalog', inspectErr);
    errors.push(msg);
  }

  // 3. Rescue Categories
  const localCategories = [
    ...readStorage<CategoryRecord[]>(CMS_STORAGE_KEYS.categories, []),
    ...readStorage<CategoryRecord[]>(CMS_STORAGE_KEYS.legacyCategories, []),
  ];
  for (const cat of localCategories) {
    if (!cat?.id) continue;
    const safeId = sanitizeFirestoreId(cat.id, 'cat');
    if (!existingCatIds.has(safeId) && !existingCatSlugs.has(cat.slug)) {
      try {
        await setDoc(doc(db, 'categories', safeId), cleanForFirestore({ ...cat, id: safeId }));
        existingCatIds.add(safeId);
        if (cat.slug) existingCatSlugs.add(cat.slug);
        rescuedCategories++;
      } catch (err) {
        const msg = `Rescue category "${cat.name}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `categories/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 4. Rescue Exams
  const localExams = [
    ...readStorage<ExamRecord[]>(CMS_STORAGE_KEYS.exams, []),
    ...readStorage<ExamRecord[]>(CMS_STORAGE_KEYS.legacyExams, []),
  ];
  for (const exam of localExams) {
    if (!exam?.id) continue;
    const safeId = sanitizeFirestoreId(exam.id, 'exam');
    if (!existingExamIds.has(safeId) && !existingExamSlugs.has(exam.slug)) {
      try {
        await setDoc(doc(db, 'exams', safeId), cleanForFirestore({ ...exam, id: safeId }));
        existingExamIds.add(safeId);
        if (exam.slug) existingExamSlugs.add(exam.slug);
        rescuedExams++;
      } catch (err) {
        const msg = `Rescue exam "${exam.name}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `exams/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 5. Rescue PYQ Papers
  const localPyqPapers = [
    ...readStorage<PYQPaperRecord[]>(CMS_STORAGE_KEYS.pyqPapers, []),
    ...readStorage<PYQPaperRecord[]>(CMS_STORAGE_KEYS.legacyPapers, []),
  ];
  for (const p of localPyqPapers) {
    if (!p?.id) continue;
    const safeId = sanitizeFirestoreId(p.id, 'paper');
    if (!existingPaperIds.has(safeId) && !existingPaperSlugs.has(p.slug)) {
      try {
        const payload = cleanForFirestore({ ...p, id: safeId, examMode: 'omr', mode: 'omr' });
        await setDoc(doc(db, 'papers', safeId), payload);
        existingPaperIds.add(safeId);
        if (p.slug) existingPaperSlugs.add(p.slug);
        rescuedPapers++;

        if (Array.isArray(p.versions)) {
          for (const ver of p.versions) {
            const verId = sanitizeFirestoreId(`${safeId}_v${ver.versionNumber}`, 'pv');
            await setDoc(
              doc(db, 'paperVersions', verId),
              cleanForFirestore({
                id: verId,
                paperId: safeId,
                versionNumber: ver.versionNumber,
                status: 'published',
                snapshot: ver,
                publishedAt: ver.publishedAt || new Date().toISOString(),
                publishedBy: ver.publishedByUid || actor.uid,
              })
            );
          }
        }
      } catch (err) {
        const msg = `Rescue PYQ paper "${p.title}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `papers/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 6. Rescue CBT Papers
  const localCbtPapers = readStorage<CBTPaperRecord[]>(CMS_STORAGE_KEYS.cbtPapers, []);
  for (const p of localCbtPapers) {
    if (!p?.id) continue;
    const safeId = sanitizeFirestoreId(p.id, 'paper');
    if (!existingPaperIds.has(safeId) && !existingPaperSlugs.has(p.slug)) {
      try {
        const payload = cleanForFirestore({ ...p, id: safeId, examMode: 'cbt', mode: 'cbt' });
        await setDoc(doc(db, 'papers', safeId), payload);
        existingPaperIds.add(safeId);
        if (p.slug) existingPaperSlugs.add(p.slug);
        rescuedPapers++;

        if (Array.isArray(p.versions)) {
          for (const ver of p.versions) {
            const verId = sanitizeFirestoreId(`${safeId}_v${ver.versionNumber}`, 'pv');
            await setDoc(
              doc(db, 'paperVersions', verId),
              cleanForFirestore({
                id: verId,
                paperId: safeId,
                versionNumber: ver.versionNumber,
                status: 'published',
                snapshot: ver,
                publishedAt: ver.publishedAt || new Date().toISOString(),
                publishedBy: ver.publishedByUid || actor.uid,
              })
            );
          }
        }
      } catch (err) {
        const msg = `Rescue CBT paper "${p.title}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `papers/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 7. Rescue Question Bank
  const localQuestions = [
    ...readStorage<QuestionBankRecord[]>(CMS_STORAGE_KEYS.questions, []),
    ...readStorage<QuestionBankRecord[]>(CMS_STORAGE_KEYS.legacyQuestions, []),
  ];
  for (const q of localQuestions) {
    if (!q?.id) continue;
    const safeId = sanitizeFirestoreId(q.id, 'qb');
    if (!existingQIds.has(safeId)) {
      try {
        await setDoc(doc(db, 'questions', safeId), cleanForFirestore({ ...q, id: safeId }));
        existingQIds.add(safeId);
        rescuedQuestions++;
      } catch (err) {
        const msg = `Rescue question "${safeId}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `questions/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 8. Rescue Mock Tests
  const localMocks = [
    ...readStorage<MockTestRecord[]>(CMS_STORAGE_KEYS.mockTests, []),
    ...readStorage<MockTestRecord[]>(CMS_STORAGE_KEYS.legacyMockTests, []),
  ];
  for (const m of localMocks) {
    if (!m?.id) continue;
    const safeId = sanitizeFirestoreId(m.id, 'mock');
    if (!existingMockIds.has(safeId) && !existingMockSlugs.has(m.slug)) {
      try {
        await setDoc(doc(db, 'mockTests', safeId), cleanForFirestore({ ...m, id: safeId }));
        existingMockIds.add(safeId);
        if (m.slug) existingMockSlugs.add(m.slug);
        rescuedMocks++;
      } catch (err) {
        const msg = `Rescue mock test "${m.title}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `mockTests/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 9. Rescue Settings
  const localSettings =
    readStorage<PlatformSettingsRecord | null>(CMS_STORAGE_KEYS.settings, null) ||
    readStorage<PlatformSettingsRecord | null>(CMS_STORAGE_KEYS.legacySettings, null);
  if (localSettings && localSettings.siteTitle) {
    try {
      await setDoc(doc(db, 'settings', 'platform'), cleanForFirestore(localSettings));
    } catch (err) {
      const msg = `Rescue settings failed: ${err instanceof Error ? err.message : String(err)}`;
      reportFirestoreAdminError('WRITE', 'settings/platform', err);
      errors.push(msg);
    }
  }

  // 10. Rescue Audit Logs
  const localLogs = [
    ...readStorage<AuditLogEntry[]>(CMS_STORAGE_KEYS.auditLogs, []),
    ...readStorage<AuditLogEntry[]>(CMS_STORAGE_KEYS.legacyAuditLogs, []),
  ];
  for (const log of localLogs.slice(0, 50)) {
    if (!log?.id) continue;
    const safeId = sanitizeFirestoreId(log.id, 'log');
    try {
      await setDoc(
        doc(db, 'auditLogs', safeId),
        cleanForFirestore({
          ...log,
          id: safeId,
          actorUid: actor.uid,
        })
      );
      rescuedLogs++;
    } catch (err) {
      // Non-fatal if individual old log write is rejected
      reportFirestoreAdminError('CREATE', `auditLogs/${safeId}`, err);
    }
  }

  const totalUploaded =
    seedRes.seededCount +
    rescuedPapers +
    rescuedQuestions +
    rescuedExams +
    rescuedCategories +
    rescuedMocks;

  if (totalUploaded > 0) {
    const summaryText = `Rescue sync completed: ${totalUploaded} total records saved to Firestore (${seedRes.seededCount} initial seed records, ${rescuedPapers} papers, ${rescuedQuestions} questions, ${rescuedExams} exams, ${rescuedCategories} categories, ${rescuedMocks} mock tests).`;
    details.push(summaryText);
    try {
      await writeAuditLogToFirestore({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'rescue_sync.completed',
        entityType: 'cms',
        entityId: 'rescue-sync',
        summary: summaryText,
      });
    } catch (logErr) {
      reportFirestoreAdminError('CREATE', 'auditLogs', logErr);
    }
  } else {
    details.push(
      'All local CMS records were already present in Firestore. Cloud database is up to date.'
    );
  }

  // Refresh in-memory cache from Firestore
  try {
    await fetchAllCMSFromFirestoreForAdmin();
  } catch (refreshErr) {
    const msg = `Post-sync cache refresh failed: ${refreshErr instanceof Error ? refreshErr.message : String(refreshErr)}`;
    reportFirestoreAdminError('GET', 'cms_cache', refreshErr);
    errors.push(msg);
  }

  return {
    performed: errors.length === 0,
    seededCount: seedRes.seededCount,
    rescuedPapers,
    rescuedQuestions,
    rescuedExams,
    rescuedCategories,
    rescuedMocks,
    rescuedLogs,
    totalUploaded,
    details,
    errors,
  };
}

// ============================================================================
// Direct Firestore CMS Mutation Functions
// ============================================================================

export async function writeCategoryToFirestore(
  cat: CategoryRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(cat.id, 'cat');
  const payload = cleanForFirestore({ ...cat, id: safeId });
  try {
    await setDoc(doc(db, 'categories', safeId), payload);
  } catch (err) {
    reportFirestoreAdminError('WRITE', `categories/${safeId}`, err);
    throw err;
  }
}

export async function deleteCategoryFromFirestore(categoryId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(categoryId, 'cat');
  try {
    await deleteDoc(doc(db, 'categories', safeId));
  } catch (err) {
    reportFirestoreAdminError('DELETE', `categories/${safeId}`, err);
    throw err;
  }
}

export async function writeExamToFirestore(
  exam: ExamRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(exam.id, 'exam');
  const payload = cleanForFirestore({ ...exam, id: safeId });
  try {
    await setDoc(doc(db, 'exams', safeId), payload);
  } catch (err) {
    reportFirestoreAdminError('WRITE', `exams/${safeId}`, err);
    throw err;
  }
}

export async function deleteExamFromFirestore(examId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(examId, 'exam');
  try {
    await deleteDoc(doc(db, 'exams', safeId));
  } catch (err) {
    reportFirestoreAdminError('DELETE', `exams/${safeId}`, err);
    throw err;
  }
}

export async function writePaperToFirestore(
  paper: PYQPaperRecord | CBTPaperRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(paper.id, 'paper');
  const payload = cleanForFirestore({ ...paper, id: safeId });
  try {
    await setDoc(doc(db, 'papers', safeId), payload);

    // If published and has versions, store immutable version snapshot in paperVersions
    if (
      paper.status === 'published' &&
      paper.publishedVersionNumber &&
      Array.isArray(paper.versions)
    ) {
      const activeVersion = paper.versions.find(
        (v) => v.versionNumber === paper.publishedVersionNumber
      );
      if (activeVersion) {
        const verId = sanitizeFirestoreId(
          `${safeId}_v${paper.publishedVersionNumber}`,
          'pv'
        );
        await setDoc(
          doc(db, 'paperVersions', verId),
          cleanForFirestore({
            id: verId,
            paperId: safeId,
            versionNumber: paper.publishedVersionNumber,
            status: 'published',
            snapshot: activeVersion,
            publishedAt: activeVersion.publishedAt || new Date().toISOString(),
            publishedBy: activeVersion.publishedByUid || actor.uid,
          })
        );
      }
    }
  } catch (err) {
    reportFirestoreAdminError('WRITE', `papers/${safeId}`, err);
    throw err;
  }
}

export async function deletePaperFromFirestore(paperId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(paperId, 'paper');
  try {
    await deleteDoc(doc(db, 'papers', safeId));
  } catch (err) {
    reportFirestoreAdminError('DELETE', `papers/${safeId}`, err);
    throw err;
  }
}

export async function writeQuestionToFirestore(
  question: QuestionBankRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(question.id, 'qb');
  const payload = cleanForFirestore({ ...question, id: safeId });
  try {
    await setDoc(doc(db, 'questions', safeId), payload);
  } catch (err) {
    reportFirestoreAdminError('WRITE', `questions/${safeId}`, err);
    throw err;
  }
}

export async function deleteQuestionFromFirestore(questionId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(questionId, 'qb');
  try {
    await deleteDoc(doc(db, 'questions', safeId));
  } catch (err) {
    reportFirestoreAdminError('DELETE', `questions/${safeId}`, err);
    throw err;
  }
}

export async function writeMockTestToFirestore(
  mock: MockTestRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(mock.id, 'mock');
  const payload = cleanForFirestore({ ...mock, id: safeId });
  try {
    await setDoc(doc(db, 'mockTests', safeId), payload);
  } catch (err) {
    reportFirestoreAdminError('WRITE', `mockTests/${safeId}`, err);
    throw err;
  }
}

export async function deleteMockTestFromFirestore(mockId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(mockId, 'mock');
  try {
    await deleteDoc(doc(db, 'mockTests', safeId));
  } catch (err) {
    reportFirestoreAdminError('DELETE', `mockTests/${safeId}`, err);
    throw err;
  }
}

export async function writeSettingsToFirestore(
  settings: PlatformSettingsRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const payload = cleanForFirestore(settings);
  try {
    await setDoc(doc(db, 'settings', 'platform'), payload);
  } catch (err) {
    reportFirestoreAdminError('WRITE', 'settings/platform', err);
    throw err;
  }
}

export async function writeAuditLogToFirestore(
  log: Omit<AuditLogEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
): Promise<AuditLogEntry> {
  const nowMs = Date.now();
  const safeId = sanitizeFirestoreId(
    log.id || `log_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    'log'
  );
  const fullLog: AuditLogEntry = {
    ...log,
    id: safeId,
    timestamp: log.timestamp || new Date(nowMs).toISOString(),
  };

  try {
    const payload = cleanForFirestore(fullLog);
    await setDoc(doc(db, 'auditLogs', safeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${safeId}`);
    reportFirestoreAdminError('CREATE', `auditLogs/${safeId}`, err);
    throw err;
  }

  return fullLog;
}
