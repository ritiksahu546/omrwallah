import React, { useState } from 'react';

export interface GameThumbnailProps {
  src: string;
  alt: string;
  title: string;
  variant?: 'kids' | 'brain';
  aspectClass?: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export const GameThumbnail: React.FC<GameThumbnailProps> = ({
  src,
  alt,
  title,
  variant = 'kids',
  aspectClass = 'aspect-[4/3]',
  className = '',
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);
  const fallbackBg =
    variant === 'kids'
      ? 'bg-gradient-to-br from-sky-100 via-amber-50 to-emerald-100 text-sky-900'
      : 'bg-gradient-to-br from-indigo-50 via-slate-100 to-purple-100 text-indigo-950';

  if (failed || !src) {
    return (
      <div
        className={`flex ${aspectClass} w-full items-center justify-center overflow-hidden p-4 text-center ${fallbackBg} ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="font-display text-base font-bold leading-snug">{title}</span>
      </div>
    );
  }

  return (
    <div className={`relative ${aspectClass} w-full overflow-hidden ${fallbackBg} ${className}`}>
      <img
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-200 ease-out motion-reduce:transition-none group-hover:scale-[1.03]"
      />
    </div>
  );
};
