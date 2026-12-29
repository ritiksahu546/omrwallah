/**
 * OMRWallah-branded question-paper PDF generator (client-side, jsPDF).
 *
 * Ritik ka order (30 Dec 2026): source/official PDF link nahi — apne data se
 * apni OMRWallah-branded PDF, branding poore paper me notes-style.
 * - Har page: OMRWallah header band, footer (exam/year + page no), diagonal
 *   watermark, notes-style ruled lines + margin line.
 * - Questions jahan text hai wahan Hindi + English text + options.
 * - Key-only paper (question text nahi): OMR bubble sheet + answer-key table.
 * - Answer key last page par, sirf jab data legitimately mila ho (caller
 *   entitlement check karke deta hai — ye file koi access decision nahi leti).
 *
 * Hindi/Devanagari: jsPDF ke core fonts (WinAnsi) Devanagari render nahi
 * karte, isliye jis line me non-WinAnsi text hai wo browser canvas se
 * (system Devanagari font, sahi shaping ke saath) image strip ban kar lagti
 * hai. Latin lines vector text rehti hain (selectable/searchable).
 */

export interface BrandedPdfOption {
  label: string;
  textEn?: string;
  textHi?: string;
}

export interface BrandedPdfQuestion {
  questionNo: number;
  textEn?: string;
  textHi?: string;
  options?: BrandedPdfOption[];
  /** Question image hai par text nahi (Supabase image_path) — PDF me note aayega. */
  hasImage?: boolean;
}

export interface BrandedPdfAnswer {
  questionNo: number;
  /** 'A' | 'A/B' (multi any-of) | 'ALL (Bonus)' */
  answer: string;
}

export interface BrandedPaperPdfInput {
  title: string;
  hindiTitle?: string;
  examName: string;
  year?: number;
  shift?: string;
  paperCode?: string;
  language?: string;
  totalQuestions: number;
  totalMarks?: number;
  durationMinutes?: number;
  marksPerCorrect?: number;
  negativeMarks?: number;
  sections?: Array<{ name: string; startQ: number; endQ: number }>;
  instructions?: string[];
  questions: BrandedPdfQuestion[];
  /** null/empty = answer key PDF me nahi jayegi (note page aayega). */
  answerKey?: BrandedPdfAnswer[] | null;
  optionLabels?: string[];
  fileName?: string;
}

export interface BrandedPdfData {
  questions: BrandedPdfQuestion[];
  answerKey: BrandedPdfAnswer[];
  /** Kitne questions par asal text (En ya Hi) mila. */
  textQuestionCount: number;
  /** Text nahi, sirf key hai — PDF key table + OMR sheet banegi. */
  isKeyOnly: boolean;
}

/**
 * Paper record (Firebase answerKey shape ya Supabase hydrated questions
 * shape) se PDF data nikalo. Pure function — access check caller ka kaam hai.
 */
export function extractBrandedPdfData(paper: Record<string, any> | null | undefined): BrandedPdfData {
  const byNo = new Map<number, BrandedPdfQuestion>();
  const answers = new Map<number, BrandedPdfAnswer>();

  const rawQuestions = Array.isArray(paper?.questions) ? paper.questions : [];
  for (const q of rawQuestions) {
    if (!q || typeof q !== 'object') continue;
    const questionNo = Number(q.questionNo ?? q.q_no);
    if (!Number.isFinite(questionNo) || questionNo <= 0) continue;
    const options = (Array.isArray(q.options) ? q.options : [])
      .filter((opt: any) => opt && String(opt.label ?? opt.key ?? '').trim())
      .map((opt: any) => ({
        label: String(opt.label ?? opt.key).trim().toUpperCase(),
        textEn: typeof (opt.textEn ?? opt.en) === 'string' ? (opt.textEn ?? opt.en) : '',
        textHi: typeof (opt.textHi ?? opt.hi) === 'string' ? (opt.textHi ?? opt.hi) : '',
      }));
    byNo.set(questionNo, {
      questionNo,
      textEn: typeof (q.questionEn ?? q.text_en) === 'string' ? (q.questionEn ?? q.text_en) : '',
      textHi: typeof (q.questionHi ?? q.text_hi) === 'string' ? (q.questionHi ?? q.text_hi) : '',
      options,
      hasImage: Boolean(q.imagePath ?? q.image_path),
    });
  }

  const rawKey = paper?.answerKey && typeof paper.answerKey === 'object' ? paper.answerKey : {};
  for (const [rawNo, entry] of Object.entries(rawKey as Record<string, any>)) {
    if (!entry || typeof entry !== 'object') continue;
    const questionNo = Number(entry.questionNo ?? rawNo);
    if (!Number.isFinite(questionNo) || questionNo <= 0) continue;

    const accepted = (Array.isArray(entry.acceptedAnswers) ? entry.acceptedAnswers : [])
      .map((a: unknown) => String(a || '').trim().toUpperCase())
      .filter(Boolean);
    if (entry.isBonus || entry.isDropped || entry.answerType === 'bonus' || accepted.includes('ALL')) {
      answers.set(questionNo, { questionNo, answer: 'ALL (Bonus)' });
    } else if (accepted.length > 0) {
      answers.set(questionNo, { questionNo, answer: accepted.join('/') });
    }

    // Firebase shape me question text answerKey entry ke andar hota hai.
    const existing = byNo.get(questionNo);
    const textEn = typeof entry.questionText === 'string' ? entry.questionText : '';
    const textHi = typeof entry.questionTextHi === 'string' ? entry.questionTextHi : '';
    const entryOptions = (Array.isArray(entry.options) ? entry.options : [])
      .filter((opt: any) => opt && String(opt.label ?? '').trim())
      .map((opt: any) => ({
        label: String(opt.label).trim().toUpperCase(),
        textEn: typeof opt.textEn === 'string' ? opt.textEn : '',
        textHi: typeof opt.textHi === 'string' ? opt.textHi : '',
      }));
    if (!existing) {
      if (textEn.trim() || textHi.trim() || entryOptions.length > 0) {
        byNo.set(questionNo, { questionNo, textEn, textHi, options: entryOptions });
      }
    } else {
      if (!existing.textEn?.trim() && textEn.trim()) existing.textEn = textEn;
      if (!existing.textHi?.trim() && textHi.trim()) existing.textHi = textHi;
      if ((!existing.options || existing.options.length === 0) && entryOptions.length > 0) {
        existing.options = entryOptions;
      }
    }
  }

  const questions = [...byNo.values()].sort((a, b) => a.questionNo - b.questionNo);
  const answerKey = [...answers.values()].sort((a, b) => a.questionNo - b.questionNo);
  const textQuestionCount = questions.filter(
    (q) => (q.textEn || '').trim() || (q.textHi || '').trim()
  ).length;
  return {
    questions,
    answerKey,
    textQuestionCount,
    isKeyOnly: textQuestionCount === 0 && answerKey.length > 0,
  };
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const CONTENT_TOP = 27;
const CONTENT_BOTTOM = PAGE_H - 16;
const INDIGO: [number, number, number] = [30, 27, 75]; // #1E1B4B
const ORANGE: [number, number, number] = [194, 65, 12]; // #C2410C
const SLATE: [number, number, number] = [51, 65, 85];
const PX_PER_MM = 7; // canvas strip resolution (~178 dpi)

type Weight = 'normal' | 'bold';

function normalizeSymbols(raw: string): string {
  return String(raw || '')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/•/g, '-')
    .replace(/×/g, 'x')
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n?/g, '\n');
}

function needsCanvas(line: string): boolean {
  // WinAnsi ke bahar ka koi bhi character (Devanagari, ₹, math symbols...)
  return /[^\x20-\x7E\xA0-\xFF]/.test(line);
}

function latinSafe(line: string): string {
  return line.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (measureCtx !== undefined) return measureCtx;
  try {
    measureCtx =
      typeof document !== 'undefined'
        ? document.createElement('canvas').getContext('2d')
        : null;
  } catch {
    measureCtx = null;
  }
  return measureCtx;
}

const FONT_STACK = "Arial, 'Noto Sans Devanagari', 'Mangal', 'Plus Jakarta Sans', sans-serif";

function measureMm(text: string, sizePt: number, weight: Weight): number {
  const ctx = getMeasureCtx();
  if (ctx) {
    ctx.font = `${weight === 'bold' ? '700' : '400'} ${(sizePt * 96) / 72}px ${FONT_STACK}`;
    return ctx.measureText(text).width / (96 / 25.4);
  }
  // Canvas na mile (SSR/test): rough estimate, Latin-only fallback.
  return text.length * sizePt * 0.19;
}

function wrapText(text: string, widthMm: number, sizePt: number, weight: Weight): string[] {
  const lines: string[] = [];
  for (const paragraph of normalizeSymbols(text).split('\n')) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && measureMm(candidate, sizePt, weight) > widthMm * 0.98) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function lineHeightMm(sizePt: number): number {
  return sizePt * 0.3528 * 1.45;
}

/** Ek text line ko canvas strip image (data URL) me render karo — Hindi ke liye. */
function renderLineImage(
  line: string,
  sizePt: number,
  weight: Weight,
  color: [number, number, number]
): { dataUrl: string; widthMm: number; heightMm: number } | null {
  if (typeof document === 'undefined') return null;
  try {
    const heightMm = lineHeightMm(sizePt);
    const widthMm = Math.max(2, measureMm(line, sizePt, weight) + 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(widthMm * PX_PER_MM);
    canvas.height = Math.ceil(heightMm * PX_PER_MM);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const fontPx = (sizePt * PX_PER_MM * 25.4) / 72;
    ctx.font = `${weight === 'bold' ? '700' : '400'} ${fontPx}px ${FONT_STACK}`;
    ctx.fillStyle = `rgb(${color[0]},${color[1]},${color[2]})`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(line, 0, fontPx * 1.08);
    return { dataUrl: canvas.toDataURL('image/png'), widthMm, heightMm };
  } catch {
    return null;
  }
}

export function brandedPdfFileName(input: BrandedPaperPdfInput): string {
  if (input.fileName && input.fileName.trim()) {
    const clean = input.fileName.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
    return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
  }
  const slug = `${input.examName}-${input.title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `OMRWallah-${slug || 'question-paper'}.pdf`;
}

export async function generateBrandedPaperPdf(
  input: BrandedPaperPdfInput
): Promise<{ bytes: Uint8Array; fileName: string; pageCount: number }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });

  const totalQuestions = Math.max(
    1,
    input.totalQuestions || input.questions.length || input.answerKey?.length || 1
  );
  const optionLabels =
    input.optionLabels && input.optionLabels.length >= 2
      ? input.optionLabels
      : ['A', 'B', 'C', 'D'];
  const textQuestions = input.questions.filter(
    (q) => (q.textEn || '').trim() || (q.textHi || '').trim() || q.hasImage
  );
  const isKeyOnly = textQuestions.length === 0;
  const answerKey = (input.answerKey || []).filter((a) => a && a.questionNo > 0 && a.answer);

  let y = CONTENT_TOP;

  const drawNotesBackground = () => {
    // Notes-style: halki ruled lines + left margin line, har page par.
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.15);
    for (let ly = CONTENT_TOP + 4; ly < CONTENT_BOTTOM; ly += 7) {
      doc.line(MARGIN_X, ly, PAGE_W - MARGIN_X, ly);
    }
    doc.setDrawColor(252, 165, 165);
    doc.setLineWidth(0.3);
    doc.line(11.5, CONTENT_TOP - 2, 11.5, CONTENT_BOTTOM);
  };

  const newPage = () => {
    doc.addPage();
    drawNotesBackground();
    y = CONTENT_TOP;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > CONTENT_BOTTOM) newPage();
  };

  /** Wrapped text block likho; agli y return hoti hai cursor me. */
  const writeText = (
    text: string,
    opts: {
      x?: number;
      width?: number;
      size?: number;
      weight?: Weight;
      color?: [number, number, number];
      gapAfter?: number;
    } = {}
  ) => {
    const x = opts.x ?? MARGIN_X;
    const width = opts.width ?? CONTENT_W - (x - MARGIN_X);
    const size = opts.size ?? 10.5;
    const weight = opts.weight ?? 'normal';
    const color = opts.color ?? SLATE;
    const lines = wrapText(text, width, size, weight);
    const lh = lineHeightMm(size);
    for (const line of lines) {
      ensureSpace(lh);
      if (needsCanvas(line)) {
        const img = renderLineImage(line, size, weight, color);
        if (img) {
          doc.addImage(img.dataUrl, 'PNG', x, y, Math.min(img.widthMm, width), img.heightMm);
        } else {
          // Canvas unavailable: Hindi chhod kar Latin hissa hi likho (fake text nahi).
          const safe = latinSafe(line);
          if (safe) {
            doc.setFont('helvetica', weight);
            doc.setFontSize(size);
            doc.setTextColor(color[0], color[1], color[2]);
            doc.text(safe, x, y + lh * 0.72);
          }
        }
      } else {
        doc.setFont('helvetica', weight);
        doc.setFontSize(size);
        doc.setTextColor(color[0], color[1], color[2]);
        doc.text(latinSafe(line), x, y + lh * 0.72);
      }
      y += lh;
    }
    if (opts.gapAfter) y += opts.gapAfter;
  };

  /** Bina pagination ke wrapped text ek jagah draw karo; height return. Caller space ensure kare. */
  const drawWrapped = (
    text: string,
    x: number,
    yStart: number,
    width: number,
    size: number,
    weight: Weight,
    color: [number, number, number]
  ): number => {
    const lines = wrapText(text, width, size, weight);
    const lh = lineHeightMm(size);
    lines.forEach((line, i) => {
      const ly = yStart + i * lh;
      if (needsCanvas(line)) {
        const img = renderLineImage(line, size, weight, color);
        if (img) {
          doc.addImage(img.dataUrl, 'PNG', x, ly, Math.min(img.widthMm, width), img.heightMm);
          return;
        }
      }
      const safe = latinSafe(line);
      if (!safe) return;
      doc.setFont('helvetica', weight);
      doc.setFontSize(size);
      doc.setTextColor(color[0], color[1], color[2]);
      doc.text(safe, x, ly + lh * 0.72);
    });
    return lines.length * lh;
  };

  const optionDisplayText = (opt: BrandedPdfOption): string => {
    const en = (opt.textEn || '').trim();
    const hi = (opt.textHi || '').trim();
    if (en && hi && hi !== en) return `${opt.label}.  ${en} / ${hi}`;
    return `${opt.label}.  ${en || hi}`;
  };

  /** Options block ki height + layout (short options 2-column, lambe stacked). */
  const optionsLayout = (q: BrandedPdfQuestion) => {
    const opts = q.options || [];
    const cellW = (CONTENT_W - 10 - 6) / 2;
    const cellLines = opts.map((opt) => wrapText(optionDisplayText(opt), cellW, 10, 'normal').length);
    const twoCol = opts.length >= 2 && cellLines.every((n) => n <= 2);
    if (twoCol) {
      let height = 0;
      for (let i = 0; i < opts.length; i += 2) {
        height += Math.max(cellLines[i], cellLines[i + 1] || 1) * lineHeightMm(10) + 1;
      }
      return { twoCol, cellW, height };
    }
    const height = opts.reduce(
      (sum, opt) =>
        sum + wrapText(optionDisplayText(opt), CONTENT_W - 10, 10, 'normal').length * lineHeightMm(10),
      0
    );
    return { twoCol, cellW, height };
  };

  const sectionBanner = (label: string) => {
    ensureSpace(11);
    doc.setFillColor(INDIGO[0], INDIGO[1], INDIGO[2]);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 8, 1.5, 1.5, 'F');
    doc.setFillColor(ORANGE[0], ORANGE[1], ORANGE[2]);
    doc.rect(MARGIN_X, y + 6.8, CONTENT_W, 1.2, 'F');
    const savedY = y;
    y = savedY + 1.6;
    writeText(label, {
      x: MARGIN_X + 4,
      width: CONTENT_W - 8,
      size: 10.5,
      weight: 'bold',
      color: [255, 255, 255],
    });
    y = savedY + 11;
  };

  // ---- Page 1: cover / title block ---------------------------------------
  drawNotesBackground();

  doc.setFillColor(INDIGO[0], INDIGO[1], INDIGO[2]);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 34, 2.5, 2.5, 'F');
  doc.setFillColor(ORANGE[0], ORANGE[1], ORANGE[2]);
  doc.rect(MARGIN_X, y + 31.5, CONTENT_W, 2.5, 'F');
  const coverTop = y;
  y = coverTop + 3;
  writeText(
    `${input.examName}${input.year ? `  •  ${input.year}` : ''}${input.shift ? `  •  ${input.shift}` : ''}`,
    { x: MARGIN_X + 5, width: CONTENT_W - 10, size: 9, weight: 'bold', color: [251, 191, 36] }
  );
  writeText(input.title, {
    x: MARGIN_X + 5,
    width: CONTENT_W - 10,
    size: 15,
    weight: 'bold',
    color: [255, 255, 255],
  });
  if (input.hindiTitle && input.hindiTitle.trim() && input.hindiTitle.trim() !== input.title.trim()) {
    writeText(input.hindiTitle, {
      x: MARGIN_X + 5,
      width: CONTENT_W - 10,
      size: 11,
      color: [224, 231, 255],
    });
  }
  y = Math.max(y, coverTop + 37);

  // Meta grid
  const meta: Array<[string, string]> = [
    ['Questions', String(totalQuestions)],
    ['Max Marks', input.totalMarks ? String(input.totalMarks) : '-'],
    ['Duration', input.durationMinutes ? `${input.durationMinutes} min` : '-'],
    [
      'Marking',
      input.marksPerCorrect
        ? `+${input.marksPerCorrect} / -${Math.abs(input.negativeMarks || 0)}`
        : '-',
    ],
    ['Language', input.language || 'Bilingual'],
    ['Paper Code', input.paperCode || '-'],
    ['Year', input.year ? String(input.year) : '-'],
    ['Shift', input.shift || '-'],
  ];
  const metaColW = CONTENT_W / 4;
  for (let row = 0; row < 2; row += 1) {
    ensureSpace(14);
    for (let col = 0; col < 4; col += 1) {
      const [label, value] = meta[row * 4 + col];
      const x = MARGIN_X + col * metaColW;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x + 1, y, metaColW - 2, 12.5, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(label.toUpperCase(), x + 4, y + 4.6);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(latinSafe(value).slice(0, 18), x + 4, y + 10);
    }
    y += 14.5;
  }
  y += 1;

  writeText('Is PDF mein kya hai — OMRWallah Notes Edition', {
    size: 11,
    weight: 'bold',
    color: INDIGO,
    gapAfter: 1,
  });
  const contents = isKeyOnly
    ? [
        'Yeh key-only paper hai: question text uplabdh nahi hai, isliye is PDF mein OMR bubble sheet aur poori answer key di gayi hai.',
        'Pehle OMR sheet par practice karein, fir last page ki answer key se check karein.',
      ]
    : [
        `Poora question paper Hindi + English mein (${textQuestions.length} questions text ke saath).`,
        'Practice ke liye OMR bubble sheet.',
        answerKey.length > 0
          ? 'Last page par answer key — pehle khud solve karein, fir check karein.'
          : 'Answer key is PDF mein nahi hai; OMRWallah par submit karne ke baad result mein milegi.',
      ];
  for (const line of contents) {
    writeText(`•  ${line}`, { x: MARGIN_X + 3, size: 9.5 });
  }
  y += 2;

  if (input.instructions && input.instructions.length > 0) {
    writeText('Instructions', { size: 11, weight: 'bold', color: INDIGO, gapAfter: 1 });
    input.instructions.slice(0, 8).forEach((line, i) => {
      writeText(`${i + 1}.  ${line}`, { x: MARGIN_X + 3, size: 9.5 });
    });
    y += 2;
  }

  // ---- Questions ----------------------------------------------------------
  if (!isKeyOnly) {
    sectionBanner('Question Paper — Hindi + English');
    const sectionByStart = new Map<number, string>();
    for (const sec of input.sections || []) {
      if (sec && sec.startQ > 0 && sec.name) {
        sectionByStart.set(sec.startQ, `${sec.name}  (Q${sec.startQ}-Q${sec.endQ})`);
      }
    }

    for (const q of textQuestions) {
      const sectionLabel = sectionByStart.get(q.questionNo);
      if (sectionLabel) sectionBanner(sectionLabel);

      // Poora question ek page par rahe to behtar; bahut lamba ho to split hoga.
      const enLines = q.textEn?.trim() ? wrapText(`Q${q.questionNo}.  ${q.textEn}`, CONTENT_W, 10.5, 'bold').length : 0;
      const hiLines = q.textHi?.trim() ? wrapText(q.textHi, CONTENT_W - 8, 10.5, 'normal').length : 0;
      const optLayout = optionsLayout(q);
      const estHeight = (enLines + hiLines) * lineHeightMm(10.5) + optLayout.height + 4;
      if (estHeight < CONTENT_BOTTOM - CONTENT_TOP - 10) ensureSpace(estHeight);

      if (q.textEn?.trim()) {
        writeText(`Q${q.questionNo}.  ${q.textEn}`, {
          size: 10.5,
          weight: 'bold',
          color: [15, 23, 42],
        });
      } else {
        writeText(`Q${q.questionNo}.`, { size: 10.5, weight: 'bold', color: [15, 23, 42] });
      }
      if (q.textHi?.trim() && q.textHi.trim() !== (q.textEn || '').trim()) {
        writeText(q.textHi, { x: MARGIN_X + 8, size: 10.5, color: SLATE });
      }
      if (q.hasImage && !q.textEn?.trim() && !q.textHi?.trim()) {
        writeText('[Is question ki image OMRWallah practice screen par dekhein.]', {
          x: MARGIN_X + 8,
          size: 9.5,
          color: [100, 116, 139],
        });
      }
      if ((q.options || []).length > 0) {
        if (optLayout.height < CONTENT_BOTTOM - CONTENT_TOP - 10) ensureSpace(optLayout.height);
        if (optLayout.twoCol) {
          const opts = q.options || [];
          for (let i = 0; i < opts.length; i += 2) {
            const rowY = y;
            const h1 = drawWrapped(
              optionDisplayText(opts[i]),
              MARGIN_X + 10,
              rowY,
              optLayout.cellW,
              10,
              'normal',
              SLATE
            );
            const h2 = opts[i + 1]
              ? drawWrapped(
                  optionDisplayText(opts[i + 1]),
                  MARGIN_X + 10 + optLayout.cellW + 6,
                  rowY,
                  optLayout.cellW,
                  10,
                  'normal',
                  SLATE
                )
              : 0;
            y = rowY + Math.max(h1, h2) + 1;
          }
        } else {
          for (const opt of q.options || []) {
            writeText(optionDisplayText(opt), { x: MARGIN_X + 10, size: 10, color: SLATE });
          }
        }
      }
      y += 2.5;
      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.2);
      doc.line(MARGIN_X, y - 1.2, PAGE_W - MARGIN_X, y - 1.2);
    }
  }

  // ---- OMR bubble sheet ---------------------------------------------------
  newPage();
  sectionBanner('OMR Bubble Sheet — Practice');
  writeText(
    `${input.examName}${input.year ? ` ${input.year}` : ''}  •  ${input.title}`,
    { size: 9.5, weight: 'bold', color: INDIGO, gapAfter: 2 }
  );
  // Name / Roll / Date lines (notes-style)
  const fieldW = (CONTENT_W - 8) / 3;
  ['Name', 'Roll No.', 'Date'].forEach((label, i) => {
    const x = MARGIN_X + i * (fieldW + 4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
    doc.text(`${label}:`, x, y + 3.5);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.line(x + 14, y + 4, x + fieldW, y + 4);
  });
  y += 9;
  writeText('Har question ke liye ek hi bubble poora kaala karein. Galat bubble par marks kat sakte hain.', {
    size: 9,
    color: [100, 116, 139],
    gapAfter: 3,
  });

  const omrCols = 3;
  const omrColW = CONTENT_W / omrCols;
  const omrRowH = 6.4;
  const rowsPerCol = Math.ceil(totalQuestions / omrCols);
  let omrStartQ = 1;
  while (omrStartQ <= totalQuestions) {
    const rowsThisPage = Math.min(
      rowsPerCol,
      Math.floor((CONTENT_BOTTOM - y) / omrRowH)
    );
    if (rowsThisPage < 5) {
      newPage();
      sectionBanner('OMR Bubble Sheet — Practice (continued)');
      continue;
    }
    for (let col = 0; col < omrCols; col += 1) {
      const colX = MARGIN_X + col * omrColW;
      for (let row = 0; row < rowsThisPage; row += 1) {
        const qNo = omrStartQ + col * rowsThisPage + row;
        if (qNo > totalQuestions) break;
        const cy = y + row * omrRowH + omrRowH / 2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(String(qNo), colX + 7, cy + 1.1, { align: 'right' });
        optionLabels.forEach((label, li) => {
          const cx = colX + 12 + li * 9.5;
          doc.setDrawColor(INDIGO[0], INDIGO[1], INDIGO[2]);
          doc.setLineWidth(0.3);
          doc.circle(cx, cy, 2.6, 'S');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(SLATE[0], SLATE[1], SLATE[2]);
          doc.text(label, cx, cy + 0.9, { align: 'center' });
        });
      }
    }
    omrStartQ += rowsThisPage * omrCols;
    y += rowsThisPage * omrRowH + 4;
    if (omrStartQ <= totalQuestions) {
      newPage();
      sectionBanner('OMR Bubble Sheet — Practice (continued)');
    }
  }

  // ---- Answer key (last) --------------------------------------------------
  newPage();
  sectionBanner(isKeyOnly ? 'Answer Key — Key-Only Paper' : 'Answer Key');
  if (answerKey.length > 0) {
    writeText(
      `${input.examName}${input.year ? ` ${input.year}` : ''}  •  ${input.title}  •  Kul ${answerKey.length} answers`,
      { size: 9.5, weight: 'bold', color: INDIGO, gapAfter: 3 }
    );
    const keyCols = 5;
    const keyColW = CONTENT_W / keyCols;
    const keyRowH = 7.5;
    let idx = 0;
    while (idx < answerKey.length) {
      const rowsFit = Math.max(1, Math.floor((CONTENT_BOTTOM - y) / keyRowH));
      const rowsNeeded = Math.ceil((answerKey.length - idx) / keyCols);
      const rows = Math.min(rowsFit, rowsNeeded);
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < keyCols; col += 1) {
          const entry = answerKey[idx + row * keyCols + col];
          if (!entry) break;
          const x = MARGIN_X + col * keyColW;
          const cy = y + row * keyRowH;
          doc.setFillColor(row % 2 === 0 ? 248 : 255, row % 2 === 0 ? 250 : 255, row % 2 === 0 ? 252 : 255);
          doc.setDrawColor(226, 232, 240);
          doc.roundedRect(x + 0.8, cy, keyColW - 1.6, keyRowH - 1.2, 1.2, 1.2, 'FD');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          doc.setTextColor(100, 116, 139);
          doc.text(`Q${entry.questionNo}`, x + 3.5, cy + 4.4);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.5);
          doc.setTextColor(INDIGO[0], INDIGO[1], INDIGO[2]);
          doc.text(latinSafe(entry.answer), x + keyColW - 3.5, cy + 4.4, { align: 'right' });
        }
      }
      idx += rows * keyCols;
      y += rows * keyRowH + 3;
      if (idx < answerKey.length) {
        newPage();
        sectionBanner('Answer Key (continued)');
      }
    }
    writeText('ALL (Bonus) = dropped/bonus question, sabko poore marks. A/B = dono options sahi maane gaye.', {
      size: 8.5,
      color: [100, 116, 139],
    });
  } else {
    writeText(
      'Answer key is PDF mein shamil nahi hai. OMRWallah par paper submit karne ke baad ' +
        'result screen par har question ka sahi jawab aur explanation milega.',
      { size: 10.5, color: SLATE, gapAfter: 2 }
    );
    writeText('Practice karein: omrwallah.in par PYQ Library se yahi paper OMR/CBT mode mein dein.', {
      size: 10,
      weight: 'bold',
      color: INDIGO,
    });
  }

  // ---- Header / footer / watermark har page par ---------------------------
  const pageCount = doc.getNumberOfPages();
  const footerLeft = latinSafe(
    `OMRWallah  •  omrwallah.in  •  ${input.examName}${input.year ? ` ${input.year}` : ''}`
  );
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    // Watermark (halka, diagonal)
    try {
      const gState = new (doc as any).GState({ opacity: 0.055 });
      doc.saveGraphicsState();
      doc.setGState(gState);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(54);
      doc.setTextColor(INDIGO[0], INDIGO[1], INDIGO[2]);
      doc.text('OMRWallah', PAGE_W / 2, PAGE_H / 2, { align: 'center', angle: 32 });
      doc.restoreGraphicsState();
    } catch {
      // GState na mile to watermark skip — baaki branding waise hi rahegi.
    }
    // Header band
    doc.setFillColor(INDIGO[0], INDIGO[1], INDIGO[2]);
    doc.rect(0, 0, PAGE_W, 15, 'F');
    doc.setFillColor(ORANGE[0], ORANGE[1], ORANGE[2]);
    doc.rect(0, 15, PAGE_W, 1.4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(255, 255, 255);
    doc.text('OMRWallah', MARGIN_X, 10.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(199, 210, 254);
    doc.text('omrwallah.in  •  PYQ + OMR + CBT Practice', MARGIN_X + 32, 10.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(251, 191, 36);
    doc.text(
      latinSafe(`${input.examName}${input.year ? ` ${input.year}` : ''}`).slice(0, 42),
      PAGE_W - MARGIN_X,
      10.2,
      { align: 'right' }
    );
    // Footer
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, PAGE_H - 12, PAGE_W - MARGIN_X, PAGE_H - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(footerLeft.slice(0, 95), MARGIN_X, PAGE_H - 7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(INDIGO[0], INDIGO[1], INDIGO[2]);
    doc.text(`Page ${page} / ${pageCount}`, PAGE_W - MARGIN_X, PAGE_H - 7.5, { align: 'right' });
  }

  doc.setProperties({
    title: `OMRWallah — ${input.title}`,
    author: 'OMRWallah (omrwallah.in)',
    subject: `${input.examName}${input.year ? ` ${input.year}` : ''} question paper with OMR sheet`,
    keywords: 'OMRWallah, PYQ, OMR sheet, question paper, answer key',
  });

  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    fileName: brandedPdfFileName(input),
    pageCount,
  };
}
