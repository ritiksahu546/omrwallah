import React from 'react';
import { Printer, HelpCircle, CheckCircle2, Sparkles, ArrowRight } from 'lucide-react';
import { CREATOR_FAQS, CREATOR_HOWTO } from '../../data/creatorSeoData';

interface CreatorHelpfulGuideProps {
  onNavigate: (route: string) => void;
  onApplyPresetTemplate: (templateId: string) => void;
}

const REAL_PRESET_CARDS = [
  {
    id: 'neet-style-180',
    label: 'NEET UG (180 Qs)',
    detail: '4 options (1–4) • Phy, Chem, Bio',
  },
  {
    id: 'upsc-prelims-100',
    label: 'UPSC Prelims GS (100 Qs)',
    detail: '4 columns • A–D bubbles',
  },
  {
    id: 'custom-blank-omr',
    label: 'UPSC CSAT (80 Qs)',
    detail: '80-question blank A4 layout',
  },
  {
    id: 'ssc-style-100',
    label: 'SSC & PSC (100 Qs)',
    detail: '4 columns • A–D bubbles',
  },
  {
    id: 'ctet-paper1-150',
    label: 'CTET Paper 1 (150 Qs)',
    detail: '5 sections • 1–4 bubbles',
  },
  {
    id: 'ctet-paper2-150',
    label: 'CTET Paper 2 (150 Qs)',
    detail: '4 sections • 1–4 bubbles',
  },
  {
    id: 'uptet-150',
    label: 'UPTET (150 Qs)',
    detail: 'A–D bubbles • 10-digit roll grid',
  },
  {
    id: 'reet-150-5opt',
    label: 'REET 5-Option (150 Qs)',
    detail: 'A–E bubbles • 5th option included',
  },
];

const INTERNAL_RESOURCE_LINKS = [
  { label: 'Blank OMR Sheet PDF (25–200 Qs)', route: 'blank-omr-sheet-pdf', href: '/blank-omr-sheet-pdf' },
  { label: 'All OMR Sheet PDF Downloads', route: 'omr-sheet-pdf', href: '/omr-sheet-pdf' },
  { label: 'Printable OMR Templates', route: 'templates', href: '/templates' },
  { label: 'Online OMR Practice Simulator', route: 'practice', href: '/practice' },
  { label: 'NEET 180Q OMR Guide', route: 'neet-omr-sheet', href: '/neet-omr-sheet' },
  { label: 'SSC 100Q OMR Guide', route: 'ssc-omr-sheet', href: '/ssc-omr-sheet' },
  { label: 'CTET 150Q OMR Guide', route: 'ctet-omr-sheet', href: '/ctet-omr-sheet' },
  { label: 'REET 150Q OMR Guide', route: 'reet-omr-sheet', href: '/reet-omr-sheet' },
  { label: 'UPTET 150Q OMR Guide', route: 'uptet-omr-sheet', href: '/uptet-omr-sheet' },
];

export const CreatorHelpfulGuide: React.FC<CreatorHelpfulGuideProps> = ({
  onNavigate,
  onApplyPresetTemplate,
}) => {
  const handleInternalClick = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  return (
    <section
      aria-label="How to create, download, and print A4 OMR sheets"
      className="no-print bg-[#F8FAFC] border-t border-slate-200 px-4 sm:px-6 lg:px-8 py-10 sm:py-12"
    >
      <div className="max-w-5xl mx-auto space-y-8 text-slate-700">
        {/* Intro */}
        <header className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {CREATOR_HOWTO.name}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Build print-ready A4 (210 × 297 mm) OMR sheets directly in your browser with no login. Configure 1–200 questions, 2–6 options, roll grids, and sections, then export a crisp black-and-white PDF.
          </p>
        </header>

        {/* Step-by-Step Guide (Matches HowTo JSON-LD verbatim) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CREATOR_HOWTO.steps.map((step, idx) => (
            <article
              key={step.name}
              className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-1.5 shadow-2xs"
            >
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#047857]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Step {idx + 1}</span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">{step.name}</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{step.text}</p>
            </article>
          ))}
        </div>

        {/* Laser vs Inkjet Printing Tips */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-[#047857] shrink-0" />
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Laser vs Inkjet Printing Tips
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Dark, high-contrast circle borders keep eye tracking fast and reduce stray marks when bubbling with a blue or black ballpoint pen.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-1">
              <h3 className="font-bold text-slate-900">Laser Printer (Best)</h3>
              <p className="text-slate-600 leading-relaxed">
                Dry toner creates crisp, smudge-proof black rings that hold up cleanly under fast ballpoint pressure during mock batches.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <h3 className="font-bold text-slate-900">Inkjet Printer (Home Use)</h3>
              <p className="text-slate-600 leading-relaxed">
                Use Standard or High B&amp;W quality (avoid Draft mode) on 75–80 GSM A4 paper and let pages dry briefly to prevent smudging.
              </p>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            <strong>Print Scale Tip:</strong> Set Paper Size to <strong>A4</strong>, Scale to <strong>100% / Actual Size</strong>, and turn off &ldquo;Fit to Page&rdquo; so bubble spacing and corner marks remain accurate.
          </p>
        </div>

        {/* Quick Presets (Only real templates that exist in TEMPLATES_DATA) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#047857]" />
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Quick Exam Presets Available on OMRWallah
              </h2>
            </div>
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => handleInternalClick(e, 'templates')}
              className="text-xs font-bold text-[#047857] hover:underline inline-flex items-center gap-1"
            >
              <span>Browse all templates</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            Click any verified preset below to load its exact question count, option labels, and layout straight into the editor above.
          </p>
          <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {REAL_PRESET_CARDS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPresetTemplate(preset.id)}
                className="min-h-[44px] text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-[#047857] hover:bg-emerald-50/40 transition-colors cursor-pointer"
              >
                <div className="text-xs sm:text-sm font-bold text-slate-900">{preset.label}</div>
                <div className="text-[11px] text-slate-600 mt-0.5">{preset.detail}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Tool-Specific FAQs (Matches FAQPage JSON-LD verbatim) */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857] shrink-0" />
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Frequently Asked Questions About the OMR Sheet Creator
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CREATOR_FAQS.map((faq) => (
              <div
                key={faq.question}
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-1.5 shadow-2xs"
              >
                <h3 className="font-bold text-slate-900 text-sm">{faq.question}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Internal Links */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-2xs">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Related Blank PDFs, Templates &amp; Exam Practice Guides
          </h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {INTERNAL_RESOURCE_LINKS.map((item) => (
              <a
                key={item.route}
                href={`https://omrwallah.in${item.href}`}
                onClick={(e) => handleInternalClick(e, item.route)}
                className="min-h-[38px] inline-flex items-center px-3 py-1.5 bg-slate-100 hover:bg-emerald-50 text-slate-800 hover:text-[#047857] font-semibold rounded-lg border border-slate-200 transition-colors"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
