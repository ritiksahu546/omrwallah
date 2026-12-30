import React from 'react';
import {
  Smartphone,
  Zap,
  Timer,
  CheckCircle2,
  ArrowRight,
  BarChart3,
  HelpCircle,
  Download,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';

interface SEOPageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
}

export const OnlineOMRSheetLanding: React.FC<SEOPageProps> = ({ onNavigate }) => {
  const faqs = [
    {
      q: 'Can I practice filling an OMR sheet directly on my mobile or laptop?',
      a: 'Yes, our interactive Online OMR Sheet allows you to tap or click bubbles with realistic darkening animations, a countdown timer, and negative marking tracking.',
    },
    {
      q: 'Does the online sheet calculate negative marking automatically?',
      a: 'Yes, it provides instant automated evaluation with +4 for correct and -1 for wrong answers (or custom marking schemes), along with accuracy percentages and subject breakdowns.',
    },
    {
      q: 'Can I upload a custom answer key to evaluate my test?',
      a: 'Yes! You can paste or input your official answer key, and the system compares your marked bubbles instantly upon completion.',
    },
    {
      q: 'Is my test progress saved if I accidentally close the tab?',
      a: 'Your selected exam preset, custom answer key, and submitted scorecards are saved in browser localStorage, while active marked bubbles stay in session memory until you submit or clear the test.',
    },
  ];

  const relatedTools = [
    {
      title: 'Online OMR Practice',
      desc: 'Interactive timed bubbling simulator with countdown timer and automated score report.',
      route: 'practice',
      path: 'practice',
      tag: 'Practice Tool',
    },
    {
      title: 'OMR Practice Speed Guide',
      desc: 'Master the "Solve 20, Bubble 20" strategy and prevent row drift in competitive exams.',
      route: 'omr-practice',
      path: 'omr-practice',
      tag: 'Speed Training',
    },
    {
      title: 'Competitive Exam OMR Sheets',
      desc: 'Dedicated exam-specific guides and bubble layouts for NEET, JEE, SSC, and CTET.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Guides',
    },
    {
      title: 'OMR Sheet Generator',
      desc: 'Generate customized A4 answer sheets with custom subjects and roll number grids.',
      route: 'omr-sheet-generator',
      path: 'omr-sheet-generator',
      tag: 'Generator',
    },
    {
      title: 'OMR Sheet PDF Download',
      desc: 'Download free blank 50, 100, 150, and 200 question black-and-white A4 printable OMR sheets.',
      route: 'omr-sheet-pdf',
      path: 'omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'Free OMR Sheet Templates',
      desc: 'Browse exam-wise templates for CTET, NEET, UPSC, MPPSC, UPTET, MP TET & REET.',
      route: 'templates',
      path: 'templates',
      tag: 'Templates',
    },
    {
      title: 'CTET 150Q OMR Sheet',
      desc: 'Download Paper 1 & Paper 2 150-question practice PDFs or start a timed mock.',
      route: 'ctet-omr-sheet',
      path: 'ctet-omr-sheet',
      tag: 'CTET 150Q',
    },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-screen py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-12 sm:space-y-14">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Online OMR Sheet' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <div className="text-center space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Smartphone className="w-3.5 h-3.5" />
            <span>FREE • NO LOGIN REQUIRED • DIGITAL INTERACTIVE OMR</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
            Online OMR Sheet – Practice &amp; Evaluate Digitally
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Fill an interactive digital OMR sheet (5 to 200 questions, 4 or 5 options) directly on mobile, tablet, or desktop with no login required. Set a live exam countdown timer, enter your official answer key, and calculate negative marking (+4/-1) instantly using our{' '}
            <a
              href="https://omrwallah.in/practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('practice');
                }
              }}
              className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
            >
              online OMR practice tool
            </a>
            .
          </p>
          <div className="flex flex-col sm:flex-row justify-center items-stretch sm:items-center gap-3 pt-2 max-w-md sm:max-w-none mx-auto">
            <a
              href="https://omrwallah.in/practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('practice');
                }
              }}
              className="w-full sm:w-auto px-6 py-3.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm sm:text-base rounded-xl shadow-xs transition flex items-center justify-center gap-2"
            >
              <span>Start Online OMR Practice</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="https://omrwallah.in/omr-sheet-pdf"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-sheet-pdf');
                }
              }}
              className="w-full sm:w-auto px-6 py-3.5 bg-white hover:bg-indigo-50 text-[#1E1B4B] font-bold text-sm rounded-xl border border-indigo-200 transition flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4 text-[#1E1B4B]" />
              <span>Download Blank OMR PDF</span>
            </a>
          </div>
          <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-600 pt-1">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E1B4B]" />
              <span>Free No-Login Practice</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E1B4B]" />
              <span>50, 100, 150, 180 &amp; 200 Qs</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E1B4B]" />
              <span>Mobile &amp; Desktop Friendly</span>
            </span>
          </div>
        </div>

        {/* Key Digital Features */}
        <div className="ow-card p-6 sm:p-8 space-y-6">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Why Practice with an Online OMR Sheet?
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="p-5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
              <Timer className="w-5 h-5 text-[#1E1B4B]" />
              <h3 className="font-bold text-slate-900 text-sm">Exam Countdown Timer</h3>
              <p className="text-xs text-slate-600 leading-relaxed">Simulate real examination constraints with custom test durations and alert chimes.</p>
            </div>
            <div className="p-5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
              <Zap className="w-5 h-5 text-[#1E1B4B]" />
              <h3 className="font-bold text-slate-900 text-sm">Instant Scoring &amp; Review</h3>
              <p className="text-xs text-slate-600 leading-relaxed">See correct vs wrong attempts, negative deductions, and net percentage immediately.</p>
            </div>
            <div className="p-5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
              <BarChart3 className="w-5 h-5 text-[#1E1B4B]" />
              <h3 className="font-bold text-slate-900 text-sm">Subject-wise Analytics</h3>
              <p className="text-xs text-slate-600 leading-relaxed">Break down your performance across Physics, Chemistry, Biology, or General Knowledge.</p>
            </div>
          </div>
        </div>

        {/* How It Works */}
        <div className="ow-card p-6 sm:p-8 space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            How Online OMR Practice Works
          </h2>
          <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
            <p>
              1. <strong>Select Your Question Count:</strong> Choose between quick 20-question speed drills, 50-question chapter mocks, or full 180-200 question simulations. If you need exam-specific guidelines, explore our{' '}
              <a
                href="https://omrwallah.in/omr-exams"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('omr-exams');
                  }
                }}
                className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
              >
                Competitive Exam OMR Sheets
              </a>{' '}
              hub.
            </p>
            <p>
              2. <strong>Tap to Darken Bubbles:</strong> As you solve questions from your practice test booklet or PDF, tap the corresponding circle (A, B, C, D) just as you would darken a physical paper sheet. Check our{' '}
              <a
                href="https://omrwallah.in/omr-practice"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('omr-practice');
                  }
                }}
                className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
              >
                OMR practice speed training guide
              </a>{' '}
              to optimize bubbling rhythm.
            </p>
            <p>
              3. <strong>Submit for Detailed Analysis:</strong> Click Complete Test to generate an instantaneous digital scorecard highlighting accuracy, time elapsed, and skipped items. Prefer practicing with pen and paper? Download ready-to-print A4 sheets from our{' '}
              <a
                href="https://omrwallah.in/omr-sheet-pdf"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('omr-sheet-pdf');
                  }
                }}
                className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
              >
                Blank OMR Sheet PDF library
              </a>
              ,{' '}
              <a
                href="https://omrwallah.in/ctet-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('ctet-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
              >
                CTET 150Q OMR PDF
              </a>
              , or{' '}
              <a
                href="https://omrwallah.in/templates"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('templates');
                  }
                }}
                className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
              >
                exam-wise OMR Templates
              </a>
              .
            </p>
          </div>
        </div>

        {/* FAQs */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {faqs.map((faq, idx) => (
              <div key={idx} className="ow-card p-5 space-y-2">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.q}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Related OMR Tools Section */}
        {/* Contextual Test Pass internal link (SEO) */}
        <TestPassContextualCta
          examName="Live Exam"
          planLabel="₹149 se shuru"
          source="online_omr_sheet"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related OMR Tools & Exam Guides"
          subtitle="Discover custom sheet generators, printable templates, and exam practice resources."
          links={relatedTools}
          onNavigate={onNavigate}
        />

        {/* CTA */}
        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-7 sm:p-10 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Ready to Practice Online?</h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Improve your answering speed and accuracy with interactive digital OMR sheets.
          </p>
          <a
            href="https://omrwallah.in/practice"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onNavigate('practice');
              }
            }}
            className="inline-block px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition shadow-xs"
          >
            Launch Online OMR Practice
          </a>
        </div>
      </div>
    </div>
  );
};

