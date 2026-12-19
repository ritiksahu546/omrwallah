import React from 'react';
import { ArrowLeft, Pause, Volume2, VolumeX, Settings2 } from 'lucide-react';

export interface GameHeaderProps {
  title: string;
  subtitle?: string;
  variant?: 'kids' | 'brain';
  onBack: () => void;
  backLabel?: string;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onPause?: () => void;
  onOpenSettings?: () => void;
  rightSlot?: React.ReactNode;
}

export const GameHeader: React.FC<GameHeaderProps> = ({
  title,
  subtitle,
  variant = 'kids',
  onBack,
  backLabel = 'All Games',
  soundEnabled,
  onToggleSound,
  onPause,
  onOpenSettings,
  rightSlot,
}) => {
  const isKids = variant === 'kids';
  const btnCls = isKids
    ? 'inline-flex min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl border border-sky-200 bg-white px-2 sm:px-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500'
    : 'inline-flex min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 sm:px-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

  return (
    <div
      className={`flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2 border-b pb-1.5 sm:pb-4 ${
        isKids ? 'border-sky-100' : 'border-slate-200'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
        <button type="button" onClick={onBack} className={btnCls} aria-label={backLabel}>
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden whitespace-nowrap sm:inline">{backLabel}</span>
        </button>
        <div className="min-w-0">
          <h1 className="truncate font-display text-base font-bold text-slate-900 sm:text-2xl leading-tight tracking-normal">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden truncate text-xs font-medium text-slate-600 sm:block sm:text-sm" lang="hi">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {rightSlot}
        {typeof soundEnabled === 'boolean' && onToggleSound && (
          <button
            type="button"
            onClick={onToggleSound}
            className={btnCls}
            aria-label={soundEnabled ? 'Mute sound' : 'Turn sound on'}
            title={soundEnabled ? 'Sound On' : 'Sound Off'}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-500" aria-hidden="true" />
            )}
          </button>
        )}
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className={btnCls}
            aria-label="Game settings"
            title="Settings"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {onPause && (
          <button
            type="button"
            onClick={onPause}
            className={btnCls}
            aria-label="Pause game"
            title="Pause"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};
