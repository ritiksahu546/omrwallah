import React from 'react';
import { CheckCircle2, Clock } from 'lucide-react';

export interface GameProgressProps {
  current: number;
  total: number;
  variant?: 'kids' | 'brain';
  label?: string;
}

export const GameProgress: React.FC<GameProgressProps> = ({
  current,
  total,
  variant = 'kids',
  label = 'Progress',
}) => {
  const safeTotal = Math.max(1, total);
  const clamped = Math.max(0, Math.min(safeTotal, current));
  const pct = Math.round((clamped / safeTotal) * 100);
  const isKids = variant === 'kids';

  return (
    <div className="w-full">
      <div className="mb-0.5 sm:mb-1.5 flex items-center justify-between text-[11px] sm:text-xs font-semibold text-slate-600">
        <span className="truncate">{label}</span>
        <span className="font-mono tabular-nums text-slate-800 shrink-0 ml-1">
          {`${clamped} / ${safeTotal}`}
        </span>
      </div>
      <div
        className={`h-1.5 sm:h-2.5 w-full overflow-hidden rounded-full ${
          isKids ? 'bg-sky-100' : 'bg-slate-100'
        }`}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeTotal}
        aria-label={label}
      >
        <div
          className={`h-full rounded-full transition-transform duration-200 ease-out origin-left motion-reduce:transition-none ${
            isKids ? 'bg-sky-600' : 'bg-indigo-700'
          }`}
          style={{ transform: `scaleX(${pct / 100})` }}
        />
      </div>
    </div>
  );
};

export interface ScoreDisplayProps {
  score: number;
  total?: number;
  label?: string;
  secondaryLabel?: string;
  variant?: 'kids' | 'brain';
}

export const ScoreDisplay: React.FC<ScoreDisplayProps> = ({
  score,
  total,
  label = 'Score',
  secondaryLabel,
  variant = 'kids',
}) => {
  const isKids = variant === 'kids';
  return (
    <div
      className={`inline-flex items-center gap-1 sm:gap-2 rounded-xl border px-2 py-1 sm:px-3 sm:py-1.5 text-xs sm:text-sm font-semibold ${
        isKids
          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
          : 'border-indigo-100 bg-indigo-50 text-indigo-900'
      }`}
    >
      <CheckCircle2
        className={`h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 ${isKids ? 'text-emerald-700' : 'text-indigo-700'}`}
        aria-hidden="true"
      />
      <span>{label}:</span>
      <span className="font-mono tabular-nums font-bold">
        {total !== undefined ? `${score}/${total}` : score}
      </span>
      {secondaryLabel && (
        <span className="text-xs font-medium text-slate-600">· {secondaryLabel}</span>
      )}
    </div>
  );
};

export interface TimerDisplayProps {
  seconds: number;
  label?: string;
  isCountdown?: boolean;
  isLow?: boolean;
  enabled?: boolean;
  onToggleEnabled?: () => void;
}

export const TimerDisplay: React.FC<TimerDisplayProps> = ({
  seconds,
  label,
  isCountdown = false,
  isLow = false,
  enabled = true,
  onToggleEnabled,
}) => {
  const safeSec = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safeSec / 60)).padStart(2, '0');
  const ss = String(safeSec % 60).padStart(2, '0');

  if (!enabled && onToggleEnabled) {
    return (
      <button
        type="button"
        onClick={onToggleEnabled}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Show Timer</span>
      </button>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
        isCountdown && isLow
          ? 'border-rose-300 bg-rose-50 text-rose-800'
          : 'border-slate-200 bg-slate-50 text-slate-800'
      }`}
      aria-live={isCountdown && isLow ? 'polite' : 'off'}
    >
      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      {label && <span className="font-sans text-xs font-semibold text-slate-600">{label}</span>}
      <span>
        {mm}:{ss}
      </span>
      {onToggleEnabled && (
        <button
          type="button"
          onClick={onToggleEnabled}
          className="ml-1 font-sans text-xs font-medium text-slate-500 underline hover:text-slate-800"
          aria-label="Hide timer"
        >
          Hide
        </button>
      )}
    </div>
  );
};
