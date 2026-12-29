import React, { useEffect, useMemo, useState } from 'react';
import {
  SlidersHorizontal,
  ChevronRight,
  Lock,
  Sparkles,
  Play,
  Trash2,
  AlertCircle,
  Clock,
  CheckCircle2,
  Database,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { listExams } from '../../services/adminDataService';
import {
  deletePrivateCustomTest,
  generateCustomMockTest,
  listPrivateCustomTests,
  summarizeQuestionPool,
} from '../../services/mockTestService';
import {
  fetchPublishedQuestionsFromFirestore,
  subscribeToCMSUpdates,
} from '../../services/cmsFirestoreService';
import { CustomMockTestRecord, DifficultyMixConfig } from '../../types/mock';
import { trackEvent } from '../../utils/analytics';

interface CustomMockBuilderPageProps {
  onNavigate: (route: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export interface CustomBuilderDraft {
  examId: string;
  selectedSubjects: string[];
  selectedTopics: string[];
  difficultyMix: DifficultyMixConfig;
  questionCount: number;
  durationMinutes: number;
  customTitle: string;
}

const CUSTOM_BUILDER_DRAFT_PREFIX = 'omrwallah_v23_custom_builder_draft_';

export function loadCustomBuilderDraft(ownerScope: string): Partial<CustomBuilderDraft> | null {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${CUSTOM_BUILDER_DRAFT_PREFIX}${ownerScope}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Partial<CustomBuilderDraft>) : null;
  } catch {
    return null;
  }
}

export function saveCustomBuilderDraft(ownerScope: string, draft: CustomBuilderDraft): void {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(`${CUSTOM_BUILDER_DRAFT_PREFIX}${ownerScope}`, JSON.stringify(draft));
  } catch {
    // Ignore storage restrictions
  }
}

export function clearCustomBuilderDraft(ownerScope: string): void {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(`${CUSTOM_BUILDER_DRAFT_PREFIX}${ownerScope}`);
  } catch {
    // Ignore storage restrictions
  }
}

const MIX_PRESETS: { label: string; mix: DifficultyMixConfig }[] = [
  { label: 'Balanced (34/33/33)', mix: { Easy: 34, Medium: 33, Hard: 33 } },
  { label: 'Foundation (60/30/10)', mix: { Easy: 60, Medium: 30, Hard: 10 } },
  { label: 'Exam Challenge (20/40/40)', mix: { Easy: 20, Medium: 40, Hard: 40 } },
];

export const CustomMockBuilderPage: React.FC<CustomMockBuilderPageProps> = ({
  onNavigate,
  showToast,
}) => {
  const { user } = useAuth();
  const ownerScope = user?.uid || 'guest';
  const [cmsVersion, setCmsVersion] = useState<number>(0);

  useEffect(() => {
    fetchPublishedQuestionsFromFirestore().catch(() => {});
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, []);

  const exams = useMemo(
    () => listExams().filter((e) => e.status === 'published'),
    [cmsVersion]
  );
  const defaultExam = useMemo(
    () => exams.find((e) => e.slug === 'ssc-cgl') || exams[0],
    [exams]
  );

  const initialDraft = useMemo(() => loadCustomBuilderDraft(ownerScope), [ownerScope]);

  const [examId, setExamId] = useState<string>(
    initialDraft?.examId || defaultExam?.id || 'all'
  );
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(
    Array.isArray(initialDraft?.selectedSubjects) ? initialDraft.selectedSubjects : []
  );
  const [selectedTopics, setSelectedTopics] = useState<string[]>(
    Array.isArray(initialDraft?.selectedTopics) ? initialDraft.selectedTopics : []
  );
  const [difficultyMix, setDifficultyMix] = useState<DifficultyMixConfig>(
    initialDraft?.difficultyMix || {
      Easy: 34,
      Medium: 33,
      Hard: 33,
    }
  );
  const [questionCount, setQuestionCount] = useState<number>(
    typeof initialDraft?.questionCount === 'number' && initialDraft.questionCount >= 1
      ? initialDraft.questionCount
      : 8
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(
    typeof initialDraft?.durationMinutes === 'number' && initialDraft.durationMinutes >= 1
      ? initialDraft.durationMinutes
      : 12
  );
  const [customTitle, setCustomTitle] = useState<string>(initialDraft?.customTitle || '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedCustomTests, setSavedCustomTests] = useState<CustomMockTestRecord[]>(() =>
    listPrivateCustomTests(ownerScope)
  );

  // Sync saved custom tests and restore scoped draft whenever ownerScope switches (guest <-> signed-in)
  useEffect(() => {
    setSavedCustomTests(listPrivateCustomTests(ownerScope));
    const scopedDraft = loadCustomBuilderDraft(ownerScope);
    if (scopedDraft) {
      if (scopedDraft.examId) setExamId(scopedDraft.examId);
      if (Array.isArray(scopedDraft.selectedSubjects)) setSelectedSubjects(scopedDraft.selectedSubjects);
      if (Array.isArray(scopedDraft.selectedTopics)) setSelectedTopics(scopedDraft.selectedTopics);
      if (scopedDraft.difficultyMix) setDifficultyMix(scopedDraft.difficultyMix);
      if (typeof scopedDraft.questionCount === 'number' && scopedDraft.questionCount >= 1) {
        setQuestionCount(scopedDraft.questionCount);
      }
      if (typeof scopedDraft.durationMinutes === 'number' && scopedDraft.durationMinutes >= 1) {
        setDurationMinutes(scopedDraft.durationMinutes);
      }
      if (typeof scopedDraft.customTitle === 'string') setCustomTitle(scopedDraft.customTitle);
    }
  }, [ownerScope]);

  // Persist builder form draft automatically so typed values survive navigation within the session (M1)
  useEffect(() => {
    saveCustomBuilderDraft(ownerScope, {
      examId,
      selectedSubjects,
      selectedTopics,
      difficultyMix,
      questionCount,
      durationMinutes,
      customTitle,
    });
  }, [
    ownerScope,
    examId,
    selectedSubjects,
    selectedTopics,
    difficultyMix,
    questionCount,
    durationMinutes,
    customTitle,
  ]);

  const examPool = useMemo(
    () => summarizeQuestionPool({ examId: examId === 'all' ? undefined : examId }),
    [examId, cmsVersion]
  );

  const matchingPool = useMemo(
    () =>
      summarizeQuestionPool({
        examId: examId === 'all' ? undefined : examId,
        subjects: selectedSubjects.length > 0 ? selectedSubjects : undefined,
        topics: selectedTopics.length > 0 ? selectedTopics : undefined,
      }),
    [examId, selectedSubjects, selectedTopics, cmsVersion]
  );

  const toggleItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, val: string) => {
    setErrorMessage(null);
    setList(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const res = generateCustomMockTest({
      ownerScope,
      title: customTitle.trim() || undefined,
      examId,
      subjects: selectedSubjects,
      topics: selectedTopics,
      difficultyMix,
      questionCount,
      durationMinutes,
    });

    if (!res.ok || !res.customTest) {
      setErrorMessage(res.error || 'Could not generate custom test.');
      return;
    }

    setSavedCustomTests(listPrivateCustomTests(ownerScope));
    clearCustomBuilderDraft(ownerScope);
    setCustomTitle('');
    trackEvent('custom_test_created', {
      exam_slug: res.customTest.examSlug,
      mock_type: 'custom',
      question_count: res.customTest.questionCount,
      subject_count: res.customTest.selectedSubjects.length,
      difficulty_mix: `${difficultyMix.Easy}/${difficultyMix.Medium}/${difficultyMix.Hard}`,
      is_demo: res.customTest.isDemonstration ? 'true' : 'false',
    });

    showToast(`Private Custom Test "${res.customTest.title}" created!`, 'success');
    onNavigate(`mock-tests/custom/${res.customTest.id}/attempt`);
  };

  const handleDeleteCustom = (id: string) => {
    deletePrivateCustomTest(id, ownerScope);
    setSavedCustomTests(listPrivateCustomTests(ownerScope));
    showToast('Private custom test deleted.', 'info');
  };

  const mixTotal = difficultyMix.Easy + difficultyMix.Medium + difficultyMix.Hard;

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20">
      {/* Header */}
      <section className="bg-white border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-12">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 mb-5"
          >
            <button type="button" onClick={() => onNavigate('')} className="hover:text-[#1E1B4B] cursor-pointer">
              Home
            </button>
            <ChevronRight size={13} />
            <button
              type="button"
              onClick={() => onNavigate('mock-tests')}
              className="hover:text-[#1E1B4B] cursor-pointer"
            >
              Mock Tests
            </button>
            <ChevronRight size={13} />
            <span className="text-slate-900 font-semibold">Custom Test Builder</span>
          </nav>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B] mb-2">
                <SlidersHorizontal size={14} className="text-[#C2410C]" />
                <span>Private Student Test Generator • 100% FREE</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Build Your Own Custom Mock Test
              </h1>
              <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                Select exam, subject(s), topic(s), difficulty mix, question count, and timer. We
                assemble your timed test exclusively from matching <strong>published</strong>{' '}
                Question Bank items and launch it directly in the CBT exam interface.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('mock-tests')}
              className="ow-btn-secondary px-4 py-2 text-xs shrink-0"
            >
              <ArrowLeft size={14} />
              All Mock Tests
            </button>
          </div>

          {/* Privacy & Demo Notice */}
          <div className="mt-6 p-4 rounded-xl bg-indigo-50/70 border border-indigo-200/80 flex items-start gap-2.5 text-xs text-slate-800">
            <Lock className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
            <div>
              <strong>Strictly Private Storage:</strong>{' '}
              {user
                ? `Signed in as ${user.email || 'Student'} — your custom tests are scoped privately to your account and never appear in the public Mock Test library.`
                : 'Guest Mode — your custom tests are saved privately in this browser only and never appear in the public Mock Test library.'}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Builder Form */}
        <form onSubmit={handleGenerate} className="lg:col-span-2 space-y-5">
          <div className="ow-card p-6 space-y-5">
            {/* Exam Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  1. Select Exam
                </label>
                <select
                  value={examId}
                  onChange={(e) => {
                    setExamId(e.target.value);
                    setSelectedSubjects([]);
                    setSelectedTopics([]);
                    setErrorMessage(null);
                  }}
                  className="w-full px-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#1E1B4B]"
                >
                  <option value="all">All Exams (Full Published Bank)</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Custom Test Name (Optional)
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g., Evening Quantitative Drill"
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#1E1B4B]"
                />
              </div>
            </div>

            {/* Subjects Multi-Select */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-extrabold text-slate-800">
                  2. Choose Subject(s){' '}
                  <span className="font-normal text-slate-500">(leave empty for all)</span>
                </label>
                {selectedSubjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubjects([]);
                      setSelectedTopics([]);
                    }}
                    className="text-[11px] font-bold text-[#1E1B4B] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              {examPool.subjects.length === 0 ? (
                <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  No published Question Bank questions exist for this exam yet. Choose{' '}
                  <strong>SSC CGL</strong> or <strong>All Exams</strong> to try with the published
                  demonstration Question Bank.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {examPool.subjects.map((sub) => {
                    const active = selectedSubjects.includes(sub);
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => toggleItem(selectedSubjects, setSelectedSubjects, sub)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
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

            {/* Topics Multi-Select */}
            {examPool.topics.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-extrabold text-slate-800">
                    3. Choose Topic(s){' '}
                    <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  {selectedTopics.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedTopics([])}
                      className="text-[11px] font-bold text-[#1E1B4B] hover:underline cursor-pointer"
                    >
                      Clear Topics
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1">
                  {examPool.topics.map((tp) => {
                    const active = selectedTopics.includes(tp);
                    return (
                      <button
                        key={tp}
                        type="button"
                        onClick={() => toggleItem(selectedTopics, setSelectedTopics, tp)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[#312E81] text-white border-[#312E81]'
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

            {/* Difficulty Mix */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-slate-800">
                  4. Difficulty Mix (%)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {MIX_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setDifficultyMix({ ...p.mix })}
                      className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 text-[10px] font-bold text-slate-700 cursor-pointer transition"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 ow-tabular">
                {(['Easy', 'Medium', 'Hard'] as const).map((level) => (
                  <div key={level} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>{level}</span>
                      <span className="text-[#1E1B4B]">{difficultyMix[level]}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={difficultyMix[level]}
                      onChange={(e) =>
                        setDifficultyMix((prev) => ({
                          ...prev,
                          [level]: Number(e.target.value),
                        }))
                      }
                      className="w-full mt-2 accent-[#1E1B4B]"
                    />
                    <div className="text-[10px] text-slate-500 mt-1">
                      Pool: {matchingPool.byDifficulty[level]} avail
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-[11px] text-slate-500">
                Current ratio total: <strong>{mixTotal}%</strong> (normalized automatically when
                allocating questions; if a difficulty bucket has fewer items, remaining slots fill
                from matching published questions).
              </div>
            </div>

            {/* Count & Duration */}
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  5. Question Count (Max {Math.max(1, matchingPool.publishedCount)})
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={questionCount}
                  onChange={(e) => {
                    setQuestionCount(Math.max(1, Number(e.target.value) || 1));
                    setErrorMessage(null);
                  }}
                  className="w-full px-3 py-2.5 text-sm font-bold rounded-xl border border-slate-200 focus:outline-none focus:border-[#1E1B4B]"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  6. Duration (Minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2.5 text-sm font-bold rounded-xl border border-slate-200 focus:outline-none focus:border-[#1E1B4B]"
                />
              </div>
            </div>

            {/* Live Pool Summary & Errors */}
            <div
              className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ow-tabular ${
                matchingPool.publishedCount >= questionCount
                  ? 'bg-indigo-50/70 border-indigo-200 text-slate-900'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                <Database size={15} className="shrink-0 text-[#1E1B4B]" />
                <span>
                  Matching Published Questions: {matchingPool.publishedCount} available
                </span>
              </div>
              <div className="text-[11px]">
                Easy: {matchingPool.byDifficulty.Easy} • Med: {matchingPool.byDifficulty.Medium} •
                Hard: {matchingPool.byDifficulty.Hard}
              </div>
            </div>

            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={
                matchingPool.publishedCount === 0 ||
                questionCount > matchingPool.publishedCount
              }
              className="w-full ow-btn-primary py-3.5 px-6 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Play size={16} />
              Generate &amp; Start Private Custom Test (100% Free)
            </button>
          </div>
        </form>

        {/* Right Column: My Private Custom Tests */}
        <div className="space-y-4">
          <div className="ow-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Lock size={14} className="text-[#1E1B4B]" />
                My Private Custom Tests ({savedCustomTests.length})
              </h2>
            </div>

            {savedCustomTests.length === 0 ? (
              <div className="p-6 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                You haven&apos;t created a custom test yet. Configure your filters on the left and
                generate one in seconds.
              </div>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                {savedCustomTests.map((ct) => (
                  <div
                    key={ct.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-slate-900 leading-snug">{ct.title}</div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(ct.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        title="Delete custom test"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span className="font-semibold text-[#1E1B4B]">{ct.examName}</span>
                      <span>• {ct.questionCount} Qs</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Clock size={10} /> {ct.durationMinutes}m
                      </span>
                    </div>
                    {ct.isDemonstration && (
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                        <Sparkles size={10} /> Demonstration / Sample
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate(`mock-tests/custom/${ct.id}/attempt`)}
                      className="w-full mt-1 ow-btn-brand py-2 text-[11px]"
                    >
                      <Play size={12} />
                      Launch Custom Test
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-start gap-1.5">
              <CheckCircle2 size={13} className="text-[#1E1B4B] shrink-0 mt-0.5" />
              <span>
                Completed custom test results also appear in your Student Dashboard with full
                section-wise accuracy and PDF export.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
