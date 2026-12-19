import React, { useMemo, useState } from 'react';
import { RotateCcw, Plus, Trash2 } from 'lucide-react';
import { trackOMREvent } from '../../../utils/analytics';

const trackCalc = (name: string) => {
  trackOMREvent('calculator_used', {
    tool_category: 'student_tools',
    tool_name: name,
    tool_status: 'success',
  });
};

const num = (v: string, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const parseMarkValue = (v: string, fallback = 0): number => {
  const trimmed = v.trim();
  const fractionMatch = trimmed.match(/^([+-]?\d*\.?\d+)\s*\/\s*([+-]?\d*\.?\d+)$/);
  if (fractionMatch) {
    const numerator = Number(fractionMatch[1]);
    const denominator = Number(fractionMatch[2]);
    if (Number.isFinite(numerator) && Number.isFinite(denominator) && denominator !== 0) {
      return numerator / denominator;
    }
    return fallback;
  }
  return num(trimmed, fallback);
};

/* ---------------- 1. Percentage Calculator ---------------- */
export const PercentageCalculator: React.FC = () => {
  const [part, setPart] = useState('420');
  const [total, setTotal] = useState('500');
  const [pctOf, setPctOf] = useState('15');
  const [baseVal, setBaseVal] = useState('600');
  const [oldVal, setOldVal] = useState('80');
  const [newVal, setNewVal] = useState('100');

  const res1 = useMemo(() => {
    const t = num(total);
    if (t <= 0) return null;
    return (num(part) / t) * 100;
  }, [part, total]);

  const res2 = useMemo(() => (num(pctOf) / 100) * num(baseVal), [pctOf, baseVal]);

  const res3 = useMemo(() => {
    const o = num(oldVal);
    if (o === 0) return null;
    return ((num(newVal) - o) / Math.abs(o)) * 100;
  }, [oldVal, newVal]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Percentage Calculator</h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Instant percentage, value-of-percent, and percentage increase/decrease calculations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPart('420');
            setTotal('500');
            setPctOf('15');
            setBaseVal('600');
            setOldVal('80');
            setNewVal('100');
          }}
          className="px-3 py-1.5 text-xs ow-btn-secondary"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            Marks / Ratio %
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Part (Obtained)
            <input
              type="number"
              value={part}
              onChange={(e) => {
                setPart(e.target.value);
                trackCalc('percentage');
              }}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Total (Maximum)
            <input
              type="number"
              value={total}
              onChange={(e) => {
                setTotal(e.target.value);
                trackCalc('percentage');
              }}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>
          <div className="pt-2 border-t border-emerald-200">
            <div className="text-2xl font-extrabold text-emerald-900 tabular-nums">
              {res1 !== null ? `${res1.toFixed(2)}%` : 'Enter total > 0'}
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Formula: (Part ÷ Total) × 100
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
            X% of Y
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Percentage (%)
            <input
              type="number"
              value={pctOf}
              onChange={(e) => {
                setPctOf(e.target.value);
                trackCalc('percentage');
              }}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Of Value
            <input
              type="number"
              value={baseVal}
              onChange={(e) => {
                setBaseVal(e.target.value);
                trackCalc('percentage');
              }}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>
          <div className="pt-2 border-t border-slate-200">
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {res2.toFixed(2)}
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Formula: (X ÷ 100) × Y
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
            % Change
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Initial Value
            <input
              type="number"
              value={oldVal}
              onChange={(e) => {
                setOldVal(e.target.value);
                trackCalc('percentage');
              }}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            New Value
            <input
              type="number"
              value={newVal}
              onChange={(e) => {
                setNewVal(e.target.value);
                trackCalc('percentage');
              }}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>
          <div className="pt-2 border-t border-slate-200">
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {res3 !== null ? `${res3 >= 0 ? '+' : ''}${res3.toFixed(2)}%` : 'Enter initial ≠ 0'}
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">
              {res3 !== null ? (res3 >= 0 ? 'Increase' : 'Decrease') : 'Formula: ((New−Old)÷|Old|)×100'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 2. Marks Calculator ---------------- */
export const MarksCalculator: React.FC = () => {
  const defaultRows = [
    { id: 1, name: 'Mathematics', obtained: '88', max: '100' },
    { id: 2, name: 'Science', obtained: '82', max: '100' },
    { id: 3, name: 'English', obtained: '79', max: '100' },
    { id: 4, name: 'Social Studies', obtained: '85', max: '100' },
    { id: 5, name: 'Hindi', obtained: '90', max: '100' },
  ];
  const [rows, setRows] = useState(defaultRows);

  const summary = useMemo(() => {
    const totalObt = rows.reduce((s, r) => s + Math.max(0, num(r.obtained)), 0);
    const totalMax = rows.reduce((s, r) => s + Math.max(0, num(r.max)), 0);
    const pct = totalMax > 0 ? (totalObt / totalMax) * 100 : 0;
    const avg = rows.length > 0 ? totalObt / rows.length : 0;
    return { totalObt, totalMax, pct, avg };
  }, [rows]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Marks Calculator</h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Add your subjects to calculate total obtained marks, maximum marks, average, and percentage.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              setRows((p) => [...p, { id: Date.now(), name: `Subject ${p.length + 1}`, obtained: '0', max: '100' }])
            }
            className="px-3 py-1.5 text-xs ow-btn-brand"
          >
            <Plus className="w-3.5 h-3.5" /> Add Subject
          </button>
          <button type="button" onClick={() => setRows(defaultRows)} className="px-3 py-1.5 text-xs ow-btn-secondary">
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {rows.map((row) => (
          <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
            <input
              type="text"
              value={row.name}
              onChange={(e) => setRows((p) => p.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r)))}
              placeholder="Subject name"
              className="col-span-5 sm:col-span-6 px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="number"
              min="0"
              value={row.obtained}
              onChange={(e) => {
                setRows((p) => p.map((r) => (r.id === row.id ? { ...r, obtained: e.target.value } : r)));
                trackCalc('marks');
              }}
              aria-label={`${row.name} marks obtained`}
              placeholder="Obtained"
              className="col-span-3 sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="number"
              min="0"
              value={row.max}
              onChange={(e) => setRows((p) => p.map((r) => (r.id === row.id ? { ...r, max: e.target.value } : r)))}
              aria-label={`${row.name} maximum marks`}
              placeholder="Max"
              className="col-span-3 sm:col-span-3 px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <button
              type="button"
              onClick={() => setRows((p) => (p.length > 1 ? p.filter((r) => r.id !== row.id) : p))}
              aria-label="Remove subject"
              className="col-span-1 p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex justify-center cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="text-[11px] font-bold text-emerald-800 uppercase">Total Marks</div>
          <div className="text-xl font-extrabold text-emerald-950 tabular-nums mt-1">
            {summary.totalObt.toFixed(1)} / {summary.totalMax.toFixed(1)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Percentage</div>
          <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">
            {summary.pct.toFixed(2)}%
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Subject Avg</div>
          <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">
            {summary.avg.toFixed(2)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Subjects</div>
          <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">
            {rows.length}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 3. Negative Marking Calculator ---------------- */
const MARKING_PRESETS = [
  { id: 'neet', label: 'NEET / JEE (+4 / −1)', correct: 4, wrong: '1', totalQ: 180 },
  { id: 'cuet', label: 'CUET UG (+5 / −1)', correct: 5, wrong: '1', totalQ: 50 },
  { id: 'ssc', label: 'SSC (+2 / −0.5)', correct: 2, wrong: '0.5', totalQ: 100 },
  { id: 'upsc', label: 'UPSC Prelims (+2 / −1/3 of marks)', correct: 2, wrong: '2/3', totalQ: 100 },
  { id: 'railway', label: 'Railway / RRB (+1 / −1/3)', correct: 1, wrong: '1/3', totalQ: 100 },
  { id: 'banking', label: 'Banking (+1 / −0.25)', correct: 1, wrong: '0.25', totalQ: 100 },
  { id: 'ctet', label: 'CTET / No Negative (+1 / 0)', correct: 1, wrong: '0', totalQ: 150 },
];

export const NegativeMarkingCalculator: React.FC = () => {
  const [totalQ, setTotalQ] = useState('180');
  const [correct, setCorrect] = useState('140');
  const [wrong, setWrong] = useState('25');
  const [markCorrect, setMarkCorrect] = useState('4');
  const [markWrong, setMarkWrong] = useState('1');

  const calc = useMemo(() => {
    const tq = Math.max(0, Math.round(num(totalQ)));
    const c = Math.max(0, Math.round(num(correct)));
    const w = Math.max(0, Math.round(num(wrong)));
    const mc = Math.max(0, parseMarkValue(markCorrect));
    const mw = Math.max(0, parseMarkValue(markWrong));
    const attempted = c + w;
    const unattempted = Math.max(0, tq - attempted);
    const positive = c * mc;
    const penalty = w * mw;
    const net = positive - penalty;
    const maxScore = tq * mc;
    const pct = maxScore > 0 ? (net / maxScore) * 100 : 0;
    const accuracy = attempted > 0 ? (c / attempted) * 100 : 0;
    const exceedsTotal = attempted > tq && tq > 0;
    return { tq, c, w, attempted, unattempted, positive, penalty, net, maxScore, pct, accuracy, exceedsTotal };
  }, [totalQ, correct, wrong, markCorrect, markWrong]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Negative Marking Calculator</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Choose a preset or enter custom positive marks and negative penalty per wrong answer (supports fractional deductions like 1/3).
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {MARKING_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setMarkCorrect(String(p.correct));
              setMarkWrong(String(p.wrong));
              setTotalQ(String(p.totalQ));
              trackCalc('negative_marking');
            }}
            className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-xs font-semibold text-slate-800 cursor-pointer inline-flex items-center"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label className="text-xs font-semibold text-slate-700">
          Total Questions
          <input type="number" min="0" value={totalQ} onChange={(e) => setTotalQ(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Correct Answers
          <input type="number" min="0" value={correct} onChange={(e) => { setCorrect(e.target.value); trackCalc('negative_marking'); }} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Wrong Answers
          <input type="number" min="0" value={wrong} onChange={(e) => { setWrong(e.target.value); trackCalc('negative_marking'); }} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Marks per Correct (+)
          <input type="number" min="0" step="any" value={markCorrect} onChange={(e) => setMarkCorrect(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Penalty per Wrong (−)
          <input type="text" inputMode="decimal" placeholder="e.g. 0.25 or 1/3" value={markWrong} onChange={(e) => setMarkWrong(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
      </div>

      {calc.exceedsTotal ? (
        <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-800">
          Invalid input: Correct ({calc.c}) + Wrong ({calc.w}) = {calc.attempted}, which exceeds Total Questions ({calc.tq}). Please enter values whose sum is at most {calc.tq} to view your score.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="text-[11px] font-bold text-emerald-800 uppercase">Net Score</div>
            <div className="text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">{calc.net.toFixed(2)}</div>
            <div className="text-[11px] text-emerald-800 tabular-nums">out of {calc.maxScore.toFixed(1)}</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Positive</div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">+{calc.positive.toFixed(2)}</div>
          </div>
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
            <div className="text-[11px] font-bold text-rose-700 uppercase">Penalty</div>
            <div className="text-xl font-extrabold text-rose-900 tabular-nums mt-1">−{calc.penalty.toFixed(2)}</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Accuracy</div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{calc.accuracy.toFixed(1)}%</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Score %</div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{calc.pct.toFixed(2)}%</div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- 4. Exam Score Calculator (Multi-Section) ---------------- */
export const ExamScoreCalculator: React.FC = () => {
  const [sections, setSections] = useState([
    { id: 1, name: 'Physics', correct: '35', wrong: '6', plus: '4', minus: '1', totalQ: '45' },
    { id: 2, name: 'Chemistry', correct: '38', wrong: '5', plus: '4', minus: '1', totalQ: '45' },
    { id: 3, name: 'Biology', correct: '78', wrong: '8', plus: '4', minus: '1', totalQ: '90' },
  ]);
  const [targetCutoff, setTargetCutoff] = useState('600');

  const computed = useMemo(() => {
    const details = sections.map((s) => {
      const c = Math.max(0, Math.round(num(s.correct)));
      const w = Math.max(0, Math.round(num(s.wrong)));
      const plus = Math.max(0, num(s.plus));
      const minus = Math.max(0, num(s.minus));
      const tq = Math.max(0, Math.round(num(s.totalQ)));
      const attempted = c + w;
      const exceedsTotal = tq > 0 && attempted > tq;
      const score = c * plus - w * minus;
      const max = tq * plus;
      return { ...s, c, w, tq, attempted, exceedsTotal, score, max };
    });
    const invalidSections = details.filter((d) => d.exceedsTotal);
    const totalScore = details.reduce((sum, d) => sum + d.score, 0);
    const totalMax = details.reduce((sum, d) => sum + d.max, 0);
    const diff = totalScore - num(targetCutoff);
    return { details, invalidSections, totalScore, totalMax, diff };
  }, [sections, targetCutoff]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Exam Score Calculator (Multi-Section)</h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Configure separate marking schemes per section and compare your total against a personal target score.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setSections((p) => [
              ...p,
              { id: Date.now(), name: `Section ${p.length + 1}`, correct: '0', wrong: '0', plus: '1', minus: '0', totalQ: '30' },
            ])
          }
          className="px-3 py-1.5 text-xs ow-btn-brand"
        >
          <Plus className="w-3.5 h-3.5" /> Add Section
        </button>
      </div>

      {/* Mobile stacked section cards — avoids horizontal table overflow */}
      <div className="md:hidden space-y-3">
        {computed.details.map((row) => (
          <div
            key={row.id}
            className={`p-3.5 rounded-xl border space-y-3 ${
              row.exceedsTotal ? 'bg-rose-50/70 border-rose-200' : 'bg-slate-50/70 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <label className="flex-1 text-[11px] font-bold text-slate-600">
                Section Name
                <input
                  value={row.name}
                  onChange={(e) =>
                    setSections((p) => p.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r)))
                  }
                  className="mt-1 w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900"
                />
              </label>
              <button
                type="button"
                onClick={() => setSections((p) => (p.length > 1 ? p.filter((r) => r.id !== row.id) : p))}
                className="min-w-[44px] min-h-[44px] mt-4 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                aria-label={`Delete ${row.name || 'section'}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['totalQ', 'Total Q'],
                ['correct', 'Correct'],
                ['wrong', 'Wrong'],
                ['plus', '+Mark'],
                ['minus', '−Penalty'],
              ] as const).map(([field, label]) => (
                <label key={field} className="text-[11px] font-bold text-slate-600">
                  {label}
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={row[field]}
                    onChange={(e) => {
                      setSections((p) =>
                        p.map((r) => (r.id === row.id ? { ...r, [field]: e.target.value } : r))
                      );
                      trackCalc('exam_score');
                    }}
                    className="mt-1 w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900"
                  />
                </label>
              ))}
              <div className="flex flex-col justify-end p-2 rounded-lg bg-white border border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-500">Score</span>
                <span className={`text-xs font-extrabold tabular-nums ${row.exceedsTotal ? 'text-rose-700' : 'text-emerald-900'}`}>
                  {row.exceedsTotal ? 'Invalid' : `${row.score.toFixed(2)} / ${row.max.toFixed(1)}`}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop / tablet table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm border-collapse min-w-[620px]">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <th className="py-2 pr-2">Section</th>
              <th className="py-2 px-1">Total Q</th>
              <th className="py-2 px-1">Correct</th>
              <th className="py-2 px-1">Wrong</th>
              <th className="py-2 px-1">+Mark</th>
              <th className="py-2 px-1">−Penalty</th>
              <th className="py-2 pl-2 text-right">Score</th>
              <th className="py-2 pl-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {computed.details.map((row) => (
              <tr key={row.id} className={row.exceedsTotal ? 'bg-rose-50/50' : undefined}>
                <td className="py-2 pr-2">
                  <input value={row.name} onChange={(e) => setSections((p) => p.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r)))} className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs sm:text-sm" />
                </td>
                {(['totalQ', 'correct', 'wrong', 'plus', 'minus'] as const).map((field) => (
                  <td key={field} className="py-2 px-1">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={row[field]}
                      onChange={(e) => {
                        setSections((p) => p.map((r) => (r.id === row.id ? { ...r, [field]: e.target.value } : r)));
                        trackCalc('exam_score');
                      }}
                      className="w-16 sm:w-20 px-2 py-1.5 rounded border border-slate-300 text-xs sm:text-sm"
                    />
                  </td>
                ))}
                <td className="py-2 pl-2 text-right font-bold tabular-nums whitespace-nowrap">
                  {row.exceedsTotal ? (
                    <span className="text-xs font-bold text-rose-700">Invalid</span>
                  ) : (
                    `${row.score.toFixed(2)} / ${row.max.toFixed(1)}`
                  )}
                </td>
                <td className="py-2 pl-2 text-right">
                  <button type="button" onClick={() => setSections((p) => (p.length > 1 ? p.filter((r) => r.id !== row.id) : p))} className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer" aria-label="Delete section">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {computed.invalidSections.length > 0 ? (
        <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-800">
          Invalid input:{' '}
          {computed.invalidSections
            .map((s) => `${s.name || 'Section'} has Correct (${s.c}) + Wrong (${s.w}) = ${s.attempted}, exceeding Total Q (${s.tq})`)
            .join('; ')}
          . Adjust the values to view your combined score.
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200">
          <div>
            <div className="text-xs font-bold uppercase text-emerald-800">Combined Total Score</div>
            <div className="text-2xl font-extrabold text-emerald-950 tabular-nums">
              {computed.totalScore.toFixed(2)} / {computed.totalMax.toFixed(1)}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs font-semibold text-slate-700">
              Personal Target
              <input type="number" value={targetCutoff} onChange={(e) => setTargetCutoff(e.target.value)} className="ml-2 w-24 px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-sm" />
            </label>
            <span className={`text-xs font-bold px-2.5 py-1.5 rounded-lg ${computed.diff >= 0 ? 'bg-emerald-700 text-white' : 'bg-amber-100 text-amber-900'}`}>
              {computed.diff >= 0 ? `+${computed.diff.toFixed(1)} above target` : `${computed.diff.toFixed(1)} below target`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- 5. CGPA to Percentage ---------------- */
export const CgpaCalculator: React.FC = () => {
  const [cgpa, setCgpa] = useState('8.4');
  const [scale, setScale] = useState('10');
  const [formula, setFormula] = useState<'cbse' | 'ten' | 'minus075' | 'custom'>('cbse');
  const [customMult, setCustomMult] = useState('9.5');
  const [customOffset, setCustomOffset] = useState('0');

  const result = useMemo(() => {
    const g = num(cgpa);
    const sc = Math.max(1, num(scale, 10));
    if (g < 0 || g > sc) return { error: `Enter a CGPA between 0 and ${sc}` };
    let pct = 0;
    let formulaText = '';
    if (formula === 'cbse') {
      pct = g * 9.5;
      formulaText = `${g} × 9.5`;
    } else if (formula === 'ten') {
      pct = (g / sc) * 100;
      formulaText = `(${g} ÷ ${sc}) × 100`;
    } else if (formula === 'minus075') {
      pct = (g - 0.75) * 10;
      formulaText = `(${g} − 0.75) × 10`;
    } else {
      pct = (g + num(customOffset)) * num(customMult);
      formulaText = `(${g} + ${num(customOffset)}) × ${num(customMult)}`;
    }
    return { pct: Math.max(0, Math.min(100, pct)), formulaText };
  }, [cgpa, scale, formula, customMult, customOffset]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">CGPA to Percentage Converter</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Different boards and universities use different conversion rules. Always verify with your official marksheet formula.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="text-xs font-semibold text-slate-700">
          Your CGPA
          <input type="number" step="0.01" min="0" value={cgpa} onChange={(e) => { setCgpa(e.target.value); trackCalc('cgpa'); }} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Grading Scale
          <select value={scale} onChange={(e) => setScale(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
            <option value="10">10-Point Scale</option>
            <option value="4">4-Point Scale</option>
            <option value="5">5-Point Scale</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Conversion Formula
          <select value={formula} onChange={(e) => setFormula(e.target.value as 'cbse' | 'ten' | 'minus075' | 'custom')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
            <option value="cbse">CBSE Classic (CGPA × 9.5)</option>
            <option value="ten">Direct Scale (CGPA ÷ Scale × 100)</option>
            <option value="minus075">Common Engg. ((CGPA − 0.75) × 10)</option>
            <option value="custom">Custom Formula</option>
          </select>
        </label>
      </div>

      {formula === 'custom' && (
        <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <label className="text-xs font-semibold text-slate-700">
            Offset (added before multiplying)
            <input type="number" step="0.05" value={customOffset} onChange={(e) => setCustomOffset(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Multiplier
            <input type="number" step="0.1" value={customMult} onChange={(e) => setCustomMult(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm" />
          </label>
        </div>
      )}

      <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200">
        {'error' in result ? (
          <p className="text-sm font-bold text-rose-700">{result.error}</p>
        ) : (
          <>
            <div className="text-xs font-bold uppercase text-emerald-800">Estimated Percentage</div>
            <div className="text-3xl font-extrabold text-emerald-950 tabular-nums mt-1">
              {result.pct.toFixed(2)}%
            </div>
            <p className="text-xs text-slate-600 mt-1">Applied formula: {result.formulaText}</p>
          </>
        )}
      </div>
    </div>
  );
};

/* ---------------- 6. Grade Calculator (Editable Boundaries) ---------------- */
export const GradeCalculator: React.FC = () => {
  const [percentage, setPercentage] = useState('84');
  const [boundaries, setBoundaries] = useState([
    { grade: 'A+', min: '90', point: '10' },
    { grade: 'A', min: '80', point: '9' },
    { grade: 'B+', min: '70', point: '8' },
    { grade: 'B', min: '60', point: '7' },
    { grade: 'C', min: '50', point: '6' },
    { grade: 'D', min: '35', point: '4' },
    { grade: 'F', min: '0', point: '0' },
  ]);

  const matched = useMemo(() => {
    const pct = num(percentage);
    const sorted = [...boundaries].sort((a, b) => num(b.min) - num(a.min));
    return sorted.find((b) => pct >= num(b.min)) || sorted[sorted.length - 1];
  }, [percentage, boundaries]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Grade Calculator</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Customize the minimum percentage thresholds below to match your school or university grading policy.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        <label className="text-xs font-semibold text-slate-700">
          Your Percentage (%)
          <input type="number" min="0" max="100" step="0.1" value={percentage} onChange={(e) => { setPercentage(e.target.value); trackCalc('grade'); }} className="mt-1 w-full px-3 py-2.5 rounded-lg border border-slate-300 text-base font-bold" />
        </label>
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-emerald-800 uppercase">Assigned Grade</div>
            <div className="text-3xl font-extrabold text-emerald-950">{matched?.grade}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Grade Point</div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">{matched?.point}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
        {boundaries.map((b, idx) => (
          <div key={b.grade} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-center">
            <div className="text-sm font-extrabold text-slate-900">{b.grade}</div>
            <label className="block text-[10px] font-semibold text-slate-500">
              Min %
              <input
                type="number"
                value={b.min}
                onChange={(e) =>
                  setBoundaries((p) => p.map((x, i) => (i === idx ? { ...x, min: e.target.value } : x)))
                }
                className="mt-0.5 w-full px-1.5 py-1 rounded border border-slate-300 bg-white text-xs text-center"
              />
            </label>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------- 7. Attendance Calculator ---------------- */
export const AttendanceCalculator: React.FC = () => {
  const [attended, setAttended] = useState('42');
  const [total, setTotal] = useState('55');
  const [target, setTarget] = useState('75');

  const res = useMemo(() => {
    const a = Math.max(0, Math.round(num(attended)));
    const t = Math.max(0, Math.round(num(total)));
    const tgt = Math.min(100, Math.max(1, num(target, 75)));
    if (t === 0) return { empty: true };
    if (a > t) return { error: 'Attended classes cannot exceed total classes held.' };
    const pct = (a / t) * 100;
    const p = tgt / 100;
    if (pct >= tgt) {
      const canSkip = Math.floor(a / p - t);
      return { pct, status: 'safe' as const, canSkip: Math.max(0, canSkip), needAttend: 0 };
    } else {
      const needAttend = p >= 1 ? Infinity : Math.ceil((p * t - a) / (1 - p));
      return { pct, status: 'short' as const, canSkip: 0, needAttend };
    }
  }, [attended, total, target]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Attendance Calculator</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          See how many upcoming classes you must attend to reach your target %, or how many you can safely miss.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="text-xs font-semibold text-slate-700">
          Classes Attended
          <input type="number" min="0" value={attended} onChange={(e) => { setAttended(e.target.value); trackCalc('attendance'); }} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Total Classes Held
          <input type="number" min="0" value={total} onChange={(e) => setTotal(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Required Target (%)
          <input type="number" min="1" max="100" value={target} onChange={(e) => setTarget(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
      </div>

      {'empty' in res ? (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
          Enter total classes held greater than 0.
        </div>
      ) : 'error' in res ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-800">
          {res.error}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className={`p-5 rounded-xl border ${res.status === 'safe' ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
            <div className="text-xs font-bold uppercase text-slate-600">Current Attendance</div>
            <div className="text-3xl font-extrabold text-slate-900 tabular-nums mt-1">{res.pct.toFixed(2)}%</div>
          </div>
          <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 flex items-center">
            <p className="text-sm font-semibold text-slate-800 leading-relaxed">
              {res.status === 'safe'
                ? `You are on track! You can miss up to ${res.canSkip} consecutive ${res.canSkip === 1 ? 'class' : 'classes'} and still stay at or above ${target}%.`
                : res.needAttend === Infinity
                ? '100% target cannot be reached once a class has been missed.'
                : `You need to attend the next ${res.needAttend} consecutive ${res.needAttend === 1 ? 'class' : 'classes'} to reach ${target}%.`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- 8. Age Calculator ---------------- */
export const AgeCalculator: React.FC = () => {
  const todayIso = new Date().toISOString().split('T')[0];
  const [dob, setDob] = useState('2004-06-15');
  const [asOf, setAsOf] = useState(todayIso);

  const res = useMemo(() => {
    const start = new Date(`${dob}T00:00:00`);
    const end = new Date(`${asOf}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return { error: 'Select valid dates.' };
    if (end < start) return { error: 'As-of date must be on or after Date of Birth.' };

    let years = end.getFullYear() - start.getFullYear();
    let months = end.getMonth() - start.getMonth();
    let days = end.getDate() - start.getDate();

    if (days < 0) {
      months -= 1;
      const prevMonthDays = new Date(end.getFullYear(), end.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    const totalDays = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    const totalWeeks = Math.floor(totalDays / 7);
    return { years, months, days, totalDays, totalWeeks };
  }, [dob, asOf]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Age Calculator (Exam Cut-off Friendly)</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Calculate exact age in years, months, and days on any exam eligibility cut-off date.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs font-semibold text-slate-700">
          Date of Birth
          <input type="date" value={dob} onChange={(e) => { setDob(e.target.value); trackCalc('age'); }} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Calculate Age As Of Date
          <input type="date" value={asOf} onChange={(e) => { setAsOf(e.target.value); trackCalc('age'); }} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
      </div>

      {'error' in res ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-800">{res.error}</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 col-span-2">
            <div className="text-[11px] font-bold uppercase text-emerald-800">Exact Age</div>
            <div className="text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">
              {res.years} Years, {res.months} Months, {res.days} Days
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-bold uppercase text-slate-500">Total Weeks</div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{res.totalWeeks.toLocaleString('en-IN')}</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-bold uppercase text-slate-500">Total Days</div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{res.totalDays.toLocaleString('en-IN')}</div>
          </div>
        </div>
      )}
    </div>
  );
};
