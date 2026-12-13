import { readXlsxFirstSheetMatrix, writeRowsToXlsxBuffer } from './xlsxCodec';
import { ExamRecord } from '../types/admin';
import {
  BulkImportFormat,
  BulkImportPreviewResult,
  BulkImportPreviewRow,
  BulkImportRowError,
  QuestionBankRecord,
  QuestionDifficulty,
  QuestionOption,
  QuestionType,
} from '../types/cbt';
import { AnswerKeyEntry, AnswerType } from '../types/pyq';
import { normalizeQuestionFingerprint } from '../services/questionBankService';
import { isBonusAnswerToken, resolveAnswerType } from './answerModel';

export type QuestionDraftInput = Omit<
  QuestionBankRecord,
  'id' | 'createdAt' | 'updatedAt' | 'status'
>;

export interface ColumnMapping {
  exam: string;
  subject: string;
  topic: string;
  chapter: string;
  questionEn: string;
  questionHi: string;
  questionType: string;
  optionAEn: string;
  optionAHi: string;
  optionBEn: string;
  optionBHi: string;
  optionCEn: string;
  optionCHi: string;
  optionDEn: string;
  optionDHi: string;
  optionEEn: string;
  optionEHi: string;
  correctAnswers: string;
  explanationEn: string;
  explanationHi: string;
  difficulty: string;
  marks: string;
  negativeMarks: string;
  tags: string;
  sourceReference: string;
}

export const DEFAULT_QUESTION_COLUMN_MAPPING: ColumnMapping = {
  exam: 'exam',
  subject: 'subject',
  topic: 'topic',
  chapter: 'chapter',
  questionEn: 'questionEn',
  questionHi: 'questionHi',
  questionType: 'questionType',
  optionAEn: 'optionAEn',
  optionAHi: 'optionAHi',
  optionBEn: 'optionBEn',
  optionBHi: 'optionBHi',
  optionCEn: 'optionCEn',
  optionCHi: 'optionCHi',
  optionDEn: 'optionDEn',
  optionDHi: 'optionDHi',
  optionEEn: 'optionEEn',
  optionEHi: 'optionEHi',
  correctAnswers: 'correctAnswers',
  explanationEn: 'explanationEn',
  explanationHi: 'explanationHi',
  difficulty: 'difficulty',
  marks: 'marks',
  negativeMarks: 'negativeMarks',
  tags: 'tags',
  sourceReference: 'sourceReference',
};

const COLUMN_ALIASES: Record<keyof ColumnMapping, string[]> = {
  exam: ['exam', 'examname', 'exam_name', 'examid', 'exam_id', 'examslug'],
  subject: ['subject', 'section', 'subject_name'],
  topic: ['topic', 'subtopic'],
  chapter: ['chapter', 'unit'],
  questionEn: ['questionen', 'question_en', 'question', 'stem', 'q_en', 'questiontext'],
  questionHi: ['questionhi', 'question_hi', 'q_hi', 'hindi_question'],
  questionType: ['questiontype', 'question_type', 'type', 'answertype', 'answer_type'],
  optionAEn: ['optionaen', 'option_a_en', 'optiona', 'option_a', 'a', 'opt_a'],
  optionAHi: ['optionahi', 'option_a_hi', 'a_hi'],
  optionBEn: ['optionben', 'option_b_en', 'optionb', 'option_b', 'b', 'opt_b'],
  optionBHi: ['optionbhi', 'option_b_hi', 'b_hi'],
  optionCEn: ['optioncen', 'option_c_en', 'optionc', 'option_c', 'c', 'opt_c'],
  optionCHi: ['optionchi', 'option_c_hi', 'c_hi'],
  optionDEn: ['optionden', 'option_d_en', 'optiond', 'option_d', 'd', 'opt_d'],
  optionDHi: ['optiondhi', 'option_d_hi', 'd_hi'],
  optionEEn: ['optioneen', 'option_e_en', 'optione', 'option_e', 'e', 'opt_e'],
  optionEHi: ['optionehi', 'option_e_hi', 'e_hi'],
  correctAnswers: ['correctanswers', 'correct_answers', 'correctanswer', 'correct_answer', 'correct', 'answer', 'ans', 'key'],
  explanationEn: ['explanationen', 'explanation_en', 'explanation', 'solution', 'exp'],
  explanationHi: ['explanationhi', 'explanation_hi', 'exp_hi', 'solution_hi'],
  difficulty: ['difficulty', 'level'],
  marks: ['marks', 'positive_marks', 'markspercorrect'],
  negativeMarks: ['negativemarks', 'negative_marks', 'neg', 'penalty'],
  tags: ['tags', 'keywords'],
  sourceReference: ['sourcereference', 'source_reference', 'source', 'reference'],
};

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const normalizedMap = new Map<string, string>();
  headers.forEach((h) => {
    normalizedMap.set(h.toLowerCase().replace(/[^a-z0-9_]/g, ''), h);
  });

  const mapping: ColumnMapping = { ...DEFAULT_QUESTION_COLUMN_MAPPING };
  (Object.keys(COLUMN_ALIASES) as Array<keyof ColumnMapping>).forEach((field) => {
    const matched = COLUMN_ALIASES[field].find((alias) => normalizedMap.has(alias));
    if (matched) {
      mapping[field] = normalizedMap.get(matched)!;
    } else {
      mapping[field] = '';
    }
  });
  return mapping;
}

/**
 * RFC-4180 compliant CSV parser handling quoted fields, embedded commas, and escaped double quotes.
 */
export function parseCsvRecords(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const clean = csvText.replace(/^\uFEFF/, '');
  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim());
        if (row.some((c) => c.length > 0)) matrix.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim());
        if (row.some((c) => c.length > 0)) matrix.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) matrix.push(row);
  }

  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (matrix[r][idx] || '').trim();
    });
    rows.push(obj);
  }
  return { headers, rows };
}

export function parseXlsxBuffer(buffer: ArrayBuffer | Uint8Array): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const rawMatrix = readXlsxFirstSheetMatrix(buffer);
  if (!rawMatrix || rawMatrix.length === 0) return { headers: [], rows: [] };

  const headers = (rawMatrix[0] || []).map((h) => String(h ?? '').trim()).filter(Boolean);
  const rows: Record<string, string>[] = [];
  for (let r = 1; r < rawMatrix.length; r++) {
    const rawRow = rawMatrix[r] || [];
    const obj: Record<string, string> = {};
    let hasAny = false;
    headers.forEach((h, idx) => {
      const val = String(rawRow[idx] ?? '').trim();
      if (val) hasAny = true;
      obj[h] = val;
    });
    if (hasAny) rows.push(obj);
  }
  return { headers, rows };
}

function normalizeQuestionType(raw: string): {
  questionType: QuestionType | null;
  hintedAnswerType?: AnswerType;
} {
  const clean = (raw || 'single_correct').trim().toLowerCase().replace(/[\s/-]+/g, '_');
  if (!clean || clean === 'single' || clean === 'single_correct' || clean === 'mcq') {
    return { questionType: 'single_correct' };
  }
  if (clean === 'multi' || clean === 'multi_correct' || clean === 'any_of') {
    return { questionType: 'single_correct', hintedAnswerType: 'multi' };
  }
  if (clean === 'bonus' || clean === 'all' || clean === 'all_correct') {
    return { questionType: 'single_correct', hintedAnswerType: 'bonus' };
  }
  if (clean === 'multiple' || clean === 'multiple_correct' || clean === 'msq') {
    return { questionType: 'multiple_correct' };
  }
  if (clean === 'true_false' || clean === 'tf' || clean === 'boolean') {
    return { questionType: 'true_false' };
  }
  return { questionType: null };
}

function normalizeDifficulty(raw: string): QuestionDifficulty {
  const clean = (raw || 'Medium').trim().toLowerCase();
  if (clean === 'easy') return 'Easy';
  if (clean === 'hard') return 'Hard';
  return 'Medium';
}

function resolveExam(
  rawExam: string,
  exams: ExamRecord[],
  fallbackExam?: ExamRecord
): ExamRecord | null {
  const needle = (rawExam || '').trim().toLowerCase();
  if (needle) {
    const exact = exams.find(
      (e) =>
        e.id.toLowerCase() === needle ||
        e.slug.toLowerCase() === needle ||
        e.name.toLowerCase() === needle ||
        e.shortName.toLowerCase() === needle
    );
    if (exact) return exact;
  }
  return fallbackExam || exams[0] || null;
}

function validateAndBuildQuestionRow(params: {
  rowNumber: number;
  raw: Record<string, any>;
  mapping?: ColumnMapping;
  exams: ExamRecord[];
  defaultExam?: ExamRecord;
  existingFingerprints: Set<string>;
  seenInBatchFingerprints: Set<string>;
}): BulkImportPreviewRow<QuestionDraftInput> {
  const { rowNumber, raw, mapping, exams, defaultExam, existingFingerprints, seenInBatchFingerprints } =
    params;

  const rawKeyLookup = new Map<string, any>();
  if (!mapping && raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) {
      rawKeyLookup.set(k.toLowerCase().replace(/[^a-z0-9_]/g, ''), v);
    }
  }

  const getField = (key: keyof ColumnMapping): string => {
    if (mapping) {
      const col = mapping[key];
      return col ? String(raw[col] ?? '').trim() : '';
    }
    if (raw[key] !== undefined && raw[key] !== null) {
      return String(raw[key]).trim();
    }
    for (const alias of COLUMN_ALIASES[key]) {
      if (rawKeyLookup.has(alias)) {
        const val = rawKeyLookup.get(alias);
        if (val !== undefined && val !== null) return String(val).trim();
      }
    }
    return '';
  };

  const errors: string[] = [];

  const examRaw = getField('exam');
  const resolvedExam = resolveExam(examRaw, exams, defaultExam);
  if (!resolvedExam) {
    errors.push(`Row ${rowNumber}: Exam could not be resolved.`);
  }

  const subject = getField('subject') || 'General';
  const topic = getField('topic') || 'General';
  const chapter = getField('chapter') || '';
  const questionEn = getField('questionEn');
  const questionHi = getField('questionHi');

  if (!questionEn && !questionHi) {
    errors.push(`Row ${rowNumber}: Missing question text (provide English or Hindi question text).`);
  }

  const qTypeRaw = getField('questionType');
  const normalizedType = normalizeQuestionType(qTypeRaw);
  const questionType = normalizedType.questionType;
  if (!questionType) {
    errors.push(
      `Row ${rowNumber}: Invalid questionType "${qTypeRaw}" (allowed: single_correct, multi, bonus, multiple_correct, true_false).`
    );
  }

  // Build options
  let options: QuestionOption[] = [];
  if (Array.isArray(raw.options) && raw.options.length > 0) {
    options = raw.options
      .map((o: any, idx: number) => ({
        label: String(o.label || ['A', 'B', 'C', 'D', 'E'][idx] || 'A').trim().toUpperCase(),
        textEn: String(o.textEn ?? o.text ?? '').trim(),
        textHi: String(o.textHi ?? '').trim(),
      }))
      .filter((o: QuestionOption) => o.textEn || o.textHi);
  } else if (questionType === 'true_false') {
    const aEn = getField('optionAEn') || 'True';
    const bEn = getField('optionBEn') || 'False';
    options = [
      { label: 'A', textEn: aEn, textHi: getField('optionAHi') || 'सत्य' },
      { label: 'B', textEn: bEn, textHi: getField('optionBHi') || 'असत्य' },
    ];
  } else {
    const candidateOpts: QuestionOption[] = [
      { label: 'A', textEn: getField('optionAEn'), textHi: getField('optionAHi') },
      { label: 'B', textEn: getField('optionBEn'), textHi: getField('optionBHi') },
      { label: 'C', textEn: getField('optionCEn'), textHi: getField('optionCHi') },
      { label: 'D', textEn: getField('optionDEn'), textHi: getField('optionDHi') },
      { label: 'E', textEn: getField('optionEEn'), textHi: getField('optionEHi') },
    ];
    options = candidateOpts.filter((o) => o.textEn || o.textHi);
  }

  if (options.length < 2) {
    errors.push(`Row ${rowNumber}: At least 2 non-empty options are required.`);
  }

  // Correct answer(s): supports single (A-E), multi (A|B any-of), and bonus (ALL) — case-insensitive
  const rawAnsField = Array.isArray(raw.correctAnswers)
    ? raw.correctAnswers.map((v: unknown) => String(v ?? '').trim()).filter(Boolean).join('|')
    : Array.isArray(raw.acceptedAnswers)
    ? raw.acceptedAnswers.map((v: unknown) => String(v ?? '').trim()).filter(Boolean).join('|')
    : getField('correctAnswers');

  const validLabels = new Set(options.map((o) => o.label));
  const sortedValidLabels = Array.from(validLabels).sort();

  const rawAnswerTypeProp = String(raw.answerType ?? raw.answer_type ?? '').trim().toLowerCase();
  const explicitBonusFlag =
    raw.isBonus === true ||
    String(raw.isBonus ?? '').trim().toLowerCase() === 'true' ||
    rawAnswerTypeProp === 'bonus' ||
    normalizedType.hintedAnswerType === 'bonus';

  let resolvedAnswerType: AnswerType = 'single';
  let isBonus = false;
  let uniqueCorrect: string[] = [];

  if (
    isBonusAnswerToken(rawAnsField) ||
    (explicitBonusFlag && (!rawAnsField || isBonusAnswerToken(rawAnsField)))
  ) {
    resolvedAnswerType = 'bonus';
    isBonus = true;
    uniqueCorrect = [...sortedValidLabels];
  } else {
    const parsedAns = rawAnsField
      .split(/[,|;\s/]+/)
      .map((a) => a.trim().toUpperCase())
      .map((a) => {
        if (questionType === 'true_false') {
          if (a === 'TRUE' || a === 'T') return 'A';
          if (a === 'FALSE' || a === 'F') return 'B';
        }
        return a;
      })
      .filter(Boolean);
    uniqueCorrect = Array.from(new Set(parsedAns)).sort();

    if (uniqueCorrect.length === 0) {
      errors.push(
        `Row ${rowNumber}: Missing correct answer (expected ${sortedValidLabels.join('/')}, multi like A|B, or ALL).`
      );
    } else if (uniqueCorrect.some((tok) => isBonusAnswerToken(tok))) {
      errors.push(
        `Row ${rowNumber}: Invalid answer token "${rawAnsField}" — "ALL" cannot be combined with individual options.`
      );
    } else {
      const bad = uniqueCorrect.filter((a) => !validLabels.has(a));
      if (bad.length > 0) {
        errors.push(
          `Row ${rowNumber}: Invalid answer token "${bad.join(', ')}" in "${rawAnsField}". Allowed options: ${sortedValidLabels.join(', ')}, multi-correct (e.g. A|B), or ALL (bonus).`
        );
      } else if (uniqueCorrect.length > 1) {
        if (questionType === 'true_false') {
          errors.push(
            `Row ${rowNumber}: True/False question cannot have multiple correct answers (use A, B, or ALL).`
          );
        } else {
          resolvedAnswerType = 'multi';
        }
      } else {
        resolvedAnswerType = 'single';
      }
    }
  }

  // Marks validation
  const marksStr = getField('marks');
  const marksNum = marksStr ? Number(marksStr) : resolvedExam?.defaultMarkingCorrect || 1;
  if (!Number.isFinite(marksNum) || marksNum <= 0) {
    errors.push(`Row ${rowNumber}: Invalid marks "${marksStr}" (must be a number > 0).`);
  }

  const negStr = getField('negativeMarks');
  let negNum = negStr ? Number(negStr) : resolvedExam?.defaultMarkingWrong ?? 0;
  if (!Number.isFinite(negNum)) {
    errors.push(`Row ${rowNumber}: Invalid negativeMarks "${negStr}" (must be a valid number).`);
    negNum = 0;
  } else if (negNum > 0) {
    // Normalize positive deduction magnitude cleanly to <= 0 (e.g. 0.5 -> -0.5)
    negNum = -Math.abs(negNum);
  }

  const rawTags = Array.isArray(raw.tags)
    ? raw.tags.map((t: any) => String(t).trim()).filter(Boolean)
    : getField('tags')
        .split(/[,;|]+/)
        .map((t) => t.trim())
        .filter(Boolean);

  // Duplicate detection (accounts for answerType: single vs multi vs bonus)
  const fp = normalizeQuestionFingerprint(
    questionEn,
    questionHi,
    resolvedExam?.id || '',
    resolvedAnswerType
  );
  let isDuplicate = false;
  let duplicateReason: string | undefined;
  if (questionEn || questionHi) {
    if (existingFingerprints.has(fp)) {
      isDuplicate = true;
      duplicateReason = `Duplicate of an existing ${resolvedAnswerType} question in the Central Question Bank.`;
    } else if (seenInBatchFingerprints.has(fp)) {
      isDuplicate = true;
      duplicateReason = `Duplicate of an earlier ${resolvedAnswerType} row in this import file.`;
    } else if (errors.length === 0) {
      seenInBatchFingerprints.add(fp);
    }
  }

  const ansTag = isBonus
    ? ' [BONUS: ALL]'
    : resolvedAnswerType === 'multi'
    ? ` [MULTI: ${uniqueCorrect.join('|')}]`
    : '';
  const rawPreview = `${(questionEn || questionHi || '(empty question)').slice(0, 75)}${ansTag}`;

  if (errors.length > 0 || !resolvedExam || !questionType) {
    return {
      rowNumber,
      valid: false,
      isDuplicate,
      duplicateReason,
      errors,
      rawPreview,
    };
  }

  const data: QuestionDraftInput = {
    categoryId: resolvedExam.categoryId,
    examId: resolvedExam.id,
    examName: resolvedExam.name,
    subject,
    topic,
    chapter,
    questionEn,
    questionHi,
    questionType,
    answerType: resolvedAnswerType,
    isBonus,
    options,
    correctAnswers: uniqueCorrect,
    explanationEn: getField('explanationEn'),
    explanationHi: getField('explanationHi'),
    difficulty: normalizeDifficulty(getField('difficulty')),
    marks: marksNum,
    negativeMarks: negNum === 0 ? 0 : negNum,
    tags: rawTags,
    sourceReference: getField('sourceReference') || 'Admin Bulk Import (Draft)',
  };

  return {
    rowNumber,
    valid: true,
    isDuplicate,
    duplicateReason,
    errors: [],
    data,
    rawPreview,
  };
}

/**
 * Structured Plain Text parser for Questions:
 * Blocks separated by blank lines or `---`, supporting keys:
 *   Q: / Q_HI: / TYPE: / EXAM: / SUBJECT: / TOPIC: / CHAPTER: / A: / A_HI: / B: / B_HI: / C: / C_HI: / D: / D_HI: / E: / E_HI: / ANS: / EXP: / EXP_HI: / DIFFICULTY: / MARKS: / NEG: / TAGS: / SOURCE:
 */
export function parseStructuredPlainTextQuestions(text: string): Record<string, string>[] {
  const blocks = text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*---+\s*\n|\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const keyMap: Record<string, keyof ColumnMapping> = {
    Q: 'questionEn',
    Q_EN: 'questionEn',
    QUESTION: 'questionEn',
    Q_HI: 'questionHi',
    QUESTION_HI: 'questionHi',
    TYPE: 'questionType',
    ANSWER_TYPE: 'questionType',
    EXAM: 'exam',
    SUBJECT: 'subject',
    TOPIC: 'topic',
    CHAPTER: 'chapter',
    A: 'optionAEn',
    A_EN: 'optionAEn',
    A_HI: 'optionAHi',
    B: 'optionBEn',
    B_EN: 'optionBEn',
    B_HI: 'optionBHi',
    C: 'optionCEn',
    C_EN: 'optionCEn',
    C_HI: 'optionCHi',
    D: 'optionDEn',
    D_EN: 'optionDEn',
    D_HI: 'optionDHi',
    E: 'optionEEn',
    E_EN: 'optionEEn',
    E_HI: 'optionEHi',
    ANS: 'correctAnswers',
    ANSWER: 'correctAnswers',
    CORRECT: 'correctAnswers',
    KEY: 'correctAnswers',
    EXP: 'explanationEn',
    EXP_EN: 'explanationEn',
    EXPLANATION: 'explanationEn',
    EXP_HI: 'explanationHi',
    DIFFICULTY: 'difficulty',
    MARKS: 'marks',
    NEG: 'negativeMarks',
    NEGATIVE: 'negativeMarks',
    TAGS: 'tags',
    SOURCE: 'sourceReference',
  };

  return blocks.map((block) => {
    const obj: Record<string, string> = {};
    const lines = block.split('\n');
    let lastMappedKey: keyof ColumnMapping | null = null;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      const match = line.match(/^([A-Za-z_]+)\s*[:=]\s*(.*)$/);
      if (match) {
        const token = match[1].toUpperCase();
        const mapped = keyMap[token];
        if (mapped) {
          obj[mapped] = match[2].trim();
          lastMappedKey = mapped;
          continue;
        }
      }
      if (lastMappedKey) {
        obj[lastMappedKey] = `${obj[lastMappedKey]} ${line}`.trim();
      }
    }
    return obj;
  });
}

export function previewQuestionsImport(params: {
  format: BulkImportFormat;
  rawText?: string;
  xlsxBuffer?: ArrayBuffer | Uint8Array;
  columnMapping?: ColumnMapping;
  exams: ExamRecord[];
  defaultExam?: ExamRecord;
  existingQuestions: QuestionBankRecord[];
}): BulkImportPreviewResult<QuestionDraftInput> {
  const existingFingerprints = new Set(
    params.existingQuestions.map((q) =>
      normalizeQuestionFingerprint(q.questionEn, q.questionHi, q.examId, resolveAnswerType(q))
    )
  );
  const seenInBatch = new Set<string>();

  let rawRows: Record<string, any>[] = [];
  let detectedColumns: string[] | undefined;
  let effectiveMapping: ColumnMapping | undefined = params.columnMapping;
  const topErrors: BulkImportRowError[] = [];

  if (params.format === 'csv') {
    const parsed = parseCsvRecords(params.rawText || '');
    detectedColumns = parsed.headers;
    effectiveMapping = params.columnMapping || autoDetectColumnMapping(parsed.headers);
    rawRows = parsed.rows;
  } else if (params.format === 'xlsx') {
    if (!params.xlsxBuffer) {
      topErrors.push({ rowNumber: 0, reason: 'No Excel (.xlsx) file buffer provided.' });
    } else {
      try {
        const parsed = parseXlsxBuffer(params.xlsxBuffer);
        detectedColumns = parsed.headers;
        effectiveMapping = params.columnMapping || autoDetectColumnMapping(parsed.headers);
        rawRows = parsed.rows;
      } catch (err: any) {
        topErrors.push({
          rowNumber: 0,
          reason: `Failed to read Excel file: ${err?.message || 'Invalid .xlsx workbook'}`,
        });
      }
    }
  } else if (params.format === 'json') {
    try {
      const parsed = JSON.parse(params.rawText || '');
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.questions)
        ? parsed.questions
        : null;
      if (!list) {
        topErrors.push({
          rowNumber: 0,
          reason: 'JSON must be an array of question objects or an object with a "questions" array.',
        });
      } else {
        rawRows = list;
      }
    } catch (err: any) {
      topErrors.push({
        rowNumber: 0,
        reason: `Invalid JSON syntax: ${err?.message || 'Parse error'}`,
      });
    }
  } else if (params.format === 'txt') {
    rawRows = parseStructuredPlainTextQuestions(params.rawText || '');
  }

  const allRows: BulkImportPreviewRow<QuestionDraftInput>[] = rawRows.map((raw, idx) =>
    validateAndBuildQuestionRow({
      rowNumber: params.format === 'csv' || params.format === 'xlsx' ? idx + 2 : idx + 1,
      raw,
      mapping: params.format === 'csv' || params.format === 'xlsx' ? effectiveMapping : undefined,
      exams: params.exams,
      defaultExam: params.defaultExam,
      existingFingerprints,
      seenInBatchFingerprints: seenInBatch,
    })
  );

  const validRows = allRows.filter((r) => r.valid && !r.isDuplicate);
  const invalidRows = allRows.filter((r) => !r.valid);
  const duplicateRows = allRows.filter((r) => r.isDuplicate);

  const rowErrors: BulkImportRowError[] = [...topErrors];
  for (const r of invalidRows) {
    for (const reason of r.errors) {
      rowErrors.push({ rowNumber: r.rowNumber, reason });
    }
  }

  return {
    format: params.format,
    target: 'questions',
    totalRows: allRows.length,
    validRows,
    invalidRows,
    duplicateRows,
    errors: rowErrors,
    allRows,
    detectedColumns,
  };
}

// ============================================================================
// Answer Key Bulk Import (Excel .xlsx, CSV, JSON, Structured Plain Text)
// ============================================================================

export function previewAnswerKeyImport(params: {
  format: BulkImportFormat;
  rawText?: string;
  xlsxBuffer?: ArrayBuffer | Uint8Array;
  maxQuestions?: number;
  validOptions?: string[];
}): BulkImportPreviewResult<AnswerKeyEntry> {
  const validOpts = new Set((params.validOptions || ['A', 'B', 'C', 'D', 'E']).map((o) => o.toUpperCase()));
  const seenQuestions = new Set<number>();
  const topErrors: BulkImportRowError[] = [];
  let rawRows: Array<{ rowNumber: number; obj: Record<string, any> }> = [];
  let detectedColumns: string[] | undefined;

  if (params.format === 'csv') {
    const parsed = parseCsvRecords(params.rawText || '');
    detectedColumns = parsed.headers;
    rawRows = parsed.rows.map((obj, idx) => ({ rowNumber: idx + 2, obj }));
  } else if (params.format === 'xlsx') {
    if (!params.xlsxBuffer) {
      topErrors.push({ rowNumber: 0, reason: 'No Excel (.xlsx) file buffer provided.' });
    } else {
      try {
        const parsed = parseXlsxBuffer(params.xlsxBuffer);
        detectedColumns = parsed.headers;
        rawRows = parsed.rows.map((obj, idx) => ({ rowNumber: idx + 2, obj }));
      } catch (err: any) {
        topErrors.push({ rowNumber: 0, reason: `Failed to read Excel file: ${err?.message || 'Invalid workbook'}` });
      }
    }
  } else if (params.format === 'json') {
    try {
      const parsed = JSON.parse(params.rawText || '');
      if (Array.isArray(parsed)) {
        rawRows = parsed.map((obj, idx) => ({ rowNumber: idx + 1, obj }));
      } else if (parsed && typeof parsed === 'object') {
        rawRows = Object.entries(parsed).map(([k, v], idx) => ({
          rowNumber: idx + 1,
          obj:
            typeof v === 'object' && v !== null
              ? { questionNo: Number(k), ...(v as any) }
              : { questionNo: Number(k), acceptedAnswers: String(v) },
        }));
      } else {
        topErrors.push({ rowNumber: 0, reason: 'JSON must be an array or map of question numbers.' });
      }
    } catch (err: any) {
      topErrors.push({ rowNumber: 0, reason: `Invalid JSON: ${err?.message || 'Parse error'}` });
    }
  } else if (params.format === 'txt') {
    const tokens = (params.rawText || '')
      .split(/[\n,]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    rawRows = tokens.map((tok, idx) => {
      const m = tok.match(/^Q?(\d+)\s*[:=\-]\s*(.+)$/i);
      if (!m) {
        return { rowNumber: idx + 1, obj: { _rawError: `Could not parse "${tok}" (expected 1:A or 2:B|C or 3:DROPPED)` } };
      }
      const val = m[2].trim();
      const isDrop = /^(DROPPED|DROP|BONUS|CANCELLED|DELETED)$/i.test(val);
      return {
        rowNumber: idx + 1,
        obj: {
          questionNo: m[1],
          acceptedAnswers: isDrop ? '' : val,
          isDropped: isDrop ? 'true' : 'false',
        },
      };
    });
  }

  const allRows: BulkImportPreviewRow<AnswerKeyEntry>[] = rawRows.map(({ rowNumber, obj }) => {
    const errors: string[] = [];
    if (obj._rawError) {
      errors.push(obj._rawError);
    }

    const qNo = Number(obj.questionNo ?? obj.question_no ?? obj.qNo ?? obj.q ?? obj.Q);
    if (!Number.isInteger(qNo) || qNo < 1 || (params.maxQuestions && qNo > params.maxQuestions)) {
      errors.push(
        `Invalid questionNo "${obj.questionNo ?? ''}"${params.maxQuestions ? ` (must be 1..${params.maxQuestions})` : ''}.`
      );
    }

    const ansRaw = Array.isArray(obj.acceptedAnswers)
      ? obj.acceptedAnswers.join('|')
      : String(obj.acceptedAnswers ?? obj.accepted_answers ?? obj.answer ?? obj.ans ?? '').trim();

    const dropRaw = String(obj.isDropped ?? obj.is_dropped ?? obj.dropped ?? obj.deleted ?? 'false')
      .trim()
      .toLowerCase();
    const isDropped =
      dropRaw === 'true' ||
      dropRaw === '1' ||
      dropRaw === 'yes' ||
      dropRaw === 'dropped' ||
      dropRaw === 'deleted' ||
      /^(DROPPED|DROP|BONUS|CANCELLED|DELETED)$/i.test(ansRaw);

    const isAllCorrect =
      !isDropped &&
      (/^(ALL|ALL_CORRECT|\*)$/i.test(ansRaw) ||
        obj.isBonus === true ||
        String(obj.answerType ?? obj.answer_type ?? '').trim().toLowerCase() === 'bonus');

    const acceptedAnswers = isDropped
      ? []
      : isAllCorrect
      ? Array.from(validOpts).sort()
      : Array.from(
          new Set(
            ansRaw
              .split(/[|,;\s/&]+/)
              .map((a) => a.trim().toUpperCase())
              .filter(Boolean)
          )
        ).sort();

    if (!isDropped && !isAllCorrect) {
      if (acceptedAnswers.length === 0) {
        errors.push(
          `Row ${rowNumber}: Missing accepted answer (provide ${Array.from(validOpts).sort().join('/')}, multi like A|B, ALL, or set isDropped=true).`
        );
      } else if (acceptedAnswers.some((a) => isBonusAnswerToken(a))) {
        errors.push(
          `Row ${rowNumber}: Invalid answer token "${ansRaw}" — "ALL" cannot be combined with specific options.`
        );
      } else {
        const bad = acceptedAnswers.filter((a) => !validOpts.has(a));
        if (bad.length > 0) {
          errors.push(
            `Row ${rowNumber}: Invalid option label(s) "${bad.join(', ')}" in "${ansRaw}" (allowed for this paper: ${Array.from(validOpts).sort().join(', ')}, multi like A|B, or ALL).`
          );
        }
      }
    }

    const answerType: AnswerType = isAllCorrect
      ? 'bonus'
      : acceptedAnswers.length > 1
      ? 'multi'
      : 'single';

    const bonusRaw = obj.bonusMarks ?? obj.bonus_marks;
    const bonusMarks =
      bonusRaw !== undefined && String(bonusRaw).trim() !== '' ? Number(bonusRaw) : undefined;
    if (bonusMarks !== undefined && (!Number.isFinite(bonusMarks) || bonusMarks < 0)) {
      errors.push(`Row ${rowNumber}: Invalid bonusMarks "${bonusRaw}".`);
    }

    let isDuplicate = false;
    let duplicateReason: string | undefined;
    if (Number.isInteger(qNo) && qNo >= 1) {
      if (seenQuestions.has(qNo)) {
        isDuplicate = true;
        duplicateReason = `Duplicate answer key entry for Q${qNo} in this file.`;
      } else if (errors.length === 0) {
        seenQuestions.add(qNo);
      }
    }

    const rawPreview = Number.isInteger(qNo)
      ? `Q${qNo}: ${isDropped ? 'DROPPED' : isAllCorrect ? 'ALL (Bonus — marks to all)' : acceptedAnswers.join('|') || '(blank)'}`
      : JSON.stringify(obj).slice(0, 70);

    if (errors.length > 0) {
      return { rowNumber, valid: false, isDuplicate, duplicateReason, errors, rawPreview };
    }

    return {
      rowNumber,
      valid: true,
      isDuplicate,
      duplicateReason,
      errors: [],
      rawPreview,
      data: {
        questionNo: qNo,
        acceptedAnswers,
        answerType,
        isBonus: isAllCorrect,
        isDropped,
        bonusMarks,
        subject: String(obj.subject ?? '').trim() || undefined,
        explanation: String(obj.explanation ?? '').trim() || undefined,
      },
    };
  });

  const validRows = allRows.filter((r) => r.valid && !r.isDuplicate);
  const invalidRows = allRows.filter((r) => !r.valid);
  const duplicateRows = allRows.filter((r) => r.isDuplicate);
  const rowErrors: BulkImportRowError[] = [...topErrors];
  invalidRows.forEach((r) =>
    r.errors.forEach((reason) => rowErrors.push({ rowNumber: r.rowNumber, reason }))
  );

  return {
    format: params.format,
    target: 'answer_key',
    totalRows: allRows.length,
    validRows,
    invalidRows,
    duplicateRows,
    errors: rowErrors,
    allRows,
    detectedColumns,
  };
}

// ============================================================================
// Downloadable Template Generators (All 4 Formats x Both Targets)
// ============================================================================

const SAMPLE_QUESTION_TEMPLATE_ROWS = [
  {
    exam: 'SSC CGL',
    subject: 'Quantitative Aptitude',
    topic: 'Percentage',
    chapter: 'Arithmetic',
    questionEn: 'What is 25% of 320?',
    questionHi: '320 का 25% क्या है?',
    questionType: 'single_correct',
    optionAEn: '60',
    optionAHi: '60',
    optionBEn: '80',
    optionBHi: '80',
    optionCEn: '90',
    optionCHi: '90',
    optionDEn: '100',
    optionDHi: '100',
    optionEEn: '',
    optionEHi: '',
    correctAnswers: 'B',
    explanationEn: '25% of 320 = (25/100) × 320 = 80.',
    explanationHi: '320 का 25% = 80।',
    difficulty: 'Easy',
    marks: 2,
    negativeMarks: -0.5,
    tags: 'SSC,Percentage,Demo',
    sourceReference: 'Sample Template Row',
  },
  {
    exam: 'SSC CGL',
    subject: 'General Awareness',
    topic: 'Indian Polity',
    chapter: 'Constitution',
    questionEn: 'The Constitution of India came into force on 26 January 1950.',
    questionHi: 'भारत का संविधान 26 जनवरी 1950 को लागू हुआ था।',
    questionType: 'true_false',
    optionAEn: 'True',
    optionAHi: 'सत्य',
    optionBEn: 'False',
    optionBHi: 'असत्य',
    optionCEn: '',
    optionCHi: '',
    optionDEn: '',
    optionDHi: '',
    optionEEn: '',
    optionEHi: '',
    correctAnswers: 'A',
    explanationEn: 'The Constitution of India was adopted on 26 Nov 1949 and enforced on 26 Jan 1950.',
    explanationHi: 'भारत का संविधान 26 जनवरी 1950 को लागू हुआ था।',
    difficulty: 'Easy',
    marks: 2,
    negativeMarks: -0.5,
    tags: 'Polity,TrueFalse',
    sourceReference: 'Sample Template Row',
  },
];

const SAMPLE_ANSWER_KEY_TEMPLATE_ROWS = [
  { questionNo: 1, acceptedAnswers: 'A', isDropped: 'false', bonusMarks: '', subject: 'Reasoning', explanation: 'Direct pattern' },
  { questionNo: 2, acceptedAnswers: 'B|C', isDropped: 'false', bonusMarks: '', subject: 'Quant', explanation: 'Both options accepted' },
  { questionNo: 3, acceptedAnswers: '', isDropped: 'true', bonusMarks: '2', subject: 'GA', explanation: 'Question dropped by board' },
];

function escapeCsvCell(v: unknown): string {
  const str = String(v ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateTemplateContent(
  target: 'questions' | 'answer_key',
  format: BulkImportFormat
): { fileName: string; mimeType: string; content: string | Uint8Array } {
  const rows =
    target === 'questions' ? SAMPLE_QUESTION_TEMPLATE_ROWS : SAMPLE_ANSWER_KEY_TEMPLATE_ROWS;

  if (format === 'xlsx') {
    const out = writeRowsToXlsxBuffer(
      rows as Array<Record<string, unknown>>,
      target === 'questions' ? 'Questions' : 'AnswerKey'
    );
    return {
      fileName: `omrwallah-${target}-template.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      content: out,
    };
  }

  if (format === 'csv') {
    const headers = Object.keys(rows[0]);
    const csvLines = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => escapeCsvCell((r as any)[h])).join(',')),
    ];
    return {
      fileName: `omrwallah-${target}-template.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content: csvLines.join('\n'),
    };
  }

  if (format === 'json') {
    const jsonPayload =
      target === 'questions'
        ? SAMPLE_QUESTION_TEMPLATE_ROWS.map((r) => ({
            exam: r.exam,
            subject: r.subject,
            topic: r.topic,
            chapter: r.chapter,
            questionEn: r.questionEn,
            questionHi: r.questionHi,
            questionType: r.questionType,
            options: [
              { label: 'A', textEn: r.optionAEn, textHi: r.optionAHi },
              { label: 'B', textEn: r.optionBEn, textHi: r.optionBHi },
              ...(r.optionCEn ? [{ label: 'C', textEn: r.optionCEn, textHi: r.optionCHi }] : []),
              ...(r.optionDEn ? [{ label: 'D', textEn: r.optionDEn, textHi: r.optionDHi }] : []),
              ...(r.optionEEn || r.optionEHi
                ? [{ label: 'E', textEn: r.optionEEn, textHi: r.optionEHi }]
                : []),
            ],
            correctAnswers: r.correctAnswers.split('|'),
            explanationEn: r.explanationEn,
            explanationHi: r.explanationHi,
            difficulty: r.difficulty,
            marks: r.marks,
            negativeMarks: r.negativeMarks,
            tags: r.tags.split(','),
            sourceReference: r.sourceReference,
          }))
        : SAMPLE_ANSWER_KEY_TEMPLATE_ROWS.map((r) => ({
            questionNo: r.questionNo,
            acceptedAnswers: r.acceptedAnswers ? r.acceptedAnswers.split('|') : [],
            isDropped: r.isDropped === 'true',
            ...(r.bonusMarks ? { bonusMarks: Number(r.bonusMarks) } : {}),
            subject: r.subject,
            explanation: r.explanation,
          }));
    return {
      fileName: `omrwallah-${target}-template.json`,
      mimeType: 'application/json;charset=utf-8',
      content: JSON.stringify(jsonPayload, null, 2),
    };
  }

  // Structured plain text template
  const txt =
    target === 'questions'
      ? [
          'EXAM: SSC CGL',
          'SUBJECT: Quantitative Aptitude',
          'TOPIC: Percentage',
          'CHAPTER: Arithmetic',
          'TYPE: single_correct',
          'Q: What is 25% of 320?',
          'Q_HI: 320 का 25% क्या है?',
          'A: 60',
          'A_HI: 60',
          'B: 80',
          'B_HI: 80',
          'C: 90',
          'C_HI: 90',
          'D: 100',
          'D_HI: 100',
          'ANS: B',
          'EXP: 25% of 320 = (25/100) × 320 = 80.',
          'EXP_HI: 320 का 25% = 80।',
          'DIFFICULTY: Easy',
          'MARKS: 2',
          'NEG: -0.5',
          'TAGS: SSC, Percentage',
          'SOURCE: Sample Template',
          '---',
          'EXAM: SSC CGL',
          'SUBJECT: General Awareness',
          'TOPIC: Indian Polity',
          'TYPE: true_false',
          'Q: The Constitution of India came into force on 26 January 1950.',
          'Q_HI: भारत का संविधान 26 जनवरी 1950 को लागू हुआ था।',
          'A: True',
          'A_HI: सत्य',
          'B: False',
          'B_HI: असत्य',
          'ANS: A',
          'EXP: Enforced on 26 January 1950.',
          'DIFFICULTY: Easy',
          'MARKS: 2',
          'NEG: -0.5',
        ].join('\n')
      : ['1:A', '2:B|C', '3:DROPPED', '4:D', '5:A'].join('\n');

  return {
    fileName: `omrwallah-${target}-template.txt`,
    mimeType: 'text/plain;charset=utf-8',
    content: txt,
  };
}

export function triggerTemplateDownload(
  target: 'questions' | 'answer_key',
  format: BulkImportFormat
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const tpl = generateTemplateContent(target, format);
  const blobPart: BlobPart =
    tpl.content instanceof Uint8Array
      ? new Uint8Array(tpl.content)
      : tpl.content;
  const blob = new Blob([blobPart], { type: tpl.mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = tpl.fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
