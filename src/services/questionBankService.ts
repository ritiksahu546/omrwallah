import { PublicationStatus } from '../types/admin';
import {
  AnswerType,
  BulkImportBatchRecord,
  BulkImportFormat,
  BulkImportTarget,
  QuestionBankRecord,
  QuestionDifficulty,
} from '../types/cbt';
import { DEMO_SSC_QUESTION_BANK_SEED } from '../data/demoCbtPaper';
import { appendAuditLog } from './adminDataService';
import {
  getCachedQuestions,
  setCachedQuestions,
  writeQuestionToFirestore,
  deleteQuestionFromFirestore,
} from './cmsFirestoreService';

export const QUESTION_BANK_STORAGE_KEYS = {
  questions: 'omrwallah_v23_isolated_question_bank',
  importBatches: 'omrwallah_v23_isolated_import_batches',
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
    console.warn('Question Bank local storage write failed:', err);
  }
}

function ensureQuestionBankSeeded(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  if (!localStorage.getItem(QUESTION_BANK_STORAGE_KEYS.questions)) {
    writeJson(QUESTION_BANK_STORAGE_KEYS.questions, DEMO_SSC_QUESTION_BANK_SEED);
  }
}

export function normalizeQuestionFingerprint(
  questionEn: string,
  questionHi: string,
  examId: string,
  answerType?: AnswerType
): string {
  const base = (questionEn || questionHi || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^a-z0-9\u0900-\u097f ]/g, '')
    .trim();
  const resolvedType: AnswerType = answerType || 'single';
  return `${(examId || '').toLowerCase()}::${resolvedType}::${base}`;
}

export function listQuestions(filters?: {
  examId?: string;
  subject?: string;
  topic?: string;
  difficulty?: QuestionDifficulty | 'All';
  language?: 'All' | 'Bilingual' | 'English' | 'Hindi';
  status?: PublicationStatus | 'all';
  search?: string;
}): QuestionBankRecord[] {
  ensureQuestionBankSeeded();
  const rows = getCachedQuestions();

  const sorted = [...rows].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  if (!filters) return sorted;

  return sorted.filter((q) => {
    if (filters.examId && filters.examId !== 'all' && q.examId !== filters.examId) return false;
    if (filters.subject && filters.subject !== 'all' && q.subject !== filters.subject) return false;
    if (
      filters.topic &&
      filters.topic !== 'all' &&
      !q.topic.toLowerCase().includes(filters.topic.toLowerCase())
    ) {
      return false;
    }
    if (filters.difficulty && filters.difficulty !== 'All' && q.difficulty !== filters.difficulty) {
      return false;
    }
    if (filters.status && filters.status !== 'all' && q.status !== filters.status) return false;
    if (filters.language && filters.language !== 'All') {
      const hasEn = Boolean(q.questionEn.trim());
      const hasHi = Boolean(q.questionHi.trim());
      if (filters.language === 'Bilingual' && !(hasEn && hasHi)) return false;
      if (filters.language === 'English' && !hasEn) return false;
      if (filters.language === 'Hindi' && !hasHi) return false;
    }
    if (filters.search && filters.search.trim()) {
      const needle = filters.search.trim().toLowerCase();
      const hay = [
        q.id,
        q.questionEn,
        q.questionHi,
        q.examName,
        q.subject,
        q.topic,
        q.chapter,
        q.sourceReference,
        ...(q.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}

export function getQuestionById(id: string): QuestionBankRecord | null {
  return listQuestions().find((q) => q.id === id) || null;
}

export function saveQuestion(
  input: Omit<QuestionBankRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  actor: { uid: string; email: string }
): QuestionBankRecord {
  const all = listQuestions();
  const now = new Date().toISOString();
  const existing = input.id ? all.find((q) => q.id === input.id) : undefined;

  const negSigned =
    typeof input.negativeMarks === 'number' && Number.isFinite(input.negativeMarks)
      ? input.negativeMarks > 0
        ? -Math.abs(input.negativeMarks)
        : input.negativeMarks
      : 0;

  const record: QuestionBankRecord = existing
    ? {
        ...existing,
        ...input,
        id: existing.id,
        negativeMarks: negSigned === 0 ? 0 : negSigned,
        createdAt: existing.createdAt,
        createdByUid: existing.createdByUid || actor.uid,
        updatedAt: now,
        updatedByUid: actor.uid,
      }
    : {
        ...input,
        id:
          input.id ||
          `qb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        negativeMarks: negSigned === 0 ? 0 : negSigned,
        createdAt: now,
        createdByUid: actor.uid,
        updatedAt: now,
        updatedByUid: actor.uid,
      };

  const next = existing
    ? all.map((q) => (q.id === record.id ? record : q))
    : [record, ...all];

  setCachedQuestions(next);

  // Persist to Firestore backend
  writeQuestionToFirestore(record, actor).catch((err) => {
    console.warn('Firestore question write failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: existing ? 'question.update' : 'question.create',
    entityType: 'question',
    entityId: record.id,
    summary: `${existing ? 'Updated' : 'Created'} question "${(record.questionEn || record.questionHi).slice(0, 60)}" (${record.examName} / ${record.subject})`,
  });

  return record;
}

export function updateQuestionStatus(
  id: string,
  status: PublicationStatus,
  actor: { uid: string; email: string }
): QuestionBankRecord | null {
  const all = listQuestions();
  const target = all.find((q) => q.id === id);
  if (!target) return null;

  const updated: QuestionBankRecord = {
    ...target,
    status,
    updatedAt: new Date().toISOString(),
    updatedByUid: actor.uid,
  };

  const next = all.map((q) => (q.id === id ? updated : q));
  setCachedQuestions(next);

  // Persist to Firestore backend
  writeQuestionToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore question status update failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'question.status',
    entityType: 'question',
    entityId: id,
    summary: `Changed question ${id} status to ${status}`,
  });

  return updated;
}

export function deleteQuestion(
  id: string,
  actor: { uid: string; email: string }
): boolean {
  const all = listQuestions();
  const target = all.find((q) => q.id === id);
  if (!target) return false;

  const next = all.filter((q) => q.id !== id);
  setCachedQuestions(next);

  // Persist delete to Firestore backend
  deleteQuestionFromFirestore(id).catch((err) => {
    console.warn('Firestore question delete failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'question.delete',
    entityType: 'question',
    entityId: id,
    summary: `Deleted question ${id} from Central Question Bank (published paper snapshots unaffected)`,
  });

  return true;
}

// ============================================================================
// Bulk Import Commit & Rollback (Last Import Batch)
// ============================================================================

export function listImportBatches(): BulkImportBatchRecord[] {
  return readJson<BulkImportBatchRecord[]>(QUESTION_BANK_STORAGE_KEYS.importBatches, []);
}

export function commitQuestionImportBatch(params: {
  questions: Array<Omit<QuestionBankRecord, 'id' | 'createdAt' | 'updatedAt' | 'status'>>;
  format: BulkImportFormat;
  fileName: string;
  totalRows: number;
  skippedCount: number;
  actor: { uid: string; email: string };
}): { batch: BulkImportBatchRecord; inserted: QuestionBankRecord[] } {
  const existing = listQuestions();
  const now = new Date().toISOString();
  const batchId = `imp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const inserted: QuestionBankRecord[] = params.questions.map((item, idx) => {
    const negSigned = item.negativeMarks > 0 ? -Math.abs(item.negativeMarks) : item.negativeMarks;
    return {
      ...item,
      id: `qb-${batchId}-${idx + 1}`,
      negativeMarks: negSigned === 0 ? 0 : negSigned,
      // All bulk-imported questions strictly land as 'draft' until reviewed!
      status: 'draft',
      importBatchId: batchId,
      createdAt: now,
      updatedAt: now,
      createdByUid: params.actor.uid,
      updatedByUid: params.actor.uid,
    };
  });

  const next = [...inserted, ...existing];
  setCachedQuestions(next);

  // Persist imported questions to Firestore
  for (const q of inserted) {
    writeQuestionToFirestore(q, params.actor).catch(() => {});
  }

  const batch: BulkImportBatchRecord = {
    id: batchId,
    target: 'questions',
    format: params.format,
    fileName: params.fileName,
    createdAt: now,
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    totalRows: params.totalRows,
    importedCount: inserted.length,
    skippedCount: params.skippedCount,
    importedIds: inserted.map((q) => q.id),
    rolledBack: false,
  };

  const batches = [batch, ...listImportBatches()].slice(0, 50);
  writeJson(QUESTION_BANK_STORAGE_KEYS.importBatches, batches);

  appendAuditLog({
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    action: 'import.commit',
    entityType: 'import',
    entityId: batchId,
    summary: `Bulk imported ${inserted.length} draft question(s) via ${params.format.toUpperCase()} (${params.skippedCount} skipped)`,
  });

  return { batch, inserted };
}

export function recordAnswerKeyImportBatch(params: {
  format: BulkImportFormat;
  fileName: string;
  paperId: string;
  totalRows: number;
  importedCount: number;
  skippedCount: number;
  actor: { uid: string; email: string };
}): BulkImportBatchRecord {
  const now = new Date().toISOString();
  const batchId = `imp_key_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const batch: BulkImportBatchRecord = {
    id: batchId,
    target: 'answer_key' as BulkImportTarget,
    format: params.format,
    fileName: params.fileName,
    createdAt: now,
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    totalRows: params.totalRows,
    importedCount: params.importedCount,
    skippedCount: params.skippedCount,
    importedIds: [params.paperId],
    rolledBack: false,
  };
  const batches = [batch, ...listImportBatches()].slice(0, 50);
  writeJson(QUESTION_BANK_STORAGE_KEYS.importBatches, batches);
  appendAuditLog({
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    action: 'import.commit',
    entityType: 'import',
    entityId: batchId,
    summary: `Imported ${params.importedCount} answer key entries to paper ${params.paperId} via ${params.format.toUpperCase()}`,
  });
  return batch;
}

export function rollbackLastQuestionImportBatch(
  actor: { uid: string; email: string },
  specificBatchId?: string
): { ok: boolean; removedCount: number; batchId?: string; reason?: string } {
  const batches = listImportBatches();
  const targetBatch = specificBatchId
    ? batches.find((b) => b.id === specificBatchId && b.target === 'questions' && !b.rolledBack)
    : batches.find((b) => b.target === 'questions' && !b.rolledBack);

  if (!targetBatch) {
    return {
      ok: false,
      removedCount: 0,
      reason: 'No active question import batch available to roll back.',
    };
  }

  const removeSet = new Set(targetBatch.importedIds);
  const existing = listQuestions();
  const remaining = existing.filter(
    (q) => !removeSet.has(q.id) && q.importBatchId !== targetBatch.id
  );
  const removedCount = existing.length - remaining.length;

  setCachedQuestions(remaining);
  for (const id of removeSet) {
    deleteQuestionFromFirestore(id).catch(() => {});
  }

  const now = new Date().toISOString();
  const nextBatches = batches.map((b) =>
    b.id === targetBatch.id ? { ...b, rolledBack: true, rolledBackAt: now } : b
  );
  writeJson(QUESTION_BANK_STORAGE_KEYS.importBatches, nextBatches);

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'import.rollback',
    entityType: 'import',
    entityId: targetBatch.id,
    summary: `Rolled back import batch ${targetBatch.id} (${removedCount} draft question(s) removed)`,
  });

  return { ok: true, removedCount, batchId: targetBatch.id };
}
