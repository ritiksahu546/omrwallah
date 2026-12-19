import React from 'react';
import { GameThumbnail } from './GameThumbnail';
import { Play } from 'lucide-react';

export interface GameCardProps {
  title: string;
  titleHi?: string;
  description: string;
  thumbnail: string;
  thumbnailAlt: string;
  metaText: string; // Clean unboxed metadata (e.g. "Ages 5–8 · Math")
  ctaLabel?: string;
  bestScoreText?: string;
  variant?: 'kids' | 'brain';
  onClick: () => void;
  href?: string;
}

export const GameCard: React.FC<GameCardProps> = ({
  title,
  titleHi,
  description,
  thumbnail,
  thumbnailAlt,
  metaText,
  ctaLabel = 'Play',
  bestScoreText,
  variant = 'kids',
  onClick,
  href,
}) => {
  const isKids = variant === 'kids';

  const cardClasses = isKids
    ? 'group flex h-full flex-col overflow-hidden rounded-3xl border border-sky-100 bg-white text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 motion-reduce:transform-none motion-reduce:transition-none'
    : 'group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 motion-reduce:transform-none motion-reduce:transition-none';

  const ctaClasses = isKids
    ? 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white transition-colors group-hover:bg-sky-700'
    : 'inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white transition-colors group-hover:bg-indigo-800';

  const content = (
    <>
      <GameThumbnail
        src={thumbnail}
        alt={thumbnailAlt}
        title={title}
        variant={variant}
        aspectClass="aspect-[4/3]"
      />
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p
          className={`text-xs font-medium ${
            isKids ? 'text-sky-700' : 'text-indigo-700'
          }`}
        >
          {metaText}
        </p>
        <h3 className="mt-1 font-display text-lg font-bold leading-snug text-slate-900">
          {title}
        </h3>
        {titleHi && (
          <p className="mt-0.5 text-sm font-medium text-slate-600" lang="hi">
            {titleHi}
          </p>
        )}
        <p className="mt-1.5 line-clamp-2 flex-1 text-sm leading-relaxed text-slate-600">
          {description}
        </p>
        {bestScoreText && (
          <p className="mt-2 font-mono text-xs font-semibold tabular-nums text-slate-700">
            {bestScoreText}
          </p>
        )}
        <div className="mt-4 pt-1">
          <span className={ctaClasses}>
            <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
            <span className="whitespace-nowrap">{ctaLabel}</span>
          </span>
        </div>
      </div>
    </>
  );

  if (href) {
    return (
      <a
        href={href}
        onClick={(e) => {
          if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
            e.preventDefault();
            onClick();
          }
        }}
        className={cardClasses}
      >
        {content}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={cardClasses}>
      {content}
    </button>
  );
};
