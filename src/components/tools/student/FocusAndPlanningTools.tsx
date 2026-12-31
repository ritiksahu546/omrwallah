import React, { useEffect, useMemo, useState } from 'react';
import { Play, Pause, RotateCcw, Plus, Trash2, Printer } from 'lucide-react';
import {
  ExamCountdownItem,
  getExamCountdowns,
  getPomodoroState,
  getStudyTimerState,
  saveExamCountdowns,
  savePomodoroState,
  saveStudyTimerState,
} from '../../../utils/localProgressStore';
import { evaluateScientificExpression } from '../../../utils/safeMathParser';
import { trackOMREvent } from '../../../utils/analytics';

const formatHMS = (ms: number): string => {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

/* ---------------- 9. Study Timer (Persistent Deadline) ---------------- */
export const StudyTimerTool: React.FC = () => {
  const [state, setState] = useState(() => {
    const saved = getStudyTimerState();
    return (
      saved || {
        mode: 'countdown' as const,
        isRunning: false,
        deadlineMs: null,
        remainingMs: 45 * 60 * 1000,
        startedAtMs: null,
        elapsedMs: 0,
        durationSec: 45 * 60,
      }
    );
  });
  const [minutesInput, setMinutesInput] = useState(String(Math.round(state.durationSec / 60)));
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    saveStudyTimerState(state);
  }, [state]);

  useEffect(() => {
    if (!state.isRunning) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (state.mode === 'countdown' && state.deadlineMs && now >= state.deadlineMs) {
        setState((prev) => ({ ...prev, isRunning: false, deadlineMs: null, remainingMs: 0 }));
        trackOMREvent('tool_completed', { tool_category: 'student_tools', tool_name: 'study_timer', tool_status: 'completed' });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [state.isRunning, state.mode, state.deadlineMs]);

  const displayMs = useMemo(() => {
    if (state.mode === 'countdown') {
      if (state.isRunning && state.deadlineMs) {
        return Math.max(0, state.deadlineMs - nowMs);
      }
      return state.remainingMs;
    }
    if (state.isRunning && state.startedAtMs) {
      return state.elapsedMs + (nowMs - state.startedAtMs);
    }
    return state.elapsedMs;
  }, [state, nowMs]);

  const toggleStart = () => {
    const now = Date.now();
    setNowMs(now);
    if (state.isRunning) {
      if (state.mode === 'countdown') {
        const rem = state.deadlineMs ? Math.max(0, state.deadlineMs - now) : state.remainingMs;
        setState((p) => ({ ...p, isRunning: false, deadlineMs: null, remainingMs: rem }));
      } else {
        const el = state.startedAtMs ? pSafe(state.elapsedMs + (now - state.startedAtMs)) : state.elapsedMs;
        setState((p) => ({ ...p, isRunning: false, startedAtMs: null, elapsedMs: el }));
      }
    } else {
      trackOMREvent('tool_started', { tool_category: 'student_tools', tool_name: 'study_timer', tool_status: 'running' });
      if (state.mode === 'countdown') {
        const rem = state.remainingMs > 0 ? state.remainingMs : Math.max(60, Number(minutesInput) * 60) * 1000;
        setState((p) => ({ ...p, isRunning: true, remainingMs: rem, deadlineMs: now + rem }));
      } else {
        setState((p) => ({ ...p, isRunning: true, startedAtMs: now }));
      }
    }
  };

  const pSafe = (v: number) => (Number.isFinite(v) && v >= 0 ? v : 0);

  const applyMinutes = (mins: number) => {
    const clamped = Math.min(600, Math.max(1, Math.round(mins)));
    setMinutesInput(String(clamped));
    setState({
      mode: 'countdown',
      isRunning: false,
      deadlineMs: null,
      remainingMs: clamped * 60 * 1000,
      startedAtMs: null,
      elapsedMs: 0,
      durationSec: clamped * 60,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Study Timer (Countdown &amp; Stopwatch)</h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Timer deadline persists locally in your browser even if you refresh or close the tab.
          </p>
        </div>
        <div className="flex gap-1.5">
          {(['countdown', 'stopwatch'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() =>
                setState((p) => ({
                  ...p,
                  mode: m,
                  isRunning: false,
                  deadlineMs: null,
                  startedAtMs: null,
                }))
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                state.mode === m ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-5">
        <div className="font-mono text-5xl sm:text-6xl font-extrabold text-slate-900 tabular-nums tracking-tight">
          {formatHMS(displayMs)}
        </div>
        {state.mode === 'countdown' && displayMs === 0 && (
          <div className="text-sm font-bold text-emerald-700">Time is up! Great study session.</div>
        )}
        <div className="flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={toggleStart} className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-sm font-bold inline-flex items-center gap-2 cursor-pointer">
            {state.isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {state.isRunning ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            onClick={() =>
              state.mode === 'countdown'
                ? applyMinutes(Number(minutesInput) || 45)
                : setState((p) => ({ ...p, isRunning: false, startedAtMs: null, elapsedMs: 0 }))
            }
            className="px-5 py-2.5 ow-btn-secondary text-sm"
          >
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
        </div>

        {state.mode === 'countdown' && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {[15, 25, 45, 60, 90, 120].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => applyMinutes(m)}
                className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {m}m
              </button>
            ))}
            <div className="flex items-center gap-1 ml-2">
              <input
                type="number"
                min="1"
                max="600"
                value={minutesInput}
                onChange={(e) => setMinutesInput(e.target.value)}
                className="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs text-center"
                aria-label="Custom minutes"
              />
              <button type="button" onClick={() => applyMinutes(Number(minutesInput) || 45)} className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer">
                Set
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- 10. Pomodoro Timer (Persistent Deadline) ---------------- */
export const PomodoroTimerTool: React.FC = () => {
  const [state, setState] = useState(() => {
    const saved = getPomodoroState();
    return (
      saved || {
        phase: 'focus' as const,
        isRunning: false,
        deadlineMs: null,
        remainingMs: 25 * 60 * 1000,
        focusMin: 25,
        shortMin: 5,
        longMin: 15,
        cyclesCompleted: 0,
      }
    );
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  // Custom duration inputs local string me rakho: field khali karne par
  // value turant 25/5/15 par wapas na jaye, clamp blur par lagega.
  const [focusInput, setFocusInput] = useState(String(state.focusMin));
  const [shortInput, setShortInput] = useState(String(state.shortMin));
  const [longInput, setLongInput] = useState(String(state.longMin));

  useEffect(() => {
    savePomodoroState(state);
  }, [state]);

  useEffect(() => {
    if (!state.isRunning || !state.deadlineMs) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= state.deadlineMs!) {
        setState((prev) => {
          const finishedFocus = prev.phase === 'focus';
          const nextCycles = finishedFocus ? prev.cyclesCompleted + 1 : prev.cyclesCompleted;
          const nextPhase = finishedFocus ? (nextCycles % 4 === 0 ? 'long' : 'short') : 'focus';
          const nextMin = nextPhase === 'focus' ? prev.focusMin : nextPhase === 'short' ? prev.shortMin : prev.longMin;
          return {
            ...prev,
            phase: nextPhase,
            isRunning: false,
            deadlineMs: null,
            remainingMs: nextMin * 60 * 1000,
            cyclesCompleted: nextCycles,
          };
        });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [state.isRunning, state.deadlineMs]);

  const displayMs = state.isRunning && state.deadlineMs ? Math.max(0, state.deadlineMs - nowMs) : state.remainingMs;

  const selectPhase = (phase: 'focus' | 'short' | 'long') => {
    const mins = phase === 'focus' ? state.focusMin : phase === 'short' ? state.shortMin : state.longMin;
    setState((p) => ({ ...p, phase, isRunning: false, deadlineMs: null, remainingMs: mins * 60 * 1000 }));
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Pomodoro Timer</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Alternate focused study sprints with short and long breaks. Progress persists locally across page reloads.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {([
          { id: 'focus', label: `Focus (${state.focusMin}m)` },
          { id: 'short', label: `Short Break (${state.shortMin}m)` },
          { id: 'long', label: `Long Break (${state.longMin}m)` },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => selectPhase(tab.id)}
            className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer border ${
              state.phase === tab.id
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="p-8 rounded-2xl bg-emerald-50/60 border border-emerald-200 text-center space-y-4">
        <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
          {state.phase === 'focus' ? 'Focus Session' : state.phase === 'short' ? 'Short Break' : 'Long Break'} • Cycles Completed: {state.cyclesCompleted}
        </div>
        <div className="font-mono text-5xl sm:text-6xl font-extrabold text-slate-900 tabular-nums">
          {formatHMS(displayMs)}
        </div>
        <div className="flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const now = Date.now();
              setNowMs(now);
              if (state.isRunning) {
                const rem = state.deadlineMs ? Math.max(0, state.deadlineMs - now) : state.remainingMs;
                setState((p) => ({ ...p, isRunning: false, deadlineMs: null, remainingMs: rem }));
              } else {
                const rem = state.remainingMs > 0 ? state.remainingMs : state.focusMin * 60 * 1000;
                setState((p) => ({ ...p, isRunning: true, remainingMs: rem, deadlineMs: now + rem }));
              }
            }}
            className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            {state.isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {state.isRunning ? 'Pause' : 'Start'}
          </button>
          <button type="button" onClick={() => selectPhase(state.phase)} className="px-5 py-2.5 ow-btn-secondary text-sm">
            <RotateCcw className="w-4 h-4" /> Reset Phase
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 text-xs font-semibold text-slate-700">
        <label>
          Focus (min)
          <input type="number" min="5" max="120" value={focusInput} onChange={(e) => setFocusInput(e.target.value)} onBlur={() => { const v = Math.min(120, Math.max(5, Number(focusInput) || 25)); setFocusInput(String(v)); setState((p) => ({ ...p, focusMin: v, ...(p.phase === 'focus' && !p.isRunning ? { remainingMs: v * 60000 } : {}) })); }} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label>
          Short Break (min)
          <input type="number" min="1" max="30" value={shortInput} onChange={(e) => setShortInput(e.target.value)} onBlur={() => { const v = Math.min(30, Math.max(1, Number(shortInput) || 5)); setShortInput(String(v)); setState((p) => ({ ...p, shortMin: v, ...(p.phase === 'short' && !p.isRunning ? { remainingMs: v * 60000 } : {}) })); }} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label>
          Long Break (min)
          <input type="number" min="5" max="60" value={longInput} onChange={(e) => setLongInput(e.target.value)} onBlur={() => { const v = Math.min(60, Math.max(5, Number(longInput) || 15)); setLongInput(String(v)); setState((p) => ({ ...p, longMin: v, ...(p.phase === 'long' && !p.isRunning ? { remainingMs: v * 60000 } : {}) })); }} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
      </div>
    </div>
  );
};

/* ---------------- 11. Study Timetable Generator ---------------- */
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const StudyTimetableGenerator: React.FC = () => {
  const [subjectsText, setSubjectsText] = useState('Physics, Chemistry, Mathematics, English, Revision');
  const [startHour, setStartHour] = useState('6');
  const [hoursPerDay, setHoursPerDay] = useState('4');
  const [plan, setPlan] = useState<{ day: string; slots: { time: string; subject: string }[] }[]>([]);

  const generate = () => {
    const subjects = subjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (subjects.length === 0) return;
    const start = Math.min(20, Math.max(4, Math.round(Number(startHour) || 6)));
    const hrs = Math.min(12, Math.max(1, Math.round(Number(hoursPerDay) || 4)));

    const generated = DAYS.map((day, dIdx) => {
      const slots = Array.from({ length: hrs }, (_, hIdx) => {
        const from = start + hIdx;
        const to = from + 1;
        const fmt = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;
        const subj = day === 'Sunday' && hIdx === hrs - 1 ? 'Weekly Mock & Review' : subjects[(dIdx + hIdx) % subjects.length];
        return { time: `${fmt(from)} – ${fmt(to)}`, subject: subj };
      });
      return { day, slots };
    });
    setPlan(generated);
    trackOMREvent('tool_completed', { tool_category: 'student_tools', tool_name: 'timetable', tool_status: 'generated' });
  };

  useEffect(() => {
    generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Study Timetable Generator</h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Enter your subjects separated by commas to build a balanced weekly study plan.
          </p>
        </div>
        <button type="button" onClick={() => window.print()} className="px-3 py-1.5 text-xs ow-btn-secondary">
          <Printer className="w-3.5 h-3.5" /> Print Plan
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <label className="sm:col-span-6 text-xs font-semibold text-slate-700">
          Subjects (comma separated)
          <input value={subjectsText} onChange={(e) => setSubjectsText(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="sm:col-span-2 text-xs font-semibold text-slate-700">
          Start Hour (0–20)
          <input type="number" min="4" max="20" value={startHour} onChange={(e) => setStartHour(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <label className="sm:col-span-2 text-xs font-semibold text-slate-700">
          Hours / Day
          <input type="number" min="1" max="12" value={hoursPerDay} onChange={(e) => setHoursPerDay(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </label>
        <button type="button" onClick={generate} className="sm:col-span-2 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer">
          Generate
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {plan.map((p) => (
          <div key={p.day} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-sm font-extrabold text-emerald-800 border-b border-slate-200 pb-1.5">
              {p.day}
            </div>
            <ul className="space-y-1.5 text-xs">
              {p.slots.map((s) => (
                <li key={s.time} className="flex justify-between gap-2">
                  <span className="font-mono text-slate-500 shrink-0 tabular-nums">{s.time}</span>
                  <span className="font-semibold text-slate-800 text-right truncate">{s.subject}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------- 12. Exam Countdown ---------------- */
export const ExamCountdownTool: React.FC = () => {
  const [items, setItems] = useState<ExamCountdownItem[]>(() => getExamCountdowns());
  const [name, setName] = useState('');
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date(Date.now() + 60 * 86400000);
    return d.toISOString().split('T')[0];
  });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    saveExamCountdowns(items);
  }, [items]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const addExam = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !targetDate) return;
    setItems((p) => [...p, { id: String(Date.now()), name: trimmed.slice(0, 60), targetDate }]);
    setName('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Exam Countdown Tracker</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Add upcoming exam dates to track days remaining. Saved privately on this device only.
        </p>
      </div>

      <form onSubmit={addExam} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <label className="sm:col-span-6 text-xs font-semibold text-slate-700">
          Exam Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., CTET Paper 1, Final Semester Exam" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" required />
        </label>
        <label className="sm:col-span-4 text-xs font-semibold text-slate-700">
          Target Date
          <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" required />
        </label>
        <button type="submit" className="sm:col-span-2 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </form>

      {items.length === 0 ? (
        <div className="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-sm text-slate-500">
          No exam countdowns added yet. Add your first target date above.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.map((item) => {
            const diffMs = new Date(`${item.targetDate}T00:00:00`).getTime() - now;
            const days = Math.ceil(diffMs / 86400000);
            return (
              <div key={item.id} className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 truncate">{item.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">{item.targetDate}</div>
                  <div className="text-2xl font-extrabold text-emerald-900 tabular-nums mt-2">
                    {days > 0 ? `${days} Days Left` : days === 0 ? 'Today!' : `${Math.abs(days)}d Ago`}
                  </div>
                </div>
                <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== item.id))} className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer" aria-label="Remove exam countdown">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ---------------- 13. Unit Converter ---------------- */
const UNIT_GROUPS: Record<string, { label: string; units: Record<string, { label: string; factor: number }> }> = {
  length: {
    label: 'Length',
    units: {
      m: { label: 'Meter (m)', factor: 1 },
      km: { label: 'Kilometer (km)', factor: 1000 },
      cm: { label: 'Centimeter (cm)', factor: 0.01 },
      mm: { label: 'Millimeter (mm)', factor: 0.001 },
      in: { label: 'Inch (in)', factor: 0.0254 },
      ft: { label: 'Foot (ft)', factor: 0.3048 },
      mi: { label: 'Mile (mi)', factor: 1609.344 },
    },
  },
  mass: {
    label: 'Mass',
    units: {
      kg: { label: 'Kilogram (kg)', factor: 1 },
      g: { label: 'Gram (g)', factor: 0.001 },
      mg: { label: 'Milligram (mg)', factor: 1e-6 },
      lb: { label: 'Pound (lb)', factor: 0.45359237 },
      oz: { label: 'Ounce (oz)', factor: 0.02834952 },
    },
  },
  time: {
    label: 'Time',
    units: {
      s: { label: 'Second (s)', factor: 1 },
      min: { label: 'Minute (min)', factor: 60 },
      hr: { label: 'Hour (hr)', factor: 3600 },
      day: { label: 'Day', factor: 86400 },
    },
  },
  data: {
    label: 'Data (Binary)',
    units: {
      B: { label: 'Byte (B)', factor: 1 },
      KB: { label: 'KB (1024 B)', factor: 1024 },
      MB: { label: 'MB (1024 KB)', factor: 1024 ** 2 },
      GB: { label: 'GB (1024 MB)', factor: 1024 ** 3 },
    },
  },
  speed: {
    label: 'Speed',
    units: {
      ms: { label: 'm/s', factor: 1 },
      kmh: { label: 'km/h', factor: 1 / 3.6 },
      mph: { label: 'mph', factor: 0.44704 },
    },
  },
};

export const UnitConverterTool: React.FC = () => {
  const [group, setGroup] = useState('length');
  const [val, setVal] = useState('1');
  const [fromU, setFromU] = useState('km');
  const [toU, setToU] = useState('m');
  const [tempVal, setTempVal] = useState('25');
  const [tempFrom, setTempFrom] = useState<'C' | 'F' | 'K'>('C');
  const [tempTo, setTempTo] = useState<'C' | 'F' | 'K'>('F');

  const handleGroupChange = (g: string) => {
    setGroup(g);
    if (g !== 'temperature') {
      const keys = Object.keys(UNIT_GROUPS[g].units);
      setFromU(keys[0]);
      setToU(keys[1] || keys[0]);
    }
  };

  const converted = useMemo(() => {
    if (group === 'temperature') {
      const v = Number(tempVal);
      if (!Number.isFinite(v)) return '—';
      const c = tempFrom === 'C' ? v : tempFrom === 'F' ? ((v - 32) * 5) / 9 : v - 273.15;
      const out = tempTo === 'C' ? c : tempTo === 'F' ? (c * 9) / 5 + 32 : c + 273.15;
      return out.toFixed(4).replace(/\.?0+$/, '');
    }
    const g = UNIT_GROUPS[group];
    const v = Number(val);
    if (!Number.isFinite(v) || !g.units[fromU] || !g.units[toU]) return '—';
    const base = v * g.units[fromU].factor;
    const out = base / g.units[toU].factor;
    return Number(out.toPrecision(10)).toString();
  }, [group, val, fromU, toU, tempVal, tempFrom, tempTo]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Unit Converter</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Convert length, mass, time, data size, speed, and temperature accurately offline.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[...Object.entries(UNIT_GROUPS).map(([k, v]) => ({ id: k, label: v.label })), { id: 'temperature', label: 'Temperature' }].map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => handleGroupChange(g.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              group === g.id ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      {group === 'temperature' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs font-semibold text-slate-700">
            Value
            <input type="number" step="any" value={tempVal} onChange={(e) => setTempVal(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            From
            <select value={tempFrom} onChange={(e) => setTempFrom(e.target.value as 'C' | 'F' | 'K')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
              <option value="C">Celsius (°C)</option>
              <option value="F">Fahrenheit (°F)</option>
              <option value="K">Kelvin (K)</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">
            To
            <select value={tempTo} onChange={(e) => setTempTo(e.target.value as 'C' | 'F' | 'K')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
              <option value="C">Celsius (°C)</option>
              <option value="F">Fahrenheit (°F)</option>
              <option value="K">Kelvin (K)</option>
            </select>
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs font-semibold text-slate-700">
            Value
            <input type="number" step="any" value={val} onChange={(e) => setVal(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            From Unit
            <select value={fromU} onChange={(e) => setFromU(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
              {Object.entries(UNIT_GROUPS[group].units).map(([k, u]) => (
                <option key={k} value={k}>{u.label}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">
            To Unit
            <select value={toU} onChange={(e) => setToU(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
              {Object.entries(UNIT_GROUPS[group].units).map(([k, u]) => (
                <option key={k} value={k}>{u.label}</option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200">
        <div className="text-xs font-bold uppercase text-emerald-800">Converted Result</div>
        <div className="text-3xl font-extrabold text-emerald-950 tabular-nums mt-1 break-all">
          {converted} {group === 'temperature' ? `°${tempTo}` : toU}
        </div>
      </div>
    </div>
  );
};

/* ---------------- 14. Scientific Calculator (Safe Recursive Parser) ---------------- */
export const ScientificCalculatorTool: React.FC = () => {
  const [expr, setExpr] = useState('sin(30) + sqrt(16)');
  const [angleMode, setAngleMode] = useState<'DEG' | 'RAD'>('DEG');
  const [output, setOutput] = useState('4.5');
  const [error, setError] = useState('');

  const compute = (input = expr, mode = angleMode) => {
    try {
      const val = evaluateScientificExpression(input, mode);
      setOutput(String(val));
      setError('');
      trackOMREvent('calculator_used', { tool_category: 'student_tools', tool_name: 'scientific_calc', tool_status: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid expression');
      setOutput('—');
    }
  };

  const keys = [
    'sin(', 'cos(', 'tan(', 'sqrt(', 'log(',
    'ln(', '(', ')', '^', '!',
    '7', '8', '9', '/', 'pi',
    '4', '5', '6', '*', 'e',
    '1', '2', '3', '-', 'abs(',
    '0', '.', '%', '+', 'C',
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Scientific Calculator</h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Supports trig, logs, roots, powers, factorials, and constants using a safe browser math parser.
          </p>
        </div>
        <div className="flex gap-1.5">
          {(['DEG', 'RAD'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setAngleMode(m);
                compute(expr, m);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                angleMode === m ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-lg space-y-3">
        <div className="p-4 rounded-xl bg-slate-900 text-white space-y-2">
          <input
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') compute();
            }}
            aria-label="Scientific expression"
            className="w-full bg-transparent text-slate-200 font-mono text-sm sm:text-base focus:outline-none"
            placeholder="Type expression e.g. sin(30) + 2^5"
          />
          <div className={`font-mono text-2xl sm:text-3xl font-extrabold text-right tabular-nums ${error ? 'text-rose-400' : 'text-emerald-300'}`}>
            {error || output}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                if (k === 'C') {
                  setExpr('');
                  setOutput('0');
                  setError('');
                } else {
                  setExpr((p) => p + k);
                }
              }}
              className={`py-2.5 rounded-lg text-xs sm:text-sm font-bold font-mono border cursor-pointer transition ${
                k === 'C'
                  ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setExpr((p) => p.slice(0, -1))}
            className="px-4 py-2.5 ow-btn-secondary text-xs"
          >
            Backspace
          </button>
          <button
            type="button"
            onClick={() => compute()}
            className="flex-1 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-sm font-bold cursor-pointer"
          >
            = Calculate
          </button>
        </div>
      </div>
    </div>
  );
};
