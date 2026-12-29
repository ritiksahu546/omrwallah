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
 * - Bonus answer hamesha 'ALL' (kabhi 'A|B|C|D' nahi), accepted_keys khaali.
 * - Multi any-of (A|B) accepted_keys text[] me poora jata hai; correct_key
 *   pehla accepted option rehta hai (purane readers ke liye). Iske liye
 *   --apply se pehle supabase/accepted-keys.sql chalana zaroori hai, warna
 *   accepted_keys column na milne par upsert fail karega (loud, silent nahi).
 * - Khaali key wala question (bonus/dropped nahi) chup-chaap 'ALL' nahi
 *   banta: slug+q_no FLAG log hokar row skip hoti hai, Firestore me key
 *   theek karke re-run karo (upsert idempotent hai).
 * - pdf_path payload me jaan-boojh kar nahi hai: re-run par pehle se set
 *   private bucket path null se overwrite nahi hoga.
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
import { TEST_PASS_TEACHING_EXAM_SLUGS } from '../src/utils/testPassAccess';

const APPLY = process.argv.includes('--apply');
const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://meypapzdnrcadkdusimg.supabase.co').replace(/\/+$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

// Authoritative teaching-slug list (api/_lib/testPass.ts TEACHING_EXAM_SLUGS ki
// mirror). Pehle yahan sirf 5 slug the aur asli exam slug 'mp-tet' (Varg 1/2/3)
// + 'bpsc-tre' missing the, isliye wo exam galat 'all-govt' category me gaye.
const TEACHING_SLUGS = TEST_PASS_TEACHING_EXAM_SLUGS;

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

function dedupeRows(table: string, rows: any[], onConflict: string): any[] {
  // Postgres ON CONFLICT ek hi batch me ek row ko do baar update nahi kar
  // sakta (21000). Firestore me duplicate slug / (paper_id,q_no) ho to
  // batch bhejne se pehle dedupe karo — aakhri row jeetegi, baaki log honge.
  const keys = onConflict.split(',').map((k) => k.trim());
  const byKey = new Map<string, any>();
  const dropped: string[] = [];
  for (const row of rows) {
    const key = keys.map((k) => String(row[k] ?? '')).join('|');
    if (byKey.has(key)) dropped.push(key);
    byKey.set(key, row);
  }
  if (dropped.length) {
    console.log(`Duplicate ${table} (${onConflict}) dedupe: ${dropped.length} row chhode, keys: ${[...new Set(dropped)].join(', ')}`);
  }
  return [...byKey.values()];
}

async function supabaseUpsert(table: string, rowsIn: any[], onConflict: string): Promise<any[]> {
  const rows = dedupeRows(table, rowsIn, onConflict);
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

interface AcceptedKeys {
  correctKey: string; // 'A'..'F' ya bonus/dropped par 'ALL'; flagged par ''
  acceptedKeys: string[]; // sorted dedupe A-F; bonus/dropped par []
  isBonus: boolean;
  isMulti: boolean;
  flagged: boolean; // khaali key, bonus/dropped nahi — row skip hogi
}

function optionsCountOf(p: any, q: any, preferQuestionOptions: boolean): number {
  // Paper ka optionsCount (PYQPaperRecord: 4|5) hi sach hai. CBT embedded
  // question ke options poori list hote hain, isliye wahan question pehle;
  // answerKey entry ke options sirf review snapshot ho sakte hain (partial
  // bhi), isliye wahan paper pehle. Kahin na mile to 0 = unknown: tab
  // count==optionsCount wala bonus rule nahi lagega (multi bacha rahega,
  // explicit isBonus/ALL phir bhi bonus hoga) — guess karke 4 maan lene se
  // 5-option paper ka 4-accepted multi galat bonus ban jata.
  const fromQ = Array.isArray(q?.options) ? q.options.length : 0;
  const fromPaper = Number(
    p?.optionsCount ?? p?.options_count ??
    (Array.isArray(p?.optionLabels) ? p.optionLabels.length : 0),
  );
  const order = preferQuestionOptions ? [fromQ, fromPaper] : [fromPaper, fromQ];
  for (const n of order) if (n >= 2 && n <= 6) return n;
  return 0;
}

function acceptedKeysOf(q: any, optionsCount: number, slug: string, qNo: number): AcceptedKeys {
  const rawList = (v: any): string[] =>
    Array.isArray(v)
      ? v.map((x) => String(x ?? '').trim().toUpperCase())
      : typeof v === 'string' && v.trim()
        ? [v.trim().toUpperCase()]
        : [];
  // acceptedAnswers pehle, na ho to correctAnswers (?? wala order). Pehli
  // list se koi A-F key na nikle to doosri bhi dekho — data chup-chaap
  // khoye nahi. ALL token sirf primary list / correctKey me bonus maana
  // jayega, stale secondary list se nahi.
  const primary = rawList(q?.acceptedAnswers ?? q?.correctAnswers);
  const secondary = rawList(q?.acceptedAnswers != null ? q?.correctAnswers : q?.acceptedAnswers);
  const keysOf = (list: string[]) => [...new Set(list.filter((t) => /^[A-F]$/.test(t)))].sort();
  let accepted = keysOf(primary);
  if (!accepted.length) accepted = keysOf(secondary);

  const fallbackKey = String(q?.correctKey || q?.correctAnswer || '').trim().toUpperCase();
  const explicitBonus =
    Boolean(q?.isBonus) || q?.answerType === 'bonus' ||
    primary.includes('ALL') || fallbackKey === 'ALL';
  // Bonus tabhi: explicit flag/token, ya accepted count == paper ke
  // optionsCount (saare options accepted). 5-option paper me 4 accepted
  // multi hai, bonus nahi — purana >=4 rule wahi galti karta tha.
  const allOptionsAccepted =
    optionsCount > 0 && accepted.length > 1 && accepted.length === optionsCount;
  if (q?.isDropped || explicitBonus || allOptionsAccepted) {
    // Dropped bhi ALL + khaali accepted_keys: score_paper full marks dega,
    // bilkul Firestore wale dropped/bonus behaviour jaisa.
    return { correctKey: 'ALL', acceptedKeys: [], isBonus: true, isMulti: false, flagged: false };
  }
  if (optionsCount > 0 && accepted.length > optionsCount) {
    console.log(`FLAG accepted count optionsCount se zyada: slug=${slug} q_no=${qNo} accepted=[${accepted.join(',')}] optionsCount=${optionsCount} — keys jaisi hain waisi gayi, Firestore me check karo.`);
  }
  if (!accepted.length && /^[A-F]$/.test(fallbackKey)) accepted = [fallbackKey];
  if (!accepted.length) {
    console.log(`FLAG khaali accepted_keys (bonus/dropped nahi): slug=${slug} q_no=${qNo} — chup-chaap 'ALL' NAHI diya, row skip; Firestore me key theek karke re-run karo.`);
    return { correctKey: '', acceptedKeys: [], isBonus: false, isMulti: false, flagged: true };
  }
  return {
    correctKey: accepted[0],
    acceptedKeys: accepted,
    isBonus: false,
    isMulti: accepted.length > 1,
    flagged: false,
  };
}

function mapOptions(options: any): any[] {
  return (Array.isArray(options) ? options : []).map((o: any, i: number) => ({
    key: String(o?.label || o?.key || 'ABCDEF'[i]).toUpperCase(),
    en: o?.textEn || o?.en || o?.text || '',
    hi: o?.textHi || o?.hi || '',
  }));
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

  const [exams, papers] = await Promise.all([
    listCollection('exams', accessToken),
    listCollection('papers', accessToken),
  ]);
  const publishedPapers = papers.filter((p) => p.status === 'published' && !p.organizationId);
  console.log(`Firestore: exams=${exams.length} papers=${papers.length} published=${publishedPapers.length}`);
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
      // pdf_path payload me NAHI hai: merge-duplicates upsert sirf bheje
      // gaye column update karta hai, isliye re-run pehle se set private
      // bucket path ko null se overwrite nahi karega. Naye paper par
      // column default null rahega; PDF path alag step me set hoga,
      // public URL kabhi nahi.
      source_note: p.sourceNote || p.pdfSourceType || null,
    };
  });
  if (garbled.length) console.log(`Hindi garble flag (fake nahi hoga): ${garbled.join(', ')}`);
  // Duplicate slug report — apply se pehle dikhe ki kaun se paper takra rahe hain
  const slugGroups = new Map<string, typeof paperRows>();
  for (const p of paperRows) slugGroups.set(p.slug, [...(slugGroups.get(p.slug) || []), p]);
  for (const [slug, group] of slugGroups) {
    if (group.length > 1) {
      // Ye asli alag paper hain (ek OMR, ek CBT — same slug). Dedupe se ek
      // kho jayega, isliye slug me mode jodkar dono bachao.
      console.log(`Duplicate paper slug "${slug}" x${group.length}: ` +
        group.map((p) => `[id=${p._firestoreId} exam=${p._examSlug} mode=${p.mode} demo=${p.is_demo} q=${p.question_count}]`).join(' '));
      const seen = new Map<string, number>();
      for (const p of group) {
        const base = `${slug}-${p.mode}`;
        const n = (seen.get(base) || 0) + 1;
        seen.set(base, n);
        p.slug = n > 1 ? `${base}-${n}` : base;
      }
      console.log(`  -> slug badle: ${group.map((p) => p.slug).join(', ')}`);
    }
  }
  const examSlugCounts = new Map<string, number>();
  for (const e of examRows) examSlugCounts.set(e.slug, (examSlugCounts.get(e.slug) || 0) + 1);
  for (const [slug, n] of examSlugCounts) if (n > 1) console.log(`Duplicate exam slug "${slug}" x${n}`);
  // Exam slug na milne wale paper apply me skip honge — dry-run me hi slug
  // ke saath dikhao taaki pehle Firestore me examSlug theek ho jaye.
  const examSlugs = new Set(examRows.map((e) => e.slug));
  const orphanPapers = paperRows.filter((p) => !examSlugs.has(p._examSlug));
  if (orphanPapers.length) {
    console.log(`FLAG exam slug na milne wale papers (apply me skip honge): ${orphanPapers.length} — ` +
      orphanPapers.map((p) => `${p.slug} (examSlug=${p._examSlug || 'khaali'})`).join(', '));
  }


  // Questions kahan hain (29 Dec verify): Firestore 'questions' collection
  // question-BANK hai (paperId nahi, zyada draft) — paper se link nahi, isliye
  // purana filter questions=0 deta tha. Asli data paper doc ke andar hai:
  //  - CBT paper: embedded questions[] (text+options+correctAnswers)
  //  - OMR paper: sirf answerKey {qNo: {acceptedAnswers,isBonus}} — text PDF
  //    me hai, isliye text null / options [] ke saath key-only row (server
  //    scoring ke liye correct_key chahiye). Fake text kabhi nahi.
  const rawQuestionRows: any[] = [];
  let cbtQ = 0, omrKeyQ = 0, multiAccepted = 0, bonusQ = 0, flaggedQ = 0, answerKeyTextQ = 0;
  for (const p of publishedPapers) {
    const fid = String(p.id);
    const slug = String(p.slug || p.id);
    if (Array.isArray(p.questions) && p.questions.length) {
      for (const q of p.questions) {
        const qNo = Number(q.questionNo ?? q.qNo ?? q.number);
        const ak = acceptedKeysOf(q, optionsCountOf(p, q, true), slug, qNo);
        if (ak.flagged) { flaggedQ++; continue; }
        if (ak.isMulti) multiAccepted++;
        if (ak.isBonus) bonusQ++;
        rawQuestionRows.push({
          _firestorePaperId: fid,
          q_no: qNo,
          text_en: q.questionEn || q.questionText || q.textEn || q.text || null,
          text_hi: q.questionHi || q.questionTextHi || q.textHi || null,
          options: mapOptions(q.options),
          correct_key: ak.correctKey,
          accepted_keys: ak.acceptedKeys,
          explanation_en: q.explanationEn || q.explanation || null,
          explanation_hi: q.explanationHi || null,
          image_path: q.imagePath || null,
        });
        cbtQ++;
      }
    } else if (p.answerKey && typeof p.answerKey === 'object' && Object.keys(p.answerKey).length) {
      for (const [k, e] of Object.entries<any>(p.answerKey)) {
        const qNo = Number(e?.questionNo ?? k);
        const ak = acceptedKeysOf(e, optionsCountOf(p, e, false), slug, qNo);
        if (ak.flagged) { flaggedQ++; continue; }
        if (ak.isMulti) multiAccepted++;
        if (ak.isBonus) bonusQ++;
        // answerKey entry me jahan questionText/options/explanation snapshot
        // hai wahan bachao — pehle ye sab null/[] ja raha tha. Jahan nahi
        // hai wahan key-only row (text PDF me hai), fake text kabhi nahi.
        const textEn = e?.questionText || e?.questionEn || e?.textEn || e?.text || null;
        const textHi = e?.questionTextHi || e?.questionHi || e?.textHi || null;
        const opts = mapOptions(e?.options);
        if (textEn || textHi || opts.length) answerKeyTextQ++;
        rawQuestionRows.push({
          _firestorePaperId: fid,
          q_no: qNo,
          text_en: textEn,
          text_hi: textHi,
          options: opts,
          correct_key: ak.correctKey,
          accepted_keys: ak.acceptedKeys,
          explanation_en: e?.explanation || e?.explanationEn || null,
          explanation_hi: e?.explanationHi || null,
          image_path: e?.imagePath || null,
        });
        omrKeyQ++;
      }
    } else {
      console.log(`Paper bina questions/answerKey (skip): ${slug}`);
    }
  }
  const validQuestionRows = rawQuestionRows.filter((q) => Number.isFinite(q.q_no) && q.q_no > 0);
  const invalidQ = rawQuestionRows.length - validQuestionRows.length;
  console.log(`Questions: CBT embedded=${cbtQ} OMR answerKey=${omrKeyQ} total=${validQuestionRows.length} bonus(ALL)=${bonusQ} multi preserved=${multiAccepted} flagged khaali-key skipped=${flaggedQ}`);
  if (multiAccepted) console.log(`multi preserved: ${multiAccepted} question accepted_keys me saare accepted options ke saath gaye (score_paper any-of marks dega) — pehle sirf pehla option jata tha.`);
  if (answerKeyTextQ) console.log(`answerKey branch me text/options snapshot bacha: ${answerKeyTextQ} question`);
  if (invalidQ) console.log(`FLAG invalid q_no wale rows chhode: ${invalidQ}`);

  const paperIdByFirestore = new Map<string, string>();
  if (!APPLY) {
    console.log(`DRY-RUN: exams upsert hote=${examRows.length}, papers=${paperRows.length}, questions=${validQuestionRows.length}`);
    console.log('Asli import ke liye --apply chalao (pehle supabase/hardening.sql, phir supabase/accepted-keys.sql testing project me).');
    return;
  }

  const savedExams = await supabaseUpsert('exams', examRows, 'slug');
  const examIdBySlug = new Map(savedExams.map((e: any) => [e.slug, e.id]));
  const paperInsert = paperRows
    .filter((p) => examIdBySlug.has(p._examSlug))
    .map(({ _firestoreId, _examSlug, ...row }) => ({ ...row, exam_id: examIdBySlug.get(_examSlug) }));
  const skippedPapers = paperRows.filter((p) => !examIdBySlug.has(p._examSlug));
  if (skippedPapers.length) {
    console.log(`Exam slug na milne par skipped papers: ${skippedPapers.length} — slugs: ` +
      skippedPapers.map((p) => `${p.slug} (examSlug=${p._examSlug || 'khaali'})`).join(', '));
  }
  const savedPapers = await supabaseUpsert('papers', paperInsert, 'slug');
  const slugToFirestore = new Map(paperRows.map((p) => [p.slug, p._firestoreId]));
  for (const sp of savedPapers) {
    const fid = slugToFirestore.get(sp.slug);
    if (fid) paperIdByFirestore.set(fid, sp.id);
  }

  const questionRows = validQuestionRows
    .filter((q) => paperIdByFirestore.has(q._firestorePaperId))
    .map(({ _firestorePaperId, ...row }) => ({ ...row, paper_id: paperIdByFirestore.get(_firestorePaperId) }));
  const skippedQuestionRows = validQuestionRows.filter((q) => !paperIdByFirestore.has(q._firestorePaperId));
  if (skippedQuestionRows.length) {
    const slugByFid = new Map(paperRows.map((p) => [p._firestoreId, p.slug]));
    const bySlug = new Map<string, number>();
    for (const q of skippedQuestionRows) {
      const slug = slugByFid.get(q._firestorePaperId) || q._firestorePaperId;
      bySlug.set(slug, (bySlug.get(slug) || 0) + 1);
    }
    console.log(`Paper id na milne par skipped questions: ${skippedQuestionRows.length} — ` +
      [...bySlug.entries()].map(([slug, n]) => `${slug} x${n}`).join(', '));
  }
  const savedQuestions = await supabaseUpsert('questions', questionRows, 'paper_id,q_no');
  console.log(`APPLIED: exams=${savedExams.length} papers=${savedPapers.length} questions=${savedQuestions.length}`);
  console.log('Count Firestore se milao: published papers aur demo count upar wale se match hona chahiye.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

