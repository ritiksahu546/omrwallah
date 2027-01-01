/**
 * OMRWallah-branded PDF download orchestration.
 *
 * Access rules (Ritik, 30 Dec 2026):
 * - Paid paper ka PDF bina Test Pass ke nahi milega.
 * - Demo paper free hai, par register gate ke baad (guest ko pehle register).
 * - Data sirf apne backend se: Supabase mode me get_paper_questions RPC
 *   (entitlement RPC ke andar) + /api/test-pass/paper-key (server, service
 *   key se key sirf demo/pass user ko). Firebase mode me paper record /
 *   authorized paper endpoint (server entitlement check) se.
 * - Answer key PDF me tabhi jayegi jab legitimately mili ho; text paper par
 *   key na mile to questions-only PDF banegi, key-only paper par key ke bina
 *   PDF nahi banegi (error dikhega, khaali PDF nahi).
 */
import {
  BrandedPdfAnswer,
  BrandedPdfQuestion,
  extractBrandedPdfData,
  generateBrandedPaperPdf,
} from '../utils/brandedPaperPdf';
import {
  SupabaseRpcError,
  getValidSupabaseSession,
  isSupabaseActive,
  supabaseGetPaperQuestions,
} from '../lib/supabase';
import { checkTestPassStatus, fetchAuthorizedTestPassPaper } from './testPassService';

export type BrandedPdfErrorCode =
  | 'REGISTER_REQUIRED'
  | 'PASS_REQUIRED'
  | 'KEY_UNAVAILABLE'
  | 'NO_DATA'
  | 'FAILED';

export class BrandedPdfError extends Error {
  code: BrandedPdfErrorCode;
  constructor(code: BrandedPdfErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface BrandedPdfDownloadResult {
  fileName: string;
  pageCount: number;
  questionCount: number;
  hasAnswerKey: boolean;
  isKeyOnly: boolean;
}

/** Supabase mode: server se answer key (demo/pass user ko hi milegi). */
async function fetchSupabaseAnswerKey(paperId: string): Promise<BrandedPdfAnswer[] | null> {
  const session = await getValidSupabaseSession().catch(() => null);
  if (!session?.accessToken) return null;
  try {
    const res = await fetch('/api/test-pass/paper-key', {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ paperId }),
    });
    const data = (await res.json().catch(() => null)) as Record<string, any> | null;
    if (!res.ok || !data?.ok || !Array.isArray(data.answerKey)) return null;
    return data.answerKey
      .filter((a: any) => a && Number(a.questionNo) > 0 && typeof a.answer === 'string' && a.answer)
      .map((a: any) => ({ questionNo: Number(a.questionNo), answer: String(a.answer) }));
  } catch {
    return null;
  }
}

/**
 * Questions RPC pass_required de to ek baar status check (Play tester ka
 * DB entitlement wahi banata hai) karke retry — access faisla RPC hi
 * karega, non-tester fail-closed rahega.
 */
async function getPaperQuestionsWithGrantRetry(paperId: string) {
  try {
    return await supabaseGetPaperQuestions(String(paperId));
  } catch (err) {
    const rpcErr = err instanceof SupabaseRpcError ? err : null;
    if (!rpcErr || (rpcErr.code !== '42501' && !/pass_required/i.test(rpcErr.message))) throw err;
    const status = await checkTestPassStatus().catch(() => null);
    if (!status || !status.ok || !status.hasActivePass) throw err;
    return supabaseGetPaperQuestions(String(paperId));
  }
}

export interface BrandedPdfPreviewResult {
  bytes: Uint8Array;
  fileName: string;
  pageCount: number;
  questionCount: number;
}

/**
 * Workspace split-view preview ke liye branded paper PDF bytes.
 * Answer key isme KABHI nahi jati (practice ke dauran leak na ho) —
 * server key fetch hi nahi hota, local record me key ho to bhi
 * generate ko null bhejte hain. Key-only paper (question text nahi)
 * par preview nahi banega; caller honest note dikhayega.
 * Access: caller workspace pehle hi register/pass gate paar kar chuka
 * hota hai aur questions usi authorized record se aate hain.
 */
/**
 * Ek paper ke question text rows (Supabase RPC; entitlement RPC ke andar
 * hai — demo/pass na ho to throw hoga, caller honest note dikhayega).
 * OMR workspace sibling CBT paper ke text ke liye ye use karta hai.
 * Answer key isme kabhi nahi aati.
 */
export async function loadQuestionTextForPaper(
  paperId: string
): Promise<BrandedPdfQuestion[]> {
  const rows = await getPaperQuestionsWithGrantRetry(String(paperId));
  const mapped = extractBrandedPdfData({
    questions: rows.map((row) => ({
      questionNo: row.q_no,
      questionEn: row.text_en || '',
      questionHi: row.text_hi || '',
      options: (row.options || []).map((opt) => ({
        label: opt.key,
        textEn: opt.en || '',
        textHi: opt.hi || '',
      })),
      imagePath: row.image_path,
    })),
  });
  return mapped.questions.filter((q) => (q.textEn || '').trim() || (q.textHi || '').trim());
}

export async function buildBrandedPdfPreviewForPaper(
  paper: Record<string, any>,
  questionsOverride?: BrandedPdfQuestion[]
): Promise<BrandedPdfPreviewResult> {
  if (!paper || !paper.id) {
    throw new BrandedPdfError('NO_DATA', 'Paper data load nahi hua. Dobara try karein.');
  }
  const local = extractBrandedPdfData(paper);
  // Sibling CBT ke questions diye hon to wahi use karo (OMR record
  // key-only hota hai); title/metadata OMR paper ka hi rehta hai.
  const questions = (questionsOverride && questionsOverride.length > 0
    ? questionsOverride
    : local.questions
  ).filter((q) => (q.textEn || '').trim() || (q.textHi || '').trim());
  if (questions.length === 0) {
    throw new BrandedPdfError(
      'NO_DATA',
      'Is paper ka question text uplabdh nahi hai (key-only paper), isliye PDF preview nahi ban sakta.'
    );
  }
  const totalQuestions = Math.max(Number(paper.totalQuestions) || 0, questions.length);
  const optionLabels =
    Array.isArray(paper.optionLabels) && paper.optionLabels.length >= 2
      ? paper.optionLabels.map((l: unknown) => String(l).toUpperCase())
      : questions.some((q) => (q.options || []).some((o) => o.label === 'E'))
        ? ['A', 'B', 'C', 'D', 'E']
        : ['A', 'B', 'C', 'D'];
  const { bytes, fileName, pageCount } = await generateBrandedPaperPdf({
    title: String(paper.title || 'Question Paper'),
    hindiTitle: typeof paper.hindiTitle === 'string' ? paper.hindiTitle : undefined,
    examName: String(paper.examName || 'Exam'),
    year: Number(paper.year) || undefined,
    shift: typeof paper.shift === 'string' && paper.shift ? paper.shift : undefined,
    paperCode:
      typeof paper.paperCode === 'string' && paper.paperCode ? paper.paperCode : undefined,
    language: typeof paper.language === 'string' ? paper.language : undefined,
    totalQuestions,
    totalMarks: Number(paper.totalMarks) || undefined,
    durationMinutes: Number(paper.durationMinutes) || undefined,
    marksPerCorrect: Number(paper.marksPerCorrect) || undefined,
    negativeMarks: Number(paper.negativeMarks) || 0,
    sections: Array.isArray(paper.sections)
      ? paper.sections
          .filter((sec: any) => sec && sec.name && Number(sec.startQ) > 0)
          .map((sec: any) => ({
            name: String(sec.name),
            startQ: Number(sec.startQ),
            endQ: Number(sec.endQ) || Number(sec.startQ),
          }))
      : undefined,
    instructions: Array.isArray(paper.instructions)
      ? paper.instructions.filter((l: unknown) => typeof l === 'string' && l.trim())
      : undefined,
    questions,
    answerKey: null,
    optionLabels,
    fileName: `OMRWallah-${String(paper.examSlug || 'exam')}-${String(paper.slug || 'paper')}.pdf`,
  });
  return { bytes, fileName, pageCount, questionCount: questions.length };
}

export async function downloadBrandedPdfForPaper(
  paper: Record<string, any>,
  opts: { isRegistered: boolean }
): Promise<BrandedPdfDownloadResult> {
  if (!opts.isRegistered) {
    throw new BrandedPdfError(
      'REGISTER_REQUIRED',
      'Pehle free register karo, fir OMRWallah PDF download karo.'
    );
  }
  if (!paper || !paper.id) {
    throw new BrandedPdfError('NO_DATA', 'Paper data load nahi hua. Dobara try karein.');
  }

  let questions: BrandedPdfQuestion[] = [];
  let answerKey: BrandedPdfAnswer[] = [];
  let textQuestionCount = 0;

  if (isSupabaseActive()) {
    const local = extractBrandedPdfData(paper);
    questions = local.questions;
    textQuestionCount = local.textQuestionCount;
    if (questions.length === 0) {
      try {
        const rows = await getPaperQuestionsWithGrantRetry(String(paper.id));
        const mapped = extractBrandedPdfData({
          questions: rows.map((row) => ({
            questionNo: row.q_no,
            questionEn: row.text_en || '',
            questionHi: row.text_hi || '',
            options: (row.options || []).map((opt) => ({
              label: opt.key,
              textEn: opt.en || '',
              textHi: opt.hi || '',
            })),
            imagePath: row.image_path,
          })),
        });
        questions = mapped.questions;
        textQuestionCount = mapped.textQuestionCount;
      } catch (err) {
        const rpcErr = err instanceof SupabaseRpcError ? err : null;
        if (rpcErr && (rpcErr.code === '42501' || /pass_required/i.test(rpcErr.message))) {
          throw new BrandedPdfError(
            'PASS_REQUIRED',
            'Yeh paper Test Pass se khulta hai. Pass ke bina PDF download nahi hoga.'
          );
        }
        throw new BrandedPdfError(
          'FAILED',
          'Paper load nahi ho paaya. Kripya dobara koshish karein.'
        );
      }
    }
    const serverKey = await fetchSupabaseAnswerKey(String(paper.id));
    if (serverKey && serverKey.length > 0) answerKey = serverKey;
  } else {
    let local = extractBrandedPdfData(paper);
    if (local.questions.length === 0 && local.answerKey.length === 0) {
      // Summary/locked record: server se authorized paper lao (demo ya pass
      // check server par hota hai; bina pass ke paper nahi milega).
      const res = await fetchAuthorizedTestPassPaper({
        kind: 'pyq',
        examSlug: String(paper.examSlug || ''),
        slug: String(paper.slug || ''),
      });
      if (!res.ok) {
        throw new BrandedPdfError(
          'PASS_REQUIRED',
          (res as { userMessage?: string }).userMessage ||
            'Yeh paper Test Pass se khulta hai. Pass ke bina PDF download nahi hoga.'
        );
      }
      local = extractBrandedPdfData(res.paper);
    }
    questions = local.questions;
    answerKey = local.answerKey;
    textQuestionCount = local.textQuestionCount;
  }

  const isKeyOnly = textQuestionCount === 0;
  if (isKeyOnly && answerKey.length === 0) {
    throw new BrandedPdfError(
      'KEY_UNAVAILABLE',
      'Is key-only paper ki answer key abhi uplabdh nahi ho paayi. Kripya thodi der baad dobara try karein.'
    );
  }
  if (!isKeyOnly && questions.length === 0) {
    throw new BrandedPdfError('NO_DATA', 'Is paper ka data abhi uplabdh nahi hai.');
  }

  const totalQuestions = Math.max(
    Number(paper.totalQuestions) || 0,
    questions.length,
    answerKey.length
  );
  const optionLabels =
    Array.isArray(paper.optionLabels) && paper.optionLabels.length >= 2
      ? paper.optionLabels.map((l: unknown) => String(l).toUpperCase())
      : questions.some((q) => (q.options || []).some((o) => o.label === 'E'))
        ? ['A', 'B', 'C', 'D', 'E']
        : ['A', 'B', 'C', 'D'];

  const { bytes, fileName, pageCount } = await generateBrandedPaperPdf({
    title: String(paper.title || 'Question Paper'),
    hindiTitle: typeof paper.hindiTitle === 'string' ? paper.hindiTitle : undefined,
    examName: String(paper.examName || 'Exam'),
    year: Number(paper.year) || undefined,
    shift: typeof paper.shift === 'string' && paper.shift ? paper.shift : undefined,
    paperCode:
      typeof paper.paperCode === 'string' && paper.paperCode ? paper.paperCode : undefined,
    language: typeof paper.language === 'string' ? paper.language : undefined,
    totalQuestions,
    totalMarks: Number(paper.totalMarks) || undefined,
    durationMinutes: Number(paper.durationMinutes) || undefined,
    marksPerCorrect: Number(paper.marksPerCorrect) || undefined,
    negativeMarks: Number(paper.negativeMarks) || 0,
    sections: Array.isArray(paper.sections)
      ? paper.sections
          .filter((s: any) => s && s.name && Number(s.startQ) > 0)
          .map((s: any) => ({
            name: String(s.name),
            startQ: Number(s.startQ),
            endQ: Number(s.endQ) || Number(s.startQ),
          }))
      : undefined,
    instructions: Array.isArray(paper.instructions)
      ? paper.instructions.filter((l: unknown) => typeof l === 'string' && l.trim())
      : undefined,
    questions,
    answerKey: answerKey.length > 0 ? answerKey : null,
    optionLabels,
    fileName: `OMRWallah-${String(paper.examSlug || 'exam')}-${String(paper.slug || 'paper')}.pdf`,
  });

  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

  return {
    fileName,
    pageCount,
    questionCount: questions.length,
    hasAnswerKey: answerKey.length > 0,
    isKeyOnly,
  };
}
