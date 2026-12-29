/**
 * Firestore -> Supabase migration (OMRWallah shift).
 *
 * Default DRY-RUN: sirf counts + mapping report, kuch write nahi hota.
 * Asli import:  npx tsx scripts/migrateFirestoreToSupabase.ts --apply
 *
 * Env (kabhi code/chat me nahi, sirf shell/Vercel me):
 *   FIREBASE_SERVICE_ACCOUNT_JSON   Firestore padhne ke liye
 *   SUPABASE_URL                    (default testing project)
 *   SUPABASE_SERVICE_ROLE_KEY       Supabase me likhne ke liye (--apply par)
 *
 * Suraksha:
 * - Bonus answer hamesha 'ALL' (kabhi 'A|B|C|D' nahi).
 * - Hindi text jaisa hai waisa jayega; garbled legacy-font wala paper
 *   report me flag hoga, fake text nahi banega.
 * - Upsert slug / (paper_id,q_no) par hai — dobara chalane se duplicate nahi.
 */
import {
  firestoreBaseUrl,
  fromFirestoreDoc,
  getServerAccessToken,
  getServerProjectConfig,
} from '../api/_lib/firebaseServerAuth';

const APPLY = process.argv.includes('--apply');
const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://meypapzdnrcadkdusimg.supabase.co').replace(/\/+$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

const TEACHING_SLUGS = new Set(['ctet', 'uptet', 'mptet-varg-2', 'mptet-varg-3', 'reet']);

async function listCollection(collectionId: string, accessToken: string): Promise<any[]> {
  const config = getServerProjectConfig();
  const docs: any[] = [];
  let pageToken = '';
  do {
    const url =
      `${firestoreBaseUrl(config)}/documents/${collectionId}?pageSize=300` +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) throw new Error(`Firestore list ${collectionId} failed (${res.status})`);
    const json: any = await res.json();
    for (const doc of json.documents || []) docs.push(fromFirestoreDoc(doc));
    pageToken = json.nextPageToken || '';
  } while (pageToken);
  return docs;
}

async function supabaseUpsert(table: string, rows: any[], onConflict: string): Promise<any[]> {
  if (rows.length === 0) return [];
  const out: any[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?on_conflict=${onConflict}`, {
      method: 'POST',
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(chunk),
    });
    if (!res.ok) throw new Error(`Supabase upsert ${table} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    out.push(...(await res.json()));
  }
  return out;
}

function correctKeyOf(q: any): string {
  if (q?.isBonus || q?.answerType === 'bonus') return 'ALL';
  const accepted: string[] = Array.isArray(q?.acceptedAnswers) ? q.acceptedAnswers : [];
  if (accepted.length >= 4) return 'ALL'; // saare options accepted = bonus
  const key = String(q?.correctKey || q?.correctAnswer || accepted[0] || '').trim().toUpperCase();
  return /^[A-F]$/.test(key) ? key : 'ALL';
}

function looksGarbledHindi(text: string): boolean {
  // Legacy-font (KrutiDev jaisi) encoding Devanagari range ke bahar ke
  // ajeeb characters deti hai; asli Hindi me Devanagari hona chahiye.
  if (!text) return false;
  const devanagari = (text.match(/[ऀ-ॿ]/g) || []).length;
  return text.length > 20 && devanagari === 0 && /[^\x00-\x7F]/.test(text);
}

async function main() {
  const accessToken = await getServerAccessToken();
  if (!accessToken) {
    console.error('FIREBASE_SERVICE_ACCOUNT_JSON set nahi hai — migration ruk gayi, kuch write nahi hua.');
    process.exit(2);
  }
  if (APPLY && !SERVICE_KEY) {
    console.error('SUPABASE_SERVICE_ROLE_KEY set nahi hai — --apply ruk gaya.');
    process.exit(2);
  }

  const [exams, papers, questions] = await Promise.all([
    listCollection('exams', accessToken),
    listCollection('papers', accessToken),
    listCollection('questions', accessToken),
  ]);
  const publishedPapers = papers.filter((p) => p.status === 'published' && !p.organizationId);
  console.log(`Firestore: exams=${exams.length} papers=${papers.length} published=${publishedPapers.length} questions=${questions.length}`);
  console.log(`Demo papers: ${publishedPapers.filter((p) => p.isFreeDemo).length}`);

  const examRows = exams
    .filter((e) => e.slug)
    .map((e, i) => ({
      slug: String(e.slug).toLowerCase(),
      name_en: String(e.name || e.title || e.slug),
      name_hi: e.hindiName || null,
      category: TEACHING_SLUGS.has(String(e.slug).toLowerCase()) ? 'teaching' : 'all-govt',
      is_active: e.status === 'published',
      sort_order: Number(e.order ?? e.displayOrder ?? i),
    }));

  const garbled: string[] = [];
  const paperRows = publishedPapers.map((p) => {
    if (looksGarbledHindi(String(p.hindiTitle || ''))) garbled.push(String(p.slug || p.id));
    const modeRaw = String(p.examMode || p.mode || p.paperType || 'omr').toLowerCase();
    return {
      _firestoreId: String(p.id),
      _examSlug: String(p.examSlug || '').toLowerCase(),
      slug: String(p.slug || p.id),
      title_en: String(p.englishTitle || p.title || p.slug || p.id),
      title_hi: p.hindiTitle || null,
      year: Number(p.year) || null,
      mode: modeRaw.includes('both') ? 'both' : modeRaw.includes('cbt') ? 'cbt' : 'omr',
      is_demo: Boolean(p.isFreeDemo),
      is_published: true,
      question_count: Number(p.totalQuestions || p.questionCount || 0),
      duration_minutes: Number(p.durationMinutes) || null,
      marking: {
        marks_per_question: Number(p.marksPerCorrect ?? 1),
        negative_marks: Number(p.negativeMarks ?? 0),
      },
      pdf_path: null, // PDF alag se private bucket me jayega, public URL kabhi nahi
      source_note: p.sourceNote || p.pdfSourceType || null,
    };
  });
  if (garbled.length) console.log(`Hindi garble flag (fake nahi hoga): ${garbled.join(', ')}`);

  const paperIdByFirestore = new Map<string, string>();
  if (!APPLY) {
    console.log(`DRY-RUN: exams upsert hote=${examRows.length}, papers=${paperRows.length}, questions=${questions.length}`);
    console.log('Asli import ke liye --apply chalao (pehle supabase/hardening.sql testing project me).');
    return;
  }

  const savedExams = await supabaseUpsert('exams', examRows, 'slug');
  const examIdBySlug = new Map(savedExams.map((e: any) => [e.slug, e.id]));
  const paperInsert = paperRows
    .filter((p) => examIdBySlug.has(p._examSlug))
    .map(({ _firestoreId, _examSlug, ...row }) => ({ ...row, exam_id: examIdBySlug.get(_examSlug) }));
  const skipped = paperRows.length - paperInsert.length;
  if (skipped) console.log(`Exam slug na milne par skipped papers: ${skipped}`);
  const savedPapers = await supabaseUpsert('papers', paperInsert, 'slug');
  const slugToFirestore = new Map(paperRows.map((p) => [p.slug, p._firestoreId]));
  for (const sp of savedPapers) {
    const fid = slugToFirestore.get(sp.slug);
    if (fid) paperIdByFirestore.set(fid, sp.id);
  }

  const questionRows = questions
    .filter((q) => paperIdByFirestore.has(String(q.paperId)))
    .map((q) => ({
      paper_id: paperIdByFirestore.get(String(q.paperId)),
      q_no: Number(q.questionNo ?? q.qNo ?? q.number),
      text_en: q.textEn || q.questionEn || q.text || null,
      text_hi: q.textHi || q.questionHi || null,
      options: (Array.isArray(q.options) ? q.options : []).map((o: any, i: number) => ({
        key: String(o?.label || o?.key || 'ABCDEF'[i]),
        en: o?.textEn || o?.en || o?.text || '',
        hi: o?.textHi || o?.hi || '',
      })),
      correct_key: correctKeyOf(q),
      explanation_en: q.explanationEn || null,
      explanation_hi: q.explanationHi || null,
      image_path: q.imagePath || null,
    }))
    .filter((q) => Number.isFinite(q.q_no) && q.q_no > 0);
  const savedQuestions = await supabaseUpsert('questions', questionRows, 'paper_id,q_no');
  console.log(`APPLIED: exams=${savedExams.length} papers=${savedPapers.length} questions=${savedQuestions.length}`);
  console.log('Count Firestore se milao: published papers aur demo count upar wale se match hona chahiye.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
