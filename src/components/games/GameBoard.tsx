import React from 'react';

export interface GameBoardProps {
  children: React.ReactNode;
  variant?: 'kids' | 'brain';
  reducedMotion?: boolean;
  className?: string;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  children,
  variant = 'kids',
  reducedMotion = false,
  className = '',
}) => {
  const isKids = variant === 'kids';
  return (
    <div
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className={`rounded-2xl sm:rounded-3xl border p-3 sm:p-6 md:p-7 ${
        isKids
          ? 'border-sky-100 bg-white shadow-sm'
          : 'border-slate-200 bg-white shadow-sm'
      } ${className}`}
    >
      {children}
    </div>
  );
};
