/**
 * Direct JSON -> Supabase paper import (OMRWallah, Supabase backend live).
 *
 * Firestore/Admin import ke bina naye PYQ/CBT paper seedha Supabase me dalne
 * ke liye. Default DRY-RUN hai: sirf validation + counts + category report,
 * kuch write nahi hota.
 *
 *   npx tsx scripts/importPapersToSupabase.ts <input.json>
 *   npx tsx scripts/importPapersToSupabase.ts <input.json> --apply
 *
 * Env (kabhi code/chat me nahi, sirf shell/Vercel me; value kabhi print
 * nahi hoti, sirf hai/nahi boolean log hota hai):
 *   SUPABASE_URL                 (default: testing project, migration jaisa)
 *   SUPABASE_SERVICE_ROLE_KEY    sirf --apply par chahiye
 * PowerShell me ek session ke liye:
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<dashboard se khud paste karo>"
 *
 * Input JSON shapes (teeno chalte hain):
 *   { "exams": [...], "papers": [...] }
 *   { "papers": [...] }            // exam paper ke examSlug se ban jayega
 *   [ paper, paper ]  ya  ek akela paper object
 *   { "exams": [...] }             // sirf exam/category fix ke liye bhi chalega
 *
 * Paper fields: Firestore PYQPaperRecord wale naam (examSlug, englishTitle,
 * hindiTitle, examMode, totalQuestions, durationMinutes, marksPerCorrect,
 * negativeMarks, optionsCount, isFreeDemo, status, sourceNote, answerKey,
 * questions) aur Supabase wale naam (exam_slug, title_en, title_hi, mode,
 * question_count, duration_minutes, marking, is_demo, is_published,
 * source_note) dono accepted hain.
 *   - OMR key-only: "answerKey": { "1": { "acceptedAnswers": ["A"] }, ... }
 *     (text PDF me hai; text_en/text_hi null, options [] jayega, fake text
 *     kabhi nahi banega)
 *   - CBT full text: "questions": [{ "questionNo": 1, "questionEn": "...",
 *     "questionHi": "...", "options": [{ "label": "A", "textEn": "...",
 *     "textHi": "..." }], "acceptedAnswers": ["A"] }]
 *   - Dono diye hon to q_no par merge hota hai: text/options questions[]
 *     se, key wahan na ho to answerKey se.
 *
 * Answer rules (migration/score_paper jaisi hi):
 *   - Bonus/dropped = correct_key 'ALL', accepted_keys [] (poore marks,
 *     attempted ho ya na ho). 'A|B|C|D' kabhi nahi.
 *   - Multi any-of = accepted_keys me saare accepted options (sorted),
 *     correct_key pehla accepted option.
 *   - Saare options accepted (count == optionsCount) bhi bonus hai;
 *     5-option paper me 4 accepted multi hai, bonus nahi.
 *   - Khaali key wala question chup-chaap 'ALL' nahi banta: FLAG log hokar
 *     row skip hoti hai, JSON theek karke re-run karo (upsert idempotent).
 *
 * Upsert conflict: exams.slug, papers.slug, questions(paper_id, q_no).
 * Re-run se duplicate nahi banta. papers.pdf_path payload me jaan-boojh kar
 * nahi hai, taaki re-run pehle se set private bucket path null na kar de.
 *
 * Category: teaching slugs ki authoritative list src/utils/testPassAccess.ts
 * se aati hai (api/_lib/testPass.ts ki mirror, parity verifyTestPass se
 * enforced) — 'mp-tet' (Varg 1/2/3 ka asli exam slug), 'mptet-varg-2/3',
 * 'bpsc-tre' sab teaching. Teaching slug par category hamesha 'teaching'
 * force hoti hai, taaki purani galat 'all-govt' row --apply par theek ho
 * jaye. Baaki exam: input category/categoryId, warna existing row ki
 * category, warna 'all-govt'. Existing exam ke name/sort_order tabhi
 * badalte hain jab input me diye hon (apply se pehle existing rows padh
 * kar merge hota hai).
 *
 * Schema columns (supabase/hardening.sql + accepted-keys.sql se confirm):
 *   exams(slug,name_en,name_hi,category,is_active,sort_order)
 *   papers(exam_id,slug,title_en,title_hi,year,mode,is_demo,is_published,
 *          question_count,duration_minutes,marking,source_note)  // pdf_path nahi
 *   questions(paper_id,q_no,text_en,text_hi,options,correct_key,
 *             accepted_keys,explanation_en,explanation_hi,image_path)
 * --apply se pehle dono SQL file project me chali honi chahiye, warna
 * accepted_keys column na milne par upsert loud fail karega.
 */
import { readFileSync } from 'node:fs';
import { TEST_PASS_TEACHING_EXAM_SLUGS } from '../src/utils/testPassAccess';

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const ALLOW_EMPTY_PAPERS = args.includes('--allow-empty-papers');
const inputArg =
  args.find((a) => a.startsWith('--input='))?.slice('--input='.length) ||
  args.find((a) => !a.startsWith('--'));

const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://meypapzdnrcadkdusimg.supabase.co'
).replace(/\/+$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

type Row = Record<string, any>;

const flags: string[] = [];
function flag(msg: string) {
  flags.push(msg);
  console.log(`FLAG ${msg}`);
}

function str(v: any): string {
  return typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim();
}
function slugOf(v: any): string {
  return str(v).toLowerCase();
}
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function num(v: any): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function boolOr(v: any, fallback: boolean): boolean {
  if (typeof v === 'boolean') return v;
  if (v === 'true' || v === 1) return true;
  if (v === 'false' || v === 0) return false;
  return fallback;
}

// ---------------------------------------------------------------------------
// Answer-key parsing (migrateFirestoreToSupabase.ts jaisa hi behaviour)
// ---------------------------------------------------------------------------
interface AcceptedKeys {
  correctKey: string; // 'A'..'F' ya bonus/dropped par 'ALL'; flagged par ''
  acceptedKeys: string[]; // sorted dedupe A-F; bonus/dropped par []
  isBonus: boolean;
  isMulti: boolean;
  flagged: boolean;
}

function keyTokens(v: any): string[] {
  if (Array.isArray(v)) return v.flatMap((x) => keyTokens(x));
  if (typeof v === 'string') {
    return v
      .split(/[|,\s]+/)
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean);
  }
  return [];
}

function optionsCountOf(paper: Row, q: Row, preferQuestionOptions: boolean): number {
  const fromQ = Array.isArray(q?.options) ? q.options.length : 0;
  const fromPaper = Number(
    paper?.optionsCount ?? paper?.options_count ??
      (Array.isArray(paper?.optionLabels) ? paper.optionLabels.length : 0),
  );
  const order = preferQuestionOptions ? [fromQ, fromPaper] : [fromPaper, fromQ];
  for (const n of order) if (n >= 2 && n <= 6) return n;
  return 0;
}

function acceptedKeysOf(q: Row, optionsCount: number, slug: string, qNo: number): AcceptedKeys {
  const primary = keyTokens(q?.acceptedAnswers ?? q?.accepted_keys ?? q?.acceptedKeys ?? q?.correctAnswers);
  const secondary = keyTokens(q?.acceptedAnswers != null ? q?.correctAnswers : q?.acceptedAnswers);
  const keysOf = (list: string[]) => [...new Set(list.filter((t) => /^[A-F]$/.test(t)))].sort();
  let accepted = keysOf(primary);
  if (!accepted.length) accepted = keysOf(secondary);

  const fallbackTokens = keyTokens(q?.correctKey ?? q?.correctAnswer ?? q?.correct_key);
  const fallbackKey = fallbackTokens.length === 1 ? fallbackTokens[0] : '';
  if (!accepted.length && fallbackTokens.length > 1) accepted = keysOf(fallbackTokens);

  const explicitBonus =
    Boolean(q?.isBonus) || q?.answerType === 'bonus' ||
    primary.includes('ALL') || fallbackTokens.includes('ALL');
  const allOptionsAccepted =
    optionsCount > 0 && accepted.length > 1 && accepted.length === optionsCount;
  if (q?.isDropped || explicitBonus || allOptionsAccepted) {
    return { correctKey: 'ALL', acceptedKeys: [], isBonus: true, isMulti: false, flagged: false };
  }
  if (optionsCount > 0 && accepted.length > optionsCount) {
    flag(`accepted count optionsCount se zyada: slug=${slug} q_no=${qNo} accepted=[${accepted.join(',')}] optionsCount=${optionsCount} — keys jaisi hain waisi gayi, JSON check karo.`);
  }
  if (!accepted.length && /^[A-F]$/.test(fallbackKey)) accepted = [fallbackKey];
  if (!accepted.length) {
    flag(`khaali accepted_keys (bonus/dropped nahi): slug=${slug} q_no=${qNo} — chup-chaap 'ALL' NAHI diya, row skip; JSON me key theek karke re-run karo.`);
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

function mapOptions(options: any): Row[] {
  return (Array.isArray(options) ? options : []).map((o: any, i: number) => {
    if (typeof o === 'string') return { key: 'ABCDEF'[i], en: o, hi: '' };
    return {
      key: str(o?.label || o?.key || 'ABCDEF'[i]).toUpperCase(),
      en: o?.textEn || o?.en || o?.text || '',
      hi: o?.textHi || o?.hi || '',
    };
  });
}

function looksGarbledHindi(text: string): boolean {
  if (!text) return false;
  const devanagari = (text.match(/[\u0900-\u097F]/g) || []).length;
  return text.length > 20 && devanagari === 0 && /[^\x00-\x7F]/.test(text);
}

// ---------------------------------------------------------------------------
// Input normalisation
// ---------------------------------------------------------------------------
interface ExamInput {
  slug: string;
  nameEn?: string;
  nameHi?: string | null;
  category?: string;
  isActive?: boolean;
  sortOrder?: number;
  explicit: boolean; // exams[] me diya tha (paper se synthesized nahi)
  hasPublishedPaper: boolean;
}

function categoryFromInput(raw: Row): string | undefined {
  const cat = slugOf(raw?.category ?? raw?.categoryId ?? raw?.category_id);
  if (!cat) return undefined;
  if (cat === 'teaching' || cat === 'cat-teaching') return 'teaching';
  return 'all-govt';
}

function resolveCategory(exam: ExamInput, existing?: Row): string {
  // Teaching slug hamesha teaching — purani galat row isi se theek hogi.
  if (TEST_PASS_TEACHING_EXAM_SLUGS.has(exam.slug)) return 'teaching';
  if (exam.category) return exam.category;
  const existingCat = slugOf(existing?.category);
  if (existingCat === 'teaching' || existingCat === 'all-govt') return existingCat;
  return 'all-govt';
}

function markingOf(paper: Row): Row {
  const m = paper?.marking && typeof paper.marking === 'object' ? paper.marking : {};
  const marks = num(m.marks_per_question ?? m.correct_marks ?? m.correct ?? m.per_question ?? paper?.marksPerCorrect) ?? 1;
  const negative = num(m.negative_marks ?? m.negative ?? m.wrong_marks ?? m.wrong ?? paper?.negativeMarks) ?? 0;
  return { marks_per_question: marks, negative_marks: negative };
}

interface PaperBuild {
  examSlug: string;
  row: Row; // exam_id apply par judta hai
  questions: Row[]; // paper_id apply par judta hai
}

function buildQuestions(paper: Row, paperSlug: string): { rows: Row[]; stats: Row } {
  const byQNo = new Map<number, { q: Row; preferQOptions: boolean }>();
  const stats = { cbtText: 0, omrKeyOnly: 0, bonus: 0, multi: 0, flagged: 0 };

  const answerKey = paper?.answerKey ?? paper?.answer_key;
  if (answerKey && typeof answerKey === 'object' && !Array.isArray(answerKey)) {
    for (const [k, entry] of Object.entries<any>(answerKey)) {
      const qNo = Number(entry?.questionNo ?? entry?.q_no ?? k);
      if (Number.isFinite(qNo) && qNo > 0) byQNo.set(qNo, { q: entry ?? {}, preferQOptions: false });
    }
  }
  const embedded = Array.isArray(paper?.questions) ? paper.questions : [];
  for (const q of embedded) {
    const qNo = Number(q?.questionNo ?? q?.q_no ?? q?.qNo ?? q?.number);
    if (!Number.isFinite(qNo) || qNo <= 0) {
      flag(`invalid q_no wala question chhoda: slug=${paperSlug} q_no=${String(q?.questionNo ?? q?.q_no ?? q?.qNo ?? q?.number)}`);
      stats.flagged++;
      continue;
    }
    const prev = byQNo.get(qNo);
    // questions[] ka text/options jeetega; key wahan na ho to answerKey wali.
    const merged: Row = prev ? { ...prev.q, ...q } : { ...q };
    if (prev) {
      for (const keyField of ['acceptedAnswers', 'accepted_keys', 'acceptedKeys', 'correctAnswers', 'correctKey', 'correctAnswer', 'correct_key', 'isBonus', 'isDropped', 'answerType']) {
        if (merged[keyField] == null && prev.q[keyField] != null) merged[keyField] = prev.q[keyField];
      }
    }
    if (byQNo.has(qNo) && embedded.length && prev && prev.preferQOptions) {
      flag(`duplicate q_no (aakhri jeeta): slug=${paperSlug} q_no=${qNo}`);
    }
    byQNo.set(qNo, { q: merged, preferQOptions: true });
  }

  const rows: Row[] = [];
  for (const qNo of [...byQNo.keys()].sort((a, b) => a - b)) {
    const { q, preferQOptions } = byQNo.get(qNo)!;
    const ak = acceptedKeysOf(q, optionsCountOf(paper, q, preferQOptions), paperSlug, qNo);
    if (ak.flagged) {
      stats.flagged++;
      continue;
    }
    if (ak.isBonus) stats.bonus++;
    if (ak.isMulti) stats.multi++;
    const textEn = q?.questionEn || q?.questionText || q?.textEn || q?.text_en || q?.text || null;
    const textHi = q?.questionHi || q?.questionTextHi || q?.textHi || q?.text_hi || null;
    const options = mapOptions(q?.options);
    if (textEn || textHi || options.length) stats.cbtText++;
    else stats.omrKeyOnly++;
    if ((textEn || textHi) && options.length < 2) {
      flag(`CBT text hai par options ${options.length} hi hain: slug=${paperSlug} q_no=${qNo} — row gaya hai, options JSON me check karo.`);
    }
    if (looksGarbledHindi(str(textHi))) {
      flag(`Hindi garble shak (fake nahi hoga): slug=${paperSlug} q_no=${qNo}`);
    }
    rows.push({
      q_no: qNo,
      text_en: textEn,
      text_hi: textHi,
      options,
      correct_key: ak.correctKey,
      accepted_keys: ak.acceptedKeys,
      explanation_en: q?.explanationEn || q?.explanation_en || q?.explanation || null,
      explanation_hi: q?.explanationHi || q?.explanation_hi || null,
      image_path: q?.imagePath || q?.image_path || null,
    });
  }
  return { rows, stats };
}

// ---------------------------------------------------------------------------
// Supabase REST (service key sirf header me, kabhi log nahi)
// ---------------------------------------------------------------------------
async function supabaseRequest(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
}

function dedupeRows(table: string, rows: Row[], onConflict: string): Row[] {
  const keys = onConflict.split(',').map((k) => k.trim());
  const byKey = new Map<string, Row>();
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

async function supabaseUpsert(table: string, rowsIn: Row[], onConflict: string): Promise<Row[]> {
  const rows = dedupeRows(table, rowsIn, onConflict);
  const out: Row[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const res = await supabaseRequest(`${table}?on_conflict=${onConflict}`, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(chunk),
    });
    if (!res.ok) throw new Error(`Supabase upsert ${table} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    out.push(...(await res.json()));
  }
  return out;
}

async function fetchExistingExams(slugs: string[]): Promise<Map<string, Row>> {
  const out = new Map<string, Row>();
  for (let i = 0; i < slugs.length; i += 100) {
    const chunk = slugs.slice(i, i + 100);
    const inList = chunk.map((s) => `"${s}"`).join(',');
    const res = await supabaseRequest(
      `exams?select=id,slug,name_en,name_hi,category,is_active,sort_order&slug=in.(${encodeURIComponent(inList)})`,
      { method: 'GET' },
    );
    if (!res.ok) throw new Error(`Supabase exams read failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    for (const row of await res.json()) out.set(row.slug, row);
  }
  return out;
}

async function countRows(path: string): Promise<number | null> {
  const res = await supabaseRequest(path, {
    method: 'GET',
    headers: { Prefer: 'count=exact', Range: '0-0' },
  });
  if (!res.ok) return null;
  const range = res.headers.get('content-range') || '';
  const total = Number(range.split('/')[1]);
  return Number.isFinite(total) ? total : null;
}

// ---------------------------------------------------------------------------
async function main() {
  if (!inputArg || args.includes('--help') || args.includes('-h')) {
    console.log('Usage: npx tsx scripts/importPapersToSupabase.ts <input.json> [--apply] [--allow-empty-papers]');
    console.log('Default dry-run hai. --apply par SUPABASE_SERVICE_ROLE_KEY env chahiye.');
    process.exit(inputArg ? 0 : 1);
  }

  let parsed: any;
  try {
    parsed = JSON.parse(readFileSync(inputArg, 'utf8'));
  } catch (err) {
    console.error(`Input JSON padh nahi paya (${inputArg}): ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }

  const rawExams: Row[] = Array.isArray(parsed?.exams) ? parsed.exams : [];
  const rawPapers: Row[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.papers)
      ? parsed.papers
      : parsed && typeof parsed === 'object' && (parsed.slug || parsed.examSlug || parsed.exam_slug)
        ? [parsed]
        : [];
  if (!rawExams.length && !rawPapers.length) {
    console.error('Input me exams/papers kuch nahi mila — shape header comment me dekho. Kuch write nahi hua.');
    process.exit(1);
  }

  console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY-RUN (kuch write nahi hoga)'}`);
  console.log(`Supabase URL: ${SUPABASE_URL}`);
  console.log(`SUPABASE_SERVICE_ROLE_KEY present: ${Boolean(SERVICE_KEY)}`);
  if (APPLY && !SERVICE_KEY) {
    console.error('SUPABASE_SERVICE_ROLE_KEY set nahi hai — --apply ruk gaya, kuch write nahi hua.');
    process.exit(1);
  }

  // Exams: explicit + paper se synthesized
  const exams = new Map<string, ExamInput>();
  for (const e of rawExams) {
    const slug = slugOf(e?.slug);
    if (!SLUG_RE.test(slug)) {
      flag(`invalid exam slug chhoda: "${str(e?.slug)}"`);
      continue;
    }
    if (exams.has(slug)) flag(`duplicate exam slug (aakhri jeeta): ${slug}`);
    exams.set(slug, {
      slug,
      nameEn: str(e?.name_en ?? e?.nameEn ?? e?.name ?? e?.title) || undefined,
      nameHi: str(e?.name_hi ?? e?.nameHi ?? e?.hindiName) || undefined,
      category: categoryFromInput(e),
      isActive:
        e?.is_active != null || e?.isActive != null
          ? boolOr(e?.is_active ?? e?.isActive, true)
          : e?.status
            ? e.status === 'published'
            : undefined,
      sortOrder: num(e?.sort_order ?? e?.sortOrder ?? e?.order ?? e?.displayOrder) ?? undefined,
      explicit: true,
      hasPublishedPaper: false,
    });
  }

  // Papers + questions
  const papers: PaperBuild[] = [];
  const totals = { cbtText: 0, omrKeyOnly: 0, bonus: 0, multi: 0, flaggedQuestions: 0, skippedPapers: 0 };
  for (const p of rawPapers) {
    const examSlug = slugOf(p?.examSlug ?? p?.exam_slug ?? p?.exam?.slug);
    const paperSlug = slugOf(p?.slug);
    if (!SLUG_RE.test(examSlug)) {
      flag(`paper chhoda, examSlug invalid/khaali: slug=${paperSlug || '(khaali)'} examSlug="${examSlug}"`);
      totals.skippedPapers++;
      continue;
    }
    if (!SLUG_RE.test(paperSlug)) {
      flag(`paper chhoda, slug invalid/khaali: slug="${str(p?.slug)}" examSlug=${examSlug}`);
      totals.skippedPapers++;
      continue;
    }
    if (p?.organizationId) {
      flag(`paper chhoda, organizationId wala institute paper public import me nahi jayega: slug=${paperSlug}`);
      totals.skippedPapers++;
      continue;
    }
    const modeRaw = slugOf(p?.mode ?? p?.examMode ?? p?.paperType) || 'omr';
    const mode = modeRaw.includes('both') ? 'both' : modeRaw.includes('cbt') ? 'cbt' : 'omr';
    const isPublished =
      p?.is_published != null || p?.isPublished != null
        ? boolOr(p?.is_published ?? p?.isPublished, true)
        : p?.status
          ? p.status === 'published'
          : true;
    const { rows: questionRows, stats } = buildQuestions(p, paperSlug);
    totals.cbtText += stats.cbtText;
    totals.omrKeyOnly += stats.omrKeyOnly;
    totals.bonus += stats.bonus;
    totals.multi += stats.multi;
    totals.flaggedQuestions += stats.flagged;
    if (!questionRows.length && !ALLOW_EMPTY_PAPERS) {
      flag(`paper chhoda, ek bhi valid question nahi (meta-only import chahiye to --allow-empty-papers): slug=${paperSlug}`);
      totals.skippedPapers++;
      continue;
    }
    const declaredCount = num(p?.question_count ?? p?.totalQuestions ?? p?.questionCount);
    if (questionRows.length && declaredCount != null && declaredCount !== questionRows.length) {
      flag(`question_count mismatch: slug=${paperSlug} declared=${declaredCount} valid rows=${questionRows.length} — rows wala count jayega.`);
    }
    if (looksGarbledHindi(str(p?.title_hi ?? p?.hindiTitle))) {
      flag(`Hindi title garble shak (fake nahi hoga): slug=${paperSlug}`);
    }

    if (!exams.has(examSlug)) {
      exams.set(examSlug, {
        slug: examSlug,
        nameEn: str(p?.examName ?? p?.exam?.name) || undefined,
        nameHi: str(p?.examNameHi ?? p?.exam?.name_hi) || undefined,
        category: categoryFromInput(p),
        explicit: false,
        hasPublishedPaper: false,
      });
    }
    const exam = exams.get(examSlug)!;
    if (isPublished) exam.hasPublishedPaper = true;
    if (!exam.category) exam.category = categoryFromInput(p);

    papers.push({
      examSlug,
      row: {
        slug: paperSlug,
        title_en: str(p?.title_en ?? p?.englishTitle ?? p?.title) || paperSlug,
        title_hi: str(p?.title_hi ?? p?.hindiTitle) || null,
        year: num(p?.year),
        mode,
        is_demo: boolOr(p?.is_demo ?? p?.isFreeDemo ?? p?.isDemonstration, false),
        is_published: isPublished,
        question_count: questionRows.length || declaredCount || 0,
        duration_minutes: num(p?.duration_minutes ?? p?.durationMinutes),
        marking: markingOf(p),
        // pdf_path jaan-boojh kar nahi: re-run private bucket path null nahi karega.
        source_note: str(p?.source_note ?? p?.sourceNote ?? p?.pdfSourceType) || null,
      },
      questions: questionRows,
    });
  }

  // Duplicate paper slug: alag mode wale dono bachao (migration jaisa),
  // same slug+mode par aakhri jeeta.
  const slugGroups = new Map<string, PaperBuild[]>();
  for (const p of papers) slugGroups.set(p.row.slug, [...(slugGroups.get(p.row.slug) || []), p]);
  const finalPapers: PaperBuild[] = [];
  for (const [slug, group] of slugGroups) {
    if (group.length === 1) {
      finalPapers.push(group[0]);
      continue;
    }
    const modes = new Set(group.map((g) => g.row.mode));
    if (modes.size === group.length) {
      console.log(`Duplicate paper slug "${slug}" x${group.length} alag mode — slug me mode jodkar dono bachaye.`);
      for (const g of group) {
        g.row.slug = `${slug}-${g.row.mode}`;
        finalPapers.push(g);
      }
    } else {
      flag(`duplicate paper slug+mode (aakhri jeeta): slug=${slug} x${group.length}`);
      finalPapers.push(group[group.length - 1]);
    }
  }

  const totalQuestions = finalPapers.reduce((n, p) => n + p.questions.length, 0);
  console.log(
    `Input: exams=${exams.size} papers=${finalPapers.length} questions=${totalQuestions} ` +
      `(CBT text=${totals.cbtText} OMR key-only=${totals.omrKeyOnly} bonus ALL=${totals.bonus} multi=${totals.multi} ` +
      `flagged questions skipped=${totals.flaggedQuestions} skipped papers=${totals.skippedPapers})`,
  );
  for (const exam of exams.values()) {
    console.log(
      `  exam ${exam.slug} -> category=${resolveCategory(exam)}${exam.explicit ? '' : ' (paper se synthesized)'}` +
        `${TEST_PASS_TEACHING_EXAM_SLUGS.has(exam.slug) ? ' [teaching slug]' : ''}`,
    );
  }
  for (const p of finalPapers) {
    console.log(
      `  paper ${p.row.slug} exam=${p.examSlug} mode=${p.row.mode} q=${p.questions.length} ` +
        `demo=${p.row.is_demo} published=${p.row.is_published} year=${p.row.year ?? '-'}`,
    );
  }

  if (!APPLY) {
    console.log('DRY-RUN khatam: kuch write nahi hua. Asli import ke liye --apply chalao.');
    process.exit(flags.length ? 2 : 0);
  }

  // Existing exams padho taaki name/sort_order/category bina wajah overwrite
  // na hon; teaching category phir bhi force hogi (galat row theek hogi).
  const existingExams = await fetchExistingExams([...exams.keys()]);
  const examRows = [...exams.values()].map((exam, i) => {
    const existing = existingExams.get(exam.slug);
    return {
      slug: exam.slug,
      name_en: exam.nameEn || existing?.name_en || exam.slug,
      name_hi: exam.nameHi ?? existing?.name_hi ?? null,
      category: resolveCategory(exam, existing),
      is_active: exam.isActive ?? (exam.hasPublishedPaper ? true : existing?.is_active ?? true),
      sort_order: exam.sortOrder ?? existing?.sort_order ?? 999 + i,
    };
  });
  for (const row of examRows) {
    const before = existingExams.get(row.slug)?.category;
    if (before && before !== row.category) {
      console.log(`Category fix: exam ${row.slug} ${before} -> ${row.category}`);
    }
  }

  const savedExams = await supabaseUpsert('exams', examRows, 'slug');
  const examIdBySlug = new Map(savedExams.map((e) => [e.slug, e.id]));

  const paperInsert = finalPapers.map((p) => ({ ...p.row, exam_id: examIdBySlug.get(p.examSlug) }));
  const savedPapers = paperInsert.length ? await supabaseUpsert('papers', paperInsert, 'slug') : [];
  const paperIdBySlug = new Map(savedPapers.map((p) => [p.slug, p.id]));

  const questionInsert = finalPapers.flatMap((p) =>
    p.questions.map((q) => ({ ...q, paper_id: paperIdBySlug.get(p.row.slug) })),
  );
  const savedQuestions = questionInsert.length
    ? await supabaseUpsert('questions', questionInsert, 'paper_id,q_no')
    : [];

  console.log(`APPLIED: exams=${savedExams.length} papers=${savedPapers.length} questions=${savedQuestions.length}`);

  // Post-apply verify: DB me asal count milao (sirf upsert response par bharosa nahi).
  if (savedPapers.length) {
    const paperIds = savedPapers.map((p) => p.id);
    const dbQuestions = await countRows(
      `questions?select=id&paper_id=in.(${paperIds.join(',')})`,
    );
    console.log(
      `Verify: in ${savedPapers.length} papers ke questions DB me=${dbQuestions ?? 'count nahi mila'} (import rows=${savedQuestions.length}; purane extra q_no hon to DB count zyada ho sakta hai, delete is script ka kaam nahi)`,
    );
  }
  if (flags.length) {
    console.log(`Dhyaan do: ${flags.length} FLAG upar hain — skipped rows JSON theek karke re-run karo (upsert idempotent hai).`);
  }
  process.exit(flags.length ? 2 : 0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
