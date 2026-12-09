import React, { useState } from 'react';
import { BarChart3, LineChart, TrendingUp, Layers, BookOpen } from 'lucide-react';
import {
  DashboardTrendPoint,
  SectionPerformanceAggregate,
  SubjectPerformanceAggregate,
} from '../../services/studentWorkspaceService';

export interface DashboardChartsProps {
  trendSeries: DashboardTrendPoint[];
  subjectPerformance: SubjectPerformanceAggregate[];
  sectionPerformance: SectionPerformanceAggregate[];
  latestScorePct: number;
  onViewResult: (resultId: string) => void;
  onNavigate: (route: string) => void;
}

const MODE_LABELS: Record<string, string> = {
  omr: 'OMR',
  pyq: 'PYQ',
  cbt: 'CBT',
  mock: 'Mock',
};

export const DashboardCharts: React.FC<DashboardChartsProps> = ({
  trendSeries,
  subjectPerformance,
  sectionPerformance,
  latestScorePct,
  onViewResult,
  onNavigate,
}) => {
  const [chartType, setChartType] = useState<'line' | 'bar'>('line');

  const svgW = 560;
  const svgH = 210;
  const padL = 36;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const getX = (index: number, count: number): number => {
    if (count <= 1) return padL + plotW / 2;
    return padL + (index / (count - 1)) * plotW;
  };

  const getY = (pct: number): number => {
    const clamped = Math.max(0, Math.min(100, pct));
    return padT + plotH - (clamped / 100) * plotH;
  };

  const scoreLinePoints = trendSeries
    .map((pt, idx) => `${getX(idx, trendSeries.length).toFixed(1)},${getY(pt.percentage).toFixed(1)}`)
    .join(' ');

  const accuracyLinePoints = trendSeries
    .map((pt, idx) => `${getX(idx, trendSeries.length).toFixed(1)},${getY(pt.accuracy).toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-6">
      {/* Row 1: Score & Accuracy Trend + Subject-Wise Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        {/* Trend Chart */}
        <section className="lg:col-span-7 ow-card p-5 sm:p-6 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900">
                Score &amp; Accuracy Trend
              </h2>
              <p className="text-xs text-slate-500">
                {trendSeries.length > 0
                  ? `Last ${trendSeries.length} ${trendSeries.length === 1 ? 'attempt' : 'attempts'} across OMR, PYQ, CBT & Mock • Latest: ${latestScorePct}%`
                  : 'Complete any practice test to plot your real score and accuracy progression.'}
              </p>
            </div>

            {trendSeries.length > 0 && (
              <div
                className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-xl p-0.5 text-xs font-semibold shrink-0"
                role="tablist"
                aria-label="Trend chart type"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartType === 'line'}
                  onClick={() => setChartType('line')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    chartType === 'line'
                      ? 'bg-white text-[#1E1B4B] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LineChart className="w-3.5 h-3.5" />
                  <span>Line</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartType === 'bar'}
                  onClick={() => setChartType('bar')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    chartType === 'bar'
                      ? 'bg-white text-[#1E1B4B] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Bars</span>
                </button>
              </div>
            )}
          </div>

          {trendSeries.length === 0 ? (
            <div className="min-h-[210px] flex flex-col items-center justify-center text-center p-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/60">
              <TrendingUp className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-bold text-slate-800">No Practice Trend Yet</p>
              <p className="text-xs text-slate-500 max-w-sm mt-1">
                Take a free PYQ paper, CBT exam, Mock Test, or Digital OMR session to unlock your
                real score and accuracy graph.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('pyq')}
                  className="px-3.5 py-1.5 ow-btn-primary text-xs"
                >
                  Practice PYQ
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('cbt')}
                  className="px-3.5 py-1.5 ow-btn-secondary text-xs"
                >
                  Try CBT Mode
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('mock-tests')}
                  className="px-3.5 py-1.5 ow-btn-secondary text-xs"
                >
                  Mock Tests
                </button>
              </div>
            </div>
          ) : chartType === 'line' ? (
            <div>
              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600 mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#1E1B4B] inline-block rounded" />
                  Score %
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 border-t-2 border-dashed border-[#15803D] inline-block" />
                  Accuracy %
                </span>
                <span className="text-slate-400 font-normal ml-auto">
                  Click any point to open scorecard
                </span>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  role="img"
                  aria-label="Score and accuracy percentage trend across recent tests"
                  className="w-full h-auto min-w-[280px] select-none"
                >
                  {[0, 25, 50, 75, 100].map((tick) => {
                    const y = getY(tick);
                    return (
                      <g key={tick}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke="#E2E8F0"
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          fontSize="10"
                          fill="#64748B"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {tick}%
                        </text>
                      </g>
                    );
                  })}

                  {/* Accuracy line (semantic green dashed) */}
                  {trendSeries.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#15803D"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      points={accuracyLinePoints}
                    />
                  )}

                  {/* Score line (deep indigo solid) */}
                  {trendSeries.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#1E1B4B"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={scoreLinePoints}
                    />
                  )}

                  {trendSeries.map((pt, idx) => {
                    const cx = getX(idx, trendSeries.length);
                    const cyScore = getY(pt.percentage);
                    const cyAcc = getY(pt.accuracy);
                    const badge = pt.modeLabel || MODE_LABELS[pt.mode] || pt.mode;
                    return (
                      <g
                        key={pt.id}
                        onClick={() => onViewResult(pt.id)}
                        className="cursor-pointer"
                      >
                        <title>
                          {`${pt.shortTitle} (${badge}) — Score: ${pt.score}/${pt.maxScore} (${pt.percentage}%), Accuracy: ${pt.accuracy}% on ${pt.date}`}
                        </title>
                        <circle
                          cx={cx}
                          cy={cyAcc}
                          r="3.5"
                          fill="#FFFFFF"
                          stroke="#15803D"
                          strokeWidth="2"
                        />
                        <circle
                          cx={cx}
                          cy={cyScore}
                          r="5"
                          fill="#1E1B4B"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                        <text
                          x={cx}
                          y={Math.max(12, cyScore - 9)}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill="#1E1B4B"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {pt.percentage}%
                        </text>
                        <text
                          x={cx}
                          y={svgH - 12}
                          textAnchor="middle"
                          fontSize="10"
                          fill="#475569"
                        >
                          {pt.label}
                        </text>
                        <text
                          x={cx}
                          y={svgH - 2}
                          textAnchor="middle"
                          fontSize="8.5"
                          fill="#94A3B8"
                        >
                          {badge}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          ) : (
            <div className="h-[210px] w-full flex items-end justify-between gap-2 pt-6 pb-2 px-3 rounded-xl border border-slate-100 bg-slate-50/50">
              {trendSeries.map((pt) => {
                const barH = Math.max(6, Math.min(100, pt.percentage));
                const badge = pt.modeLabel || MODE_LABELS[pt.mode] || pt.mode;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => onViewResult(pt.id)}
                    title={`${pt.shortTitle} (${badge}) — Score: ${pt.score}/${pt.maxScore} (${pt.percentage}%), Accuracy: ${pt.accuracy}%`}
                    className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group cursor-pointer min-w-[28px]"
                  >
                    <span className="text-[11px] font-bold text-[#1E1B4B] tabular-nums">
                      {pt.percentage}%
                    </span>
                    <div className="w-full max-w-[38px] bg-indigo-100/80 rounded-t-lg overflow-hidden flex items-end h-[126px]">
                      <div
                        className="w-full bg-[#1E1B4B] group-hover:bg-[#C2410C] rounded-t-lg transition-colors"
                        style={{ height: `${barH}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-slate-600 tabular-nums">
                      {pt.label}
                    </span>
                    <span className="text-[9px] text-slate-400 uppercase">
                      {badge}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Subject-Wise Performance Bar Chart */}
        <section className="lg:col-span-5 ow-card p-5 sm:p-6 min-w-0 overflow-hidden flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-extrabold text-slate-900">Subject-Wise Performance</h2>
            <p className="text-xs text-slate-500">
              Real accuracy aggregated strictly from your evaluated attempts
            </p>
          </div>

          {subjectPerformance.length === 0 ? (
            <div className="flex-1 min-h-[180px] flex flex-col items-center justify-center text-center p-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60">
              <BookOpen className="w-7 h-7 text-slate-300 mb-2" />
              <p className="text-sm font-bold text-slate-800">No Subject Breakdown Yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Subject accuracy bars appear automatically once you complete a PYQ, CBT, Mock, or
                section-tagged OMR practice test.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5 flex-1">
              {subjectPerformance.slice(0, 6).map((sub) => (
                <div key={sub.subject} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-bold text-slate-800 truncate">{sub.subject}</span>
                    <span className="text-slate-700 font-semibold tabular-nums shrink-0">
                      {sub.accuracy}% acc
                      {sub.evaluated > 0 && (
                        <span className="text-slate-500 font-normal ml-1">
                          ({sub.correct}/{sub.evaluated} Qs)
                        </span>
                      )}
                      {sub.totalMaxScore > 0 && (
                        <span className="text-slate-500 font-normal ml-1.5">
                          • Marks: {sub.totalScore}/{sub.totalMaxScore}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(2, Math.min(100, sub.accuracy))}%`,
                        backgroundColor:
                          sub.accuracy >= 75
                            ? '#15803D'
                            : sub.accuracy >= 50
                              ? '#312E81'
                              : '#D97706',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Section-Wise Performance Breakdown */}
      {sectionPerformance.length > 0 && (
        <section className="ow-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#1E1B4B]" />
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Section-Wise Analytics</h2>
                <p className="text-xs text-slate-500">
                  Combined performance across sections from your completed tests
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {sectionPerformance.length}{' '}
              {sectionPerformance.length === 1 ? 'section' : 'sections'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[540px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-xs font-bold uppercase tracking-wider">
                  <th className="py-3 px-5">Section</th>
                  <th className="py-3 px-3 text-center">Attempts</th>
                  <th className="py-3 px-3 text-center">Correct / Wrong</th>
                  <th className="py-3 px-3 text-right">Score</th>
                  <th className="py-3 px-5 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sectionPerformance.slice(0, 8).map((sec) => (
                  <tr key={sec.sectionName} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-bold text-slate-900">{sec.sectionName}</td>
                    <td className="py-3 px-3 text-center text-slate-600 tabular-nums">
                      {sec.attemptsCount}
                    </td>
                    <td className="py-3 px-3 text-center tabular-nums">
                      <span className="font-semibold text-[#15803D]">{sec.correct}</span>
                      <span className="text-slate-300 mx-1">/</span>
                      <span className="font-semibold text-rose-600">{sec.wrong}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900 tabular-nums">
                      {sec.score} / {sec.maxScore}
                    </td>
                    <td className="py-3 px-5 text-right tabular-nums">
                      <span className="font-bold text-slate-800">{sec.accuracy}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

export default DashboardCharts;
