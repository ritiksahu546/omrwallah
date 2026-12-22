import React, { useState, useMemo } from 'react';
import {
  CheckSquare,
  Calendar,
  Award,
  ArrowRight,
  Search,
  PenTool,
  Trash2,
} from 'lucide-react';
import { TestResult } from '../types/omr';
import { resolveAnswerKeyStatus } from '../utils/unifiedScoringEngine';

interface MyTestsPageProps {
  onViewResult: (testId: string) => void;
  onNavigate: (route: string) => void;
  testResults?: TestResult[];
  onDeleteResult?: (testId: string) => void;
}

export const MyTestsPage: React.FC<MyTestsPageProps> = ({
  onViewResult,
  onNavigate,
  testResults = [],
  onDeleteResult,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredTests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return testResults;
    return testResults.filter(
      (t) =>
        t.testName.toLowerCase().includes(q) ||
        t.date.toLowerCase().includes(q)
    );
  }, [testResults, searchTerm]);

  const stats = useMemo(() => {
    const total = testResults.length;
    const scored = testResults.filter((t) => resolveAnswerKeyStatus(t).status !== 'missing');
    if (scored.length === 0) {
      return { total, avgAccuracy: null, bestPct: null };
    }
    const avgAccuracy = Math.round(
      scored.reduce((acc, t) => acc + (t.accuracy || 0), 0) / scored.length
    );
    const bestPct = Math.max(
      ...scored.map((t) => {
        const denom = t.maxScore || t.totalQuestions * (t.markingCorrect || 4);
        return denom > 0 ? Math.max(0, Math.round((t.score / denom) * 100)) : 0;
      })
    );
    return { total, avgAccuracy, bestPct };
  }, [testResults]);

  return (
    <div className="ow-container py-6 sm:py-8 lg:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            My Practice Tests
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Track all your attempted digital OMR sessions, scores, accuracy, and detailed reports
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="px-4 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
          >
            <PenTool className="w-4 h-4" />
            <span>Take New Practice Test</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="ow-card p-4 sm:p-5 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 font-semibold">Total Attempts</div>
            <div className="text-2xl font-extrabold text-slate-900 ow-tabular mt-0.5">
              {stats.total} Tests
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center">
            <CheckSquare className="w-5 h-5" />
          </div>
        </div>

        <div className="ow-card p-4 sm:p-5 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 font-semibold">Average Accuracy</div>
            <div className="text-2xl font-extrabold text-[#15803D] ow-tabular mt-0.5">
              {stats.avgAccuracy !== null ? `${stats.avgAccuracy}%` : '—'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#15803D] flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
        </div>

        <div className="ow-card p-4 sm:p-5 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 font-semibold">Highest Score %</div>
            <div className="text-2xl font-extrabold text-[#C2410C] ow-tabular mt-0.5">
              {stats.bestPct !== null ? `${stats.bestPct}%` : '—'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#C2410C] flex items-center justify-center">
            <Calendar className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Tests Table */}
      <div className="ow-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-extrabold text-base text-slate-900">
            Attempted Tests History ({filteredTests.length})
          </h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter tests by name or date..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
            />
          </div>
        </div>

        {filteredTests.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-bold text-slate-800">
              {testResults.length === 0
                ? 'No practice tests recorded yet'
                : 'No tests match your filter'}
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Start an interactive digital OMR practice mock to build your evaluation history.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3.5">Assessment Name</th>
                  <th className="px-5 py-3.5">Questions</th>
                  <th className="px-5 py-3.5">Attempted</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Score</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTests.map((t) => {
                  const keyMeta = resolveAnswerKeyStatus(t);
                  const isMissing = keyMeta.status === 'missing';
                  const isPartial = keyMeta.status === 'partial';
                  const denom = isMissing ? 0 : t.maxScore || t.totalQuestions * (t.markingCorrect || 4);
                  const pct =
                    !isMissing && denom > 0 ? Math.max(0, Math.round((t.score / denom) * 100)) : 0;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-4 font-bold text-slate-900">
                        {t.testName}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {t.totalQuestions} Questions
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {isMissing
                          ? `${t.attempted}/${t.totalQuestions} Answered`
                          : `${t.attempted}/${t.totalQuestions} (${t.accuracy}% Acc.)`}
                      </td>
                      <td className="px-5 py-4 text-slate-500 text-xs">{t.date}</td>
                      <td className="px-5 py-4">
                        {isMissing ? (
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                            Not Evaluated — answer key nahi di gayi
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <span
                              className={`text-xs font-extrabold ow-tabular px-2.5 py-1 rounded-full ${
                                pct >= 80
                                  ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                                  : pct >= 60
                                  ? 'bg-indigo-50 text-[#1E1B4B] border border-indigo-200'
                                  : 'bg-orange-50 text-[#C2410C] border border-orange-200'
                              }`}
                            >
                              {t.score}/{t.maxScore} ({pct}%)
                            </span>
                            {isPartial && (
                              <div className="text-[10px] font-semibold text-amber-700">
                                Partial ({keyMeta.evaluatedCount}/{t.totalQuestions})
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onViewResult(t.id)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#1E1B4B] hover:text-white bg-indigo-50 hover:bg-[#1E1B4B] px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                          >
                            <span>View Report</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          {onDeleteResult && (
                            confirmDeleteId === t.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteResult(t.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 text-[11px] font-bold bg-rose-600 text-white rounded-lg cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-[11px] font-bold bg-slate-100 text-slate-700 rounded-lg cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(t.id)}
                                title="Delete Test Result"
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
