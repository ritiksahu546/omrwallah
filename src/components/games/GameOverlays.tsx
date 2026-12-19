import React, { useRef, useState } from 'react';
import {
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  Grid2x2,
} from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';

export interface GameSettingsProps {
  open: boolean;
  onClose: () => void;
  soundEnabled: boolean;
  onSoundChange: (enabled: boolean) => void;
  volume: number;
  onVolumeChange: (volume: number) => void;
  reducedMotion: boolean;
  onReducedMotionChange: (reduced: boolean) => void;
  language?: 'en' | 'hi' | 'both';
  onLanguageChange?: (lang: 'en' | 'hi' | 'both') => void;
  variant?: 'kids' | 'brain';
}

export const GameSettings: React.FC<GameSettingsProps> = ({
  open,
  onClose,
  soundEnabled,
  onSoundChange,
  volume,
  onVolumeChange,
  reducedMotion,
  onReducedMotionChange,
  language,
  onLanguageChange,
  variant = 'kids',
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(open, onClose, panelRef);
  if (!open) return null;
  const isKids = variant === 'kids';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Game Settings"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="font-display text-lg font-bold text-slate-900">Game Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Sound Effects</p>
              <p className="text-xs text-slate-500">Gentle browser audio cues after you tap</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              onClick={() => onSoundChange(!soundEnabled)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 text-xs font-bold ${
                soundEnabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {soundEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <label htmlFor="ow-game-volume" className="font-semibold text-slate-900">
                Volume
              </label>
              <span className="font-mono text-xs font-bold tabular-nums text-slate-600">
                {Math.round(volume * 100)}%
              </span>
            </div>
            <input
              id="ow-game-volume"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(volume * 100)}
              disabled={!soundEnabled}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className={`h-2 w-full cursor-pointer rounded-lg disabled:opacity-40 ${
                isKids ? 'accent-sky-600' : 'accent-indigo-700'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Reduced Motion</p>
              <p className="text-xs text-slate-500">Turn off bounce and flip animations</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              onClick={() => onReducedMotionChange(!reducedMotion)}
              className={`inline-flex min-h-[40px] items-center rounded-xl border px-3 text-xs font-bold ${
                reducedMotion
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {reducedMotion ? 'On' : 'Off'}
            </button>
          </div>

          {language && onLanguageChange && (
            <div>
              <p className="mb-2 text-sm font-semibold text-slate-900">Instructions Language</p>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: 'both', label: 'EN + हिंदी' },
                    { id: 'en', label: 'English' },
                    { id: 'hi', label: 'हिंदी' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onLanguageChange(opt.id)}
                    className={`min-h-[38px] rounded-lg px-2 text-xs font-bold transition-colors ${
                      language === opt.id
                        ? 'bg-white text-sky-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className={`mt-6 inline-flex min-h-[44px] w-full items-center justify-center rounded-2xl px-4 text-sm font-bold text-white ${
            isKids ? 'bg-sky-600 hover:bg-sky-700' : 'bg-indigo-700 hover:bg-indigo-800'
          }`}
        >
          Done
        </button>
      </div>
    </div>
  );
};

export interface PauseModalProps {
  open: boolean;
  gameTitle: string;
  onResume: () => void;
  onRestart: () => void;
  onExit: () => void;
  variant?: 'kids' | 'brain';
}

export const PauseModal: React.FC<PauseModalProps> = ({
  open,
  gameTitle,
  onResume,
  onRestart,
  onExit,
  variant = 'kids',
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(open, onResume, panelRef);
  if (!open) return null;
  const isKids = variant === 'kids';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
      onClick={onResume}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xl focus:outline-none"
      >
        <h2 className="font-display text-2xl font-bold text-slate-900">Paused</h2>
        <p className="mt-1 text-sm text-slate-600">{gameTitle}</p>
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold text-white ${
              isKids ? 'bg-sky-600 hover:bg-sky-700' : 'bg-indigo-700 hover:bg-indigo-800'
            }`}
          >
            <Play className="h-4 w-4 fill-current" /> Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" /> Restart Game
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Games
          </button>
        </div>
      </div>
    </div>
  );
};

export interface ReviewItem {
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  explanation?: string;
}

export interface GameCompletionScreenProps {
  title: string;
  subtitle?: string;
  score: number;
  totalQuestions: number;
  moves?: number;
  elapsedSeconds?: number;
  bestScoreNote?: string;
  encouragement: string;
  encouragementHi?: string;
  reviewItems?: ReviewItem[];
  onPlayAgain: () => void;
  onChooseAnother: () => void;
  onBackToHub: () => void;
  variant?: 'kids' | 'brain';
  mascotSrc?: string;
}

export const GameCompletionScreen: React.FC<GameCompletionScreenProps> = ({
  title,
  subtitle,
  score,
  totalQuestions,
  moves,
  elapsedSeconds,
  bestScoreNote,
  encouragement,
  encouragementHi,
  reviewItems = [],
  onPlayAgain,
  onChooseAnother,
  onBackToHub,
  variant = 'kids',
  mascotSrc = '/images/games/mascot-owl.webp',
}) => {
  const [showReview, setShowReview] = useState(false);
  const isKids = variant === 'kids';
  const safeTotal = Math.max(1, totalQuestions);
  const accuracy = Math.round((Math.min(score, safeTotal) / safeTotal) * 100);
  const wrongCount = Math.max(0, safeTotal - Math.min(score, safeTotal));
  const mm = elapsedSeconds !== undefined ? String(Math.floor(elapsedSeconds / 60)).padStart(2, '0') : null;
  const ss = elapsedSeconds !== undefined ? String(elapsedSeconds % 60).padStart(2, '0') : null;

  return (
    <div
      className={`rounded-3xl border p-6 text-center sm:p-8 ${
        isKids
          ? 'border-amber-200 bg-gradient-to-b from-amber-50/70 via-white to-sky-50/40'
          : 'border-indigo-100 bg-white'
      }`}
    >
      {isKids && (
        <div className="mx-auto mb-4 h-24 w-24 overflow-hidden rounded-full border-2 border-amber-200 bg-amber-50 shadow-sm">
          <img
            src={mascotSrc}
            alt="Friendly owl mascot celebrating your effort"
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
      )}

      {!isKids && (
        <div className="mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>
      )}

      <h2 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      <p className="mx-auto mt-3 max-w-lg text-base font-medium text-slate-800">
        {encouragement}
      </p>
      {encouragementHi && (
        <p className="mx-auto mt-1 max-w-lg text-sm text-slate-700" lang="hi">
          {encouragementHi}
        </p>
      )}

      <div className="mx-auto mt-6 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <p className="text-xs font-medium text-slate-500">Score</p>
          <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {score}/{safeTotal}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <p className="text-xs font-medium text-slate-500">Accuracy</p>
          <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {accuracy}%
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <p className="text-xs font-medium text-slate-500">
            {moves !== undefined ? 'Moves' : 'To Review'}
          </p>
          <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {moves !== undefined ? moves : wrongCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <p className="text-xs font-medium text-slate-500">
            {mm !== null ? 'Time' : 'Correct'}
          </p>
          <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {mm !== null ? `${mm}:${ss}` : score}
          </p>
        </div>
      </div>

      {bestScoreNote && (
        <p className="mt-4 text-xs font-semibold text-indigo-700">{bestScoreNote}</p>
      )}

      <div className="mx-auto mt-6 flex max-w-xl flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-center">
        <button
          type="button"
          onClick={onPlayAgain}
          className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl px-6 text-sm font-bold text-white transition-colors ${
            isKids ? 'bg-sky-600 hover:bg-sky-700' : 'bg-indigo-700 hover:bg-indigo-800'
          }`}
        >
          <RotateCcw className="h-4 w-4" /> Play Again
        </button>
        <button
          type="button"
          onClick={onChooseAnother}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 text-sm font-bold text-slate-800 hover:bg-slate-50"
        >
          <Grid2x2 className="h-4 w-4" /> Choose Another Game
        </button>
        <button
          type="button"
          onClick={onBackToHub}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Games
        </button>
      </div>

      {reviewItems.length > 0 && (
        <div className="mx-auto mt-6 max-w-2xl border-t border-slate-200 pt-5 text-left">
          <button
            type="button"
            onClick={() => setShowReview((v) => !v)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50"
          >
            <span>Review Answers ({reviewItems.length})</span>
            {showReview ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {showReview && (
            <div className="mt-3 space-y-2.5">
              {reviewItems.map((item, idx) => (
                <div
                  key={idx}
                  className={`rounded-2xl border p-3.5 text-sm ${
                    item.isCorrect
                      ? 'border-emerald-200 bg-emerald-50/60'
                      : 'border-amber-200 bg-amber-50/60'
                  }`}
                >
                  <p className="font-semibold text-slate-900">
                    {idx + 1}. {item.prompt}
                  </p>
                  <p className="mt-1 text-slate-700">
                    Your answer: <strong>{item.userAnswer}</strong>
                    {!item.isCorrect && (
                      <>
                        {' · '}Correct answer: <strong className="text-emerald-800">{item.correctAnswer}</strong>
                      </>
                    )}
                  </p>
                  {item.explanation && (
                    <p className="mt-1 text-xs text-slate-600">{item.explanation}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
