import React, { useMemo, useState } from 'react';
import {
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCcw,
  FileSpreadsheet,
  FileText,
  FileJson,
  ArrowRight,
  Layers,
  KeyRound,
  Eye,
  X,
} from 'lucide-react';
import { AdminRecord } from '../../types/admin';
import {
  BulkImportFormat,
  BulkImportPreviewResult,
  BulkImportTarget,
} from '../../types/cbt';
import { AnswerKeyEntry } from '../../types/pyq';
import { listExams } from '../../services/adminDataService';
import {
  commitQuestionImportBatch,
  listImportBatches,
  listQuestions,
  recordAnswerKeyImportBatch,
  rollbackLastQuestionImportBatch,
} from '../../services/questionBankService';
import { listAllPYQPapers, savePYQPaperDraft } from '../../services/pyqDataService';
import {
  autoDetectColumnMapping,
  ColumnMapping,
  previewAnswerKeyImport,
  previewQuestionsImport,
  QuestionDraftInput,
  triggerTemplateDownload,
} from '../../utils/bulkImportEngine';

interface AdminImportPageProps {
  admin: AdminRecord;
  onNavigate: (route: string) => void;
}

const MAPPABLE_FIELDS: Array<{ key: keyof ColumnMapping; label: string; required?: boolean }> = [
  { key: 'exam', label: 'Exam' },
  { key: 'subject', label: 'Subject', required: true },
  { key: 'topic', label: 'Topic' },
  { key: 'chapter', label: 'Chapter' },
  { key: 'questionEn', label: 'Question (EN)', required: true },
  { key: 'questionHi', label: 'Question (HI)' },
  { key: 'questionType', label: 'Question Type' },
  { key: 'optionAEn', label: 'Option A (EN)', required: true },
  { key: 'optionAHi', label: 'Option A (HI)' },
  { key: 'optionBEn', label: 'Option B (EN)', required: true },
  { key: 'optionBHi', label: 'Option B (HI)' },
  { key: 'optionCEn', label: 'Option C (EN)' },
  { key: 'optionCHi', label: 'Option C (HI)' },
  { key: 'optionDEn', label: 'Option D (EN)' },
  { key: 'optionDHi', label: 'Option D (HI)' },
  { key: 'optionEEn', label: 'Option E (EN)' },
  { key: 'optionEHi', label: 'Option E (HI)' },
  { key: 'correctAnswers', label: 'Correct Answer(s)', required: true },
  { key: 'explanationEn', label: 'Explanation (EN)' },
  { key: 'explanationHi', label: 'Explanation (HI)' },
  { key: 'difficulty', label: 'Difficulty' },
  { key: 'marks', label: 'Marks' },
  { key: 'negativeMarks', label: 'Negative Marks' },
  { key: 'tags', label: 'Tags' },
  { key: 'sourceReference', label: 'Source / Ref' },
];

export const AdminImportPage: React.FC<AdminImportPageProps> = ({ admin, onNavigate }) => {
  const exams = useMemo(() => listExams(), []);
  const pyqPapers = useMemo(() => listAllPYQPapers(), []);

  const [target, setTarget] = useState<BulkImportTarget>('questions');
  const [format, setFormat] = useState<BulkImportFormat>('csv');
  const [defaultExamId, setDefaultExamId] = useState<string>(
    exams.find((e) => e.slug === 'ssc-cgl')?.id || exams[0]?.id || ''
  );
  const [targetPaperId, setTargetPaperId] = useState<string>(pyqPapers[0]?.id || '');

  const [fileName, setFileName] = useState<string>('');
  const [rawText, setRawText] = useState<string>('');
  const [xlsxBuffer, setXlsxBuffer] = useState<Uint8Array | null>(null);
  const [columnMapping, setColumnMapping] = useState<ColumnMapping | null>(null);

  const [questionPreview, setQuestionPreview] =
    useState<BulkImportPreviewResult<QuestionDraftInput> | null>(null);
  const [answerKeyPreview, setAnswerKeyPreview] =
    useState<BulkImportPreviewResult<AnswerKeyEntry> | null>(null);

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const batches = useMemo(() => {
    void refreshTick;
    return listImportBatches();
  }, [refreshTick]);

  const activeRollbackBatch = useMemo(
    () => batches.find((b) => b.target === 'questions' && !b.rolledBack) || null,
    [batches]
  );

  const resetPreview = () => {
    setQuestionPreview(null);
    setAnswerKeyPreview(null);
    setColumnMapping(null);
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setBanner({ type: 'error', text: 'File 20 MB safety limit se badi hai. Chhoti file upload karein.' });
      return;
    }
    setBanner(null);
    resetPreview();
    setFileName(file.name);

    const lower = file.name.toLowerCase();
    let detectedFormat: BulkImportFormat = format;
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) detectedFormat = 'xlsx';
    else if (lower.endsWith('.csv')) detectedFormat = 'csv';
    else if (lower.endsWith('.json')) detectedFormat = 'json';
    else if (lower.endsWith('.txt')) detectedFormat = 'txt';
    setFormat(detectedFormat);

    if (detectedFormat === 'xlsx') {
      const buf = new Uint8Array(await file.arrayBuffer());
      setXlsxBuffer(buf);
      setRawText('');
    } else {
      const text = await file.text();
      setRawText(text);
      setXlsxBuffer(null);
    }
  };

  const runPreview = (overrideMapping?: ColumnMapping) => {
    setBanner(null);
    if (format === 'xlsx' && !xlsxBuffer) {
      setBanner({ type: 'error', text: 'Upload an Excel (.xlsx) file first.' });
      return;
    }
    if (format !== 'xlsx' && !rawText.trim()) {
      setBanner({ type: 'error', text: 'Upload a file or paste structured data to preview.' });
      return;
    }

    if (target === 'questions') {
      const defaultExam = exams.find((e) => e.id === defaultExamId);
      const preview = previewQuestionsImport({
        format,
        rawText,
        xlsxBuffer: xlsxBuffer || undefined,
        columnMapping: overrideMapping || columnMapping || undefined,
        exams,
        defaultExam,
        existingQuestions: listQuestions(),
      });
      setQuestionPreview(preview);
      setAnswerKeyPreview(null);
      if (
        (format === 'csv' || format === 'xlsx') &&
        preview.detectedColumns &&
        preview.detectedColumns.length > 0 &&
        !overrideMapping &&
        !columnMapping
      ) {
        setColumnMapping(autoDetectColumnMapping(preview.detectedColumns));
      }
    } else {
      const selectedPaper = pyqPapers.find((p) => p.id === targetPaperId);
      const validOpts =
        selectedPaper?.optionsCount === 5
          ? ['A', 'B', 'C', 'D', 'E']
          : ['A', 'B', 'C', 'D'];
      const preview = previewAnswerKeyImport({
        format,
        rawText,
        xlsxBuffer: xlsxBuffer || undefined,
        maxQuestions: selectedPaper?.totalQuestions,
        validOptions: validOpts,
      });
      setAnswerKeyPreview(preview);
      setQuestionPreview(null);
    }
  };

  const handleCommitQuestions = () => {
    if (!questionPreview || questionPreview.validRows.length === 0) {
      setBanner({
        type: 'error',
        text: 'There are no valid non-duplicate rows to import. Fix validation errors first.',
      });
      return;
    }

    const validInputs = questionPreview.validRows
      .map((r) => r.data)
      .filter((d): d is QuestionDraftInput => Boolean(d));

    const skippedCount =
      questionPreview.invalidRows.length + questionPreview.duplicateRows.length;

    const { batch } = commitQuestionImportBatch({
      questions: validInputs,
      format,
      fileName: fileName || `pasted-${format}.${format}`,
      totalRows: questionPreview.totalRows,
      skippedCount,
      actor: { uid: admin.uid, email: admin.email },
    });

    setRefreshTick((t) => t + 1);
    resetPreview();
    setRawText('');
    setXlsxBuffer(null);
    setFileName('');
    setBanner({
      type: 'success',
      text: `Imported ${batch.importedCount} valid question(s) into Central Question Bank as DRAFT (Batch ${batch.id}). ${skippedCount} invalid/duplicate row(s) skipped. You can roll back this batch anytime.`,
    });
  };

  const handleCommitAnswerKey = () => {
    if (!answerKeyPreview || answerKeyPreview.validRows.length === 0) {
      setBanner({
        type: 'error',
        text: 'No valid answer key entries available to import.',
      });
      return;
    }
    const paper = pyqPapers.find((p) => p.id === targetPaperId);
    if (!paper) {
      setBanner({ type: 'error', text: 'Select a valid target OMR PYQ paper.' });
      return;
    }

    const mergedKey: Record<number, AnswerKeyEntry> = { ...(paper.answerKey || {}) };
    answerKeyPreview.validRows.forEach((row) => {
      if (row.data) {
        mergedKey[row.data.questionNo] = row.data;
      }
    });

    savePYQPaperDraft(
      {
        ...paper,
        answerKey: mergedKey,
      },
      { uid: admin.uid, email: admin.email }
    );

    const skippedCount =
      answerKeyPreview.invalidRows.length + answerKeyPreview.duplicateRows.length;

    recordAnswerKeyImportBatch({
      format,
      fileName: fileName || `pasted-key-${format}.${format}`,
      paperId: paper.id,
      totalRows: answerKeyPreview.totalRows,
      importedCount: answerKeyPreview.validRows.length,
      skippedCount,
      actor: { uid: admin.uid, email: admin.email },
    });

    setRefreshTick((t) => t + 1);
    resetPreview();
    setRawText('');
    setXlsxBuffer(null);
    setFileName('');
    setBanner({
      type: 'success',
      text: `Applied ${answerKeyPreview.validRows.length} validated answer key entries to draft of "${paper.title}". Re-validate and publish the paper when ready.`,
    });
  };

  const handleRollback = (batchId?: string) => {
    const res = rollbackLastQuestionImportBatch(
      { uid: admin.uid, email: admin.email },
      batchId
    );
    setRefreshTick((t) => t + 1);
    if (res.ok) {
      setBanner({
        type: 'success',
        text: `Rolled back batch ${res.batchId}: removed ${res.removedCount} imported draft question(s).`,
      });
    } else {
      setBanner({ type: 'error', text: res.reason || 'Rollback failed.' });
    }
  };

  const activePreview = target === 'questions' ? questionPreview : answerKeyPreview;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">Bulk Import Center</h2>
          <p className="text-sm text-slate-500 mt-1">
            Import Questions or Answer Keys via Excel (.xlsx), CSV, JSON, or Structured Plain Text with mandatory preview, row validation, duplicate detection, and rollback.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {activeRollbackBatch && (
            <button
              type="button"
              onClick={() => handleRollback(activeRollbackBatch.id)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 font-semibold text-sm transition"
            >
              <RotateCcw size={15} />
              Undo Last Import ({activeRollbackBatch.importedCount} Qs)
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('admin/questions')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-sm"
          >
            View Question Bank
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium border ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} aria-label="Close">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Step 1: Target, Format & Templates */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Import Target */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              1. Select Import Target
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setTarget('questions');
                  resetPreview();
                }}
                className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition ${
                  target === 'questions'
                    ? 'bg-indigo-50 border-[#1E1B4B] text-[#1E1B4B]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Layers size={18} className="shrink-0" />
                <div>
                  <div className="font-bold text-sm">Questions</div>
                  <div className="text-[11px] opacity-75">Saves as Draft in Bank</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTarget('answer_key');
                  resetPreview();
                }}
                className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition ${
                  target === 'answer_key'
                    ? 'bg-indigo-50 border-[#1E1B4B] text-[#1E1B4B]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <KeyRound size={18} className="shrink-0" />
                <div>
                  <div className="font-bold text-sm">Answer Keys</div>
                  <div className="text-[11px] opacity-75">Updates OMR PYQ Draft</div>
                </div>
              </button>
            </div>
          </div>

          {/* Default Exam or Target Paper */}
          <div>
            {target === 'questions' ? (
              <>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Default Exam (Used if Exam column is blank)
                </label>
                <select
                  value={defaultExamId}
                  onChange={(e) => setDefaultExamId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Target OMR PYQ Paper
                </label>
                <select
                  value={targetPaperId}
                  onChange={(e) => setTargetPaperId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white"
                >
                  {pyqPapers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.totalQuestions} Qs •{' '}
                      {p.optionsCount === 5 ? '5 opts A–E' : '4 opts A–D'})
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>

        {/* Format Selection + Download Templates */}
        <div className="border-t border-slate-100 pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              2. Format &amp; Downloadable Templates
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {(['xlsx', 'csv', 'json', 'txt'] as BulkImportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => triggerTemplateDownload(target, fmt)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                >
                  <Download size={12} />
                  {fmt.toUpperCase()} Template
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                { id: 'xlsx', label: 'Excel (.xlsx)', icon: FileSpreadsheet },
                { id: 'csv', label: 'CSV (.csv)', icon: FileText },
                { id: 'json', label: 'JSON (.json)', icon: FileJson },
                { id: 'txt', label: 'Structured Text (.txt)', icon: FileText },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFormat(id);
                  resetPreview();
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  format === id
                    ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Upload File or Paste */}
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
            3. Upload File {format !== 'xlsx' ? 'or Paste Content' : '(.xlsx Workbook)'}
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-indigo-400 bg-indigo-50/60 hover:bg-indigo-50 text-[#1E1B4B] font-semibold text-sm cursor-pointer transition">
              <Upload size={16} />
              <span>{fileName ? `Selected: ${fileName}` : `Choose ${format.toUpperCase()} File`}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.json,.txt"
                onChange={(e) => handleFileUpload(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
            {fileName && (
              <button
                type="button"
                onClick={() => {
                  setFileName('');
                  setRawText('');
                  setXlsxBuffer(null);
                  resetPreview();
                }}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Clear file
              </button>
            )}
          </div>

          {format !== 'xlsx' && (
            <textarea
              rows={7}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                resetPreview();
              }}
              placeholder={
                format === 'csv'
                  ? 'Paste CSV rows with headers (exam,subject,questionEn,optionAEn,optionBEn,optionCEn,optionDEn,correctAnswers — supports A-E, A|B multi, ALL bonus)'
                  : format === 'json'
                  ? 'Paste JSON array of question objects or answer key entries (correctAnswers supports A-E, A|B, or ALL)...'
                  : target === 'questions'
                  ? 'EXAM: SSC CGL\nSUBJECT: Quant\nQ: What is 25% of 320?\nA: 60\nB: 80\nC: 90\nD: 100\nANS: B (or A|B for multi-correct, ALL for bonus)\n---'
                  : '1:A\n2:A|B\n3:ALL\n4:DROPPED'
              }
              className="w-full p-3 font-mono text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/15 focus:border-[#1E1B4B]"
            />
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => runPreview()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm shadow-xs transition"
            >
              <Eye size={16} />
              Validate &amp; Preview Before Saving
            </button>
            <span className="text-xs text-slate-500">
              Nothing is saved until you review the preview screen and confirm import.
            </span>
          </div>
        </div>
      </div>

      {/* Column Mapping (CSV / Excel Questions only) */}
      {target === 'questions' &&
        (format === 'csv' || format === 'xlsx') &&
        questionPreview?.detectedColumns &&
        questionPreview.detectedColumns.length > 0 &&
        columnMapping && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Column Mapping ({questionPreview.detectedColumns.length} columns detected)
                </h3>
                <p className="text-xs text-slate-500">
                  Adjust any column mapping below and click Re-validate Preview.
                </p>
              </div>
              <button
                type="button"
                onClick={() => runPreview(columnMapping)}
                className="px-3.5 py-1.5 rounded-lg bg-[#1E1B4B] text-white text-xs font-bold hover:bg-[#312E81]"
              >
                Re-validate Preview
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {MAPPABLE_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {f.label} {f.required ? '*' : ''}
                  </label>
                  <select
                    value={columnMapping[f.key] || ''}
                    onChange={(e) =>
                      setColumnMapping({ ...columnMapping, [f.key]: e.target.value })
                    }
                    className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="">-- Unmapped --</option>
                    {questionPreview.detectedColumns!.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Mandatory Preview Screen */}
      {activePreview && (
        <div className="bg-white border-2 border-[#1E1B4B] rounded-2xl p-5 space-y-5 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                Mandatory Import Preview ({activePreview.format.toUpperCase()})
              </h3>
              <p className="text-xs text-slate-500">
                Review every row below. Invalid rows and duplicates are blocked from saving automatically.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={resetPreview}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm hover:bg-slate-50"
              >
                Cancel All
              </button>
              <button
                type="button"
                disabled={activePreview.validRows.length === 0}
                onClick={
                  target === 'questions' ? handleCommitQuestions : handleCommitAnswerKey
                }
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-40 text-white font-bold text-sm shadow-xs"
              >
                <CheckCircle2 size={16} />
                {target === 'questions'
                  ? `Import ${activePreview.validRows.length} Valid Row(s) as Draft`
                  : `Apply ${activePreview.validRows.length} Valid Answer Key Row(s)`}
              </button>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-bold uppercase text-slate-500">Total Rows</div>
              <div className="text-xl font-extrabold text-slate-900">{activePreview.totalRows}</div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] font-bold uppercase text-emerald-700">Valid (Ready)</div>
              <div className="text-xl font-extrabold text-emerald-800">
                {activePreview.validRows.length}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-[11px] font-bold uppercase text-rose-700">Invalid (Blocked)</div>
              <div className="text-xl font-extrabold text-rose-800">
                {activePreview.invalidRows.length}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-[11px] font-bold uppercase text-amber-700">Duplicates Skipped</div>
              <div className="text-xl font-extrabold text-amber-800">
                {activePreview.duplicateRows.length}
              </div>
            </div>
          </div>

          {/* Row-by-Row Error Report */}
          {activePreview.errors.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-800">
                <XCircle size={15} />
                Validation Error Report ({activePreview.errors.length} issue
                {activePreview.errors.length === 1 ? '' : 's'})
              </div>
              <ul className="space-y-1 text-xs text-rose-900 max-h-48 overflow-y-auto">
                {activePreview.errors.map((err, idx) => (
                  <li key={`${err.rowNumber}-${idx}`} className="font-mono">
                    <strong>Row {err.rowNumber}:</strong>{' '}
                    {err.reason.replace(/^Row\s+\d+\s*:\s*/i, '')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Row Preview Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 px-3">Row</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Preview</th>
                  <th className="py-2.5 px-3">Notes / Reasons</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activePreview.allRows.map((row) => (
                  <tr key={row.rowNumber} className="align-top">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                      #{row.rowNumber}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {!row.valid ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                          <XCircle size={12} /> Invalid
                        </span>
                      ) : row.isDuplicate ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                          <AlertTriangle size={12} /> Duplicate
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                          <CheckCircle2 size={12} /> Valid
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-800 max-w-md">{row.rawPreview}</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {row.errors.length > 0 && (
                        <div className="text-rose-700 font-medium">{row.errors.join(' ')}</div>
                      )}
                      {row.duplicateReason && (
                        <div className="text-amber-800 font-medium">{row.duplicateReason}</div>
                      )}
                      {row.valid && !row.isDuplicate && (
                        <span className="text-emerald-700">
                          {target === 'questions' ? 'Will save as Draft' : 'Ready to apply'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import History & Rollback */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Recent Import Batches</h3>
            <p className="text-xs text-slate-500">
              Every committed import batch is audit-logged. Question batches can be rolled back cleanly.
            </p>
          </div>
        </div>

        {batches.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">No import batches recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Batch ID</th>
                  <th className="py-2.5 px-3">Target / Format</th>
                  <th className="py-2.5 px-3">File</th>
                  <th className="py-2.5 px-3">Imported / Skipped</th>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{b.id}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">
                      {b.target === 'questions' ? 'Questions' : 'Answer Key'} ({b.format.toUpperCase()})
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{b.fileName}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-emerald-700">{b.importedCount}</span>
                      <span className="text-slate-400"> / </span>
                      <span className="text-amber-700">{b.skippedCount} skipped</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">
                      {new Date(b.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {b.target === 'questions' ? (
                        b.rolledBack ? (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 font-semibold">
                            Rolled Back
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRollback(b.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 font-semibold"
                          >
                            <RotateCcw size={12} /> Rollback
                          </button>
                        )
                      ) : (
                        <span className="text-slate-400">Applied</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
