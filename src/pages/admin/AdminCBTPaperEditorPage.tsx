import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Save,
  Globe,
  Undo2,
  Archive,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Search,
  Database,
  PenLine,
  Upload,
  CheckCircle2,
  AlertCircle,
  Eye,
  X,
  Layers,
} from 'lucide-react';
import { CategoryRecord, ExamRecord } from '../../types/admin';
import {
  BulkImportFormat,
  CBTPaperQuestionSnapshot,
  CBTPaperRecord,
  CBTPaperSectionConfig,
  QuestionBankRecord,
  QuestionDifficulty,
  QuestionType,
} from '../../types/cbt';
import {
  ContentLicenseType,
  CopyrightOwnership,
  DroppedQuestionPolicy,
  PaperLanguage,
  PaperType,
  RedistributionPermission,
} from '../../types/pyq';
import { slugifyText } from '../../services/adminDataService';
import { listQuestions } from '../../services/questionBankService';
import {
  snapshotQuestionForCBTPaper,
  validateCBTPaperBeforePublish,
} from '../../services/cbtDataService';
import { previewQuestionsImport } from '../../utils/bulkImportEngine';

interface AdminCBTPaperEditorPageProps {
  existingPaper: CBTPaperRecord | null;
  categories: CategoryRecord[];
  exams: ExamRecord[];
  onBack: () => void;
  onSaveDraft: (
    input: Omit<
      CBTPaperRecord,
      'id' | 'createdAt' | 'updatedAt' | 'currentVersion' | 'versions' | 'status'
    > & { id?: string }
  ) => CBTPaperRecord;
  onPublish: (paperId: string) => { ok: boolean; errors?: string[] };
  onUnpublish: (paperId: string) => void;
  onArchive: (paperId: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type EditorTab = 'config' | 'questions' | 'seo' | 'publish';
type AddMode = 'none' | 'bank' | 'manual' | 'import';

function buildInitialState(
  existing: CBTPaperRecord | null,
  exams: ExamRecord[],
  categories: CategoryRecord[]
) {
  const defaultExam = exams.find((e) => e.slug === 'ssc-cgl') || exams[0];
  if (existing) {
    return {
      id: existing.id,
      title: existing.title,
      hindiTitle: existing.hindiTitle,
      englishTitle: existing.englishTitle,
      categoryId: existing.categoryId,
      examId: existing.examId,
      paperType: existing.paperType,
      isDemonstration: existing.isDemonstration,
      year: existing.year,
      examDate: existing.examDate,
      shift: existing.shift,
      paperCode: existing.paperCode,
      language: existing.language,
      durationMinutes: existing.durationMinutes,
      marksPerCorrect: existing.marksPerCorrect,
      negativeMarks: existing.negativeMarks,
      droppedPolicy: existing.droppedPolicy,
      sections: existing.sections.map((s) => ({ ...s })),
      instructionsText: existing.instructions.join('\n'),
      officialSourceUrl: existing.officialSourceUrl,
      sourceAttribution: existing.sourceAttribution,
      copyrightOwnership: (existing.copyrightOwnership ||
        (existing.isDemonstration || existing.paperType !== 'pyq'
          ? 'omrwallah_original'
          : 'third_party_exam_body')) as CopyrightOwnership,
      permissionEvidence: existing.permissionEvidence || '',
      licenseType: (existing.licenseType ||
        (existing.isDemonstration || existing.paperType !== 'pyq'
          ? 'original_omrwallah'
          : 'unverified')) as ContentLicenseType,
      redistributionPermission: (existing.redistributionPermission ||
        (existing.isDemonstration || existing.paperType !== 'pyq'
          ? 'allowed_with_attribution'
          : 'official_link_only')) as RedistributionPermission,
      questions: existing.questions.map((q) => ({
        ...q,
        options: q.options.map((o) => ({ ...o })),
        correctAnswers: [...q.correctAnswers],
      })),
      slug: existing.slug,
      seoTitle: existing.seoTitle,
      metaDescription: existing.metaDescription,
      tagsText: (existing.tags || []).join(', '),
      featuredImage: existing.featuredImage || '/og-image.png',
    };
  }

  return {
    id: undefined as string | undefined,
    title: '',
    hindiTitle: '',
    englishTitle: '',
    categoryId: defaultExam?.categoryId || categories[0]?.id || '',
    examId: defaultExam?.id || '',
    paperType: 'mock' as PaperType,
    isDemonstration: false,
    year: new Date().getFullYear(),
    examDate: '',
    shift: 'Shift 1',
    paperCode: '',
    language: 'Bilingual' as PaperLanguage,
    durationMinutes: 60,
    marksPerCorrect: 2,
    negativeMarks: -0.5,
    droppedPolicy: 'bonus_all' as DroppedQuestionPolicy,
    sections: [
      {
        id: 'sec-1',
        name: 'General Section',
        subject: 'General',
        startQ: 1,
        endQ: 1,
        marksPerCorrect: 2,
        negativeMarks: -0.5,
      },
    ] as CBTPaperSectionConfig[],
    instructionsText: [
      'Each question carries positive marks as configured per section.',
      'Use Save & Next to record your answer and proceed.',
      'Use Mark for Review & Next to flag any question for later review.',
    ].join('\n'),
    officialSourceUrl: '',
    sourceAttribution: '',
    copyrightOwnership: 'omrwallah_original' as CopyrightOwnership,
    permissionEvidence: 'Original practice CBT content authored for OMRWallah.',
    licenseType: 'original_omrwallah' as ContentLicenseType,
    redistributionPermission: 'allowed_with_attribution' as RedistributionPermission,
    questions: [] as CBTPaperQuestionSnapshot[],
    slug: '',
    seoTitle: '',
    metaDescription: '',
    tagsText: 'CBT, Online Practice, Free Mock',
    featuredImage: '/og-image.png',
  };
}

export const AdminCBTPaperEditorPage: React.FC<AdminCBTPaperEditorPageProps> = ({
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
  const [activeTab, setActiveTab] = useState<EditorTab>('config');
  const [form, setForm] = useState(() => buildInitialState(existingPaper, exams, categories));
  const [savedRecord, setSavedRecord] = useState<CBTPaperRecord | null>(existingPaper);
  const [addMode, setAddMode] = useState<AddMode>('none');
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Question Bank picker state
  const [bankSearch, setBankSearch] = useState('');
  const [bankExamFilter, setBankExamFilter] = useState<string>('all');
  const [bankSubjectFilter, setBankSubjectFilter] = useState<string>('all');
  const [bankDiffFilter, setBankDiffFilter] = useState<QuestionDifficulty | 'All'>('All');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    form.sections[0]?.id || 'sec-1'
  );

  // Manual quick-add state
  const [manualQ, setManualQ] = useState({
    subject: form.sections[0]?.subject || 'General',
    topic: '',
    questionEn: '',
    questionHi: '',
    questionType: 'single_correct' as QuestionType,
    optAEn: '',
    optAHi: '',
    optBEn: '',
    optBHi: '',
    optCEn: '',
    optCHi: '',
    optDEn: '',
    optDHi: '',
    optEEn: '',
    optEHi: '',
    correctAnswers: ['A'] as string[],
    explanationEn: '',
    explanationHi: '',
    difficulty: 'Medium' as QuestionDifficulty,
  });

  // Bulk import into paper state
  const [importFmt, setImportFmt] = useState<BulkImportFormat>('csv');
  const [importRaw, setImportRaw] = useState('');
  const [importXlsx, setImportXlsx] = useState<Uint8Array | null>(null);
  const [importPreviewResult, setImportPreviewResult] = useState<ReturnType<
    typeof previewQuestionsImport
  > | null>(null);

  const selectedExam = useMemo(
    () => exams.find((e) => e.id === form.examId) || exams[0],
    [exams, form.examId]
  );

  const bankQuestions = useMemo(() => listQuestions(), []);
  const bankSubjects = useMemo(
    () => Array.from(new Set(bankQuestions.map((q) => q.subject).filter(Boolean))).sort(),
    [bankQuestions]
  );

  const filteredBank = useMemo(() => {
    return listQuestions({
      examId: bankExamFilter,
      subject: bankSubjectFilter,
      difficulty: bankDiffFilter,
      search: bankSearch,
    });
  }, [bankExamFilter, bankSubjectFilter, bankDiffFilter, bankSearch]);

  const computedTotalQuestions = form.questions.length;
  const computedTotalMarks = useMemo(
    () =>
      Number(
        form.questions
          .reduce((sum, q) => sum + (Number.isFinite(q.marks) ? q.marks : form.marksPerCorrect), 0)
          .toFixed(2)
      ),
    [form.questions, form.marksPerCorrect]
  );

  const syncSectionsToQuestions = (
    questions: CBTPaperQuestionSnapshot[],
    sections: CBTPaperSectionConfig[]
  ): CBTPaperSectionConfig[] => {
    if (sections.length === 0 || questions.length === 0) return sections;
    if (sections.length === 1) {
      return [{ ...sections[0], startQ: 1, endQ: questions.length }];
    }
    return sections;
  };

  const renumberQuestions = (list: CBTPaperQuestionSnapshot[]): CBTPaperQuestionSnapshot[] =>
    list.map((q, idx) => ({ ...q, questionNo: idx + 1 }));

  const buildDraftPayload = (): Omit<
    CBTPaperRecord,
    'id' | 'createdAt' | 'updatedAt' | 'currentVersion' | 'versions' | 'status'
  > & { id?: string } => {
    const exam = selectedExam || exams[0];
    const cleanSlug = slugifyText(form.slug || form.title || `${exam?.slug || 'cbt'}-${form.year}`);
    const canonicalPath = `/cbt/${exam?.slug || 'exam'}/${cleanSlug}`;
    const renumbered = renumberQuestions(form.questions);
    const negSigned =
      form.negativeMarks > 0 ? -Math.abs(form.negativeMarks) : form.negativeMarks;

    return {
      id: form.id,
      title: form.title.trim(),
      hindiTitle: form.hindiTitle.trim(),
      englishTitle: form.englishTitle.trim() || form.title.trim(),
      categoryId: exam?.categoryId || form.categoryId,
      examId: exam?.id || form.examId,
      examSlug: exam?.slug || 'exam',
      examName: exam?.name || 'Exam',
      paperType: form.paperType,
      isDemonstration: Boolean(form.isDemonstration || form.paperType === 'demonstration'),
      year: Number(form.year) || new Date().getFullYear(),
      examDate: form.examDate.trim(),
      shift: form.shift.trim(),
      paperCode: form.paperCode.trim(),
      language: form.language,
      examMode: 'cbt',
      totalQuestions: renumbered.length,
      totalMarks: computedTotalMarks,
      durationMinutes: Number(form.durationMinutes) || 60,
      marksPerCorrect: Number(form.marksPerCorrect) || 2,
      negativeMarks: negSigned === 0 ? 0 : negSigned,
      droppedPolicy: form.droppedPolicy,
      sections: syncSectionsToQuestions(renumbered, form.sections),
      instructions: form.instructionsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      officialSourceUrl: form.officialSourceUrl.trim(),
      sourceAttribution: form.sourceAttribution.trim(),
      copyrightOwnership: form.copyrightOwnership,
      permissionEvidence: form.permissionEvidence.trim(),
      licenseType: form.licenseType,
      redistributionPermission: form.redistributionPermission,
      questions: renumbered,
      slug: cleanSlug,
      seoTitle:
        form.seoTitle.trim() ||
        `${form.title.trim() || 'CBT Practice Paper'} — Free Online CBT | OMRWallah`,
      metaDescription:
        form.metaDescription.trim() ||
        `Attempt ${form.title.trim() || 'this CBT exam'} online for free with authentic Indian CBT interface, 5-state palette, bilingual support, and instant scorecard.`,
      tags: form.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      featuredImage: form.featuredImage.trim() || '/og-image.png',
      canonicalPath,
    };
  };

  const liveValidation = useMemo(() => {
    const payload = buildDraftPayload();
    const candidate: CBTPaperRecord = {
      ...payload,
      id: payload.id || 'preview',
      status: savedRecord?.status || 'draft',
      currentVersion: savedRecord?.currentVersion || 0,
      versions: savedRecord?.versions || [],
      createdAt: savedRecord?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return validateCBTPaperBeforePublish(candidate);
  }, [form, selectedExam, savedRecord, computedTotalMarks]);

  const handleSave = (): CBTPaperRecord => {
    const saved = onSaveDraft(buildDraftPayload());
    setSavedRecord(saved);
    setForm((prev) => ({ ...prev, id: saved.id, slug: saved.slug }));
    return saved;
  };

  const handleSaveAndPublish = () => {
    const saved = handleSave();
    const res = onPublish(saved.id);
    if (res.ok) {
      setSavedRecord((prev) => (prev ? { ...prev, status: 'published' } : prev));
    }
  };

  // Add from Central Question Bank (clones detached snapshot)
  const handleAddFromBank = (q: QuestionBankRecord) => {
    const sec =
      form.sections.find((s) => s.id === selectedSectionId) || form.sections[0];
    const snap = snapshotQuestionForCBTPaper(q, form.questions.length + 1, sec?.id || 'sec-1', {
      marks: sec?.marksPerCorrect ?? form.marksPerCorrect,
      negativeMarks: sec?.negativeMarks ?? form.negativeMarks,
    });
    setForm((prev) => {
      const nextQs = renumberQuestions([...prev.questions, snap]);
      return {
        ...prev,
        questions: nextQs,
        sections: syncSectionsToQuestions(nextQs, prev.sections),
      };
    });
    showToast(`Added detached snapshot of ${q.id} as Q${form.questions.length + 1}.`, 'success');
  };

  // Add Manual Question directly into paper
  const handleAddManual = () => {
    if (!manualQ.questionEn.trim() && !manualQ.questionHi.trim()) {
      showToast('Enter question text in English or Hindi.', 'error');
      return;
    }
    const opts =
      manualQ.questionType === 'true_false'
        ? [
            { label: 'A', textEn: 'True', textHi: 'सत्य' },
            { label: 'B', textEn: 'False', textHi: 'असत्य' },
          ]
        : [
            { label: 'A', textEn: manualQ.optAEn.trim(), textHi: manualQ.optAHi.trim() },
            { label: 'B', textEn: manualQ.optBEn.trim(), textHi: manualQ.optBHi.trim() },
            { label: 'C', textEn: manualQ.optCEn.trim(), textHi: manualQ.optCHi.trim() },
            { label: 'D', textEn: manualQ.optDEn.trim(), textHi: manualQ.optDHi.trim() },
            { label: 'E', textEn: manualQ.optEEn.trim(), textHi: manualQ.optEHi.trim() },
          ].filter((o) => o.textEn || o.textHi);

    if (opts.length < 2) {
      showToast('Enter at least 2 options.', 'error');
      return;
    }
    const validOptLabels = new Set(opts.map((o) => o.label));
    const filteredCorrect = manualQ.correctAnswers.filter((a) => validOptLabels.has(a));
    if (filteredCorrect.length === 0) {
      showToast('Select at least one valid correct answer from the entered options.', 'error');
      return;
    }

    const sec = form.sections.find((s) => s.id === selectedSectionId) || form.sections[0];
    const snap: CBTPaperQuestionSnapshot = {
      questionNo: form.questions.length + 1,
      sectionId: sec?.id || 'sec-1',
      subject: manualQ.subject.trim() || sec?.subject || 'General',
      topic: manualQ.topic.trim() || 'General',
      chapter: '',
      questionEn: manualQ.questionEn.trim(),
      questionHi: manualQ.questionHi.trim(),
      questionType: manualQ.questionType,
      options: opts,
      correctAnswers: filteredCorrect,
      isDropped: false,
      explanationEn: manualQ.explanationEn.trim(),
      explanationHi: manualQ.explanationHi.trim(),
      difficulty: manualQ.difficulty,
      marks: sec?.marksPerCorrect ?? form.marksPerCorrect,
      negativeMarks: sec?.negativeMarks ?? form.negativeMarks,
    };

    setForm((prev) => {
      const nextQs = renumberQuestions([...prev.questions, snap]);
      return {
        ...prev,
        questions: nextQs,
        sections: syncSectionsToQuestions(nextQs, prev.sections),
      };
    });

    setManualQ({
      ...manualQ,
      questionEn: '',
      questionHi: '',
      optAEn: '',
      optAHi: '',
      optBEn: '',
      optBHi: '',
      optCEn: '',
      optCHi: '',
      optDEn: '',
      optDHi: '',
      optEEn: '',
      optEHi: '',
      correctAnswers: ['A'],
      explanationEn: '',
      explanationHi: '',
    });
    showToast(`Added manual question Q${form.questions.length + 1} to CBT paper.`, 'success');
  };

  // Bulk import directly into CBT paper (with preview!)
  const handleRunPaperImportPreview = () => {
    const res = previewQuestionsImport({
      format: importFmt,
      rawText: importRaw,
      xlsxBuffer: importXlsx || undefined,
      exams,
      defaultExam: selectedExam,
      existingQuestions: [],
    });
    setImportPreviewResult(res);
  };

  const handleAppendImportedToPaper = () => {
    if (!importPreviewResult || importPreviewResult.validRows.length === 0) return;
    const sec = form.sections.find((s) => s.id === selectedSectionId) || form.sections[0];
    const appended: CBTPaperQuestionSnapshot[] = importPreviewResult.validRows
      .filter((r) => Boolean(r.data))
      .map((r, idx) => {
        const d = r.data!;
        return {
          questionNo: form.questions.length + idx + 1,
          sectionId: sec?.id || 'sec-1',
          subject: d.subject || sec?.subject || 'General',
          topic: d.topic || 'General',
          chapter: d.chapter || '',
          questionEn: d.questionEn,
          questionHi: d.questionHi,
          questionType: d.questionType,
          answerType: d.answerType,
          isBonus: d.isBonus || undefined,
          options: d.options.map((o) => ({ ...o })),
          correctAnswers: [...d.correctAnswers],
          isDropped: false,
          explanationEn: d.explanationEn,
          explanationHi: d.explanationHi,
          difficulty: d.difficulty,
          marks: d.marks || sec?.marksPerCorrect || form.marksPerCorrect,
          negativeMarks:
            typeof d.negativeMarks === 'number'
              ? d.negativeMarks
              : sec?.negativeMarks ?? form.negativeMarks,
        };
      });

    setForm((prev) => {
      const nextQs = renumberQuestions([...prev.questions, ...appended]);
      return {
        ...prev,
        questions: nextQs,
        sections: syncSectionsToQuestions(nextQs, prev.sections),
      };
    });
    setImportPreviewResult(null);
    setImportRaw('');
    setImportXlsx(null);
    setAddMode('none');
    showToast(`Appended ${appended.length} validated question(s) into CBT paper.`, 'success');
  };

  const moveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= form.questions.length) return;
    const next = [...form.questions];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    setForm({ ...form, questions: renumberQuestions(next) });
  };

  const removeQuestion = (index: number) => {
    const next = renumberQuestions(form.questions.filter((_, i) => i !== index));
    setForm({
      ...form,
      questions: next,
      sections: syncSectionsToQuestions(next, form.sections),
    });
  };

  const toggleDropped = (index: number) => {
    const next = [...form.questions];
    next[index] = { ...next[index], isDropped: !next[index].isDropped };
    setForm({ ...form, questions: next });
  };

  const addSection = () => {
    const lastEnd = form.sections[form.sections.length - 1]?.endQ || 0;
    const nextIdx = form.sections.length + 1;
    setForm({
      ...form,
      sections: [
        ...form.sections,
        {
          id: `sec-${Date.now().toString(36)}`,
          name: `Section ${nextIdx}`,
          subject: `Subject ${nextIdx}`,
          startQ: lastEnd + 1,
          endQ: Math.max(lastEnd + 1, form.questions.length),
          marksPerCorrect: form.marksPerCorrect,
          negativeMarks: form.negativeMarks,
        },
      ],
    });
  };

  const autoDistributeSections = () => {
    if (form.sections.length === 0 || form.questions.length === 0) return;
    const perSec = Math.floor(form.questions.length / form.sections.length);
    let cursor = 1;
    const updated = form.sections.map((s, idx) => {
      const startQ = cursor;
      const endQ =
        idx === form.sections.length - 1 ? form.questions.length : cursor + Math.max(1, perSec) - 1;
      cursor = endQ + 1;
      return { ...s, startQ, endQ };
    });
    setForm({ ...form, sections: updated });
    showToast('Section question ranges synced to cover Q1..Q' + form.questions.length, 'info');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-1 p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            aria-label="Back to papers"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold text-slate-900">
                {savedRecord ? 'Edit CBT Paper' : 'Create CBT Paper'}
              </h1>
              {savedRecord && (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-bold uppercase">
                  {savedRecord.status} • v{savedRecord.currentVersion}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {computedTotalQuestions} Questions • {computedTotalMarks} Total Marks •{' '}
              {form.durationMinutes} min •{' '}
              {liveValidation.valid
                ? 'Ready to Publish'
                : `${liveValidation.errors.length} validation issue(s)`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreviewModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold"
          >
            <Eye size={14} /> Preview
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold"
          >
            <Save size={14} /> Save Draft
          </button>
          <button
            type="button"
            onClick={handleSaveAndPublish}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold"
          >
            <Globe size={14} /> Validate &amp; Publish
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'config', label: '1. Basic Info & Sections' },
            { id: 'questions', label: `2. Questions (${form.questions.length})` },
            { id: 'seo', label: '3. SEO & URL' },
            { id: 'publish', label: '4. Validation & Publishing' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === tab.id
                ? 'bg-[#1E1B4B] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Basic Info & Exam Config */}
      {activeTab === 'config' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
              Paper Identity &amp; Exam Mapping
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Paper Title *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., SSC CGL Tier-1 Pattern Demonstration CBT (24 Questions)"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">English Title</label>
                <input
                  type="text"
                  value={form.englishTitle}
                  onChange={(e) => setForm({ ...form, englishTitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Hindi Title</label>
                <input
                  type="text"
                  value={form.hindiTitle}
                  onChange={(e) => setForm({ ...form, hindiTitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Exam *</label>
                <select
                  value={form.examId}
                  onChange={(e) => {
                    const ex = exams.find((x) => x.id === e.target.value);
                    setForm({
                      ...form,
                      examId: e.target.value,
                      categoryId: ex?.categoryId || form.categoryId,
                    });
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Paper Type</label>
                  <select
                    value={form.paperType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        paperType: e.target.value as PaperType,
                        isDemonstration: e.target.value === 'demonstration' || form.isDemonstration,
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="mock">Mock Test</option>
                    <option value="pyq">Official PYQ</option>
                    <option value="practice">Practice Set</option>
                    <option value="demonstration">Demonstration / Sample</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Language</label>
                  <select
                    value={form.language}
                    onChange={(e) =>
                      setForm({ ...form, language: e.target.value as PaperLanguage })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Bilingual">Bilingual (EN + HI)</option>
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Year *</label>
                  <input
                    type="number"
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Paper Code</label>
                  <input
                    type="text"
                    value={form.paperCode}
                    onChange={(e) => setForm({ ...form, paperCode: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Shift</label>
                  <input
                    type="text"
                    value={form.shift}
                    onChange={(e) => setForm({ ...form, shift: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Duration (min) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.durationMinutes}
                    onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Default +Marks
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    value={form.marksPerCorrect}
                    onChange={(e) => setForm({ ...form, marksPerCorrect: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Default Negative
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    max="0"
                    value={form.negativeMarks}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setForm({ ...form, negativeMarks: v > 0 ? -v : v });
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
              <input
                type="checkbox"
                checked={form.isDemonstration}
                onChange={(e) => setForm({ ...form, isDemonstration: e.target.checked })}
              />
              Mark as Demonstration / Sample Paper (clearly displays "Not an Official PYQ" notice)
            </label>
          </div>

          {/* Sections Configuration */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
                  Sections &amp; Section-Wise Marking
                </h2>
                <p className="text-xs text-slate-500">
                  Question ranges must cover Q1..Q{Math.max(1, form.questions.length)} without overlap.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={autoDistributeSections}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
                >
                  Auto-Sync Ranges
                </button>
                <button
                  type="button"
                  onClick={addSection}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-[#1E1B4B] text-xs font-bold hover:bg-indigo-100"
                >
                  <Plus size={13} /> Add Section
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {form.sections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center p-3 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <input
                    type="text"
                    value={sec.name}
                    onChange={(e) => {
                      const next = [...form.sections];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setForm({ ...form, sections: next });
                    }}
                    placeholder="Section name"
                    className="col-span-2 sm:col-span-3 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="text"
                    value={sec.subject}
                    onChange={(e) => {
                      const next = [...form.sections];
                      next[idx] = { ...next[idx], subject: e.target.value };
                      setForm({ ...form, sections: next });
                    }}
                    placeholder="Subject"
                    className="col-span-2 sm:col-span-3 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                  <div className="sm:col-span-1">
                    <input
                      type="number"
                      min={1}
                      value={sec.startQ}
                      onChange={(e) => {
                        const next = [...form.sections];
                        next[idx] = { ...next[idx], startQ: Number(e.target.value) };
                        setForm({ ...form, sections: next });
                      }}
                      title="Start Q"
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <input
                      type="number"
                      min={1}
                      value={sec.endQ}
                      onChange={(e) => {
                        const next = [...form.sections];
                        next[idx] = { ...next[idx], endQ: Number(e.target.value) };
                        setForm({ ...form, sections: next });
                      }}
                      title="End Q"
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <input
                      type="number"
                      step="0.25"
                      value={sec.marksPerCorrect}
                      onChange={(e) => {
                        const next = [...form.sections];
                        next[idx] = { ...next[idx], marksPerCorrect: Number(e.target.value) };
                        setForm({ ...form, sections: next });
                      }}
                      title="+Marks"
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      step="0.25"
                      max={0}
                      value={sec.negativeMarks}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const next = [...form.sections];
                        next[idx] = { ...next[idx], negativeMarks: val > 0 ? -val : val };
                        setForm({ ...form, sections: next });
                      }}
                      title="Negative Marks"
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1 text-right">
                    {form.sections.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            sections: form.sections.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                        title="Remove section"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Instructions, Rights & Official Source */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Pre-Test Instructions (one bullet per line)
              </label>
              <textarea
                rows={4}
                value={form.instructionsText}
                onChange={(e) => setForm({ ...form, instructionsText: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>

            <div className="md:col-span-2 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 leading-relaxed">
              <strong>Rights &amp; Content Guardrail:</strong> Never copy third-party copyrighted
              coaching test series or upload unauthorized exam-body logos. Third-party PYQ papers
              require Official Source URL, verified License Type, Redistribution Permission, and
              Permission Evidence before public publication.
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Copyright Ownership *
              </label>
              <select
                value={form.copyrightOwnership}
                onChange={(e) =>
                  setForm({ ...form, copyrightOwnership: e.target.value as CopyrightOwnership })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
              >
                <option value="omrwallah_original">OMRWallah Original (Mock / Sample / Practice)</option>
                <option value="public_domain_official">Public Domain / Official Open Release</option>
                <option value="third_party_exam_body">Third-Party Examination Body</option>
                <option value="third_party_publisher">Third-Party Publisher / Author</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Official Exam Board Reference URL
              </label>
              <input
                type="url"
                value={form.officialSourceUrl}
                onChange={(e) => setForm({ ...form, officialSourceUrl: e.target.value })}
                placeholder="https://ssc.gov.in/"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                License / Authorization Type *
              </label>
              <select
                value={form.licenseType}
                onChange={(e) =>
                  setForm({ ...form, licenseType: e.target.value as ContentLicenseType })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
              >
                <option value="unverified">Unverified (Blocks Third-Party Publish)</option>
                <option value="original_omrwallah">Original OMRWallah Content</option>
                <option value="written_permission">Written Permission from Rights Holder</option>
                <option value="open_license_cc">Open License (Creative Commons)</option>
                <option value="government_public_notice">Official Public Release / Notification</option>
                <option value="official_link_only">Official Portal Link Only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Redistribution Permission *
              </label>
              <select
                value={form.redistributionPermission}
                onChange={(e) =>
                  setForm({
                    ...form,
                    redistributionPermission: e.target.value as RedistributionPermission,
                  })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
              >
                <option value="allowed_with_attribution">Allowed with Attribution</option>
                <option value="official_link_only">Official Link Only</option>
                <option value="not_permitted">Not Permitted (Blocks Public Publish)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Permission Evidence / Authorization Reference *
              </label>
              <input
                type="text"
                value={form.permissionEvidence}
                onChange={(e) => setForm({ ...form, permissionEvidence: e.target.value })}
                placeholder="Written permission ref, public notice URL, or Original OMRWallah content"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Source Attribution / Notice
              </label>
              <input
                type="text"
                value={form.sourceAttribution}
                onChange={(e) => setForm({ ...form, sourceAttribution: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Questions Manager (3 ways to add) */}
      {activeTab === 'questions' && (
        <div className="space-y-5">
          {/* Action Toolbar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600">Target Section:</span>
              <select
                value={selectedSectionId}
                onChange={(e) => setSelectedSectionId(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-semibold"
              >
                {form.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.subject})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAddMode(addMode === 'bank' ? 'none' : 'bank')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  addMode === 'bank'
                    ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Database size={14} /> Pick from Question Bank
              </button>
              <button
                type="button"
                onClick={() => setAddMode(addMode === 'manual' ? 'none' : 'manual')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  addMode === 'manual'
                    ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <PenLine size={14} /> Manual Question Entry
              </button>
              <button
                type="button"
                onClick={() => setAddMode(addMode === 'import' ? 'none' : 'import')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  addMode === 'import'
                    ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Upload size={14} /> Bulk Import into Paper
              </button>
            </div>
          </div>

          {/* Add Mode A: Pick from Question Bank */}
          {addMode === 'bank' && (
            <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#1E1B4B]">
                  Select from Central Question Bank (Detached Snapshot Copy)
                </h3>
                <button type="button" onClick={() => setAddMode('none')}>
                  <X size={16} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Search questions..."
                    className="w-full pl-8 pr-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <select
                  value={bankExamFilter}
                  onChange={(e) => setBankExamFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value="all">All Exams</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
                <select
                  value={bankSubjectFilter}
                  onChange={(e) => setBankSubjectFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value="all">All Subjects</option>
                  {bankSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={bankDiffFilter}
                  onChange={(e) => setBankDiffFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value="All">All Difficulties</option>
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2">
                {filteredBank.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-start justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-500 font-semibold">
                        {q.examName} • {q.subject} • {q.difficulty} • Ans: {q.correctAnswers.join(', ')}
                      </div>
                      <p className="text-xs font-semibold text-slate-900 mt-0.5">
                        {q.questionEn || q.questionHi}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddFromBank(q)}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold"
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add Mode B: Manual Entry */}
          {addMode === 'manual' && (
            <div className="bg-indigo-50/50 border border-indigo-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-indigo-900">
                  Add Question Manually to Paper
                </h3>
                <button type="button" onClick={() => setAddMode('none')}>
                  <X size={16} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  value={manualQ.subject}
                  onChange={(e) => setManualQ({ ...manualQ, subject: e.target.value })}
                  placeholder="Subject"
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                />
                <input
                  type="text"
                  value={manualQ.topic}
                  onChange={(e) => setManualQ({ ...manualQ, topic: e.target.value })}
                  placeholder="Topic"
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                />
                <select
                  value={manualQ.questionType}
                  onChange={(e) =>
                    setManualQ({ ...manualQ, questionType: e.target.value as QuestionType })
                  }
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value="single_correct">Single Correct</option>
                  <option value="multiple_correct">Multiple Correct</option>
                  <option value="true_false">True / False</option>
                </select>
                <select
                  value={manualQ.difficulty}
                  onChange={(e) =>
                    setManualQ({ ...manualQ, difficulty: e.target.value as QuestionDifficulty })
                  }
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <textarea
                  rows={2}
                  value={manualQ.questionEn}
                  onChange={(e) => setManualQ({ ...manualQ, questionEn: e.target.value })}
                  placeholder="Question text (English) *"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                />
                <textarea
                  rows={2}
                  value={manualQ.questionHi}
                  onChange={(e) => setManualQ({ ...manualQ, questionHi: e.target.value })}
                  placeholder="Question text (Hindi — optional)"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                />
              </div>
              {manualQ.questionType !== 'true_false' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      ['A', 'optAEn', 'optAHi'],
                      ['B', 'optBEn', 'optBHi'],
                      ['C', 'optCEn', 'optCHi'],
                      ['D', 'optDEn', 'optDHi'],
                      ['E', 'optEEn', 'optEHi'],
                    ] as const
                  ).map(([lbl, enKey, hiKey]) => (
                    <div
                      key={lbl}
                      className={`flex gap-1.5 ${lbl === 'E' ? 'sm:col-span-2' : ''}`}
                    >
                      <span className="px-2 py-1.5 rounded bg-slate-200 text-xs font-bold shrink-0">
                        {lbl}
                      </span>
                      <input
                        type="text"
                        value={(manualQ as any)[enKey]}
                        onChange={(e) => {
                          const val = e.target.value;
                          setManualQ((prev) => {
                            const next = { ...prev, [enKey]: val };
                            if (
                              lbl === 'E' &&
                              !val.trim() &&
                              !prev.optEHi.trim() &&
                              prev.correctAnswers.includes('E')
                            ) {
                              const pruned = prev.correctAnswers.filter((a) => a !== 'E');
                              next.correctAnswers = pruned.length > 0 ? pruned : ['A'];
                            }
                            return next;
                          });
                        }}
                        placeholder={
                          lbl === 'E'
                            ? 'Option E (EN — Optional, e.g. None of the above)'
                            : `Option ${lbl} (EN)`
                        }
                        className="w-1/2 px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                      />
                      <input
                        type="text"
                        value={(manualQ as any)[hiKey]}
                        onChange={(e) => {
                          const val = e.target.value;
                          setManualQ((prev) => {
                            const next = { ...prev, [hiKey]: val };
                            if (
                              lbl === 'E' &&
                              !val.trim() &&
                              !prev.optEEn.trim() &&
                              prev.correctAnswers.includes('E')
                            ) {
                              const pruned = prev.correctAnswers.filter((a) => a !== 'E');
                              next.correctAnswers = pruned.length > 0 ? pruned : ['A'];
                            }
                            return next;
                          });
                        }}
                        placeholder={
                          lbl === 'E'
                            ? 'विकल्प E (HI — वैकल्पिक, जैसे: उपर्युक्त में से कोई नहीं)'
                            : `Option ${lbl} (HI)`
                        }
                        className="w-1/2 px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-700">Correct Answer:</span>
                  {(manualQ.questionType === 'true_false'
                    ? ['A', 'B']
                    : manualQ.optEEn.trim() || manualQ.optEHi.trim()
                    ? ['A', 'B', 'C', 'D', 'E']
                    : ['A', 'B', 'C', 'D']
                  ).map((lbl) => {
                    const active = manualQ.correctAnswers.includes(lbl);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => {
                          if (manualQ.questionType === 'multiple_correct') {
                            setManualQ({
                              ...manualQ,
                              correctAnswers: active
                                ? manualQ.correctAnswers.filter((x) => x !== lbl)
                                : [...manualQ.correctAnswers, lbl].sort(),
                            });
                          } else {
                            setManualQ({ ...manualQ, correctAnswers: [lbl] });
                          }
                        }}
                        className={`px-2.5 py-1 rounded text-xs font-bold border ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleAddManual}
                  className="px-4 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold"
                >
                  + Append Question to Paper
                </button>
              </div>
            </div>
          )}

          {/* Add Mode C: Bulk Import into Paper */}
          {addMode === 'import' && (
            <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-amber-950">
                  Bulk Import Questions Directly into Paper (Preview Required)
                </h3>
                <button type="button" onClick={() => setAddMode('none')}>
                  <X size={16} />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['csv', 'json', 'txt', 'xlsx'] as BulkImportFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setImportFmt(fmt);
                      setImportPreviewResult(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                      importFmt === fmt
                        ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {fmt.toUpperCase()}
                  </button>
                ))}
                {importFmt === 'xlsx' && (
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 20 * 1024 * 1024) {
                        showToast('Excel file 20 MB safety limit se badi hai.', 'error');
                        e.target.value = '';
                        return;
                      }
                      setImportXlsx(new Uint8Array(await f.arrayBuffer()));
                    }}
                    className="text-xs"
                  />
                )}
              </div>
              {importFmt !== 'xlsx' && (
                <textarea
                  rows={5}
                  value={importRaw}
                  onChange={(e) => {
                    setImportRaw(e.target.value);
                    setImportPreviewResult(null);
                  }}
                  placeholder={`Paste ${importFmt.toUpperCase()} questions here...`}
                  className="w-full p-2.5 font-mono text-xs rounded-xl border border-slate-200 bg-white"
                />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunPaperImportPreview}
                  className="px-4 py-1.5 rounded-lg bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold"
                >
                  Preview Rows
                </button>
                {importPreviewResult && (
                  <>
                    <span className="text-xs font-semibold text-slate-700">
                      Valid: {importPreviewResult.validRows.length} | Invalid:{' '}
                      {importPreviewResult.invalidRows.length}
                    </span>
                    <button
                      type="button"
                      disabled={importPreviewResult.validRows.length === 0}
                      onClick={handleAppendImportedToPaper}
                      className="px-4 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-40 text-white text-xs font-bold"
                    >
                      Append {importPreviewResult.validRows.length} Valid Question(s)
                    </button>
                  </>
                )}
              </div>
              {importPreviewResult && importPreviewResult.errors.length > 0 && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-0.5 max-h-32 overflow-y-auto">
                  {importPreviewResult.errors.map((e, i) => (
                    <div key={i}>
                      Row {e.rowNumber}: {e.reason.replace(/^Row\s+\d+\s*:\s*/i, '')}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Ordered Questions List */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {form.questions.length === 0 ? (
              <div className="p-10 text-center text-slate-500">
                <p className="font-bold text-slate-800">No questions added to this CBT paper yet.</p>
                <p className="text-xs mt-1">
                  Use Pick from Question Bank, Manual Entry, or Bulk Import above.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {form.questions.map((q, idx) => (
                  <div
                    key={`${q.questionNo}-${idx}`}
                    className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-[#1E1B4B] text-white font-bold">
                          Q{q.questionNo}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                          {q.subject}
                        </span>
                        <span
                          className={`font-bold ${
                            q.isBonus || q.answerType === 'bonus'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {q.isBonus || q.answerType === 'bonus'
                            ? 'Bonus — marks to all (ALL)'
                            : q.isDropped
                            ? 'Ans: DROPPED'
                            : q.answerType === 'multi' || q.correctAnswers.length > 1
                            ? `Ans: ${q.correctAnswers.join(' | ')} (Multi)`
                            : `Ans: ${q.correctAnswers.join(', ')}`}
                        </span>
                        <span className="text-slate-500">
                          (+{q.marks} / {q.negativeMarks < 0 ? `-${Math.abs(q.negativeMarks)}` : '0'})
                        </span>
                        {q.sourceQuestionId && (
                          <span className="font-mono text-slate-400">
                            snap:{q.sourceQuestionId}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-900">
                        {q.questionEn || q.questionHi}
                      </p>
                      {q.questionHi && q.questionEn && (
                        <p className="text-xs text-slate-500">{q.questionHi}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleDropped(idx)}
                        className={`px-2 py-1 rounded text-[11px] font-bold border ${
                          q.isDropped
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {q.isDropped ? 'Dropped' : 'Drop?'}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveQuestion(idx, -1)}
                        className="p-1.5 rounded border border-slate-200 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === form.questions.length - 1}
                        onClick={() => moveQuestion(idx, 1)}
                        className="p-1.5 rounded border border-slate-200 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQuestion(idx)}
                        className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50"
                        title="Remove question"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SEO & Metadata */}
      {activeTab === 'seo' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
            Public CBT Library SEO Settings
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">URL Slug</label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="ssc-cgl-demonstration-sample-cbt-24q"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 font-mono"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Public URL: /cbt/{selectedExam?.slug || 'exam'}/
                {slugifyText(form.slug || form.title || 'paper-slug')}
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">SEO Title</label>
              <input
                type="text"
                value={form.seoTitle}
                onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Meta Description</label>
              <textarea
                rows={3}
                value={form.metaDescription}
                onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={form.tagsText}
                onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Validation & Immutable Publishing */}
      {activeTab === 'publish' && (
        <div className="space-y-4">
          <div
            className={`rounded-2xl border p-5 space-y-3 ${
              liveValidation.valid
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-amber-50 border-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold text-sm">
              {liveValidation.valid ? (
                <>
                  <CheckCircle2 className="text-emerald-700" size={18} />
                  <span className="text-emerald-900">
                    All validation checks passed ({liveValidation.questionCount} questions,{' '}
                    {computedTotalMarks} marks). Ready to publish immutable version.
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle className="text-amber-700" size={18} />
                  <span className="text-amber-950">
                    Fix {liveValidation.errors.length} validation error(s) before publishing:
                  </span>
                </>
              )}
            </div>
            {liveValidation.errors.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-rose-800 space-y-1">
                {liveValidation.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
            {liveValidation.warnings.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1">
                {liveValidation.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Publishing freezes an immutable version snapshot (v{(savedRecord?.currentVersion || 0) + 1}) of all questions, options, answer keys, and marking rules.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {savedRecord?.status === 'published' && (
                <button
                  type="button"
                  onClick={() => onUnpublish(savedRecord.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 text-amber-800 bg-amber-50 text-xs font-bold"
                >
                  <Undo2 size={14} /> Unpublish
                </button>
              )}
              {savedRecord && savedRecord.status !== 'archived' && (
                <button
                  type="button"
                  onClick={() => onArchive(savedRecord.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold"
                >
                  <Archive size={14} /> Archive
                </button>
              )}
              <button
                type="button"
                disabled={!liveValidation.valid}
                onClick={handleSaveAndPublish}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-40 text-white text-xs font-bold"
              >
                <Globe size={14} /> Publish Immutable Version
              </button>
            </div>
          </div>

          {savedRecord && savedRecord.versions.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Layers size={14} /> Immutable Version History
              </h3>
              {savedRecord.versions.map((v) => (
                <div
                  key={v.versionNumber}
                  className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <span className="font-bold text-slate-800">
                    v{v.versionNumber} — {v.totalQuestions} Qs, {v.totalMarks} Marks ({v.durationMinutes} min)
                  </span>
                  <span className="text-slate-500">
                    {new Date(v.publishedAt).toLocaleString()} by {v.publishedByEmail}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Preview Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="font-extrabold text-slate-900">
                CBT Paper Preview — {form.title || 'Untitled Paper'}
              </h3>
              <button type="button" onClick={() => setShowPreviewModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50">
                  <div className="text-slate-500">Questions</div>
                  <div className="font-bold text-slate-900">{computedTotalQuestions}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50">
                  <div className="text-slate-500">Total Marks</div>
                  <div className="font-bold text-slate-900">{computedTotalMarks}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50">
                  <div className="text-slate-500">Duration</div>
                  <div className="font-bold text-slate-900">{form.durationMinutes} min</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50">
                  <div className="text-slate-500">Sections</div>
                  <div className="font-bold text-slate-900">{form.sections.length}</div>
                </div>
              </div>
              {form.questions.slice(0, 10).map((q) => (
                <div key={q.questionNo} className="p-3 rounded-xl border border-slate-200 space-y-1">
                  <div className="text-xs font-bold text-[#1E1B4B]">
                    Q{q.questionNo} • {q.subject} • Ans: {q.correctAnswers.join(', ')}
                  </div>
                  <div className="font-semibold text-slate-900">{q.questionEn}</div>
                  {q.questionHi && <div className="text-xs text-slate-600">{q.questionHi}</div>}
                </div>
              ))}
              {form.questions.length > 10 && (
                <p className="text-xs text-slate-500 text-center">
                  Showing first 10 of {form.questions.length} questions.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
