import React, { useMemo } from 'react';
import {
  TrendingUp,
  Target,
  Zap,
  Award,
  AlertTriangle,
  CheckCircle2,
  PenTool,
  Layers,
} from 'lucide-react';
import { TestResult } from '../types/omr';
import { resolveAnswerKeyStatus } from '../utils/unifiedScoringEngine';

interface AnalyticsPageProps {
  onNavigate?: (route: string) => void;
  testResults?: TestResult[];
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  onNavigate,
  testResults = [],
}) => {
  const hasData = testResults.length > 0;

  const analytics = useMemo(() => {
    if (!hasData) {
      return {
        avgSecPerQ: 0,
        overallAccuracy: 0,
        avgScorePct: 0,
        totalCorrect: 0,
        totalWrong: 0,
        totalSkipped: 0,
        totalQuestionsAll: 0,
        subjectBreakdown: [
          { subject: 'Physics', accuracy: 0, speed: '—', color: 'bg-[#1E1B4B]' },
          { subject: 'Chemistry', accuracy: 0, speed: '—', color: 'bg-indigo-500' },
          { subject: 'Biology', accuracy: 0, speed: '—', color: 'bg-[#15803D]' },
          { subject: 'Mathematics', accuracy: 0, speed: '—', color: 'bg-[#EA580C]' },
        ],
        recentTrend: [] as { label: string; score: number; testName: string }[],
      };
    }

    const scoredResults = testResults.filter(
      (tr) => resolveAnswerKeyStatus(tr).status !== 'missing'
    );

    let totalSeconds = 0;
    let totalAttempted = 0;
    let totalEvaluatedAttempted = 0;
    let totalCorrect = 0;
    let totalWrong = 0;
    let totalSkipped = 0;
    let totalQuestionsAll = 0;

    for (const tr of testResults) {
      totalAttempted += tr.attempted || 0;
      totalQuestionsAll += tr.totalQuestions || 0;

      if (tr.timeTaken && tr.timeTaken.includes(':')) {
        const [m, s] = tr.timeTaken.split(':').map((n) => parseInt(n, 10) || 0);
        totalSeconds += m * 60 + s;
      } else {
        totalSeconds += (tr.attempted || 1) * 32;
      }
    }

    for (const tr of scoredResults) {
      totalCorrect += tr.correct || 0;
      totalWrong += tr.wrong || 0;
      totalEvaluatedAttempted += (tr.correct || 0) + (tr.wrong || 0);
      totalSkipped += tr.unattempted || 0;
    }

    const avgSecPerQ =
      totalAttempted > 0 ? Number((totalSeconds / totalAttempted).toFixed(1)) : 0;
    const overallAccuracy =
      totalEvaluatedAttempted > 0
        ? Math.round((totalCorrect / totalEvaluatedAttempted) * 100)
        : 0;

    const pcts = scoredResults.map((tr) => {
      const denom = tr.maxScore || tr.totalQuestions * (tr.markingCorrect || 4);
      return denom > 0 ? Math.min(100, Math.round((tr.score / denom) * 100)) : 0;
    });
    const avgScorePct =
      scoredResults.length > 0
        ? Math.round(pcts.reduce((a, b) => a + b, 0) / scoredResults.length)
        : 0;

    // Subject aggregation — asal section/subject naam se, sirf 4 fixed nahi.
    // Pehle General Studies/Hindi jaise section gin te hi nahi the, isliye
    // subject accuracy khali dikhti thi.
    const subjAcc = new Map<string, { correct: number; wrong: number }>();
    const addSubject = (name: string, correct: number, wrong: number) => {
      const clean = String(name || '').trim();
      if (!clean || correct + wrong <= 0) return;
      const entry = subjAcc.get(clean) || { correct: 0, wrong: 0 };
      entry.correct += correct;
      entry.wrong += wrong;
      subjAcc.set(clean, entry);
    };
    for (const tr of scoredResults) {
      if (tr.sectionPerformance && tr.sectionPerformance.length > 0) {
        for (const sec of tr.sectionPerformance) {
          addSubject(sec.sectionName, sec.correct || 0, sec.wrong || 0);
        }
      } else if (tr.subjectWise && tr.subjectWise.length > 0) {
        for (const sub of tr.subjectWise) {
          const total = Math.max(0, Math.round(sub.total || 0));
          const correct = Math.max(0, Math.min(total, Math.round((sub.percentage / 100) * total)));
          addSubject(sub.subject, correct, total - correct);
        }
      }
    }
    const subjectColors = ['bg-[#1E1B4B]', 'bg-indigo-500', 'bg-[#15803D]', 'bg-[#EA580C]', 'bg-sky-600', 'bg-rose-500'];
    const subjectBreakdown = Array.from(subjAcc.entries())
      .map(([subject, entry], i) => {
        const evaluated = entry.correct + entry.wrong;
        const acc = evaluated > 0 ? Math.round((entry.correct / evaluated) * 100) : 0;
        return {
          subject,
          accuracy: acc,
          speed: evaluated === 0 ? 'No data' : acc >= 80 ? 'Strong' : acc >= 60 ? 'Moderate' : 'Needs Focus',
          color: subjectColors[i % subjectColors.length],
        };
      })
      .sort((a, b) => b.accuracy - a.accuracy)
      .slice(0, 8);

    const recentTrend = scoredResults
      .slice(0, 7)
      .reverse()
      .map((tr, i) => {
        const denom = tr.maxScore || tr.totalQuestions * (tr.markingCorrect || 4);
        return {
          label: `T${i + 1}`,
          score:
            denom > 0 ? Math.min(100, Math.round((tr.score / denom) * 100)) : 0,
          testName: tr.testName,
        };
      });

    return {
      avgSecPerQ,
      overallAccuracy,
      avgScorePct,
      totalCorrect,
      totalWrong,
      totalSkipped,
      totalQuestionsAll,
      subjectBreakdown,
      recentTrend,
    };
  }, [hasData, testResults]);

  return (
    <div className="ow-container py-6 sm:py-8 lg:py-10 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Performance Analytics & Insights
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
          Deep dive into your bubbling speed, subject-wise accuracy, and response distribution
        </p>
      </div>

      {/* Top 3 Highlight Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="ow-card p-5 border-t-4 border-t-[#1E1B4B]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Avg. Time Per Question
            </span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-900 ow-tabular mt-2">
            {hasData ? `${analytics.avgSecPerQ} sec` : '0.0 sec'}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {hasData
              ? `Calculated across ${testResults.length} evaluated test(s)`
              : 'Complete a practice test to measure speed'}
          </p>
        </div>

        <div className="ow-card p-5 border-t-4 border-t-[#15803D]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Overall Accuracy Rate
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#15803D] flex items-center justify-center">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#15803D] ow-tabular mt-2">
            {hasData ? `${analytics.overallAccuracy}%` : '0%'}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {hasData
              ? `${analytics.totalCorrect} correct out of ${analytics.totalCorrect + analytics.totalWrong} attempted`
              : 'No practice data recorded yet'}
          </p>
        </div>

        <div className="ow-card p-5 border-t-4 border-t-[#C2410C]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Average Net Score %
            </span>
            <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#C2410C] flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#C2410C] ow-tabular mt-2">
            {hasData ? `${analytics.avgScorePct}%` : '—'}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {hasData
              ? `Across ${analytics.totalQuestionsAll} total questions evaluated`
              : 'Take a mock test to unlock score analytics'}
          </p>
        </div>
      </div>

      {/* Empty State Call-to-Action when no tests taken */}
      {!hasData && (
        <div className="ow-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center mx-auto">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto">
            <h3 className="text-base font-extrabold text-slate-900">
              Your Analytics Dashboard is Ready
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Once you complete an online OMR practice test, your real accuracy trends, subject breakdown, and response statistics will appear here automatically.
            </p>
          </div>
          {onNavigate && (
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('practice')}
                className="px-4 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Start Practice Test</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('templates')}
                className="px-4 py-2.5 bg-[#1E1B4B] hover:bg-[#312E81] text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Explore Templates</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Test-by-Test Score Trend */}
        <div className="ow-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Score Progression Trajectory
              </h3>
              <p className="text-xs text-slate-500">
                Percentage score across your recent evaluated tests
              </p>
            </div>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
              {hasData ? `${testResults.length} Attempt(s)` : '0% Avg'}
            </span>
          </div>

          <div className="h-52 flex items-end justify-between gap-3 pt-6 px-2 border-b border-slate-200">
            {(hasData
              ? analytics.recentTrend
              : [
                  { label: 'T1', score: 0, testName: 'No test' },
                  { label: 'T2', score: 0, testName: 'No test' },
                  { label: 'T3', score: 0, testName: 'No test' },
                  { label: 'T4', score: 0, testName: 'No test' },
                  { label: 'T5', score: 0, testName: 'No test' },
                ]
            ).map((item, idx) => (
              <div
                key={idx}
                className="flex-1 flex flex-col items-center gap-2 h-full justify-end"
                title={`${item.testName}: ${item.score}%`}
              >
                <span className="text-[11px] font-extrabold text-[#1E1B4B] ow-tabular">
                  {item.score}%
                </span>
                <div className="w-full max-w-[42px] bg-indigo-100/80 rounded-t-xl overflow-hidden flex items-end h-36">
                  <div
                    className={`w-full rounded-t-xl transition-all duration-500 ${item.score < 0 ? 'bg-rose-500' : 'bg-gradient-to-t from-[#1E1B4B] to-indigo-500'}`}
                    style={{ height: `${Math.max(2, Math.abs(item.score))}%` }}
                  />
                </div>
                <span className="text-xs font-bold text-slate-600">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Subject-wise Mastery */}
        <div className="ow-card p-6 space-y-4">
          <div>
            <h3 className="font-extrabold text-base text-slate-900">
              Subject Mastery Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              Accuracy by subject across evaluated sections
            </p>
          </div>

          <div className="space-y-4 pt-2">
            {analytics.subjectBreakdown.length === 0 && (
              <p className="text-xs text-slate-500">
                Section-wise data wala evaluated test karne par subject accuracy yahan dikhegi.
              </p>
            )}
            {analytics.subjectBreakdown.map((item) => (
              <div key={item.subject} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">{item.subject}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-slate-500">
                      Status: <strong>{item.speed}</strong>
                    </span>
                    <span className="font-black text-slate-900">{item.accuracy}%</span>
                  </div>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${item.color} rounded-full transition-all duration-500`}
                    style={{ width: `${item.accuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Cumulative Response Distribution */}
      <div className="ow-card p-6 space-y-4">
        <h3 className="font-extrabold text-base text-slate-900">
          Cumulative Response Distribution
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Correct Responses</span>
            </div>
            <div className="text-2xl font-black text-emerald-950">
              {analytics.totalCorrect} Questions
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed">
              Total questions answered accurately across all your evaluated OMR tests.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1.5">
            <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>Incorrect Responses (Negative Marks)</span>
            </div>
            <div className="text-2xl font-black text-rose-950">
              {analytics.totalWrong} Questions
            </div>
            <p className="text-xs text-rose-800 leading-relaxed">
              Review these questions in your test scorecards to eliminate negative marking penalties.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
            <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
              <TrendingUp className="w-4 h-4 text-amber-600" />
              <span>Unattempted / Skipped</span>
            </div>
            <div className="text-2xl font-black text-amber-950">
              {analytics.totalSkipped} Questions
            </div>
            <p className="text-xs text-amber-800 leading-relaxed">
              Questions left blank across your online OMR practice sheets.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
