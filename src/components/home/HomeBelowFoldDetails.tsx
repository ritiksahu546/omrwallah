import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Layers,
  Monitor,
  PenTool,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { OMRSheetRenderer } from '../omr/OMRSheetRenderer';
import { DEFAULT_OMR_CONFIG, TEMPLATES_DATA } from '../../data/templates';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface HomeBelowFoldDetailsProps {
  onNavigate: (route: string, sectionName?: string) => void;
  onSelectTemplate: (templateId: string) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    num: '01.',
    title: 'Choose Exam or Tool',
    desc: 'Search your target exam across Teaching, SSC, Railway, Banking, or State PSC — or open the A4 OMR Creator directly.',
  },
  {
    num: '02.',
    title: 'Practice Authentically',
    desc: 'Attempt Split-View OMR PYQs, CBT simulations with 5-state palette, or custom topic drills with real countdown timers.',
  },
  {
    num: '03.',
    title: 'Instant Verified Scorecard',
    desc: 'Get transparent positive, negative, and section-wise scoring immediately on submission — zero fake ranks or inflated stats.',
  },
  {
    num: '04.',
    title: 'Track Progress & Export',
    desc: 'Bookmark papers, review accuracy trends in your Dashboard, and download clean A4 Result PDFs anytime.',
  },
];

const WHY_CHOOSE_ITEMS = [
  {
    title: 'Split-View PDF + Digital OMR',
    tag: 'Official PYQs & Device Privacy',
    desc: 'Solve authentic question papers alongside synchronized digital bubbles, or open your own PDF locally with zero cloud upload.',
    icon: PenTool,
  },
  {
    title: 'Authentic Bilingual CBT Simulator',
    tag: 'English & Hindi • 5-State Palette',
    desc: 'Practice real Indian CBT interface with countdown timer, Mark for Review, instant recovery, and transparent section-wise scoring.',
    icon: Monitor,
  },
  {
    title: 'Custom Mock Tests & Daily Drills',
    tag: 'Target Weak Subjects Daily',
    desc: 'Generate customized practice sets by subject, topic, and difficulty mix — or take a quick Daily Practice drill in 15 minutes.',
    icon: SlidersHorizontal,
  },
  {
    title: 'Calibrated A4 OMR Sheet Creator',
    tag: '5 to 200 Questions • Standard A4',
    desc: 'Configure roll number grids, institute headers, and custom negative marking. Prints razor-sharp on any standard printer.',
    icon: Printer,
  },
  {
    title: 'Instant Verified Scorecard PDFs',
    tag: 'Transparent Marks • Printable Report',
    desc: 'Zero fake ranks or inflated percentiles. Every attempt produces a verified breakdown saved straight to your Dashboard Downloads.',
    icon: Download,
  },
  {
    title: '100% Free • Private Guest Mode',
    tag: 'No Paywalls • Offline PWA Ready',
    desc: 'Start practicing instantly without login. Data stays private in your browser, with optional free account sync whenever you choose.',
    icon: ShieldCheck,
  },
];

export const HomeBelowFoldDetails: React.FC<HomeBelowFoldDetailsProps> = ({
  onNavigate,
  onSelectTemplate,
  onOpenAuth,
}) => {
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState(0.42);

  useEffect(() => {
    const el = previewWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const avail = Math.max(240, el.clientWidth - 16);
      setPreviewScale(Number(Math.min(0.46, Math.max(0.28, avail / 794)).toFixed(3)));
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const featuredTemplates = TEMPLATES_DATA.slice(0, 4);

  return (
    <div className="space-y-8 sm:space-y-12">
      {/* HOW IT WORKS — Compact Editorial Numbered Sequence */}
      <section className="ow-container">
        <div className="max-w-2xl">
          <div className="ow-kicker">How It Works</div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
            Four clear steps from selection to verified scorecard
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
            Designed so students spend time solving questions rather than fighting menus or paywalls.
          </p>
        </div>

        <div className="mt-4 sm:mt-5 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {HOW_IT_WORKS_STEPS.map((step) => (
            <div key={step.num} className="ow-card p-3 sm:p-4 flex flex-col justify-between">
              <div>
                <div className="font-mono text-lg sm:text-xl font-extrabold text-[#047857] tabular-nums">
                  {step.num}
                </div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 mt-1.5">{step.title}</h3>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed mt-1">{step.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* MERGED PLATFORM FEATURES & STUDENT BENEFITS (COMPACT & UNIFIED) */}
      <section className="bg-white border-y border-slate-200/90 py-8 sm:py-10">
        <div className="ow-container space-y-6">
          <div className="max-w-3xl">
            <div className="ow-kicker">Platform Features &amp; Student Benefits</div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
              Built for calm, accurate exam-day performance
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
              Whether you are preparing for CTET, NEET, SSC, Railway, Banking, or State PSC exams,
              OMRWallah combines offline bubbling practice and online CBT simulations — 100% free with no paywalls.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {WHY_CHOOSE_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-3.5 sm:p-4 rounded-xl border border-slate-200/90 bg-slate-50/70 hover:bg-emerald-50/30 hover:border-emerald-300 transition-all flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-[#047857] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-semibold text-[#064E3B] bg-white px-2 py-0.5 rounded border border-emerald-100 truncate">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">{item.title}</h3>
                    <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Trust Strip & Action Buttons */}
          <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
              <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> 100% Free Access
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Real Exam Marking Schemes
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Clean A4 PDF Downloads
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('dashboard', 'benefits_dashboard')}
                className="px-3.5 py-2 text-xs ow-btn-primary cursor-pointer"
              >
                <span>Student Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="px-3 py-2 text-xs ow-btn-secondary cursor-pointer"
              >
                Optional Free Account
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE A4 OMR PREVIEW & QUICK TEMPLATES */}
      <section className="ow-container">
        <div className="ow-card p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div>
              <div className="ow-kicker">Live A4 OMR Engine</div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
                Print-calibrated OMR templates ready in one click
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                Pick a pre-configured exam layout below to customize headers, roll number grids,
                negative marking, or question counts from 5 to 200 in the OMR Sheet Creator.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {featuredTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onSelectTemplate(tpl.id)}
                  className="p-2.5 sm:p-3 rounded-xl border border-slate-200/90 hover:border-emerald-300 hover:bg-emerald-50/40 text-left transition-colors cursor-pointer"
                >
                  <div className="text-xs font-extrabold text-slate-900 truncate">
                    {tpl.name}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {tpl.questions} Qs • {tpl.options} Options • A4
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('templates', 'omr_preview_templates')}
                className="px-3.5 py-2 text-xs ow-btn-brand cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Browse All {TEMPLATES_DATA.length} Templates</span>
              </button>
              <PWAInstallButton variant="nav" />
            </div>
          </div>

          {/* Scaled A4 OMR Preview */}
          <div
            ref={previewWrapRef}
            className="lg:col-span-6 bg-slate-50 border border-slate-200/90 rounded-xl p-3 sm:p-4 flex flex-col items-center overflow-hidden"
          >
            <div className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-2 px-1">
              <span>Live A4 Sheet Preview (210 × 297 mm)</span>
              <button
                type="button"
                onClick={() => onNavigate('creator', 'omr_preview_edit')}
                className="text-[#047857] font-bold hover:underline cursor-pointer"
              >
                Customize in Creator →
              </button>
            </div>
            <div
              className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-xs"
              style={{
                width: `${Math.round(794 * previewScale)}px`,
                height: `${Math.round(520 * previewScale)}px`,
              }}
            >
              <div
                style={{
                  width: '794px',
                  transform: `scale(${previewScale})`,
                  transformOrigin: 'top left',
                  pointerEvents: 'none',
                }}
              >
                <OMRSheetRenderer config={DEFAULT_OMR_CONFIG} isPreview={true} />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomeBelowFoldDetails;
