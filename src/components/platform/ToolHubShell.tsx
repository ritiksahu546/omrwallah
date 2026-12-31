import React, { useState } from 'react';
import { HelpCircle, ArrowRight, Wrench } from 'lucide-react';
import { Breadcrumbs } from '../common/Breadcrumbs';
import { PlatformHubMeta, PlatformFeatureMeta } from '../../data/platformCatalog';
import {
  MobileBadge,
  MobileInfoStrip,
  MobilePrototypePage,
  MobileSearchInput,
  MobileSectionTitle,
} from '../common/MobilePrototype';

export interface ToolFaqItem {
  q: string;
  a: string;
}

interface ToolHubShellProps {
  hub: PlatformHubMeta;
  h1: string;
  subtitle: string;
  instructions?: string[];
  notice?: React.ReactNode;
  faqs?: ToolFaqItem[];
  relatedLinks?: PlatformFeatureMeta[];
  onNavigate: (route: string) => void;
  children: React.ReactNode;
  mobileTools?: PlatformFeatureMeta[];
  activeToolId?: string;
  onSelectMobileTool?: (toolId: string) => void;
}

export const ToolHubShell: React.FC<ToolHubShellProps> = ({
  hub,
  h1,
  subtitle,
  instructions,
  notice,
  faqs,
  relatedLinks,
  onNavigate,
  children,
  mobileTools,
  activeToolId,
  onSelectMobileTool,
}) => {
  const [mobileSearch, setMobileSearch] = useState('');
  const filteredMobileTools = (mobileTools || []).filter((tool) => {
    const query = mobileSearch.trim().toLowerCase();
    return !query || `${tool.title} ${tool.shortDesc}`.toLowerCase().includes(query);
  });

  return (
    <>
      <MobilePrototypePage
        routeLabel={hub.path}
        title={hub.shortTitle}
        description="Free utilities • no account required • local processing where applicable."
        onBack={() => onNavigate('home')}
        flushBottom
      >
        <div className="space-y-4">
          <MobileSearchInput value={mobileSearch} onChange={setMobileSearch} placeholder="Find a tool..." label={`Search ${hub.shortTitle}`} />
          {mobileTools && mobileTools.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {filteredMobileTools.map((tool) => {
                const active = activeToolId === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectMobileTool?.(tool.id)}
                    className={`rounded-[16px] border bg-white p-3.5 text-left transition ${active ? 'border-[#2463eb] ring-2 ring-[#2463eb]/15' : 'border-[#e2e8f1]'}`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="grid h-[42px] w-[42px] place-items-center rounded-[12px] bg-[#e9f0ff] text-[#2463eb]">
                        <Wrench className="h-5 w-5" />
                      </span>
                      <MobileBadge tone="free">Free</MobileBadge>
                    </span>
                    <span className="mt-3 block min-h-[42px] text-[15px] font-bold leading-snug text-[#17243e]">{tool.title}</span>
                    <span className="mt-2 block text-[13px] font-bold text-[#2463eb]">{active ? 'Open below' : 'Open tool'}</span>
                  </button>
                );
              })}
              {filteredMobileTools.length === 0 && (
                <div className="col-span-2"><MobileInfoStrip>Is search se koi tool nahi mila.</MobileInfoStrip></div>
              )}
            </div>
          ) : (
            <MobileInfoStrip>{hub.description}</MobileInfoStrip>
          )}
          <MobileSectionTitle className="pt-2">Tool workspace</MobileSectionTitle>
        </div>
      </MobilePrototypePage>
    <div className="bg-[#f5f7fb] px-6 pb-32 pt-0 md:min-h-screen md:bg-[#f3f6fb] md:px-7 md:pb-[34px] md:pt-[25px]">
      <div className="mx-auto max-w-[1320px] space-y-8 sm:space-y-10 min-w-0">
        <div className="hidden md:block">
          <Breadcrumbs
            items={[
              { label: 'Home', route: 'home', path: '/' },
              { label: hub.title },
            ]}
            onNavigate={onNavigate}
          />
        </div>

        {/* Hub Header */}
        <header className="hidden space-y-3 md:block">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold uppercase tracking-wider ${hub.accentBadge}`}
            >
              {hub.countLabel} • 100% Free
            </span>
            <span className="text-xs font-semibold text-slate-500">
              No login required • Runs locally in browser
            </span>
          </div>
          <h1 className="text-[31px] font-extrabold text-[#17243e] tracking-tight leading-[1.15]">
            {h1}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
            {subtitle}
          </p>
        </header>

        <div className="hidden md:block">{notice}</div>

        {/* Primary Interactive Workspace */}
        <main className="min-w-0">{children}</main>

        {/* Step-by-Step Instructions (GEO/AEO friendly) */}
        {instructions && instructions.length > 0 && (
          <section className="ow-card hidden p-5 sm:p-7 space-y-4 md:block">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              How to Use {hub.shortTitle}
            </h2>
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 list-none p-0 m-0">
              {instructions.map((step, idx) => (
                <li
                  key={step}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-1.5"
                >
                  <div className={`font-mono text-sm font-extrabold ${hub.accentText}`}>
                    {String(idx + 1).padStart(2, '0')}.
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{step}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Visible FAQs (matched verbatim with Schema.org FAQPage) */}
        {faqs && faqs.length > 0 && (
          <section className="hidden space-y-4 md:block">
            <div className="flex items-center gap-2">
              <HelpCircle className={`w-5 h-5 ${hub.accentText}`} />
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Frequently Asked Questions
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {faqs.map((f) => (
                <div key={f.q} className="ow-card p-5 space-y-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">{f.q}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{f.a}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Related Platform Tools */}
        {relatedLinks && relatedLinks.length > 0 && (
          <section className="hidden space-y-3 md:block">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              Explore More Free Tools on OMRWallah
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {relatedLinks.map((item) => (
                <a
                  key={item.route}
                  href={`/${item.route}`}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate(item.route);
                    }
                  }}
                  className="ow-card p-4 hover:border-emerald-300 transition-colors flex flex-col justify-between gap-2 group"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 group-hover:text-[#047857]">
                      {item.title}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {item.shortDesc}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#047857]">
                    Open <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </a>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
    </>
  );
};
