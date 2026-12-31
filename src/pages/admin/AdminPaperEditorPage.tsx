import React, { Suspense, useMemo, useState } from 'react';
import { lazyWithRecovery as lazy } from '../../lib/chunkLoadRecovery'; // chunk 404 par ek auto-reload, loop nahi
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  Globe,
  History,
  KeyRound,
  Plus,
  Save,
  SearchCheck,
  Settings2,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { CategoryRecord, ExamMode, ExamRecord } from '../../types/admin';
import {
  AnswerKeyEntry,
  ContentLicenseType,
  CopyrightOwnership,
  DroppedQuestionPolicy,
  PYQPaperRecord,
  PaperLanguage,
  PaperSectionConfig,
  PaperType,
  PdfSourceType,
  RedistributionPermission,
} from '../../types/pyq';
import {
  describeDroppedPolicy,
  parseAnswerKeyCsv,
  parseAnswerKeyJson,
  parseBulkAnswerKeyText,
  validatePaperBeforePublish,
} from '../../utils/unifiedScoringEngine';
import { sanitizeSlugInput, slugifyText } from '../../services/adminDataService';

const LazyPdfViewer = lazy(() => import('../../components/pyq/LazyPdfViewer'));

interface AdminPaperEditorPageProps {
  existingPaper: PYQPaperRecord | null;
  categories: CategoryRecord[];
  exams: ExamRecord[];
  onBack: () => void;
  onSaveDraft: (
    input: Omit<PYQPaperRecord, 'id' | 'createdAt' | 'updatedAt' | 'versions' | 'currentVersion'> & {
      id?: string;
    }
  ) => PYQPaperRecord;
  onPublish: (paperId: string) => { ok: boolean; errors?: string[] };
  onUnpublish: (paperId: string) => void;
  onArchive: (paperId: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type EditorTab = 'basic' | 'config' | 'pdf' | 'answerKey' | 'seo';

function buildInitialDraft(
  existing: PYQPaperRecord | null,
  categories: CategoryRecord[],
  exams: ExamRecord[]
): Omit<PYQPaperRecord, 'createdAt' | 'updatedAt' | 'versions' | 'currentVersion'> {
  if (existing) {
    return {
      id: existing.id,
      title: existing.title,
      hindiTitle: existing.hindiTitle || '',
      englishTitle: existing.englishTitle || '',
      categoryId: existing.categoryId,
      examId: existing.examId,
      examSlug: existing.examSlug,
      examName: existing.examName,
      paperType: existing.paperType,
      isDemonstration: Boolean(existing.isDemonstration),
      year: existing.year,
      examDate: existing.examDate || '',
      shift: existing.shift || '',
      paperCode: existing.paperCode || '',
      language: existing.language,
      examMode: existing.examMode,
      totalQuestions: existing.totalQuestions,
      totalMarks: existing.totalMarks,
      durationMinutes: existing.durationMinutes,
      marksPerCorrect: existing.marksPerCorrect,
      negativeMarks: existing.negativeMarks,
      optionsCount: existing.optionsCount === 5 ? 5 : 4,
      optionLabels:
        Array.isArray(existing.optionLabels) && existing.optionLabels.length >= 4
          ? [...existing.optionLabels]
          : existing.optionsCount === 5
          ? ['A', 'B', 'C', 'D', 'E']
          : ['A', 'B', 'C', 'D'],
      droppedPolicy: existing.droppedPolicy,
      sections: existing.sections.map((s) => ({ ...s })),
      instructions: [...existing.instructions],
      pdfSourceType: existing.pdfSourceType,
      pdfUrl: existing.pdfUrl || '',
      externalPdfUrl: existing.externalPdfUrl || '',
      officialSourceUrl: existing.officialSourceUrl || '',
      sourceAttribution: existing.sourceAttribution || '',
      copyrightOwnership:
        existing.copyrightOwnership ||
        (existing.isDemonstration || existing.paperType !== 'pyq'
          ? 'omrwallah_original'
          : 'third_party_exam_body'),
      permissionEvidence: existing.permissionEvidence || '',
      licenseType:
        existing.licenseType ||
        (existing.isDemonstration || existing.paperType !== 'pyq'
          ? 'original_omrwallah'
          : 'unverified'),
      redistributionPermission:
        existing.redistributionPermission ||
        (existing.isDemonstration || existing.paperType !== 'pyq'
          ? 'allowed_with_attribution'
          : 'official_link_only'),
      allowPdfDownload: existing.allowPdfDownload,
      pdfFileName: existing.pdfFileName || '',
      pdfPageCount: existing.pdfPageCount,
      pdfSizeBytes: existing.pdfSizeBytes,
      answerKey: JSON.parse(JSON.stringify(existing.answerKey || {})),
      answerKeySourceUrl: existing.answerKeySourceUrl || '',
      answerKeyPaperCode: existing.answerKeyPaperCode || '',
      slug: existing.slug,
      seoTitle: existing.seoTitle,
      metaDescription: existing.metaDescription,
      tags: [...(existing.tags || [])],
      featuredImage: existing.featuredImage || '',
      canonicalPath: existing.canonicalPath || '',
      status: existing.status,
      publishedVersionNumber: existing.publishedVersionNumber,
      publishedAt: existing.publishedAt,
    };
  }

  const defaultExam = exams.find((e) => e.slug === 'ctet') || exams[0];
  const defaultCategory =
    categories.find((c) => c.id === defaultExam?.categoryId) || categories[0];

  return {
    id: '',
    title: '',
    hindiTitle: '',
    englishTitle: '',
    categoryId: defaultCategory?.id || 'cat-teaching',
    examId: defaultExam?.id || 'exam-ctet',
    examSlug: defaultExam?.slug || 'ctet',
    examName: defaultExam?.name || 'CTET',
    paperType: 'pyq',
    isDemonstration: false,
    year: new Date().getFullYear(),
    examDate: '',
    shift: '',
    paperCode: '',
    language: 'Bilingual',
    examMode: 'omr',
    totalQuestions: 30,
    totalMarks: 30,
    durationMinutes: 30,
    marksPerCorrect: 1,
    negativeMarks: 0,
    optionsCount: 4,
    optionLabels: ['A', 'B', 'C', 'D'],
    droppedPolicy: 'bonus_all',
    sections: [
      {
        id: 'sec-1',
        name: 'Section A: General',
        subject: 'General',
        startQ: 1,
        endQ: 30,
        marksPerCorrect: 1,
        negativeMarks: 0,
      },
    ],
    instructions: [
      'Read all instructions carefully before starting the practice session.',
      'Mark one bubble clearly for each question on the Digital OMR Sheet.',
      'Your progress and remaining timer are auto-saved locally in your browser.',
    ],
    pdfSourceType: 'hosted',
    pdfUrl: '',
    externalPdfUrl: '',
    officialSourceUrl: '',
    sourceAttribution: '',
    copyrightOwnership: 'third_party_exam_body',
    permissionEvidence: '',
    licenseType: 'unverified',
    redistributionPermission: 'official_link_only',
    allowPdfDownload: false,
    pdfFileName: '',
    pdfPageCount: 0,
    pdfSizeBytes: 0,
    answerKey: {},
    answerKeySourceUrl: '',
    answerKeyPaperCode: '',
    slug: '',
    seoTitle: '',
    metaDescription: '',
    tags: [],
    featuredImage: '',
    canonicalPath: '',
    status: 'draft',
  };
}

export const AdminPaperEditorPage: React.FC<AdminPaperEditorPageProps> = ({
  existingPaper,
  categories,
  exams,
  onBack,
  onSaveDraft,
  onPublish,
  onUnpublish,
  onArchive,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>('basic');
  const [form, setForm] = useState(() => buildInitialDraft(existingPaper, categories, exams));
  const [savedRecord, setSavedRecord] = useState<PYQPaperRecord | null>(existingPaper);
  const [tagsInput, setTagsInput] = useState((existingPaper?.tags || []).join(', '));
  const [instructionsText, setInstructionsText] = useState(
    (existingPaper?.instructions || form.instructions).join('\n')
  );

  // Answer Key import UI state
  const [bulkText, setBulkText] = useState('');
  const [csvText, setCsvText] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [importMode, setImportMode] = useState<'grid' | 'bulk' | 'csv' | 'json'>('grid');
  const [pdfInputMode, setPdfInputMode] = useState<'hosted' | 'upload_local' | 'external' | 'none'>(() => {
    if (existingPaper?.pdfSourceType === 'none') return 'none';
    if (existingPaper?.pdfSourceType === 'external') return 'external';
    if (existingPaper?.pdfUrl?.startsWith('data:application/pdf')) return 'upload_local';
    return 'hosted';
  });
  const [keyPage, setKeyPage] = useState(1);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [showPaperPreviewModal, setShowPaperPreviewModal] = useState(false);

  const KEYS_PER_PAGE = 30;
  const optionLabels = useMemo(
    () => (form.optionsCount === 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D']),
    [form.optionsCount]
  );

  const examsInCategory = useMemo(
    () => exams.filter((e) => e.categoryId === form.categoryId),
    [exams, form.categoryId]
  );

  // Build live candidate record for instant validation feedback
  const liveValidation = useMemo(() => {
    const candidate: PYQPaperRecord = {
      ...form,
      id: savedRecord?.id || form.id || 'draft-preview',
      optionLabels,
      instructions: instructionsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      tags: tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      slug: form.slug || slugifyText(`${form.examSlug}-${form.title}`),
      currentVersion: savedRecord?.currentVersion || 0,
      versions: savedRecord?.versions || [],
      createdAt: savedRecord?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return validatePaperBeforePublish(candidate);
  }, [form, optionLabels, instructionsText, tagsInput, savedRecord]);

  const handleCategoryChange = (catId: string) => {
    const matchingExams = exams.filter((e) => e.categoryId === catId);
    const nextExam = matchingExams[0];
    setForm((prev) => ({
      ...prev,
      categoryId: catId,
      examId: nextExam?.id || prev.examId,
      examSlug: nextExam?.slug || prev.examSlug,
      examName: nextExam?.name || prev.examName,
    }));
  };

  const handleExamChange = (examId: string) => {
    const found = exams.find((e) => e.id === examId);
    if (!found) return;
    setForm((prev) => ({
      ...prev,
      examId: found.id,
      examSlug: found.slug,
      examName: found.name,
      categoryId: found.categoryId,
    }));
  };

  const handleTotalQuestionsChange = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(300, Math.floor(nextCount || 1)));
    setForm((prev) => {
      const updatedSections =
        prev.sections.length === 1
          ? [{ ...prev.sections[0], startQ: 1, endQ: clamped }]
          : prev.sections;
      return {
        ...prev,
        totalQuestions: clamped,
        totalMarks: Number((clamped * prev.marksPerCorrect).toFixed(2)),
        sections: updatedSections,
      };
    });
  };

  const handleAddSection = () => {
    setForm((prev) => {
      const lastEnd = prev.sections.reduce((max, s) => Math.max(max, s.endQ), 0);
      const nextStart = Math.min(prev.totalQuestions, lastEnd + 1);
      const nextEnd = prev.totalQuestions;
      return {
        ...prev,
        sections: [
          ...prev.sections,
          {
            id: `sec-${Date.now().toString(36)}`,
            name: `Section ${prev.sections.length + 1}`,
            subject: `Subject ${prev.sections.length + 1}`,
            startQ: nextStart,
            endQ: Math.max(nextStart, nextEnd),
            marksPerCorrect: prev.marksPerCorrect,
            negativeMarks: prev.negativeMarks,
          },
        ],
      };
    });
  };

  const handleUpdateSection = (idx: number, patch: Partial<PaperSectionConfig>) => {
    setForm((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  };

  const handleRemoveSection = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== idx),
    }));
  };

  const handlePdfFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showToast('Please select a valid PDF file (.pdf).', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast(
        'In the isolated browser test adapter, uploaded PDFs must be under 4 MB. Use an Authorized External PDF URL or hosted /pyq-pdfs/ path for larger files.',
        'error'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setForm((prev) => ({
        ...prev,
        pdfSourceType: 'hosted' as PdfSourceType,
        pdfUrl: dataUrl,
        pdfFileName: file.name,
        pdfSizeBytes: file.size,
      }));
      setPdfInputMode('upload_local');
      setShowPdfPreview(true);
      showToast(`Loaded "${file.name}" into isolated test adapter.`, 'success');
    };
    reader.readAsDataURL(file);
  };

  const toggleAnswerOption = (qNo: number, opt: string) => {
    setForm((prev) => {
      const current: AnswerKeyEntry = prev.answerKey[qNo] || {
        questionNo: qNo,
        acceptedAnswers: [],
        isDropped: false,
      };
      const exists = current.acceptedAnswers.includes(opt);
      const nextAccepted = exists
        ? current.acceptedAnswers.filter((o) => o !== opt)
        : [...current.acceptedAnswers, opt];
      return {
        ...prev,
        answerKey: {
          ...prev.answerKey,
          [qNo]: {
            ...current,
            acceptedAnswers: nextAccepted,
            isDropped: false,
          },
        },
      };
    });
  };

  const updateAnswerEntry = (qNo: number, patch: Partial<AnswerKeyEntry>) => {
    setForm((prev) => {
      const current: AnswerKeyEntry = prev.answerKey[qNo] || {
        questionNo: qNo,
        acceptedAnswers: [],
        isDropped: false,
      };
      return {
        ...prev,
        answerKey: {
          ...prev.answerKey,
          [qNo]: { ...current, ...patch },
        },
      };
    });
  };

  const handleApplyBulkText = () => {
    const res = parseBulkAnswerKeyText(bulkText, form.totalQuestions, optionLabels);
    const count = Object.keys(res.entries).length;
    if (count === 0) {
      showToast(res.errors[0] || 'No valid answer key entries parsed.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      answerKey: { ...prev.answerKey, ...res.entries },
    }));
    setKeyPage(1);
    setImportMode('grid');
    showToast(
      `Imported ${count} answer key entries${res.errors.length ? ` (${res.errors.length} warnings)` : ''}.`,
      res.errors.length ? 'info' : 'success'
    );
  };

  const handleApplyCsvImport = () => {
    const res = parseAnswerKeyCsv(csvText, form.totalQuestions, optionLabels);
    const count = Object.keys(res.entries).length;
    if (count === 0) {
      showToast(res.errors[0] || 'No valid CSV rows parsed.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      answerKey: { ...prev.answerKey, ...res.entries },
    }));
    setKeyPage(1);
    setImportMode('grid');
    showToast(
      `Imported ${count} rows from CSV${res.errors.length ? ` (${res.errors.length} warnings)` : ''}.`,
      res.errors.length ? 'info' : 'success'
    );
  };

  const handleApplyJsonImport = () => {
    const res = parseAnswerKeyJson(jsonText, form.totalQuestions, optionLabels);
    const count = Object.keys(res.entries).length;
    if (count === 0) {
      showToast(res.errors[0] || 'No valid JSON entries parsed.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      answerKey: { ...prev.answerKey, ...res.entries },
    }));
    setKeyPage(1);
    setImportMode('grid');
    showToast(
      `Imported ${count} entries from JSON${res.errors.length ? ` (${res.errors.length} warnings)` : ''}.`,
      res.errors.length ? 'info' : 'success'
    );
  };

  const handleCsvOrJsonFile = (e: React.ChangeEvent<HTMLInputElement>, format: 'csv' | 'json') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('File 5 MB safety limit se badi hai. Chhoti CSV/JSON file chunein.', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (format === 'csv') setCsvText(content);
      else setJsonText(content);
    };
    reader.readAsText(file);
  };

  const persistDraft = (): PYQPaperRecord => {
    const cleanSlug = slugifyText(form.slug || `${form.examSlug}-${form.title}`);
    const payload = {
      ...form,
      id: savedRecord?.id || form.id || undefined,
      optionLabels,
      slug: cleanSlug,
      canonicalPath: form.canonicalPath?.trim() || `/pyq/${form.examSlug}/${cleanSlug}`,
      seoTitle:
        form.seoTitle.trim() ||
        `${form.title.trim() || 'OMR PYQ Paper'} — Free OMR Practice | OMRWallah`,
      metaDescription:
        form.metaDescription.trim() ||
        `Practice ${form.title.trim() || form.examName} (${form.year}) free online with split-view PDF and Digital OMR sheet on OMRWallah.`,
      instructions: instructionsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      tags: tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    const saved = onSaveDraft(payload);
    setSavedRecord(saved);
    setForm((prev) => ({
      ...prev,
      id: saved.id,
      slug: saved.slug,
      canonicalPath: saved.canonicalPath,
      seoTitle: saved.seoTitle,
      metaDescription: saved.metaDescription,
      status: saved.status,
    }));
    return saved;
  };

  const handleSaveDraftClick = () => {
    if (!form.title.trim()) {
      showToast('Enter a Paper Title before saving draft.', 'error');
      setActiveTab('basic');
      return;
    }
    persistDraft();
  };

  const handlePublishClick = () => {
    const saved = persistDraft();
    const res = onPublish(saved.id);
    if (res.ok) {
      setForm((prev) => ({ ...prev, status: 'published' }));
    } else {
      setActiveTab('seo');
    }
  };

  const activePdfUrl =
    form.pdfSourceType === 'none'
      ? ''
      : form.pdfSourceType === 'external'
      ? form.externalPdfUrl
      : form.pdfUrl;

  const totalKeyPages = Math.max(1, Math.ceil(form.totalQuestions / KEYS_PER_PAGE));
  const safeKeyPage = Math.min(keyPage, totalKeyPages);
  const keyStartQ = (safeKeyPage - 1) * KEYS_PER_PAGE + 1;
  const keyEndQ = Math.min(form.totalQuestions, safeKeyPage * KEYS_PER_PAGE);

  const tabs: { id: EditorTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'basic', label: '1. Basic Info', icon: FileText },
    { id: 'config', label: '2. Exam Config', icon: Settings2 },
    { id: 'pdf', label: '3. Question PDF', icon: Upload },
    { id: 'answerKey', label: `4. Answer Key (${liveValidation.configuredCount}/${form.totalQuestions})`, icon: KeyRound },
    { id: 'seo', label: '5. SEO & Publish', icon: SearchCheck },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
            aria-label="Back to papers list"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">
                {savedRecord ? 'Edit OMR PYQ Paper' : 'New OMR PYQ Paper'}
              </h1>
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded capitalize ${
                  (savedRecord?.status || form.status) === 'published'
                    ? 'bg-green-100 text-green-900'
                    : (savedRecord?.status || form.status) === 'archived'
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {savedRecord?.status || form.status}
              </span>
              {savedRecord && savedRecord.currentVersion > 0 && (
                <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                  Live Snapshot: v{savedRecord.publishedVersionNumber || savedRecord.currentVersion}
                </span>
              )}
              {(form.isDemonstration || form.paperType === 'demonstration') && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                  Demonstration / Sample — Not an Official PYQ
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Workflow: Draft → Validation → Preview → Publish Immutable Version → Unpublish / Archive
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPaperPreviewModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview
          </button>

          <button
            type="button"
            onClick={handleSaveDraftClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-[#1E1B4B] hover:bg-indigo-100 text-xs font-semibold"
          >
            <Save className="w-3.5 h-3.5" />
            Save Draft
          </button>

          <button
            type="button"
            onClick={handlePublishClick}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold shadow-sm"
          >
            <Globe className="w-3.5 h-3.5" />
            {savedRecord && savedRecord.currentVersion > 0
              ? `Publish v${savedRecord.currentVersion + 1}`
              : 'Validate & Publish'}
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#1E1B4B] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Basic Information */}
      {activeTab === 'basic' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Basic Information
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Paper Title <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. CTET Paper 1 (Dec 2024) — Set A"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                English Title (Optional)
              </label>
              <input
                type="text"
                value={form.englishTitle || ''}
                onChange={(e) => setForm({ ...form, englishTitle: e.target.value })}
                placeholder="English display title"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hindi Title (Optional)
              </label>
              <input
                type="text"
                value={form.hindiTitle || ''}
                onChange={(e) => setForm({ ...form, hindiTitle: e.target.value })}
                placeholder="हिंदी शीर्षक"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Exam Category <span className="text-red-600">*</span>
              </label>
              <select
                value={form.categoryId}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Exam Name <span className="text-red-600">*</span>
              </label>
              <select
                value={form.examId}
                onChange={(e) => handleExamChange(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              >
                {(examsInCategory.length > 0 ? examsInCategory : exams).map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.englishName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Paper Type</label>
              <select
                value={form.paperType}
                onChange={(e) => {
                  const pt = e.target.value as PaperType;
                  setForm({
                    ...form,
                    paperType: pt,
                    isDemonstration: pt === 'demonstration' ? true : form.isDemonstration,
                  });
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              >
                <option value="pyq">Previous Year Question Paper (PYQ)</option>
                <option value="demonstration">Demonstration / Sample (Not Official PYQ)</option>
                <option value="practice">Practice Paper</option>
                <option value="mock">Mock Test</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Exam Mode</label>
              <select
                value={form.examMode}
                onChange={(e) => setForm({ ...form, examMode: e.target.value as ExamMode })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              >
                <option value="omr">OMR Mode (Split-View PDF + Digital OMR)</option>
                <option value="cbt">CBT Mode (Phase 3 Readiness)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Examination Year <span className="text-red-600">*</span>
              </label>
              <input
                type="number"
                min={1990}
                max={2035}
                value={form.year}
                onChange={(e) => setForm({ ...form, year: parseInt(e.target.value, 10) || 2025 })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Examination Date
              </label>
              <input
                type="date"
                value={form.examDate || ''}
                onChange={(e) => setForm({ ...form, examDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Shift / Session</label>
              <input
                type="text"
                value={form.shift || ''}
                onChange={(e) => setForm({ ...form, shift: e.target.value })}
                placeholder="e.g. Shift 1 (Morning)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Paper Code / Booklet Series
              </label>
              <input
                type="text"
                value={form.paperCode || ''}
                onChange={(e) => setForm({ ...form, paperCode: e.target.value })}
                placeholder="e.g. SET-A / Q2024-P1"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Language</label>
              <select
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value as PaperLanguage })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              >
                <option value="Bilingual">Bilingual (Hindi &amp; English)</option>
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
              </select>
            </div>

            <div className="flex items-center gap-2.5 pt-5">
              <input
                id="demo-flag"
                type="checkbox"
                checked={form.isDemonstration}
                onChange={(e) => setForm({ ...form, isDemonstration: e.target.checked })}
                className="w-4 h-4 accent-[#1E1B4B] rounded"
              />
              <label htmlFor="demo-flag" className="text-xs font-semibold text-slate-700">
                Label prominently as &ldquo;Demonstration / Sample — Not an Official PYQ&rdquo;
              </label>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Examination Configuration */}
      {activeTab === 'config' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Examination Configuration &amp; Marking Rules
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Questions
              </label>
              <input
                type="number"
                min={1}
                max={300}
                value={form.totalQuestions}
                onChange={(e) => handleTotalQuestionsChange(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Total Marks</label>
              <input
                type="number"
                step="0.25"
                min={1}
                value={form.totalMarks}
                onChange={(e) =>
                  setForm({ ...form, totalMarks: parseFloat(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Duration (min)
              </label>
              <input
                type="number"
                min={1}
                max={360}
                value={form.durationMinutes}
                onChange={(e) =>
                  setForm({ ...form, durationMinutes: parseInt(e.target.value, 10) || 1 })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Marks / Correct
              </label>
              <input
                type="number"
                step="0.25"
                min={0.25}
                value={form.marksPerCorrect}
                onChange={(e) =>
                  setForm({ ...form, marksPerCorrect: parseFloat(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Negative Deduction
              </label>
              <input
                type="number"
                step="0.05"
                min={0}
                value={Math.abs(form.negativeMarks)}
                onChange={(e) => {
                  const mag = Math.abs(parseFloat(e.target.value) || 0);
                  setForm({ ...form, negativeMarks: mag === 0 ? 0 : -mag });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Options per question
              </label>
              <select
                value={form.optionsCount}
                onChange={(e) => {
                  const count = parseInt(e.target.value, 10) === 5 ? 5 : 4;
                  setForm({
                    ...form,
                    optionsCount: count,
                    optionLabels: count === 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'],
                  });
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value={4}>4 Options (A–D)</option>
                <option value={5}>5 Options (A–E)</option>
              </select>
            </div>
          </div>

          {/* Dropped Question Policy */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              Dropped / Cancelled Question Policy
            </label>
            <select
              value={form.droppedPolicy}
              onChange={(e) =>
                setForm({ ...form, droppedPolicy: e.target.value as DroppedQuestionPolicy })
              }
              className="w-full max-w-md px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="bonus_all">Award Bonus Marks to All Candidates</option>
              <option value="bonus_attempted">Award Bonus Marks to Attempted Candidates Only</option>
              <option value="exclude_from_max">Exclude Dropped Questions from Maximum Marks</option>
            </select>
            <p className="text-xs text-slate-600">{describeDroppedPolicy(form.droppedPolicy)}</p>
          </div>

          {/* Sections & Section-Specific Marking */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Sections &amp; Section-Specific Marking
                </h3>
                <p className="text-xs text-slate-500">
                  Define non-overlapping question ranges covering 1 to {form.totalQuestions}. You can
                  override marks per correct or negative marks per section.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddSection}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-[#1E1B4B] text-xs font-semibold hover:bg-indigo-100"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Section
              </button>
            </div>

            <div className="space-y-2.5">
              {form.sections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 border border-slate-200 rounded-lg p-3"
                >
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Section Name
                    </label>
                    <input
                      type="text"
                      value={sec.name}
                      onChange={(e) => handleUpdateSection(idx, { name: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={sec.subject}
                      onChange={(e) => handleUpdateSection(idx, { subject: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Start Q
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={form.totalQuestions}
                      value={sec.startQ}
                      onChange={(e) =>
                        handleUpdateSection(idx, { startQ: parseInt(e.target.value, 10) || 1 })
                      }
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      End Q
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={form.totalQuestions}
                      value={sec.endQ}
                      onChange={(e) =>
                        handleUpdateSection(idx, { endQ: parseInt(e.target.value, 10) || 1 })
                      }
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      +Marks
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min={0}
                      value={sec.marksPerCorrect ?? form.marksPerCorrect}
                      onChange={(e) =>
                        handleUpdateSection(idx, {
                          marksPerCorrect: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      -Neg
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      value={Math.abs(sec.negativeMarks ?? form.negativeMarks)}
                      onChange={(e) => {
                        const mag = Math.abs(parseFloat(e.target.value) || 0);
                        handleUpdateSection(idx, {
                          negativeMarks: mag === 0 ? 0 : -mag,
                        });
                      }}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveSection(idx)}
                      disabled={form.sections.length <= 1}
                      className="p-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-40"
                      title="Remove section"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Instructions */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Exam Instructions (one bullet per line)
            </label>
            <textarea
              rows={4}
              value={instructionsText}
              onChange={(e) => setInstructionsText(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
            />
          </div>
        </div>
      )}

      {/* TAB 3: Question Paper PDF & Rights Metadata */}
      {activeTab === 'pdf' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Question Paper PDF, Official Source &amp; Rights Authorization
          </h2>

          {/* Copyright & Trademark Guardrail */}
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 leading-relaxed flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Rights &amp; Content Guardrail:</strong> Never upload third-party exam-board
              logos, government emblems, trademarks, or copyrighted coaching institute test series.
              Third-party question papers are strictly blocked from publication unless Official
              Source URL, License Type, Redistribution Permission, and Permission Evidence are
              documented below. Where PDF redistribution is not permitted, use{' '}
              <strong>Official Source Link Only (No PDF)</strong>.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                PDF Source Mode
              </label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'none', label: 'Official Source Link Only (No Hosted/Embedded PDF)' },
                    { id: 'hosted', label: 'Hosted Public Path (/pyq-pdfs/...)' },
                    { id: 'upload_local', label: 'Upload Authorized PDF (Isolated Test Adapter)' },
                    { id: 'external', label: 'Authorized External PDF URL' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPdfInputMode(opt.id);
                      setForm({
                        ...form,
                        pdfSourceType:
                          opt.id === 'none'
                            ? 'none'
                            : opt.id === 'external'
                            ? 'external'
                            : 'hosted',
                        allowPdfDownload: opt.id === 'none' ? false : form.allowPdfDownload,
                      });
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      pdfInputMode === opt.id
                        ? 'bg-indigo-50 border-[#1E1B4B] text-[#1E1B4B]'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {pdfInputMode === 'none' && (
              <div className="md:col-span-2 p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 text-xs text-slate-700 leading-relaxed">
                <strong className="text-[#1E1B4B] block mb-1">
                  Official-Source Link Mode (Zero Unauthorized PDF Copying)
                </strong>
                No third-party PDF is hosted, copied, or embedded. Students will see a direct
                external link to the official exam authority portal alongside the Digital OMR Sheet
                (and may optionally open their own lawfully obtained local copy in browser memory).
              </div>
            )}

            {pdfInputMode === 'hosted' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hosted PDF Path
                </label>
                <input
                  type="text"
                  value={form.pdfUrl || ''}
                  onChange={(e) => setForm({ ...form, pdfSourceType: 'hosted', pdfUrl: e.target.value })}
                  placeholder="/pyq-pdfs/demo-ctet-sample-paper.pdf"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            )}

            {pdfInputMode === 'upload_local' && (
              <div className="md:col-span-2 bg-slate-50 border border-dashed border-slate-300 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Upload Authorized Question Paper PDF
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Stored strictly in the isolated browser test adapter (zero production Firebase
                      Storage upload). Max 4 MB for local adapter preview.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-semibold cursor-pointer shrink-0">
                    <FileUp className="w-4 h-4" />
                    Choose PDF
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handlePdfFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                {form.pdfFileName && (
                  <div className="mt-3 text-xs text-[#1E1B4B] bg-indigo-50/70 border border-indigo-200/80 rounded-lg px-3 py-2 flex flex-wrap items-center gap-3">
                    <span className="font-semibold">{form.pdfFileName}</span>
                    {form.pdfSizeBytes ? (
                      <span className="tabular-nums">
                        {(form.pdfSizeBytes / 1024).toFixed(1)} KB
                      </span>
                    ) : null}
                    {form.pdfPageCount ? (
                      <span className="tabular-nums">{form.pdfPageCount} pages</span>
                    ) : null}
                  </div>
                )}
              </div>
            )}

            {pdfInputMode === 'external' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Authorized External PDF URL (HTTPS)
                </label>
                <input
                  type="url"
                  value={form.externalPdfUrl || ''}
                  onChange={(e) =>
                    setForm({ ...form, pdfSourceType: 'external', externalPdfUrl: e.target.value })
                  }
                  placeholder="https://official-board.gov.in/papers/sample.pdf"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  If the remote board restricts iframe/CORS embedding, OMRWallah cleanly displays an
                  authorized &ldquo;Open PDF in New Tab&rdquo; link without bypassing restrictions.
                </p>
              </div>
            )}

            {/* Rights, Copyright & Redistribution Metadata */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Copyright Ownership <span className="text-red-600">*</span>
              </label>
              <select
                value={form.copyrightOwnership || 'third_party_exam_body'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    copyrightOwnership: e.target.value as CopyrightOwnership,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="omrwallah_original">OMRWallah Original (Mock / Sample / Practice)</option>
                <option value="public_domain_official">Public Domain / Official Open Release</option>
                <option value="third_party_exam_body">Third-Party Examination Body (CBSE/NTA/SSC/etc.)</option>
                <option value="third_party_publisher">Third-Party Publisher / Author</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Official Source URL (Exam Board Portal) <span className="text-red-600">*</span>
              </label>
              <input
                type="url"
                value={form.officialSourceUrl || ''}
                onChange={(e) => setForm({ ...form, officialSourceUrl: e.target.value })}
                placeholder="https://ctet.nic.in/"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                License / Authorization Type <span className="text-red-600">*</span>
              </label>
              <select
                value={form.licenseType || 'unverified'}
                onChange={(e) =>
                  setForm({ ...form, licenseType: e.target.value as ContentLicenseType })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="unverified">Unverified (Blocks Public Publish for Third-Party)</option>
                <option value="original_omrwallah">Original OMRWallah Content</option>
                <option value="written_permission">Written Permission from Rights Holder</option>
                <option value="open_license_cc">Open License (e.g., Creative Commons)</option>
                <option value="government_public_notice">Official Public Release / Notification</option>
                <option value="official_link_only">Official Portal Link Only (No PDF Mirroring)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Redistribution Permission <span className="text-red-600">*</span>
              </label>
              <select
                value={form.redistributionPermission || 'official_link_only'}
                onChange={(e) => {
                  const nextPerm = e.target.value as RedistributionPermission;
                  setForm({
                    ...form,
                    redistributionPermission: nextPerm,
                    allowPdfDownload:
                      nextPerm !== 'allowed_with_attribution' ? false : form.allowPdfDownload,
                  });
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="allowed_with_attribution">Allowed with Attribution</option>
                <option value="official_link_only">Official Source Link Only (No Hosted PDF)</option>
                <option value="not_permitted">Not Permitted (Blocks Public Publish)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Permission Evidence / Authorization Reference <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={form.permissionEvidence || ''}
                onChange={(e) => setForm({ ...form, permissionEvidence: e.target.value })}
                placeholder="e.g., Written permission ref #..., official public notice URL, or 'Original OMRWallah content'"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="md:col-span-2 flex items-center gap-2.5">
              <input
                id="allow-download"
                type="checkbox"
                disabled={
                  pdfInputMode === 'none' ||
                  form.redistributionPermission !== 'allowed_with_attribution'
                }
                checked={form.allowPdfDownload}
                onChange={(e) => setForm({ ...form, allowPdfDownload: e.target.checked })}
                className="w-4 h-4 accent-[#1E1B4B] rounded disabled:opacity-40"
              />
              <label htmlFor="allow-download" className="text-xs font-semibold text-slate-700">
                Allow students to download this PDF (enabled ONLY when redistribution is authorized)
              </label>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Source Attribution &amp; Copyright Note
              </label>
              <textarea
                rows={2}
                value={form.sourceAttribution || ''}
                onChange={(e) => setForm({ ...form, sourceAttribution: e.target.value })}
                placeholder="State official board attribution or demonstration notice clearly."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Lazy PDF Preview inside Admin Editor */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">PDF Preview &amp; Metadata Check</h3>
                <p className="text-xs text-slate-500">
                  PDF.js loads on demand only when preview is opened.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfPreview((p) => !p)}
                disabled={!activePdfUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Eye className="w-3.5 h-3.5" />
                {showPdfPreview ? 'Hide PDF Preview' : 'Load PDF Preview'}
              </button>
            </div>

            {showPdfPreview && activePdfUrl && (
              <div className="h-[520px]">
                <Suspense
                  fallback={
                    <div className="h-full flex items-center justify-center bg-slate-100 rounded-xl text-xs text-slate-600">
                      Loading PDF.js viewer…
                    </div>
                  }
                >
                  <LazyPdfViewer
                    src={activePdfUrl}
                    title={form.title || 'Draft PDF Preview'}
                    allowDownload={form.allowPdfDownload}
                    downloadFileName={form.pdfFileName || `${form.slug || 'paper'}.pdf`}
                    externalFallbackUrl={form.externalPdfUrl || form.officialSourceUrl}
                    onDocumentMeta={({ numPages }) =>
                      setForm((prev) => ({ ...prev, pdfPageCount: numPages }))
                    }
                    className="h-full"
                  />
                </Suspense>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Answer Key Management */}
      {activeTab === 'answerKey' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Answer Key Management ({liveValidation.configuredCount} / {form.totalQuestions}{' '}
                configured)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Supports single or multiple accepted answers, dropped questions, custom bonus marks,
                paper-code matching, and Bulk Text / CSV / JSON imports.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'grid', label: 'Manual Grid' },
                  { id: 'bulk', label: 'Bulk Text' },
                  { id: 'csv', label: 'CSV Import' },
                  { id: 'json', label: 'JSON Import' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setImportMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    importMode === m.id
                      ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Paper code & source metadata */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Answer Key Paper Code (must match Booklet Code)
              </label>
              <input
                type="text"
                value={form.answerKeyPaperCode || ''}
                onChange={(e) => setForm({ ...form, answerKeyPaperCode: e.target.value })}
                placeholder={form.paperCode || 'e.g. SET-A'}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
              {form.paperCode &&
                form.answerKeyPaperCode &&
                form.paperCode.trim().toLowerCase() !==
                  form.answerKeyPaperCode.trim().toLowerCase() && (
                  <p className="text-[11px] text-amber-800 mt-1 font-medium">
                    Warning: Paper code ({form.paperCode}) differs from answer key code (
                    {form.answerKeyPaperCode}).
                  </p>
                )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Official Answer Key Source URL
              </label>
              <input
                type="url"
                value={form.answerKeySourceUrl || ''}
                onChange={(e) => setForm({ ...form, answerKeySourceUrl: e.target.value })}
                placeholder="https://ctet.nic.in/"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Bulk Text Import */}
          {importMode === 'bulk' && (
            <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-slate-800">
                Bulk Text Entry ({form.optionsCount === 5 ? 'Options A–E' : 'Options A–D'}) —
                Format:{' '}
                <code>
                  {form.optionsCount === 5
                    ? '1:A, 2:E, 3:A|E, 4:ALL, 5:DELETED'
                    : '1:A, 2:B|C, 3:ALL, 4:DROPPED'}
                </code>{' '}
                (<code>ALL</code> selects all {optionLabels.join('|')}; <code>DROPPED</code>/
                <code>DELETED</code>/<code>BONUS</code> marks bonus/deleted)
              </div>
              <textarea
                rows={6}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={
                  form.optionsCount === 5
                    ? '1:A, 2:E, 3:A|E, 4:B|E, 5:ALL, 6:DELETED\n7:C\n8:E'
                    : '1:A, 2:B, 3:C|D, 4:DROPPED\n5:A\n6:B'
                }
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleApplyBulkText}
                className="px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold"
              >
                Apply Bulk Answer Key
              </button>
            </div>
          )}

          {/* CSV Import */}
          {importMode === 'csv' && (
            <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-800">
                  CSV Columns: <code>questionNo,acceptedAnswers,isDropped,bonusMarks,subject,explanation</code>
                </div>
                <label className="text-xs font-semibold text-[#1E1B4B] underline cursor-pointer">
                  Load .csv file
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => handleCsvOrJsonFile(e, 'csv')}
                    className="hidden"
                  />
                </label>
              </div>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={
                  form.optionsCount === 5
                    ? 'questionNo,acceptedAnswers,isDropped,bonusMarks,subject,explanation\n1,E,false,,General Studies,None of the above\n2,A|E,false,,Mathematics,Both A and E accepted\n3,ALL,false,,Science,All options A-E accepted\n4,DELETED,true,1,Science,Question deleted'
                    : 'questionNo,acceptedAnswers,isDropped,bonusMarks,subject,explanation\n1,A,false,,Mathematics,Direct formula\n2,B|C,false,,Science,Both options accepted\n3,,true,1,Science,Question cancelled'
                }
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleApplyCsvImport}
                className="px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold"
              >
                Import CSV Answer Key
              </button>
            </div>
          )}

          {/* JSON Import */}
          {importMode === 'json' && (
            <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-800">
                  JSON Array or Map (e.g.{' '}
                  <code>
                    [{form.optionsCount === 5
                      ? '{"questionNo":1,"acceptedAnswers":["A","E"]}'
                      : '{"questionNo":1,"acceptedAnswers":["A","C"]}'}]
                  </code>{' '}
                  or{' '}
                  <code>
                    {form.optionsCount === 5
                      ? '{"1":"E","2":"A|E","3":"ALL","4":"DELETED"}'
                      : '{"1":"A","2":"DROPPED"}'}
                  </code>
                  )
                </div>
                <label className="text-xs font-semibold text-[#1E1B4B] underline cursor-pointer">
                  Load .json file
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => handleCsvOrJsonFile(e, 'json')}
                    className="hidden"
                  />
                </label>
              </div>
              <textarea
                rows={6}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                placeholder={
                  form.optionsCount === 5
                    ? '[{"questionNo":1,"acceptedAnswers":["E"],"isDropped":false,"explanation":""}]'
                    : '[{"questionNo":1,"acceptedAnswers":["A"],"isDropped":false,"explanation":""}]'
                }
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleApplyJsonImport}
                className="px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold"
              >
                Import JSON Answer Key
              </button>
            </div>
          )}

          {/* Manual Grid */}
          {importMode === 'grid' && (
            <div className="space-y-3">
              {totalKeyPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 font-medium tabular-nums">
                    Showing Q{keyStartQ}–Q{keyEndQ} of {form.totalQuestions}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {Array.from({ length: totalKeyPages }, (_, idx) => idx + 1).map((pg) => (
                      <button
                        key={pg}
                        type="button"
                        onClick={() => setKeyPage(pg)}
                        className={`px-2.5 py-1 rounded-md font-semibold tabular-nums ${
                          safeKeyPage === pg
                            ? 'bg-[#1E1B4B] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {(pg - 1) * KEYS_PER_PAGE + 1}–
                        {Math.min(form.totalQuestions, pg * KEYS_PER_PAGE)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                      <th className="py-2.5 px-3 w-14">Q#</th>
                      <th className="py-2.5 px-3">Accepted Answer(s)</th>
                      <th className="py-2.5 px-3 w-24">Dropped</th>
                      <th className="py-2.5 px-3 w-28">Bonus Marks</th>
                      <th className="py-2.5 px-3">Explanation (Optional)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Array.from(
                      { length: keyEndQ - keyStartQ + 1 },
                      (_, i) => keyStartQ + i
                    ).map((qNo) => {
                      const entry = form.answerKey[qNo] || {
                        questionNo: qNo,
                        acceptedAnswers: [],
                        isDropped: false,
                      };
                      const missing = !entry.isDropped && entry.acceptedAnswers.length === 0;
                      return (
                        <tr
                          key={qNo}
                          className={missing ? 'bg-amber-50/40' : 'hover:bg-slate-50/50'}
                        >
                          <td className="py-2 px-3 font-bold text-slate-900 tabular-nums">
                            Q{qNo}
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-1.5">
                              {optionLabels.map((opt) => {
                                const selected = entry.acceptedAnswers.includes(opt);
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    disabled={entry.isDropped}
                                    onClick={() => toggleAnswerOption(qNo, opt)}
                                    className={`w-7 h-7 rounded-full text-xs font-bold border transition-colors ${
                                      entry.isDropped
                                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                        : selected
                                        ? 'bg-emerald-700 text-white border-emerald-700'
                                        : 'bg-white text-slate-700 border-slate-300 hover:border-emerald-600'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                disabled={entry.isDropped}
                                onClick={() => {
                                  const allSelected = optionLabels.every((opt) =>
                                    entry.acceptedAnswers.includes(opt)
                                  );
                                  updateAnswerEntry(qNo, {
                                    acceptedAnswers: allSelected ? [] : [...optionLabels],
                                  });
                                }}
                                title={`Toggle all options (${optionLabels.join('|')}) as accepted`}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                                  entry.isDropped
                                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                    : optionLabels.every((opt) => entry.acceptedAnswers.includes(opt))
                                    ? 'bg-indigo-700 text-white border-indigo-700'
                                    : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-500'
                                }`}
                              >
                                All
                              </button>
                              {entry.acceptedAnswers.length > 1 && (
                                <span className="text-[10px] font-semibold text-emerald-700 ml-1">
                                  {optionLabels.every((opt) => entry.acceptedAnswers.includes(opt))
                                    ? `All (${optionLabels.join('|')})`
                                    : 'Multi-key'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={entry.isDropped}
                                onChange={(e) =>
                                  updateAnswerEntry(qNo, { isDropped: e.target.checked })
                                }
                                className="w-3.5 h-3.5 accent-amber-600"
                              />
                              <span className="text-slate-700">Dropped</span>
                            </label>
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              step="0.25"
                              min={0}
                              placeholder="Default"
                              disabled={!entry.isDropped}
                              value={entry.bonusMarks ?? ''}
                              onChange={(e) =>
                                updateAnswerEntry(qNo, {
                                  bonusMarks:
                                    e.target.value === '' ? undefined : parseFloat(e.target.value),
                                })
                              }
                              className="w-20 px-2 py-1 border border-slate-300 rounded text-xs tabular-nums disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={entry.explanation || ''}
                              onChange={(e) =>
                                updateAnswerEntry(qNo, { explanation: e.target.value })
                              }
                              placeholder="Short solution note..."
                              className="w-full px-2.5 py-1 border border-slate-200 rounded text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SEO & Publishing Workflow */}
      {activeTab === 'seo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* SEO Fields */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
              SEO Metadata &amp; URL Slug
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL Slug <span className="text-red-600">*</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-mono shrink-0">
                  /pyq/{form.examSlug}/
                </span>
                <input
                  type="text"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: sanitizeSlugInput(e.target.value) })}
                  onBlur={(e) => setForm((prev) => ({ ...prev, slug: slugifyText(e.target.value) }))}
                  placeholder={slugifyText(form.title || 'paper-slug')}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SEO Title</label>
              <input
                type="text"
                value={form.seoTitle}
                onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                placeholder="Unique page title (50–65 chars recommended)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Meta Description
              </label>
              <textarea
                rows={3}
                value={form.metaDescription}
                onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
                placeholder="Concise, unique summary for Google Search results (130–160 chars)."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Canonical Path
              </label>
              <input
                type="text"
                value={form.canonicalPath || `/pyq/${form.examSlug}/${form.slug || slugifyText(form.title)}`}
                onChange={(e) => setForm({ ...form, canonicalPath: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="CTET, Teaching, PYQ, Free OMR Practice"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Featured Image Path (Optional)
              </label>
              <input
                type="text"
                value={form.featuredImage || ''}
                onChange={(e) => setForm({ ...form, featuredImage: e.target.value })}
                placeholder="/og-image.png"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Pre-Publication Validation & Immutable Version History */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Pre-Publish Validation</h2>

              {liveValidation.valid ? (
                <div className="p-3.5 rounded-lg bg-green-50 border border-green-200 flex items-start gap-2.5 text-xs text-green-900">
                  <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Ready for Publication</div>
                    <p className="mt-0.5">
                      All {form.totalQuestions} questions have valid answer keys or dropped-question
                      rules, and scoring configuration is valid.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 space-y-2 text-xs text-red-900">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                    Publication Blocked ({liveValidation.errors.length} issue
                    {liveValidation.errors.length === 1 ? '' : 's'})
                  </div>
                  <ul className="list-disc pl-5 space-y-1">
                    {liveValidation.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {liveValidation.warnings.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5 text-xs text-amber-900">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                    Advisory Warnings
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {liveValidation.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handlePublishClick}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold"
                >
                  <Globe className="w-4 h-4" />
                  Publish Immutable Snapshot
                </button>

                {savedRecord?.status === 'published' && (
                  <button
                    type="button"
                    onClick={() => {
                      onUnpublish(savedRecord.id);
                      setForm((prev) => ({ ...prev, status: 'draft' }));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-amber-300 text-amber-900 hover:bg-amber-50 text-xs font-semibold"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Unpublish
                  </button>
                )}

                {savedRecord && savedRecord.status !== 'archived' && (
                  <button
                    type="button"
                    onClick={() => {
                      onArchive(savedRecord.id);
                      setForm((prev) => ({ ...prev, status: 'archived' }));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    Archive
                  </button>
                )}
              </div>
            </div>

            {/* Immutable Version History */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <History className="w-4 h-4 text-[#1E1B4B]" />
                Immutable Version History
              </div>
              {!savedRecord || savedRecord.versions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No published versions yet. Publishing creates immutable snapshot <code>v1</code>.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {[...savedRecord.versions].reverse().map((v) => (
                    <div
                      key={v.versionNumber}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span>Version v{v.versionNumber}</span>
                        <span className="text-[11px] font-normal text-slate-500 tabular-nums">
                          {new Date(v.publishedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-slate-600 mt-1">
                        {v.totalQuestions} Qs • {v.totalMarks} Marks • +{v.marksPerCorrect}/-
                        {Math.abs(v.negativeMarks)} • {v.durationMinutes} min
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Published by {v.publishedByEmail || v.publishedByUid}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {showPaperPreviewModal && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-xl border border-slate-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="font-bold text-slate-900">Paper Publication Preview</div>
              <button
                type="button"
                onClick={() => setShowPaperPreviewModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              {(form.isDemonstration || form.paperType === 'demonstration') && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold">
                  DEMONSTRATION / SAMPLE — NOT AN OFFICIAL PYQ
                </div>
              )}
              <div>
                <div className="text-xs font-semibold text-[#1E1B4B] uppercase">
                  {form.examName} • {form.year} • {form.language} • FREE
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  {form.title || '(Untitled Paper)'}
                </h3>
                {form.hindiTitle && <p className="text-xs text-slate-500 mt-0.5">{form.hindiTitle}</p>}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Questions</div>
                  <div className="font-bold text-slate-900 tabular-nums">{form.totalQuestions}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Options</div>
                  <div className="font-bold text-slate-900 tabular-nums">
                    {form.optionsCount === 5 ? '5 (A–E)' : '4 (A–D)'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Max Marks</div>
                  <div className="font-bold text-slate-900 tabular-nums">{form.totalMarks}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Duration</div>
                  <div className="font-bold text-slate-900 tabular-nums">
                    {form.durationMinutes} min
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Marking</div>
                  <div className="font-bold text-slate-900 tabular-nums">
                    +{form.marksPerCorrect} / -{Math.abs(form.negativeMarks)}
                  </div>
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-800 mb-1.5">Sections</div>
                <div className="space-y-1 text-xs text-slate-700">
                  {form.sections.map((s) => (
                    <div key={s.id} className="flex justify-between py-1 border-b border-slate-100">
                      <span>{s.name}</span>
                      <span className="tabular-nums text-slate-500">
                        Q{s.startQ}–Q{s.endQ} (+{s.marksPerCorrect ?? form.marksPerCorrect}/-
                        {Math.abs(s.negativeMarks ?? form.negativeMarks)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="text-xs text-slate-600">
                <strong>Validation:</strong>{' '}
                {liveValidation.valid
                  ? 'Passed — ready to publish.'
                  : `${liveValidation.errors.length} blocking issue(s) remaining.`}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
