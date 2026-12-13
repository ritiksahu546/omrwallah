import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  CheckCircle2,
  FileText,
  Archive,
  X,
  Save,
  ShieldCheck,
  Languages,
  Upload,
  Filter,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AdminRecord, PublicationStatus } from '../../types/admin';
import {
  AnswerType,
  QuestionBankRecord,
  QuestionDifficulty,
  QuestionOption,
  QuestionType,
} from '../../types/cbt';
import { resolveAnswerType } from '../../utils/answerModel';
import { listCategories, listExams } from '../../services/adminDataService';
import {
  deleteQuestion,
  listQuestions,
  saveQuestion,
  updateQuestionStatus,
} from '../../services/questionBankService';

interface AdminQuestionsPageProps {
  admin: AdminRecord;
  onNavigate: (route: string) => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E'];
const PAGE_SIZE = 15;

interface QuestionFormState {
  id?: string;
  categoryId: string;
  examId: string;
  subject: string;
  topic: string;
  chapter: string;
  questionEn: string;
  questionHi: string;
  questionType: QuestionType;
  answerType: AnswerType;
  isBonus: boolean;
  options: QuestionOption[];
  correctAnswers: string[];
  explanationEn: string;
  explanationHi: string;
  difficulty: QuestionDifficulty;
  marks: number;
  negativeMarks: number;
  tagsText: string;
  sourceReference: string;
  status: PublicationStatus;
}

function makeDefaultOptions(type: QuestionType): QuestionOption[] {
  if (type === 'true_false') {
    return [
      { label: 'A', textEn: 'True', textHi: 'सत्य' },
      { label: 'B', textEn: 'False', textHi: 'असत्य' },
    ];
  }
  return [
    { label: 'A', textEn: '', textHi: '' },
    { label: 'B', textEn: '', textHi: '' },
    { label: 'C', textEn: '', textHi: '' },
    { label: 'D', textEn: '', textHi: '' },
  ];
}

export const AdminQuestionsPage: React.FC<AdminQuestionsPageProps> = ({ admin, onNavigate }) => {
  const categories = useMemo(() => listCategories(), []);
  const exams = useMemo(() => listExams(), []);
  const [refreshTick, setRefreshTick] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [examFilter, setExamFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [topicFilter, setTopicFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<QuestionDifficulty | 'All'>('All');
  const [languageFilter, setLanguageFilter] = useState<'All' | 'Bilingual' | 'English' | 'Hindi'>('All');
  const [statusFilter, setStatusFilter] = useState<PublicationStatus | 'all'>('all');
  const [page, setPage] = useState(1);

  // Feedback banner
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Editor modal
  const [editing, setEditing] = useState<QuestionFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const allQuestions = useMemo(() => {
    void refreshTick;
    return listQuestions();
  }, [refreshTick]);

  const distinctSubjects = useMemo(() => {
    const set = new Set<string>();
    allQuestions.forEach((q) => {
      if (q.subject) set.add(q.subject);
    });
    return Array.from(set).sort();
  }, [allQuestions]);

  const filteredQuestions = useMemo(() => {
    void refreshTick;
    return listQuestions({
      examId: examFilter,
      subject: subjectFilter,
      topic: topicFilter.trim() || undefined,
      difficulty: difficultyFilter,
      language: languageFilter,
      status: statusFilter,
      search,
    });
  }, [
    refreshTick,
    examFilter,
    subjectFilter,
    topicFilter,
    difficultyFilter,
    languageFilter,
    statusFilter,
    search,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedQuestions = filteredQuestions.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const stats = useMemo(() => {
    return {
      total: allQuestions.length,
      published: allQuestions.filter((q) => q.status === 'published').length,
      draft: allQuestions.filter((q) => q.status === 'draft').length,
      bilingual: allQuestions.filter((q) => q.questionEn.trim() && q.questionHi.trim()).length,
    };
  }, [allQuestions]);

  const openCreateModal = () => {
    const defaultExam = exams.find((e) => e.slug === 'ssc-cgl') || exams[0];
    setFormError(null);
    setEditing({
      categoryId: defaultExam?.categoryId || categories[0]?.id || '',
      examId: defaultExam?.id || '',
      subject: '',
      topic: '',
      chapter: '',
      questionEn: '',
      questionHi: '',
      questionType: 'single_correct',
      answerType: 'single',
      isBonus: false,
      options: makeDefaultOptions('single_correct'),
      correctAnswers: ['A'],
      explanationEn: '',
      explanationHi: '',
      difficulty: 'Medium',
      marks: 2,
      negativeMarks: -0.5,
      tagsText: '',
      sourceReference: '',
      status: 'draft',
    });
  };

  const openEditModal = (q: QuestionBankRecord) => {
    setFormError(null);
    const resolvedType = resolveAnswerType({
      answerType: q.answerType,
      isBonus: q.isBonus,
      correctAnswers: q.correctAnswers,
    });
    setEditing({
      id: q.id,
      categoryId: q.categoryId,
      examId: q.examId,
      subject: q.subject,
      topic: q.topic,
      chapter: q.chapter,
      questionEn: q.questionEn,
      questionHi: q.questionHi,
      questionType: q.questionType,
      answerType: resolvedType,
      isBonus: resolvedType === 'bonus',
      options: q.options.map((o) => ({ ...o })),
      correctAnswers: [...q.correctAnswers],
      explanationEn: q.explanationEn,
      explanationHi: q.explanationHi,
      difficulty: q.difficulty,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      tagsText: (q.tags || []).join(', '),
      sourceReference: q.sourceReference || '',
      status: q.status,
    });
  };

  const handleQuestionTypeChange = (nextType: QuestionType) => {
    if (!editing) return;
    if (nextType === 'true_false') {
      setEditing({
        ...editing,
        questionType: nextType,
        options: makeDefaultOptions('true_false'),
        correctAnswers: editing.correctAnswers.filter((a) => a === 'A' || a === 'B').slice(0, 1),
      });
      return;
    }
    const nextOptions =
      editing.options.length < 4 ? makeDefaultOptions(nextType) : editing.options;
    setEditing({
      ...editing,
      questionType: nextType,
      options: nextOptions,
      correctAnswers:
        nextType === 'single_correct'
          ? editing.correctAnswers.slice(0, 1)
          : editing.correctAnswers,
    });
  };

  const handleAnswerTypeChange = (nextAnswerType: AnswerType) => {
    if (!editing) return;
    if (nextAnswerType === 'bonus') {
      setEditing({
        ...editing,
        answerType: 'bonus',
        isBonus: true,
        correctAnswers: editing.options.map((o) => o.label),
      });
      return;
    }
    if (nextAnswerType === 'multi') {
      setEditing({
        ...editing,
        answerType: 'multi',
        isBonus: false,
        correctAnswers: editing.correctAnswers.length > 0 ? editing.correctAnswers : ['A'],
      });
      return;
    }
    setEditing({
      ...editing,
      answerType: 'single',
      isBonus: false,
      correctAnswers: editing.correctAnswers.slice(0, 1).length > 0 ? editing.correctAnswers.slice(0, 1) : ['A'],
    });
  };

  const toggleCorrectAnswer = (label: string) => {
    if (!editing || editing.isBonus || editing.answerType === 'bonus') return;
    if (editing.questionType === 'multiple_correct' || editing.answerType === 'multi') {
      const exists = editing.correctAnswers.includes(label);
      const next = exists
        ? editing.correctAnswers.filter((l) => l !== label)
        : [...editing.correctAnswers, label].sort();
      setEditing({ ...editing, correctAnswers: next });
    } else {
      setEditing({ ...editing, correctAnswers: [label] });
    }
  };

  const handleAddOption = () => {
    if (!editing || editing.options.length >= 5) return;
    const nextLabel = OPTION_LABELS[editing.options.length];
    setEditing({
      ...editing,
      options: [...editing.options, { label: nextLabel, textEn: '', textHi: '' }],
    });
  };

  const handleRemoveLastOption = () => {
    if (!editing || editing.options.length <= 2) return;
    const removed = editing.options[editing.options.length - 1];
    setEditing({
      ...editing,
      options: editing.options.slice(0, -1),
      correctAnswers: editing.correctAnswers.filter((a) => a !== removed.label),
    });
  };

  const handleSave = () => {
    if (!editing) return;
    const selectedExam = exams.find((e) => e.id === editing.examId);
    if (!selectedExam) {
      setFormError('Select a valid exam.');
      return;
    }
    if (!editing.subject.trim()) {
      setFormError('Subject is required.');
      return;
    }
    if (!editing.questionEn.trim() && !editing.questionHi.trim()) {
      setFormError('Enter question text in English, Hindi, or both.');
      return;
    }
    const cleanedOptions = editing.options.filter(
      (o) => o.textEn.trim().length > 0 || o.textHi.trim().length > 0
    );
    if (cleanedOptions.length < 2) {
      setFormError('Provide text for at least 2 options.');
      return;
    }
    const validLabels = new Set(cleanedOptions.map((o) => o.label));
    const isBonusMode = editing.isBonus || editing.answerType === 'bonus';
    const validCorrect = isBonusMode
      ? cleanedOptions.map((o) => o.label)
      : editing.correctAnswers.filter((a) => validLabels.has(a));
    if (!isBonusMode && validCorrect.length === 0) {
      setFormError('Select at least one valid correct answer option.');
      return;
    }
    if (
      !isBonusMode &&
      editing.answerType === 'single' &&
      editing.questionType !== 'multiple_correct' &&
      validCorrect.length > 1
    ) {
      setFormError('Single-correct questions must have exactly one correct answer. Switch Answer Mode to Multi (Any-of) for multiple accepted options.');
      return;
    }
    if (!Number.isFinite(editing.marks) || editing.marks <= 0) {
      setFormError('Marks must be a positive number.');
      return;
    }

    const negSigned =
      editing.negativeMarks > 0 ? -Math.abs(editing.negativeMarks) : editing.negativeMarks;

    const remappedOptions = cleanedOptions.map((o, idx) => ({
      oldLabel: o.label,
      label: OPTION_LABELS[idx] || o.label,
      textEn: o.textEn.trim(),
      textHi: o.textHi.trim(),
    }));
    const labelRemap = new Map<string, string>(remappedOptions.map((o) => [o.oldLabel, o.label]));
    const remappedCorrect: string[] = Array.from(
      new Set<string>(validCorrect.map((a) => labelRemap.get(a) || a))
    ).sort();

    const saved = saveQuestion(
      {
        id: editing.id,
        categoryId: selectedExam.categoryId,
        examId: selectedExam.id,
        examName: selectedExam.name,
        subject: editing.subject.trim(),
        topic: editing.topic.trim() || 'General',
        chapter: editing.chapter.trim(),
        questionEn: editing.questionEn.trim(),
        questionHi: editing.questionHi.trim(),
        questionType: editing.questionType,
        answerType: isBonusMode
          ? 'bonus'
          : remappedCorrect.length > 1
          ? 'multi'
          : editing.answerType === 'multi'
          ? 'multi'
          : 'single',
        isBonus: isBonusMode || undefined,
        options: remappedOptions.map(({ label, textEn, textHi }) => ({
          label,
          textEn,
          textHi,
        })),
        correctAnswers: remappedCorrect,
        explanationEn: editing.explanationEn.trim(),
        explanationHi: editing.explanationHi.trim(),
        difficulty: editing.difficulty,
        marks: Number(editing.marks),
        negativeMarks: negSigned === 0 ? 0 : Number(negSigned),
        tags: editing.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        sourceReference: editing.sourceReference.trim(),
        status: editing.status,
      },
      { uid: admin.uid, email: admin.email }
    );

    setEditing(null);
    setFormError(null);
    setRefreshTick((t) => t + 1);
    setBanner({
      type: 'success',
      text: editing.id
        ? `Updated question ${saved.id}. Already-published CBT paper snapshots remain untouched.`
        : `Created question ${saved.id} (${saved.status}).`,
    });
  };

  const handleStatusChange = (q: QuestionBankRecord, status: PublicationStatus) => {
    updateQuestionStatus(q.id, status, { uid: admin.uid, email: admin.email });
    setRefreshTick((t) => t + 1);
    setBanner({
      type: 'success',
      text: `Question ${q.id} marked as ${status}.`,
    });
  };

  const handleDelete = (q: QuestionBankRecord) => {
    deleteQuestion(q.id, { uid: admin.uid, email: admin.email });
    setRefreshTick((t) => t + 1);
    setBanner({
      type: 'success',
      text: `Deleted question ${q.id} from Central Question Bank. Already-published CBT paper snapshots are unaffected.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">Central Question Bank</h2>
          <p className="text-sm text-slate-500 mt-1">
            Manage bilingual (English &amp; Hindi) reusable questions. Published CBT papers store immutable snapshots, so edits here never corrupt live exams.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('admin/import')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-sm transition"
          >
            <Upload size={16} />
            Bulk Import
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm shadow-sm transition"
          >
            <Plus size={16} />
            Add Question
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Questions</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Published</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{stats.published}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Drafts</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">{stats.draft}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Bilingual (EN + HI)</div>
          <div className="text-2xl font-extrabold text-indigo-700 mt-1">{stats.bilingual}</div>
        </div>
      </div>

      {/* Safe-edit & copyright guardrail notice */}
      <div className="flex items-start gap-3 bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-3.5 text-xs text-slate-800">
        <ShieldCheck size={16} className="text-[#1E1B4B] shrink-0 mt-0.5" />
        <p>
          <strong>Safe Snapshot &amp; Copyright Guardrail:</strong> Editing or deleting a question
          here only updates the Central Question Bank (published paper snapshots remain immutable).
          Only enter original, public-domain, or explicitly licensed questions —{' '}
          <strong>
            do not copy copyrighted coaching institute test series, paid books, or unauthorized
            third-party logos/trademarks
          </strong>
          .
        </p>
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
          <button type="button" onClick={() => setBanner(null)} aria-label="Dismiss message">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
          <Filter size={13} />
          Search &amp; Filters ({filteredQuestions.length} matching)
        </div>
        <div className="flex flex-wrap gap-2.5">
          <div className="relative flex-[2_1_240px] min-w-[200px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search question text, ID, topic, tags..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
            />
          </div>
          <select
            value={examFilter}
            onChange={(e) => {
              setExamFilter(e.target.value);
              setPage(1);
            }}
            className="flex-[1_1_150px] min-w-[140px] px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
            aria-label="Filter by exam"
          >
            <option value="all">All Exams</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setPage(1);
            }}
            className="flex-[1_1_150px] min-w-[140px] px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
            aria-label="Filter by subject"
          >
            <option value="all">All Subjects</option>
            {distinctSubjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={topicFilter}
            onChange={(e) => {
              setTopicFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by topic..."
            className="flex-[1_1_150px] min-w-[140px] px-3 py-2 text-sm rounded-lg border border-slate-200"
          />
          <select
            value={difficultyFilter}
            onChange={(e) => {
              setDifficultyFilter(e.target.value as QuestionDifficulty | 'All');
              setPage(1);
            }}
            className="flex-[1_1_120px] min-w-[120px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white"
            aria-label="Filter by difficulty"
          >
            <option value="All">All Diff.</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as PublicationStatus | 'all');
              setPage(1);
            }}
            className="flex-[1_1_125px] min-w-[125px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white"
            aria-label="Filter by status"
          >
            <option value="all">All Status</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <Languages size={14} className="text-slate-400 shrink-0" />
            <span>Language:</span>
            {(['All', 'Bilingual', 'English', 'Hindi'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  setLanguageFilter(lang);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  languageFilter === lang
                    ? 'bg-[#1E1B4B] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
          {(search ||
            examFilter !== 'all' ||
            subjectFilter !== 'all' ||
            topicFilter ||
            difficultyFilter !== 'All' ||
            languageFilter !== 'All' ||
            statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setExamFilter('all');
                setSubjectFilter('all');
                setTopicFilter('');
                setDifficultyFilter('All');
                setLanguageFilter('All');
                setStatusFilter('all');
                setPage(1);
              }}
              className="text-xs font-semibold text-[#1E1B4B] hover:underline"
            >
              Reset all filters
            </button>
          )}
        </div>
      </div>

      {/* Question List Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {pagedQuestions.length === 0 ? (
          <div className="p-10 text-center">
            <FileText size={32} className="mx-auto text-slate-300 mb-3" />
            <p className="font-bold text-slate-800">No questions match your current filters.</p>
            <p className="text-sm text-slate-500 mt-1">
              Add a question manually or import a batch from Excel, CSV, JSON, or Plain Text.
            </p>
          </div>
        ) : (
          <>
            <div className="md:hidden px-4 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 flex items-center justify-between">
              <span>Scroll horizontally to view all columns</span>
              <span aria-hidden="true">→</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Question &amp; Metadata</th>
                  <th className="py-3 px-3">Exam / Subject</th>
                  <th className="py-3 px-3">Type &amp; Key</th>
                  <th className="py-3 px-3">Marks</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pagedQuestions.map((q) => {
                  const isBilingual = Boolean(q.questionEn.trim() && q.questionHi.trim());
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="font-mono text-[11px] text-slate-400">{q.id}</span>
                          {q.isDemonstration && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              DEMO SAMPLE
                            </span>
                          )}
                          {isBilingual && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                              EN + HI
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                            {q.difficulty}
                          </span>
                        </div>
                        <p className="font-semibold text-slate-900 line-clamp-2">
                          {q.questionEn || q.questionHi}
                        </p>
                        {q.questionEn && q.questionHi && (
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                            {q.questionHi}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-slate-500">
                          <span>Topic: {q.topic || 'General'}</span>
                          {q.chapter && <span>• Ch: {q.chapter}</span>}
                          {q.sourceReference && <span>• {q.sourceReference}</span>}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{q.examName}</div>
                        <div className="text-xs text-slate-500">{q.subject}</div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {(() => {
                          const qAnswerType = resolveAnswerType({
                            answerType: q.answerType,
                            isBonus: q.isBonus,
                            correctAnswers: q.correctAnswers,
                          });
                          return (
                            <>
                              <div className="text-xs font-semibold text-slate-700 capitalize">
                                {qAnswerType === 'bonus'
                                  ? 'Bonus (ALL)'
                                  : qAnswerType === 'multi'
                                  ? 'Multi (Any-of)'
                                  : q.questionType.replace('_', ' ')}
                              </div>
                              <div
                                className={`text-xs font-bold mt-0.5 ${
                                  qAnswerType === 'bonus' ? 'text-amber-700' : 'text-emerald-700'
                                }`}
                              >
                                {qAnswerType === 'bonus'
                                  ? 'Bonus — marks to all (ALL)'
                                  : `Ans: ${q.correctAnswers.join(' | ')}`}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {q.options.length} options
                              </div>
                            </>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-xs">
                        <span className="font-bold text-emerald-700">+{q.marks}</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="font-bold text-rose-600">
                          {q.negativeMarks < 0 ? `-${Math.abs(q.negativeMarks)}` : '0'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                            q.status === 'published'
                              ? 'bg-emerald-100 text-emerald-800'
                              : q.status === 'draft'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {q.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(q)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title="Edit question"
                          >
                            <Edit3 size={14} />
                          </button>
                          {q.status !== 'published' ? (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(q, 'published')}
                              className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                              title="Mark Published"
                            >
                              <CheckCircle2 size={14} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(q, 'archived')}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                              title="Archive"
                            >
                              <Archive size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(q)}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                            title="Delete from Question Bank"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
            <span>
              Page {safePage} of {totalPages} ({filteredQuestions.length} questions)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Question Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {editing.id ? `Edit Question (${editing.id})` : 'Add Question to Central Bank'}
                </h3>
                <p className="text-xs text-slate-500">
                  Supports English, Hindi, or Bilingual text, single/multiple correct, and True/False.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
                  {formError}
                </div>
              )}

              {/* Exam & Classification */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exam *</label>
                  <select
                    value={editing.examId}
                    onChange={(e) => {
                      const ex = exams.find((x) => x.id === e.target.value);
                      setEditing({
                        ...editing,
                        examId: e.target.value,
                        categoryId: ex?.categoryId || editing.categoryId,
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
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Subject *</label>
                  <input
                    type="text"
                    value={editing.subject}
                    onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
                    placeholder="e.g., Quantitative Aptitude"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Topic</label>
                  <input
                    type="text"
                    value={editing.topic}
                    onChange={(e) => setEditing({ ...editing, topic: e.target.value })}
                    placeholder="e.g., Percentage"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Chapter</label>
                  <input
                    type="text"
                    value={editing.chapter}
                    onChange={(e) => setEditing({ ...editing, chapter: e.target.value })}
                    placeholder="e.g., Arithmetic"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              {/* Type, Difficulty, Marks, Status */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Question Type</label>
                  <select
                    value={editing.questionType}
                    onChange={(e) => handleQuestionTypeChange(e.target.value as QuestionType)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="single_correct">Single Correct</option>
                    <option value="multiple_correct">Multiple Correct</option>
                    <option value="true_false">True / False</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Difficulty</label>
                  <select
                    value={editing.difficulty}
                    onChange={(e) =>
                      setEditing({ ...editing, difficulty: e.target.value as QuestionDifficulty })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Marks (+)</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    value={editing.marks}
                    onChange={(e) => setEditing({ ...editing, marks: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Negative (≤ 0)</label>
                  <input
                    type="number"
                    step="0.25"
                    max="0"
                    value={editing.negativeMarks}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setEditing({ ...editing, negativeMarks: val > 0 ? -val : val });
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={editing.status}
                    onChange={(e) =>
                      setEditing({ ...editing, status: e.target.value as PublicationStatus })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              {/* Question Stem Bilingual */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Question Text (English) *
                  </label>
                  <textarea
                    rows={3}
                    value={editing.questionEn}
                    onChange={(e) => setEditing({ ...editing, questionEn: e.target.value })}
                    placeholder="Enter question statement in English..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Question Text (Hindi / हिन्दी — Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={editing.questionHi}
                    onChange={(e) => setEditing({ ...editing, questionHi: e.target.value })}
                    placeholder="प्रश्न हिन्दी में लिखें (वैकल्पिक)..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              {/* Options & Correct Answer Selection */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Answer Key Mode:
                    </label>
                    <select
                      value={editing.answerType}
                      onChange={(e) => handleAnswerTypeChange(e.target.value as AnswerType)}
                      className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-800"
                    >
                      <option value="single">Single (A–E)</option>
                      <option value="multi">Multi-Correct Any-of (A|B)</option>
                      <option value="bonus">Bonus — marks to all (ALL)</option>
                    </select>
                  </div>
                  {editing.questionType !== 'true_false' && (
                    <div className="flex items-center gap-2">
                      {editing.options.length < 5 && (
                        <button
                          type="button"
                          onClick={handleAddOption}
                          className="text-xs font-semibold text-[#1E1B4B] hover:underline"
                        >
                          + Add Option E
                        </button>
                      )}
                      {editing.options.length > 2 && (
                        <button
                          type="button"
                          onClick={handleRemoveLastOption}
                          className="text-xs font-semibold text-rose-600 hover:underline"
                        >
                          Remove Last
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {editing.options.map((opt, idx) => {
                    const isCorrect = editing.correctAnswers.includes(opt.label);
                    return (
                      <div
                        key={opt.label}
                        className={`grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2.5 rounded-xl border ${
                          isCorrect
                            ? 'bg-emerald-50/70 border-emerald-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="md:col-span-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleCorrectAnswer(opt.label)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border transition ${
                              isCorrect
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-slate-700 border-slate-300 hover:border-emerald-400'
                            }`}
                          >
                            {opt.label} {isCorrect ? '✓' : ''}
                          </button>
                        </div>
                        <div className="md:col-span-5">
                          <input
                            type="text"
                            value={opt.textEn}
                            onChange={(e) => {
                              const next = [...editing.options];
                              next[idx] = { ...next[idx], textEn: e.target.value };
                              setEditing({ ...editing, options: next });
                            }}
                            placeholder={
                              opt.label === 'E'
                                ? 'Option E (English — e.g. None of the above)'
                                : `Option ${opt.label} (English)`
                            }
                            className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 bg-white"
                          />
                        </div>
                        <div className="md:col-span-5">
                          <input
                            type="text"
                            value={opt.textHi}
                            onChange={(e) => {
                              const next = [...editing.options];
                              next[idx] = { ...next[idx], textHi: e.target.value };
                              setEditing({ ...editing, options: next });
                            }}
                            placeholder={
                              opt.label === 'E'
                                ? 'विकल्प E (हिन्दी — जैसे: उपर्युक्त में से कोई नहीं)'
                                : `विकल्प ${opt.label} (हिन्दी — वैकल्पिक)`
                            }
                            className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 bg-white"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Explanations */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Explanation (English)
                  </label>
                  <textarea
                    rows={2}
                    value={editing.explanationEn}
                    onChange={(e) => setEditing({ ...editing, explanationEn: e.target.value })}
                    placeholder="Step-by-step solution..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Explanation (Hindi — Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={editing.explanationHi}
                    onChange={(e) => setEditing({ ...editing, explanationHi: e.target.value })}
                    placeholder="व्याख्या हिन्दी में..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              {/* Tags & Source Reference */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={editing.tagsText}
                    onChange={(e) => setEditing({ ...editing, tagsText: e.target.value })}
                    placeholder="SSC, Arithmetic, Ratio"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Source / Reference
                  </label>
                  <input
                    type="text"
                    value={editing.sourceReference}
                    onChange={(e) => setEditing({ ...editing, sourceReference: e.target.value })}
                    placeholder="e.g., Original Practice Item / Official Board Ref"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm shadow-sm"
              >
                <Save size={15} />
                {editing.id ? 'Save Changes' : 'Create Question'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
