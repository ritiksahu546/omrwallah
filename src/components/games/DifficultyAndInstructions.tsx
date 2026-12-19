import React from 'react';
import { HelpCircle } from 'lucide-react';

export type GameDifficulty = 'easy' | 'medium' | 'hard';

export interface DifficultySelectorProps {
  value: GameDifficulty;
  onChange: (value: GameDifficulty) => void;
  variant?: 'kids' | 'brain';
  labels?: Partial<Record<GameDifficulty, string>>;
  className?: string;
}

export const DifficultySelector: React.FC<DifficultySelectorProps> = ({
  value,
  onChange,
  variant = 'kids',
  labels,
  className = '',
}) => {
  const isKids = variant === 'kids';
  const items: Array<{ id: GameDifficulty; label: string }> = [
    { id: 'easy', label: labels?.easy ?? 'Easy' },
    { id: 'medium', label: labels?.medium ?? 'Medium' },
    { id: 'hard', label: labels?.hard ?? 'Hard' },
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Difficulty level"
      className={`inline-flex items-center gap-0.5 sm:gap-1 rounded-xl p-0.5 sm:p-1 ${
        isKids ? 'bg-sky-50 border border-sky-100' : 'bg-slate-100 border border-slate-200'
      } ${className}`}
    >
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(item.id)}
            className={`whitespace-nowrap rounded-lg px-2.5 sm:px-3.5 text-[11px] sm:text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 ${
              isKids
                ? `min-h-[34px] sm:min-h-[40px] focus-visible:ring-sky-500 ${
                    active
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-white'
                  }`
                : `min-h-[34px] sm:min-h-[36px] focus-visible:ring-indigo-500 ${
                    active
                      ? 'bg-indigo-700 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-white'
                  }`
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
};

export interface GameInstructionsProps {
  en: string;
  hi?: string;
  language?: 'en' | 'hi' | 'both';
  variant?: 'kids' | 'brain';
  compact?: boolean;
}

export const GameInstructions: React.FC<GameInstructionsProps> = ({
  en,
  hi,
  language = 'both',
  variant = 'kids',
  compact = false,
}) => {
  const isKids = variant === 'kids';
  const showEn = language === 'en' || language === 'both' || !hi;
  const showHi = Boolean(hi) && (language === 'hi' || language === 'both');

  return (
    <div
      className={`flex items-start gap-2 rounded-xl sm:rounded-2xl border ${
        compact ? 'px-2.5 py-1.5 sm:px-3.5 sm:py-2.5' : 'px-3 py-2 sm:px-4 sm:py-3.5'
      } ${
        isKids
          ? 'border-amber-200 bg-amber-50/70 text-slate-800'
          : 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <HelpCircle
        className={`mt-0.5 h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 ${isKids ? 'text-amber-700' : 'text-indigo-700'}`}
        aria-hidden="true"
      />
      <div className="min-w-0 space-y-0.5 text-[11px] sm:text-sm leading-snug sm:leading-relaxed">
        {showEn && <p className="font-medium text-slate-900 line-clamp-1 sm:line-clamp-none">{en}</p>}
        {showHi && (
          <p className={`text-slate-700 ${showEn ? 'hidden sm:block' : 'line-clamp-1 sm:line-clamp-none'}`} lang="hi">
            {hi}
          </p>
        )}
      </div>
    </div>
  );
};
