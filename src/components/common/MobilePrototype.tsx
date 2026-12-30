import React from 'react';
import { Search } from 'lucide-react';

export const mobilePrimaryButtonClass =
  'inline-flex min-h-[52px] items-center justify-center rounded-[13px] bg-[#2463eb] px-4 text-[15px] font-bold text-white transition active:bg-[#1546a6] disabled:cursor-not-allowed disabled:opacity-50';
export const mobileSecondaryButtonClass =
  'inline-flex min-h-[52px] items-center justify-center rounded-[13px] border border-[#dbe4f0] bg-white px-4 text-[15px] font-bold text-[#2463eb] transition active:bg-[#e9f0ff] disabled:cursor-not-allowed disabled:opacity-50';
export const mobileInputClass =
  'h-[52px] w-full rounded-[13px] border border-[#dbe4f0] bg-[#f5f7fb] px-4 text-[15px] font-medium text-[#17243e] outline-none transition placeholder:text-[#8a97aa] focus:border-[#2463eb] focus:bg-white focus:ring-2 focus:ring-[#2463eb]/15';
export const mobileCardClass =
  'rounded-[16px] border border-[#e2e8f1] bg-white p-4';

interface MobilePrototypePageProps {
  routeLabel?: string;
  title: string;
  description?: string;
  onBack?: () => void;
  children: React.ReactNode;
  className?: string;
  flushBottom?: boolean;
  compactTitle?: boolean;
}

export const MobilePrototypePage: React.FC<MobilePrototypePageProps> = ({
  routeLabel,
  title,
  description,
  onBack,
  children,
  className = '',
  flushBottom = false,
  compactTitle = false,
}) => (
  <div className={`${flushBottom ? '' : 'min-h-screen'} bg-[#f5f7fb] px-6 ${flushBottom ? 'pb-5' : 'pb-32'} pt-[18px] text-[#17243e] md:hidden ${className}`}>
    {onBack && (
      <button
        type="button"
        onClick={onBack}
        className="mb-7 min-h-[24px] text-[15px] font-bold leading-none text-[#2463eb]"
      >
        Back
      </button>
    )}
    {routeLabel && <div className="mb-2.5 text-[13px] font-medium text-[#66748a]">{routeLabel}</div>}
    <h1 className={compactTitle ? 'line-clamp-2 text-[22px] font-extrabold leading-[1.2] tracking-[-0.02em] text-[#17243e]' : 'text-[29px] font-extrabold leading-[1.16] tracking-[-0.025em] text-[#17243e]'}>
      {title}
    </h1>
    {description && (
      <p className="mt-2.5 text-[15px] font-medium leading-[1.45] text-[#66748a]">{description}</p>
    )}
    <div className="mt-5">{children}</div>
  </div>
);

export const MobileInfoStrip: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div
    className={`rounded-[14px] bg-[#e9f0ff] px-4 py-3.5 text-[14px] font-medium leading-[1.45] text-[#2463eb] ${className}`}
  >
    {children}
  </div>
);

interface MobileSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}

export const MobileSearchInput: React.FC<MobileSearchInputProps> = ({
  value,
  onChange,
  placeholder,
  label,
}) => (
  <label className="relative block">
    <span className="sr-only">{label}</span>
    <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a97aa]" />
    <input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="h-[52px] w-full rounded-[14px] border border-[#dbe4f0] bg-white pl-11 pr-4 text-[15px] font-medium text-[#17243e] outline-none transition placeholder:text-[#8a97aa] focus:border-[#2463eb] focus:ring-2 focus:ring-[#2463eb]/15"
    />
  </label>
);

interface MobileChipProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

export const MobileChip: React.FC<MobileChipProps> = ({ active, onClick, children }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`min-h-[46px] rounded-full border px-5 text-[15px] font-semibold transition ${
      active
        ? 'border-[#2463eb] bg-[#e9f0ff] font-bold text-[#2463eb]'
        : 'border-[#dbe4f0] bg-white text-[#17243e]'
    }`}
  >
    {children}
  </button>
);

interface MobileListRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  onClick?: () => void;
  disabled?: boolean;
  badge?: React.ReactNode;
}

export const MobileListRow: React.FC<MobileListRowProps> = ({
  icon,
  title,
  subtitle,
  onClick,
  disabled = false,
  badge,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || !onClick}
    className="flex w-full items-center gap-3.5 rounded-[16px] border border-[#e2e8f1] bg-white p-[14px] text-left transition enabled:active:bg-[#f5f7fb] disabled:cursor-default disabled:opacity-70"
  >
    <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[12px] bg-[#e9f0ff] text-[#2463eb]">
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[16px] font-bold leading-tight text-[#17243e]">{title}</span>
      {subtitle && (
        <span className="mt-1 block text-[13px] font-medium leading-snug text-[#66748a]">{subtitle}</span>
      )}
    </span>
    {badge}
  </button>
);

export const MobileSectionTitle: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <h2 className={`text-[20px] font-extrabold leading-tight tracking-[-0.02em] text-[#17243e] ${className}`}>
    {children}
  </h2>
);

export const MobileBadge: React.FC<{
  tone?: 'free' | 'pass' | 'neutral';
  children: React.ReactNode;
}> = ({ tone = 'neutral', children }) => (
  <span
    className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[12px] font-bold leading-none ${
      tone === 'free'
        ? 'bg-[#e6f8f1] text-[#087f68]'
        : tone === 'pass'
          ? 'bg-[#fff2de] text-[#b76c20]'
          : 'bg-[#eef2f7] text-[#66748a]'
    }`}
  >
    {children}
  </span>
);
