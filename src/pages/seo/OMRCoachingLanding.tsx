import React from 'react';
import {
  Users,
  Building2,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  HelpCircle,
  Sparkles,
  Printer,
  FileSpreadsheet,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';

interface SEOPageProps {
  onNavigate: (route: string) => void;
}

export const OMRCoachingLanding: React.FC<SEOPageProps> = ({ onNavigate }) => {
  const faqs = [
    {
      q: 'Can coaching institutes add their custom institute logo to the OMR sheet?',
      a: 'Yes, OMRWallah allows coaching centers to add institute names, branch details, test series codes, and custom header notes to give mock tests a branded, professional look.',
    },
    {
      q: 'Does it support Section A and Section B optional question patterns for NEET/JEE?',
      a: 'Yes, our generator supports multi-section structures with custom question numbering, starting offsets, and section labels.',
    },
    {
      q: 'Can we print these OMR sheets on regular Xerox or laser printers?',
      a: 'Yes! Our sheets are mathematically formatted for standard A4 paper, allowing coaching centers to print test batches using standard office printers without expensive specialized OMR paper.',
    },
    {
      q: 'How does OMRWallah help coaching centers run mock test series?',
      a: 'Our platform pairs print-calibrated A4 vector test sheets with an interactive timed digital OMR practice mode and automated answer-key scorecard evaluation so students can practice both offline and online.',
    },
  ];

  const relatedTools = [
    {
      title: 'OMR Sheet Generator',
      desc: 'Build customized A4 answer sheets with your academy logo, subject sections, and roll code grids.',
      route: 'omr-sheet-generator',
      path: 'omr-sheet-generator',
      tag: 'Custom Generator',
    },
    {
      title: 'Free OMR Sheet Templates',
      desc: 'Download ready-made 20 to 200 question answer sheet templates for immediate printing.',
      route: 'templates',
      path: 'templates',
      tag: 'Templates Library',
    },
    {
      title: 'OMR Practice & Speed Training',
      desc: 'Guide students on timed bubbling techniques and avoiding negative marking pitfalls.',
      route: 'omr-practice',
      path: 'omr-practice',
      tag: 'Student Practice',
    },
    {
      title: 'OMR Sheet PDF Download',
      desc: 'Print-ready vector PDF sheets calibrated to laser and photocopy standards.',
      route: 'omr-sheet-pdf',
      path: 'omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'Competitive Exam OMR Sheets',
      desc: 'Official mock formats for NEET UG, JEE Main, SSC CGL, and State PSC test series.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Hub',
    },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-screen py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-12 sm:space-y-14">
        {/* Hero Section */}
        <div className="text-center space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Building2 className="w-3.5 h-3.5" />
            <span>FOR COACHING INSTITUTES &amp; ACADEMIES</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
            OMR Sheet for Coaching Institutes
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Design, brand, and print customized A4 OMR answer sheets for weekly test series, rank booster mock exams, and batch-wise assessments using our{' '}
            <a
              href="https://omrwallah.in/omr-sheet-generator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-sheet-generator');
                }
              }}
              className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
            >
              OMR Sheet Generator
            </a>
            .
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('creator');
                }
              }}
              className="px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl shadow-xs transition flex items-center gap-2"
            >
              <span>Design Institute OMR Sheet</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="px-6 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] font-bold text-sm rounded-xl border border-indigo-200 transition"
            >
              Explore Ready Templates
            </a>
          </div>
        </div>

        {/* Benefits for Coaching */}
        <div className="ow-card p-6 sm:p-8 space-y-6">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Engineered for High-Volume Test Series
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="p-5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
              <Sparkles className="w-5 h-5 text-[#1E1B4B]" />
              <h3 className="font-bold text-slate-900 text-sm">Full Institute Branding</h3>
              <p className="text-xs text-slate-600 leading-relaxed">Add your academy name, tagline, branch locator, and test series code on every sheet.</p>
            </div>
            <div className="p-5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
              <FileSpreadsheet className="w-5 h-5 text-[#1E1B4B]" />
              <h3 className="font-bold text-slate-900 text-sm">Batch &amp; Roll Number Grids</h3>
              <p className="text-xs text-slate-600 leading-relaxed">Customizable 4 to 12 digit roll number bubbles tailored to your student ERP IDs.</p>
            </div>
            <div className="p-5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
              <Printer className="w-5 h-5 text-[#1E1B4B]" />
              <h3 className="font-bold text-slate-900 text-sm">Massive Cost Savings</h3>
              <p className="text-xs text-slate-600 leading-relaxed">Print on standard 75 GSM A4 paper using regular office printers. No expensive OMR stationery required.</p>
            </div>
          </div>
        </div>

        {/* Exam Patterns Supported */}
        <div className="ow-card p-6 sm:p-8 space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Supported Competitive Exam Formats
          </h2>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
            Coaching centers across India use OMRWallah to prepare mock tests for NEET (UG) 180-question formats (legacy pre-2025 200-question sheets bhi ban sakti hain), JEE Main 75-question formats, UPSC Prelims 100-question General Studies papers, and State PSC test series. You can download ready-to-print formats from our{' '}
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
              free OMR sheet templates
            </a>{' '}
            or guide students through speed drills with{' '}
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
              OMR practice speed training
            </a>
            .
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3.5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl text-center">
              <span className="font-extrabold text-slate-900 text-sm">NEET 180Q</span>
              <p className="text-[11px] text-slate-500 mt-0.5">Phy + Chem + Bio</p>
            </div>
            <div className="p-3.5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl text-center">
              <span className="font-extrabold text-slate-900 text-sm">JEE Main 75Q</span>
              <p className="text-[11px] text-slate-500 mt-0.5">PCM Grid</p>
            </div>
            <div className="p-3.5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl text-center">
              <span className="font-extrabold text-slate-900 text-sm">UPSC / SSC 100Q</span>
              <p className="text-[11px] text-slate-500 mt-0.5">General Studies</p>
            </div>
            <div className="p-3.5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl text-center">
              <span className="font-extrabold text-slate-900 text-sm">Custom 20-300Q</span>
              <p className="text-[11px] text-slate-500 mt-0.5">Modular</p>
            </div>
          </div>
        </div>

        {/* Visible FAQs */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions for Coaching Institutes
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
        <RelatedToolsSection
          title="Related OMR Tools & Templates"
          subtitle="Generate branded answer sheets, print templates, and explore exam layouts."
          links={relatedTools}
          onNavigate={onNavigate}
        />

        {/* CTA */}
        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-7 sm:p-10 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Upgrade Your Coaching Test Series Today</h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Design branded test papers that provide students with genuine exam-hall practice.
          </p>
          <a
            href="https://omrwallah.in/creator"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onNavigate('creator');
              }
            }}
            className="inline-block px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition shadow-xs"
          >
            Create Institute OMR Sheet
          </a>
        </div>
      </div>
    </div>
  );
};

