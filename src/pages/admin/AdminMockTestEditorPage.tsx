import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Save,
  Globe,
  Undo2,
  Archive,
  CheckCircle2,
  AlertTriangle,
  Database,
  FileCheck2,
  Eye,
  Trash2,
  ArrowUp,
  ArrowDown,
  Search,
  Sparkles,
  CalendarClock,
  Wand2,
  Plus,
} from 'lucide-react';
import { CategoryRecord, ExamRecord } from '../../types/admin';
import {
  CBTPaperQuestionSnapshot,
  CBTPaperRecord,
  CBTPaperSectionConfig,
  QuestionBankRecord,
} from '../../types/cbt';
import {
  AdminMockTestType,
  MOCK_TYPE_LABELS,
  MockQuestionSourceMode,
  MockTestRecord,
  MockVisibilityMode,
  getMockTypeBadgeLabel,
} from '../../types/mock';
import { DroppedQuestionPolicy, PaperLanguage } from '../../types/pyq';
import { slugifyText } from '../../services/adminDataService';
import { listQuestions } from '../../services/questionBankService';
import { snapshotQuestionForCBTPaper } from '../../services/cbtDataService';
import {
  buildContiguousSectionsFromQuestions,
  buildMockQuestionsFromFilter,
  buildMockQuestionsFromPaper,
  summarizeQuestionPool,
  validateMockTestBeforePublish,
} from '../../services/mockTestService';

interface AdminMockTestEditorPageProps {
  existingMock: MockTestRecord | null;
  categories: CategoryRecord[];
  exams: ExamRecord[];
  cbtPapers: CBTPaperRecord[];
  onBack: () => void;
  onSaveDraft: (
    input: Omit<
      MockTestRecord,
      'id' | 'createdAt' | 'updatedAt' | 'currentVersion' | 'versions' | 'status'
    > & { id?: string }
  ) => MockTestRecord;
  onPublish: (mockId: string) => { ok: boolean; errors?: string[] };
  onUnpublish: (mockId: string) => void;
  onArchive: (mockId: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type EditorTab = 'config' | 'questions' | 'preview' | 'publish';

const ADMIN_MOCK_TYPES: AdminMockTestType[] = [
  'full_length',
  'subject_wise',
  'chapter_wise',
  'topic_wise',
  'daily_practice',
];

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string | undefined {
  if (!val || !val.trim()) return undefined;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString();
}

function buildInitialForm(
  existing: MockTestRecord | null,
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
      mockType: existing.mockType,
      categoryId: existing.categoryId,
      examId: existing.examId,
      subjects: [...existing.subjects],
      chapters: [...existing.chapters],
      topics: [...existing.topics],
      sourceMode: existing.sourceMode,
      sourcePaperId: existing.sourcePaperId || '',
      questionCount: existing.questionCount,
      durationMinutes: existing.durationMinutes,
      marksPerCorrect: existing.marksPerCorrect,
      negativeMarks: existing.negativeMarks,
      droppedPolicy: existing.droppedPolicy,
      language: existing.language,
      sections: existing.sections.map((s) => ({ ...s })),
      instructionsText: existing.instructions.join('\n'),
      visibilityMode: existing.visibilityMode,
      publishWindowStartLocal: toDatetimeLocalValue(existing.publishWindowStart),
      publishWindowEndLocal: toDatetimeLocalValue(existing.publishWindowEnd),
      isDemonstration: existing.isDemonstration,
      officialSourceUrl: existing.officialSourceUrl,
      sourceAttribution: existing.sourceAttribution,
      questions: existing.questions.map((q) => ({
        ...q,
        options: q.options.map((o) => ({ ...o })),
        correctAnswers: [...q.correctAnswers],
      })),
      slug: existing.slug,
      seoTitle: existing.seoTitle,
      metaDescription: existing.metaDescription,
      tagsText: (existing.tags || []).join(', '),
    };
  }

  return {
    id: undefined as string | undefined,
    title: '',
    hindiTitle: '',
    englishTitle: '',
    mockType: 'subject_wise' as AdminMockTestType,
    categoryId: defaultExam?.categoryId || categories[0]?.id || '',
    examId: defaultExam?.id || '',
    subjects: [] as string[],
    chapters: [] as string[],
    topics: [] as string[],
    sourceMode: 'question_bank_filter' as MockQuestionSourceMode,
    sourcePaperId: '',
    questionCount: 6,
    durationMinutes: 15,
    marksPerCorrect: defaultExam?.defaultMarkingCorrect || 2,
    negativeMarks: defaultExam?.defaultMarkingWrong ?? -0.5,
    droppedPolicy: 'bonus_all' as DroppedQuestionPolicy,
    language: 'Bilingual' as PaperLanguage,
    sections: [] as CBTPaperSectionConfig[],
    instructionsText: [
      'Each question carries positive marks for a correct answer and negative marks (if configured) for a wrong answer.',
      'Use Save & Next to record your answer and proceed to the next question.',
      'Use Mark for Review & Next to revisit tricky questions before final submission.',
      'All OMRWallah mock tests are 100% FREE for students.',
    ].join('\n'),
    visibilityMode: 'always' as MockVisibilityMode,
    publishWindowStartLocal: '',
    publishWindowEndLocal: '',
    isDemonstration: true,
    officialSourceUrl: '',
    sourceAttribution: 'Demonstration / Sample — Built from published OMRWallah Question Bank items.',
    questions: [] as CBTPaperQuestionSnapshot[],
    slug: '',
    seoTitle: '',
    metaDescription: '',
    tagsText: 'Mock Test, Free Online Test, CBT',
  };
}

export const AdminMockTestEditorPage: React.FC<AdminMockTestEditorPageProps> = ({
  existingMock,
  categories,
  exams,
  cbtPapers,
  onBack,
  onSaveDraft,
  onPublish,
  onUnpublish,
  onArchive,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>('config');
  const [form, setForm] = useState(() => buildInitialForm(existingMock, exams, categories));
  const [savedRecord, setSavedRecord] = useState<MockTestRecord | null>(existingMock);
  const [bankSearch, setBankSearch] = useState('');
  const [bankSubjectFilter, setBankSubjectFilter] = useState('All');

  const selectedExam = useMemo(
    () => exams.find((e) => e.id === form.examId) || exams[0],
    [exams, form.examId]
  );

  // Pool summary for the selected exam (for scope pickers) and for active filters
  const examPoolSummary = useMemo(
    () => summarizeQuestionPool({ examId: form.examId || undefined }),
    [form.examId]
  );

  const scopedPoolSummary = useMemo(
    () =>
      summarizeQuestionPool({
        examId: form.examId || undefined,
        subjects: form.subjects.length > 0 ? form.subjects : undefined,
        chapters: form.chapters.length > 0 ? form.chapters : undefined,
        topics: form.topics.length > 0 ? form.topics : undefined,
      }),
    [form.examId, form.subjects, form.chapters, form.topics]
  );

  // Published Question Bank items available for manual picker (plus status visibility for transparency)
  const bankQuestionsForPicker = useMemo(() => {
    const all = listQuestions({ examId: form.examId || undefined });
    const needle = bankSearch.trim().toLowerCase();
    return all.filter((q) => {
      if (bankSubjectFilter !== 'All' && q.subject !== bankSubjectFilter) return false;
      if (needle) {
        const hay = `${q.id} ${q.subject} ${q.chapter} ${q.topic} ${q.questionEn} ${q.questionHi}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [form.examId, bankSearch, bankSubjectFilter]);

  const publishedCbtPapers = useMemo(
    () => cbtPapers.filter((p) => p.status === 'published'),
    [cbtPapers]
  );

  const buildPayload = (): Omit<
    MockTestRecord,
    'id' | 'createdAt' | 'updatedAt' | 'currentVersion' | 'versions' | 'status'
  > & { id?: string } => {
    const examSlug = selectedExam?.slug || 'ssc-cgl';
    const examName = selectedExam?.name || 'Competitive Exam';
    const cleanSlug =
      slugifyText(form.slug || form.title) || `mock-test-${Date.now().toString(36)}`;
    const negSigned = form.negativeMarks > 0 ? -Math.abs(form.negativeMarks) : form.negativeMarks;

    const autoGrouped =
      form.sections.length > 0
        ? { sections: form.sections, questions: form.questions }
        : buildContiguousSectionsFromQuestions(form.questions, form.marksPerCorrect, negSigned);

    const totalMarks =
      autoGrouped.questions.length > 0
        ? Number(
            autoGrouped.questions
              .reduce((acc, q) => acc + (q.marks > 0 ? q.marks : form.marksPerCorrect), 0)
              .toFixed(2)
          )
        : Number((form.questionCount * form.marksPerCorrect).toFixed(2));

    const derivedSubjects =
      form.subjects.length > 0
        ? form.subjects
        : Array.from(new Set(autoGrouped.questions.map((q) => q.subject).filter(Boolean)));

    return {
      id: form.id || savedRecord?.id,
      title: form.title.trim(),
      hindiTitle: form.hindiTitle.trim(),
      englishTitle: form.englishTitle.trim() || form.title.trim(),
      mockType: form.mockType,
      categoryId: selectedExam?.categoryId || form.categoryId,
      examId: selectedExam?.id || form.examId,
      examSlug,
      examName,
      subjects: derivedSubjects,
      chapters: form.chapters,
      topics: form.topics,
      sourceMode: form.sourceMode,
      sourcePaperId: form.sourcePaperId || undefined,
      questionCount: Number(form.questionCount) || 1,
      totalMarks,
      durationMinutes: Number(form.durationMinutes) || 10,
      marksPerCorrect: Number(form.marksPerCorrect) || 1,
      negativeMarks: negSigned === 0 ? 0 : negSigned,
      droppedPolicy: form.droppedPolicy,
      language: form.language,
      examMode: 'cbt',
      sections: autoGrouped.sections,
      instructions: form.instructionsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      visibilityMode: form.visibilityMode,
      publishWindowStart:
        form.visibilityMode === 'scheduled'
          ? fromDatetimeLocalValue(form.publishWindowStartLocal)
          : undefined,
      publishWindowEnd:
        form.visibilityMode === 'scheduled'
          ? fromDatetimeLocalValue(form.publishWindowEndLocal)
          : undefined,
      isDemonstration: form.isDemonstration,
      officialSourceUrl: form.officialSourceUrl.trim(),
      sourceAttribution: form.sourceAttribution.trim(),
      questions: autoGrouped.questions,
      slug: cleanSlug,
      seoTitle:
        form.seoTitle.trim() ||
        `${form.title.trim() || 'Free Mock Test'} (${examName}) | OMRWallah`,
      metaDescription:
        form.metaDescription.trim() ||
        `Practice ${form.title.trim() || examName} online free on OMRWallah with instant scoring, section analytics, and bilingual explanations.`,
      tags: form.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      canonicalPath: `/mock-tests/${examSlug}/${cleanSlug}`,
    };
  };

  // Live validation preview against current unsaved form
  const liveValidation = useMemo(() => {
    const payload = buildPayload();
    const synthetic: MockTestRecord = {
      ...payload,
      id: payload.id || 'preview-draft',
      status: savedRecord?.status || 'draft',
      currentVersion: savedRecord?.currentVersion || 0,
      versions: savedRecord?.versions || [],
      createdAt: savedRecord?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return validateMockTestBeforePublish(synthetic);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, selectedExam, savedRecord]);

  const toggleArrayItem = (field: 'subjects' | 'chapters' | 'topics', value: string) => {
    setForm((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((v) => v !== value) : [...prev[field], value],
      };
    });
  };

  const handleAutoFillFromFilter = () => {
    const result = buildMockQuestionsFromFilter({
      filter: {
        examId: form.examId || undefined,
        subjects: form.subjects.length > 0 ? form.subjects : undefined,
        chapters: form.chapters.length > 0 ? form.chapters : undefined,
        topics: form.topics.length > 0 ? form.topics : undefined,
      },
      count: form.questionCount,
      marksPerCorrect: form.marksPerCorrect,
      negativeMarks: form.negativeMarks,
    });

    if (result.questions.length === 0) {
      showToast(
        'No PUBLISHED questions match your current Exam/Subject/Chapter/Topic filters.',
        'error'
      );
      return;
    }

    setForm((prev) => ({
      ...prev,
      sourceMode: 'question_bank_filter',
      sourcePaperId: '',
      questions: result.questions,
      sections: result.sections,
      isDemonstration: prev.isDemonstration || result.hasDemoQuestions,
    }));

    if (result.questions.length < form.questionCount) {
      showToast(
        `Attached ${result.questions.length} published question(s). Pool has fewer than configured ${form.questionCount} — publishing will remain blocked until count matches.`,
        'info'
      );
    } else {
      showToast(
        `Attached ${result.questions.length} published question(s) across ${result.sections.length} section(s).`,
        'success'
      );
    }
  };

  const handleReuseFromCBTPaper = (paperId: string) => {
    if (!paperId) return;
    const res = buildMockQuestionsFromPaper(paperId);
    if (!res.ok) {
      showToast(res.reason || 'Could not reuse CBT paper.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      sourceMode: 'paper_reuse',
      sourcePaperId: paperId,
      examId: res.examId || prev.examId,
      categoryId: res.categoryId || prev.categoryId,
      questionCount: res.questions.length,
      questions: res.questions,
      sections: res.sections,
      subjects: Array.from(new Set(res.questions.map((q) => q.subject))),
      isDemonstration: Boolean(res.isDemonstration),
    }));
    showToast(
      `Imported ${res.questions.length} question snapshot(s) from "${res.paperTitle}".`,
      'success'
    );
  };

  const handleAddBankQuestion = (q: QuestionBankRecord) => {
    if (q.status !== 'published') {
      showToast(
        `Cannot attach ${q.status.toUpperCase()} question (${q.id}). Only Published questions are allowed in Mock Tests.`,
        'error'
      );
      return;
    }
    if (form.questions.some((existing) => existing.sourceQuestionId === q.id)) {
      showToast(`Question ${q.id} is already attached to this mock test.`, 'info');
      return;
    }
    const snap = snapshotQuestionForCBTPaper(q, form.questions.length + 1, 'mock-sec-1', {
      marks: form.marksPerCorrect,
      negativeMarks: form.negativeMarks,
    });
    const combined = [...form.questions, snap];
    const grouped = buildContiguousSectionsFromQuestions(
      combined,
      form.marksPerCorrect,
      form.negativeMarks
    );
    setForm((prev) => ({
      ...prev,
      sourceMode: 'question_bank_manual',
      questions: grouped.questions,
      sections: grouped.sections,
      isDemonstration: prev.isDemonstration || Boolean(q.isDemonstration),
    }));
  };

  const handleRemoveQuestion = (idx: number) => {
    const remaining = form.questions.filter((_, i) => i !== idx);
    const grouped = buildContiguousSectionsFromQuestions(
      remaining,
      form.marksPerCorrect,
      form.negativeMarks
    );
    setForm((prev) => ({
      ...prev,
      questions: grouped.questions,
      sections: grouped.sections,
    }));
  };

  const handleMoveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= form.questions.length) return;
    const copy = [...form.questions];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    const grouped = buildContiguousSectionsFromQuestions(
      copy,
      form.marksPerCorrect,
      form.negativeMarks
    );
    setForm((prev) => ({
      ...prev,
      questions: grouped.questions,
      sections: grouped.sections,
    }));
  };

  const handleSave = (): MockTestRecord => {
    const payload = buildPayload();
    const saved = onSaveDraft(payload);
    setSavedRecord(saved);
    setForm((prev) => ({
      ...prev,
      id: saved.id,
      slug: saved.slug,
      questions: saved.questions,
      sections: saved.sections,
    }));
    return saved;
  };

  const handleSaveAndPublish = () => {
    const saved = handleSave();
    const res = onPublish(saved.id);
    if (res.ok) {
      setSavedRecord((prev) =>
        prev
          ? {
              ...prev,
              status: 'published',
              currentVersion: (prev.currentVersion || 0) + 1,
            }
          : prev
      );
    }
  };

  const attachedIds = useMemo(
    () => new Set(form.questions.map((q) => q.sourceQuestionId).filter(Boolean)),
    [form.questions]
  );

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl font-black text-slate-900 truncate">
              {savedRecord ? `Edit Mock Test: ${savedRecord.title}` : 'Create New Mock Test'}
            </h1>
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
              <span>{getMockTypeBadgeLabel(form)}</span>
              <span>•</span>
              <span>
                {form.questions.length} / {form.questionCount} Questions Attached
              </span>
              {savedRecord && (
                <>
                  <span>•</span>
                  <span className="uppercase font-bold text-[#1E1B4B]">
                    {savedRecord.status}
                    {savedRecord.currentVersion > 0 ? ` (v${savedRecord.currentVersion})` : ''}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            onClick={handleSaveAndPublish}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-bold hover:bg-[#9A3412] cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Validate &amp; Publish</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'config', label: '1. Basic, Scope & Schedule' },
            { id: 'questions', label: `2. Questions (${form.questions.length}/${form.questionCount})` },
            { id: 'preview', label: '3. Student Preview' },
            {
              id: 'publish',
              label: `4. SEO, Validation & Publish (${liveValidation.valid ? 'Ready' : `${liveValidation.errors.length} Issues`})`,
            },
          ] as { id: EditorTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#1E1B4B] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Basic, Scope & Schedule */}
      {activeTab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            {/* Content Originality & Copyright Guardrail */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Original Mock Test &amp; Copyright Guardrail:</strong> Mock tests are
                labeled publicly as <em>Original Practice Mocks</em> (distinct from Official PYQs).
                Do not copy copyrighted coaching test series, paid books, or unauthorized
                third-party logos/trademarks into mock titles, descriptions, or questions.
              </div>
            </div>

            {/* Core Metadata */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <h2 className="text-sm font-extrabold text-slate-900">Mock Test Identity &amp; Type</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Mock Test Type *
                  </label>
                  <select
                    value={form.mockType}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        mockType: e.target.value as AdminMockTestType,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
                  >
                    {ADMIN_MOCK_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {MOCK_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Target Exam *
                  </label>
                  <select
                    value={form.examId}
                    onChange={(e) => {
                      const nextExam = exams.find((ex) => ex.id === e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        examId: e.target.value,
                        categoryId: nextExam?.categoryId || prev.categoryId,
                        subjects: [],
                        chapters: [],
                        topics: [],
                        marksPerCorrect: nextExam?.defaultMarkingCorrect || prev.marksPerCorrect,
                        negativeMarks: nextExam?.defaultMarkingWrong ?? prev.negativeMarks,
                      }));
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
                  >
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Display Title (English / Primary) *
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g., SSC CGL Quantitative Aptitude — Subject-Wise Mock (6 Questions)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Hindi Title (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.hindiTitle}
                    onChange={(e) => setForm((prev) => ({ ...prev, hindiTitle: e.target.value }))}
                    placeholder="हिंदी शीर्षक (वैकल्पिक)"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Language Mode
                  </label>
                  <select
                    value={form.language}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, language: e.target.value as PaperLanguage }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Bilingual">Bilingual (English + Hindi)</option>
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Subject / Chapter / Topic Scope */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Subject, Chapter &amp; Topic Scope
                </h2>
                <span className="text-[11px] font-bold text-emerald-700">
                  Matching Published Pool: {scopedPoolSummary.publishedCount} Qs
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Leave selections empty to include all published questions for the chosen exam, or
                narrow by Subject / Chapter / Topic for Subject-Wise, Chapter-Wise, or Topic-Wise
                tests.
              </p>

              <div>
                <div className="text-[11px] font-bold text-slate-700 mb-1.5">Subjects</div>
                {examPoolSummary.subjects.length === 0 ? (
                  <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    No published Question Bank questions exist yet for {selectedExam?.name}. Publish
                    questions in Question Bank or reuse a published CBT paper.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {examPoolSummary.subjects.map((sub) => {
                      const active = form.subjects.includes(sub);
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => toggleArrayItem('subjects', sub)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {examPoolSummary.chapters.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-700 mb-1.5">Chapters</div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {examPoolSummary.chapters.map((ch) => {
                      const active = form.chapters.includes(ch);
                      return (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => toggleArrayItem('chapters', ch)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {ch}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {examPoolSummary.topics.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-700 mb-1.5">Topics</div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {examPoolSummary.topics.map((tp) => {
                      const active = form.topics.includes(tp);
                      return (
                        <button
                          key={tp}
                          type="button"
                          onClick={() => toggleArrayItem('topics', tp)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {tp}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Exam Spec & Marking Scheme */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <h2 className="text-sm font-extrabold text-slate-900">
                Question Count, Duration &amp; Marking Scheme
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Question Count *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={form.questionCount}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        questionCount: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Duration (min) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={form.durationMinutes}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        durationMinutes: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    + Marks / Correct
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    value={form.marksPerCorrect}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        marksPerCorrect: Number(e.target.value) || 1,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Negative Marks (≤ 0)
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    max={0}
                    value={form.negativeMarks}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        negativeMarks: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Instructions (one bullet per line)
                </label>
                <textarea
                  rows={4}
                  value={form.instructionsText}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, instructionsText: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Visibility Schedule & Attribution */}
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#1E1B4B]" />
                <h2 className="text-sm font-extrabold text-slate-900">Schedule &amp; Visibility</h2>
              </div>

              <div className="space-y-2">
                <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                  <input
                    type="radio"
                    name="visibilityMode"
                    checked={form.visibilityMode === 'always'}
                    onChange={() => setForm((prev) => ({ ...prev, visibilityMode: 'always' }))}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Always Available</div>
                    <div className="text-[11px] text-slate-500">
                      Visible publicly immediately once published.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                  <input
                    type="radio"
                    name="visibilityMode"
                    checked={form.visibilityMode === 'scheduled'}
                    onChange={() => setForm((prev) => ({ ...prev, visibilityMode: 'scheduled' }))}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Scheduled Publish Window</div>
                    <div className="text-[11px] text-slate-500">
                      Only visible publicly between start and end timestamps.
                    </div>
                  </div>
                </label>
              </div>

              {form.visibilityMode === 'scheduled' && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Window Start
                    </label>
                    <input
                      type="datetime-local"
                      value={form.publishWindowStartLocal}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, publishWindowStartLocal: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Window End
                    </label>
                    <input
                      type="datetime-local"
                      value={form.publishWindowEndLocal}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, publishWindowEndLocal: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900">
                Authenticity &amp; Attribution
              </h2>
              <label className="flex items-start gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isDemonstration}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, isDemonstration: e.target.checked }))
                  }
                  className="mt-0.5"
                />
                <span className="text-slate-700">
                  Mark as <strong>Demonstration / Sample</strong> (recommended whenever sample
                  Question Bank items are used).
                </span>
              </label>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Source Attribution Note
                </label>
                <textarea
                  rows={2}
                  value={form.sourceAttribution}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, sourceAttribution: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Official Exam Reference URL (Optional)
                </label>
                <input
                  type="url"
                  value={form.officialSourceUrl}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, officialSourceUrl: e.target.value }))
                  }
                  placeholder="https://ssc.gov.in/"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Questions & Pool Validation */}
      {activeTab === 'questions' && (
        <div className="space-y-5">
          {/* Pool Status Banner */}
          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="text-xs text-slate-900">
              <div className="font-extrabold flex items-center gap-1.5">
                <Database className="w-4 h-4 text-[#1E1B4B]" />
                <span>
                  Published Question Pool for Scope: {scopedPoolSummary.publishedCount} Published
                </span>
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                Easy: {scopedPoolSummary.byDifficulty.Easy} • Medium:{' '}
                {scopedPoolSummary.byDifficulty.Medium} • Hard:{' '}
                {scopedPoolSummary.byDifficulty.Hard}
                {(scopedPoolSummary.draftCount > 0 || scopedPoolSummary.archivedCount > 0) && (
                  <span className="ml-2 font-bold text-amber-800">
                    ({scopedPoolSummary.draftCount} Draft &amp; {scopedPoolSummary.archivedCount}{' '}
                    Archived excluded automatically)
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAutoFillFromFilter}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-bold hover:bg-[#9A3412] cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Auto-Fill {form.questionCount} Qs from Published Pool</span>
              </button>
            </div>
          </div>

          {/* Option B: Reuse Published CBT Paper */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <FileCheck2 className="w-4 h-4 text-slate-600 shrink-0" />
              <div>
                <div className="font-bold text-slate-900">Reuse an Existing Published CBT Paper</div>
                <div className="text-[11px] text-slate-500">
                  Copies immutable question snapshots &amp; sections from any published CBT paper.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={form.sourcePaperId}
                onChange={(e) => handleReuseFromCBTPaper(e.target.value)}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white max-w-xs"
              >
                <option value="">Select published CBT paper to import...</option>
                {publishedCbtPapers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.questions.length} Qs)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Attached Questions */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Attached Questions ({form.questions.length} / {form.questionCount} Configured)
                </h3>
                {form.questions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, questions: [], sections: [] }))}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {form.questions.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
                  No questions attached yet. Click <strong>Auto-Fill from Published Pool</strong>,
                  import a published CBT paper, or pick manually on the right.
                </div>
              ) : (
                <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                  {form.questions.map((q, idx) => (
                    <div
                      key={`${q.sourceQuestionId || idx}-${idx}`}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-500">
                          <span className="px-1.5 py-0.5 rounded bg-[#1E1B4B] text-white">
                            Q{idx + 1}
                          </span>
                          <span>{q.subject}</span>
                          {q.topic && <span>• {q.topic}</span>}
                          <span>• {q.difficulty}</span>
                        </div>
                        <div className="text-slate-900 font-semibold mt-1 line-clamp-2">
                          {q.questionEn || q.questionHi}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveQuestion(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveQuestion(idx, 1)}
                          disabled={idx === form.questions.length - 1}
                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveQuestion(idx)}
                          className="p-1 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Remove"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Manual Picker from Question Bank */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Pick from Central Question Bank
                </h3>
                <span className="text-[10px] font-semibold text-slate-500">
                  Draft/Archived blocked
                </span>
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Search bank questions..."
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200"
                  />
                </div>
                <select
                  value={bankSubjectFilter}
                  onChange={(e) => setBankSubjectFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  <option value="All">All Subjects</option>
                  {examPoolSummary.subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {bankQuestionsForPicker.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No Question Bank records match your search.
                  </div>
                ) : (
                  bankQuestionsForPicker.map((q) => {
                    const isAttached = attachedIds.has(q.id);
                    const isPublished = q.status === 'published';
                    return (
                      <div
                        key={q.id}
                        className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                          isPublished
                            ? 'border-slate-200 bg-white'
                            : 'border-amber-200 bg-amber-50/50 opacity-80'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span
                              className={`px-1.5 py-0.5 rounded font-bold uppercase ${
                                isPublished
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {q.status}
                            </span>
                            <span className="font-semibold text-slate-700">{q.subject}</span>
                            <span className="text-slate-400">• {q.difficulty}</span>
                          </div>
                          <div className="text-slate-900 font-medium mt-1 line-clamp-2">
                            {q.questionEn || q.questionHi}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!isPublished || isAttached}
                          onClick={() => handleAddBankQuestion(q)}
                          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
                            isAttached
                              ? 'bg-slate-100 text-slate-500 cursor-default'
                              : isPublished
                                ? 'bg-indigo-50 text-[#1E1B4B] border border-indigo-200 hover:bg-indigo-100 cursor-pointer'
                                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>{isAttached ? 'Added' : isPublished ? 'Add' : 'Blocked'}</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Student Preview */}
      {activeTab === 'preview' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[10px] font-extrabold text-[#1E1B4B]">
                  100% FREE
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700">
                  {getMockTypeBadgeLabel(form)}
                </span>
                {form.isDemonstration && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                    <Sparkles className="w-3 h-3" />
                    Demonstration / Sample — Not an Official PYQ
                  </span>
                )}
              </div>
              <h2 className="text-lg font-black text-slate-900 mt-2">
                {form.title || '(Untitled Mock Test)'}
              </h2>
              {form.hindiTitle && (
                <div className="text-xs text-slate-600 mt-0.5">{form.hindiTitle}</div>
              )}
            </div>
            <Eye className="w-5 h-5 text-slate-400 shrink-0" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Questions</div>
              <div className="font-black text-slate-900 text-base">{form.questions.length}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Total Marks</div>
              <div className="font-black text-slate-900 text-base">
                {form.questions.length > 0
                  ? form.questions.reduce((a, q) => a + (q.marks || form.marksPerCorrect), 0)
                  : form.questionCount * form.marksPerCorrect}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Duration</div>
              <div className="font-black text-slate-900 text-base">{form.durationMinutes} min</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Marking</div>
              <div className="font-black text-slate-900 text-base">
                +{form.marksPerCorrect} / {form.negativeMarks}
              </div>
            </div>
          </div>

          {form.sections.length > 0 && (
            <div>
              <h3 className="text-xs font-extrabold uppercase text-slate-500 mb-2">
                Section Breakdown
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {form.sections.map((sec) => (
                  <div
                    key={sec.id}
                    className="p-3 rounded-lg border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-800">{sec.name}</span>
                    <span className="text-slate-500">
                      Q{sec.startQ}–Q{sec.endQ} ({sec.endQ - sec.startQ + 1} Qs)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h3 className="text-xs font-extrabold uppercase text-slate-500 mb-2">
              Sample Questions Preview (First 3)
            </h3>
            {form.questions.length === 0 ? (
              <div className="text-xs text-slate-500">No questions attached yet.</div>
            ) : (
              <div className="space-y-3">
                {form.questions.slice(0, 3).map((q, idx) => (
                  <div key={idx} className="p-3.5 rounded-lg border border-slate-200 text-xs">
                    <div className="font-bold text-slate-900">
                      Q{idx + 1}. {q.questionEn}
                    </div>
                    {q.questionHi && <div className="text-slate-600 mt-0.5">{q.questionHi}</div>}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2">
                      {q.options.map((opt) => (
                        <div
                          key={opt.label}
                          className={`px-2.5 py-1.5 rounded border text-[11px] ${
                            q.correctAnswers.includes(opt.label)
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-bold'
                              : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          ({opt.label}) {opt.textEn}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SEO, Validation & Immutable Publish */}
      {activeTab === 'publish' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* SEO Metadata */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-extrabold text-slate-900">SEO &amp; URL Settings</h2>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">URL Slug</label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                placeholder={slugifyText(form.title || 'my-mock-test')}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200"
              />
              <div className="text-[10px] text-slate-500 mt-1">
                Public URL: /mock-tests/{selectedExam?.slug || 'exam'}/
                {slugifyText(form.slug || form.title || 'slug')}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">SEO Title</label>
              <input
                type="text"
                value={form.seoTitle}
                onChange={(e) => setForm((prev) => ({ ...prev, seoTitle: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Meta Description
              </label>
              <textarea
                rows={3}
                value={form.metaDescription}
                onChange={(e) => setForm((prev) => ({ ...prev, metaDescription: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={form.tagsText}
                onChange={(e) => setForm((prev) => ({ ...prev, tagsText: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
          </div>

          {/* Live Validation & Version Controls */}
          <div className="space-y-4">
            <div
              className={`rounded-xl border p-5 space-y-3 ${
                liveValidation.valid
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-rose-50/70 border-rose-200'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-extrabold">
                {liveValidation.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span className="text-emerald-700">Ready to Publish Immutable Snapshot</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    <span className="text-rose-900">
                      Publish Validation Blocked ({liveValidation.errors.length} Error
                      {liveValidation.errors.length === 1 ? '' : 's'})
                    </span>
                  </>
                )}
              </div>

              {liveValidation.errors.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-rose-900 space-y-1">
                  {liveValidation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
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

              <div className="pt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Working Draft</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveAndPublish}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-bold hover:bg-[#9A3412] cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>
                    Publish v{(savedRecord?.currentVersion || 0) + 1}
                  </span>
                </button>
                {savedRecord?.status === 'published' && (
                  <button
                    type="button"
                    onClick={() => onUnpublish(savedRecord.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold hover:bg-amber-100 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Unpublish</span>
                  </button>
                )}
                {savedRecord && savedRecord.status !== 'archived' && (
                  <button
                    type="button"
                    onClick={() => onArchive(savedRecord.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Archive</span>
                  </button>
                )}
              </div>
            </div>

            {savedRecord && savedRecord.versions.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase text-slate-500">
                  Immutable Published Versions ({savedRecord.versions.length})
                </h3>
                <div className="space-y-2">
                  {[...savedRecord.versions].reverse().map((v) => (
                    <div
                      key={v.versionNumber}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-mono font-extrabold text-[#1E1B4B]">
                          v{v.versionNumber}
                        </span>
                        <span className="text-slate-700 font-semibold ml-2">
                          {v.questionCount} Qs • {v.totalMarks} Marks • {v.durationMinutes} min
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(v.publishedAt).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
