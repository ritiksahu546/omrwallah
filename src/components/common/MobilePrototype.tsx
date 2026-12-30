import React from 'react';
import { Search } from 'lucide-react';

export const mobilePrimaryButtonClass =
  'inline-flex min-h-[52px] items-center justify-center rounded-[12px] bg-[#1f5fe0] px-4 text-[15px] font-bold text-white transition active:bg-[#1748b5] disabled:cursor-not-allowed disabled:opacity-50';
export const mobileSecondaryButtonClass =
  'inline-flex min-h-[52px] items-center justify-center rounded-[12px] border border-[#e3e8f1] bg-white px-4 text-[15px] font-bold text-[#1748b5] transition active:bg-[#eef3fd] disabled:cursor-not-allowed disabled:opacity-50';
export const mobileInputClass =
  'h-[52px] w-full rounded-[13px] border border-[#e3e8f1] bg-[#f4f6fa] px-4 text-[15px] font-medium text-[#1a2436] outline-none transition placeholder:text-[#8a97ad] focus:border-[#1f5fe0] focus:bg-white focus:ring-2 focus:ring-[#1f5fe0]/15';
export const mobileCardClass =
  'rounded-[14px] border border-[#e3e8f1] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.05)]';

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
  <div className={`${flushBottom ? '' : 'min-h-screen'} bg-[#f4f6fa] px-[18px] max-[350px]:px-[12px] ${flushBottom ? 'pb-5' : 'pb-32'} pt-[14px] text-[#1a2436] md:hidden ${className}`}>
    {onBack && (
      <button
        type="button"
        onClick={onBack}
        className="mb-3 min-h-[36px] text-[13.5px] font-bold leading-none text-[#1f5fe0]"
      >
        Back
      </button>
    )}
    {routeLabel && <div className="sr-only">{routeLabel}</div>}
    <h1 className={compactTitle ? 'line-clamp-2 text-[18px] font-extrabold leading-[1.25] tracking-[-0.02em] text-[#1a2436]' : 'text-[20px] font-extrabold leading-[1.25] tracking-[-0.02em] text-[#1a2436]'}>
      {title}
    </h1>
    {description && (
      <p className="mt-1.5 line-clamp-2 text-[13px] font-medium leading-[1.45] text-[#5d6b82]">{description}</p>
    )}
    <div className="mt-4">{children}</div>
  </div>
);

export const MobileInfoStrip: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div
    className={`rounded-[14px] border border-[#c7d7f5] bg-[#eef3fd] px-4 py-3.5 text-[13.5px] font-medium leading-[1.45] text-[#1748b5] ${className}`}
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
    <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a97ad]" />
    <input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="h-[52px] w-full rounded-[12px] border border-[#e3e8f1] bg-white pl-11 pr-4 text-[14.5px] font-medium text-[#1a2436] shadow-[0_1px_2px_rgba(16,24,40,0.05)] outline-none transition placeholder:text-[#8a97ad] focus:border-[#c7d7f5]"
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
    className={`min-h-[40px] rounded-full border px-[15px] py-[9px] text-[13.5px] font-bold transition ${
      active
        ? 'border-[#1f5fe0] bg-[#1f5fe0] text-white'
        : 'border-[#e3e8f1] bg-white text-[#5d6b82]'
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
    className="flex w-full items-center gap-3.5 rounded-[14px] border border-[#e3e8f1] bg-white p-[14px] text-left shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition enabled:active:bg-[#f4f6fa] disabled:cursor-default disabled:opacity-70"
  >
    <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[11px] bg-[#eef3fd] text-[#1f5fe0]">
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[14.5px] font-semibold leading-tight text-[#1a2436]">{title}</span>
      {subtitle && (
        <span className="mt-0.5 block truncate text-[12px] font-medium leading-snug text-[#5d6b82]">{subtitle}</span>
      )}
    </span>
    {badge}
  </button>
);

export const MobileSectionTitle: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <h2 className={`text-[16px] font-extrabold leading-tight tracking-[-0.01em] text-[#1a2436] ${className}`}>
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
        ? 'bg-[#e4f6ea] text-[#16a34a]'
        : tone === 'pass'
          ? 'bg-[#fff2de] text-[#b76c20]'
          : 'bg-[#eef2f7] text-[#5d6b82]'
    }`}
  >
    {children}
  </span>
);
