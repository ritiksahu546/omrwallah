import React from 'react';
import { ChevronRight, Home } from 'lucide-react';
import { BASE_URL } from '../../utils/seo';

export interface BreadcrumbItem {
  label: string;
  route?: string;
  path?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  onNavigate?: (route: string) => void;
  className?: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({
  items,
  onNavigate,
  className = '',
}) => {
  return (
    <nav
      aria-label="Breadcrumb"
      className={`flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500 ${className}`}
    >
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        const href = item.path
          ? item.path === '/'
            ? `${BASE_URL}/`
            : `${BASE_URL}${item.path.startsWith('/') ? item.path : `/${item.path}`}`
          : undefined;

        return (
          <React.Fragment key={`${item.label}-${idx}`}>
            {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />}
            {isLast || !href ? (
              <span className="text-slate-800 font-bold" aria-current={isLast ? 'page' : undefined}>
                {item.label}
              </span>
            ) : (
              <a
                href={href}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate && item.route) {
                    e.preventDefault();
                    onNavigate(item.route);
                  }
                }}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-[#1E1B4B] transition-colors"
              >
                {idx === 0 && <Home className="w-3 h-3 shrink-0" aria-hidden="true" />}
                <span>{item.label}</span>
              </a>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
