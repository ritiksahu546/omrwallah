import React from 'react';
import { CheckCircle2, Info, Lightbulb } from 'lucide-react';

export interface AnswerFeedbackProps {
  status: 'correct' | 'incorrect' | 'info';
  title: string;
  explanation?: string;
  explanationHi?: string;
  language?: 'en' | 'hi' | 'both';
  children?: React.ReactNode;
}

export const AnswerFeedback: React.FC<AnswerFeedbackProps> = ({
  status,
  title,
  explanation,
  explanationHi,
  language = 'both',
  children,
}) => {
  const styles =
    status === 'correct'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
      : status === 'incorrect'
      ? 'border-amber-200 bg-amber-50 text-amber-950'
      : 'border-sky-200 bg-sky-50 text-sky-950';

  const Icon = status === 'correct' ? CheckCircle2 : Info;
  const iconColor =
    status === 'correct'
      ? 'text-emerald-700'
      : status === 'incorrect'
      ? 'text-amber-700'
      : 'text-sky-700';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-2xl border p-4 ${styles}`}
    >
      <div className="flex items-start gap-3">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-display text-base font-bold leading-snug">{title}</p>
          {explanation && (language === 'en' || language === 'both' || !explanationHi) && (
            <p className="text-sm leading-relaxed opacity-95">{explanation}</p>
          )}
          {explanationHi && (language === 'hi' || language === 'both') && (
            <p className="text-sm leading-relaxed opacity-95" lang="hi">
              {explanationHi}
            </p>
          )}
          {children}
        </div>
      </div>
    </div>
  );
};

export interface HintButtonProps {
  hintText: string;
  hintTextHi?: string;
  revealed: boolean;
  onReveal: () => void;
  language?: 'en' | 'hi' | 'both';
  variant?: 'kids' | 'brain';
  label?: string;
}

export const HintButton: React.FC<HintButtonProps> = ({
  hintText,
  hintTextHi,
  revealed,
  onReveal,
  language = 'both',
  variant = 'kids',
  label = 'Show Hint',
}) => {
  const isKids = variant === 'kids';
  if (revealed) {
    return (
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <div className="space-y-0.5">
          {(language === 'en' || language === 'both' || !hintTextHi) && (
            <p className="font-medium">{hintText}</p>
          )}
          {hintTextHi && (language === 'hi' || language === 'both') && (
            <p lang="hi">{hintTextHi}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onReveal}
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 ${
        isKids
          ? 'min-h-[44px] border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 focus-visible:ring-amber-500'
          : 'min-h-[40px] border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:ring-indigo-500'
      }`}
    >
      <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" />
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
};
