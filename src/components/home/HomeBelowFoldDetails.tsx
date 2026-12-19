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
    title: 'Choose Your Exam or Tool',
    desc: 'Search your target exam across Teaching, SSC, Railway, Banking, Medical/Engineering, or State PSC — or open the A4 OMR Creator directly.',
  },
  {
    num: '02.',
    title: 'Practice in Authentic Exam Mode',
    desc: 'Attempt Split-View OMR PYQ papers, full CBT simulations with a 5-state question palette, Daily Practice drills, or custom topic tests.',
  },
  {
    num: '03.',
    title: 'Review Instant Verified Scorecards',
    desc: 'Get transparent positive, negative, and section-wise scoring immediately on submission — zero fake All-India Ranks or inflated stats.',
  },
  {
    num: '04.',
    title: 'Track Real Progress & Export PDFs',
    desc: 'Bookmark papers, save custom OMR layouts, review accuracy trends in your Dashboard, and download clean A4 Result PDFs anytime.',
  },
];

const PLATFORM_FEATURES = [
  {
    title: 'Split-View PDF + Digital OMR',
    desc: 'Read official-style PDFs alongside a synchronized interactive OMR bubble sheet, or practice your own PDF locally with zero server upload.',
    icon: PenTool,
  },
  {
    title: 'Authentic Bilingual CBT Simulator',
    desc: 'Switch seamlessly between English and Hindi where available, use Mark for Review, navigate sections cleanly, and auto-recover progress.',
    icon: Monitor,
  },
  {
    title: 'Custom Mock & Daily Practice',
    desc: 'Generate focused tests by exam, subject, topic, difficulty mix, and duration — or complete a fresh short Daily Practice drill.',
    icon: SlidersHorizontal,
  },
  {
    title: 'Calibrated A4 OMR Sheet Creator',
    desc: 'Configure 5 to 200 questions, roll number grids, institute headers, and black-and-white print layouts for standard A4 printers.',
    icon: Printer,
  },
  {
    title: 'Instant Result PDF Scorecards',
    desc: 'Every OMR, PYQ, CBT, and Mock scorecard generates a real printable PDF saved straight into your Dashboard Downloads list.',
    icon: Download,
  },
  {
    title: 'Private Guest Mode + Optional Sync',
    desc: 'Start practicing immediately without registration. Your browser keeps local results and sheets private; sign in free anytime for sync.',
    icon: ShieldCheck,
  },
];

const STUDENT_BENEFITS = [
  '100% free access for students — no subscriptions, no paywalls, and no hidden upgrades',
  'Build real bubbling speed for offline OMR exams and navigation rhythm for online CBT exams',
  'Track genuine subject-wise and section-wise accuracy without fabricated rankings',
  'Works cleanly on phones, tablets, laptops, and desktops with offline-friendly PWA support',
  'Print unlimited clean A4 OMR sheets for home self-testing, classrooms, and coaching batches',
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
    <div className="space-y-20 sm:space-y-24">
      {/* HOW IT WORKS — Editorial Numbered Sequence */}
      <section className="ow-container">
        <div className="max-w-2xl">
          <div className="ow-kicker">How It Works</div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">
            Four clear steps from selection to verified scorecard
          </h2>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Designed so students spend time solving questions rather than fighting menus or paywalls.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {HOW_IT_WORKS_STEPS.map((step) => (
            <div key={step.num} className="ow-card p-6 flex flex-col justify-between">
              <div>
                <div className="font-mono text-2xl font-extrabold text-[#C2410C] tabular-nums">
                  {step.num}
                </div>
                <h3 className="text-base font-extrabold text-slate-900 mt-3">{step.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed mt-2">{step.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* PLATFORM FEATURES & STUDENT BENEFITS (LIGHT CLEAN SURFACES) */}
      <section className="bg-white border-y border-slate-200/90 py-14 sm:py-20">
        <div className="ow-container grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Features Grid */}
          <div className="lg:col-span-7 space-y-7">
            <div>
              <div className="ow-kicker">Platform Features</div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">
                Built for both offline OMR and online CBT exams
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              {PLATFORM_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="p-5 rounded-2xl border border-slate-200/90 bg-slate-50/70 space-y-2.5"
                  >
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-[#1E1B4B] flex items-center justify-center">
                      <Icon className="w-4.5 h-4.5" />
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900">{feat.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Student Benefits Panel (Crisp Light Indigo Card — keeps dark strictly to hero & footer) */}
          <div className="lg:col-span-5 bg-indigo-50/75 border border-indigo-200/90 rounded-2xl p-6 sm:p-8 space-y-6">
            <div>
              <div className="ow-kicker">Benefits for Students</div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-1.5">
                Built for calm, accurate exam-day performance
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Whether you are preparing for CTET, NEET, SSC, Railway, Banking, or State PSC exams,
                consistent timed practice makes exam day calm and predictable.
              </p>
            </div>

            <ul className="space-y-3">
              {STUDENT_BENEFITS.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2.5 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-1" />
                  <span className="text-slate-700 leading-relaxed">{benefit}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('dashboard', 'benefits_dashboard')}
                className="px-4 py-2.5 text-xs ow-btn-primary"
              >
                <span>Open Student Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="px-4 py-2.5 text-xs ow-btn-secondary"
              >
                Optional Free Account
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE A4 OMR PREVIEW & QUICK TEMPLATES */}
      <section className="ow-container">
        <div className="ow-card p-6 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div>
              <div className="ow-kicker">Live A4 OMR Engine</div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">
                Print-calibrated OMR templates ready in one click
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Pick a pre-configured exam layout below to customize headers, roll number grids,
                negative marking, or question counts from 5 to 200 in the OMR Sheet Creator.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {featuredTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onSelectTemplate(tpl.id)}
                  className="p-4 rounded-xl border border-slate-200/90 hover:border-indigo-300 hover:bg-indigo-50/40 text-left transition-colors cursor-pointer"
                >
                  <div className="text-xs font-extrabold text-slate-900 line-clamp-1">
                    {tpl.name}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {tpl.questions} Qs • {tpl.options} Options • A4 PDF
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('templates', 'omr_preview_templates')}
                className="px-4 py-2.5 text-xs ow-btn-brand"
              >
                <Layers className="w-4 h-4" />
                <span>Browse All {TEMPLATES_DATA.length} Templates</span>
              </button>
              <PWAInstallButton variant="nav" />
            </div>
          </div>

          {/* Scaled A4 OMR Preview */}
          <div
            ref={previewWrapRef}
            className="lg:col-span-6 bg-slate-50 border border-slate-200/90 rounded-2xl p-4 flex flex-col items-center overflow-hidden"
          >
            <div className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-3 px-1">
              <span>Live A4 Sheet Preview (210 × 297 mm)</span>
              <button
                type="button"
                onClick={() => onNavigate('creator', 'omr_preview_edit')}
                className="text-[#C2410C] font-bold hover:underline cursor-pointer"
              >
                Customize in Creator →
              </button>
            </div>
            <div
              className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm"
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
