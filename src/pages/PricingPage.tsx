import { getTestPassPrice, testPassPriceLabel } from '../lib/testPassOffer';
import React from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  FileText,
  Printer,
  Clock,
  BarChart3,
  Layers,
  ArrowRight,
  GraduationCap,
} from 'lucide-react';
import { PLATFORM_CONFIG } from '../config/platformConfig';

interface PricingPageProps {
  onSelectPlan?: (planName: string) => void;
  onNavigate?: (route: string) => void;
}

export const PricingPage: React.FC<PricingPageProps> = ({ onNavigate }) => {
  const freeCapabilities = [
    {
      title: 'Custom A4 OMR Sheet Creator (5–200 Questions)',
      desc: 'Design custom layouts with 1–5 columns, roll number bubble grids, exam series codes, school headers, and subject sections.',
      icon: FileText,
    },
    {
      title: 'Unlimited Print-Ready Vector PDF Downloads',
      desc: 'Download watermark-free A4 (210 × 297 mm) PDFs calibrated for monochrome laser, inkjet, and photocopy printers.',
      icon: Printer,
    },
    {
      title: 'Pre-Built Competitive Exam Templates',
      desc: 'Instant printable PDFs and editable templates for NEET, JEE Main, CTET, SSC, UPSC, MPPSC, UPTET, and REET.',
      icon: Layers,
    },
    {
      title: 'Timed Online Digital OMR Practice',
      desc: 'Practice bubbling on mobile or desktop with a persistent exam timer, review flags, and customizable auto-advance.',
      icon: Clock,
    },
    {
      title: 'Configurable Marking & Instant Scorecards',
      desc: 'Evaluate answers against your official key with +4/-1, +2/-0.5, +1/-0.25, or +1/0 marking and export PDF scorecards.',
      icon: BarChart3,
    },
    {
      title: 'Guest Access & Optional Cloud Sync',
      desc: 'Use every tool immediately without signing up, or sign in for free to sync saved sheets and scorecards across devices.',
      icon: GraduationCap,
    },
  ];

  const handleGo = (route: string) => {
    if (onNavigate) {
      onNavigate(route);
    } else if (typeof window !== 'undefined') {
      window.location.href = `/${route}`;
    }
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen py-12 sm:py-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Hero Card — Light Surface with Indigo Accent */}
        <section className="ow-card p-6 sm:p-10 space-y-6">
          <div className="flex items-center gap-2 ow-kicker">
            <ShieldCheck className="w-4 h-4 text-[#C2410C]" />
            <span>Free Tools &amp; Test Pass</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
            Free Tools for Every Student, Test Pass for Full PYQ/CBT Access
          </h1>

          <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
            <strong className="text-slate-900">{PLATFORM_CONFIG.tagline}</strong> All OMR tools, blank PDFs, templates and local PDF practice are free, and exams with both PYQ and CBT live include one free demo in each mode, and exams with only one live mode include that mode’s demo (free registration ke baad). Full access to the remaining live PYQ/CBT papers is available with the optional Test Pass. No watermarks on your A4 OMR PDFs.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-4 border-t border-slate-200">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/90">
              <div className="text-2xl font-extrabold text-[#1E1B4B] tabular-nums">₹0</div>
              <div className="text-xs font-semibold text-slate-600 mt-0.5">Tool Cost</div>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/90">
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">5–200</div>
              <div className="text-xs font-semibold text-slate-600 mt-0.5">Questions / Sheet</div>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/90">
              <div className="text-2xl font-extrabold text-slate-900">A4 Vector</div>
              <div className="text-xs font-semibold text-slate-600 mt-0.5">Zero Watermarks</div>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/90">
              <div className="text-2xl font-extrabold text-slate-900">One-time</div>
              <div className="text-xs font-semibold text-slate-600 mt-0.5">No Auto-Renewal</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleGo('creator')}
              className="px-5 py-2.5 ow-btn-primary text-sm"
            >
              <span>Open Free OMR Creator</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleGo('practice')}
              className="px-5 py-2.5 ow-btn-secondary text-sm"
            >
              Start Online OMR Practice
            </button>
            <button
              type="button"
              onClick={() => handleGo('templates')}
              className="px-5 py-2.5 ow-btn-secondary text-sm"
            >
              Download Free Templates
            </button>
          </div>
        </section>

        {/* Included Free Capabilities Grid */}
        <section className="space-y-5">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            What Is Included Free for Students &amp; Educators
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {freeCapabilities.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="ow-card p-6 space-y-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Test Pass Paid Plans */}
        <section className="space-y-5">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Test Pass — Full PYQ/CBT Access (Optional Paid)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="ow-card p-6 space-y-3">
              <h3 className="text-base font-extrabold text-slate-900">Teaching Pass</h3>
              <div className="text-3xl font-extrabold text-[#1E1B4B] tabular-nums">{getTestPassPrice('teaching').isOffer && <s className="mr-2 text-xl font-bold text-slate-400">₹149</s>}{testPassPriceLabel('teaching')} <span className="text-sm font-semibold text-slate-600">/ 6 months{getTestPassPrice('teaching').isOffer ? ' · New Year Offer 1–3 Jan' : ''}</span></div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Teaching-category exams ke catalog me live PYQ/CBT papers — PDF + OMR + CBT (exam-wise live counts Test Pass page par dekhein; jin teaching exams ke papers abhi live nahi hain, wo abhi shamil nahi hain). One-time payment via Razorpay, koi auto-renewal nahi.
              </p>
              <button type="button" onClick={() => handleGo('test-pass')} className="px-5 py-2.5 ow-btn-primary text-sm">
                <span>Teaching Pass Dekhein</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            <div className="ow-card p-6 space-y-3">
              <h3 className="text-base font-extrabold text-slate-900">All Govt Exam Pass</h3>
              <div className="text-3xl font-extrabold text-[#1E1B4B] tabular-nums">{getTestPassPrice('all-govt').isOffer && <s className="mr-2 text-xl font-bold text-slate-400">₹299</s>}{testPassPriceLabel('all-govt')} <span className="text-sm font-semibold text-slate-600">/ 6 months{getTestPassPrice('all-govt').isOffer ? ' · New Year Offer 1–3 Jan' : ''}</span></div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Teaching ke saath baaki sabhi exam categories ke catalog me live papers (exam-wise live counts Test Pass page par dekhein; jin exams ke papers abhi live nahi hain, wo abhi shamil nahi hain). One-time payment via Razorpay, koi auto-renewal nahi.
              </p>
              <button type="button" onClick={() => handleGo('test-pass')} className="px-5 py-2.5 ow-btn-primary text-sm">
                <span>All Govt Pass Dekhein</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Jin exams ke papers live hain, unme 1 demo paper free registration ke baad bina payment ke milta hai. Exam Planner PDF alag se ₹79 (Basic) / ₹149 (Complete) mein uplabdh hai.
          </p>
        </section>

        {/* Transparent FAQ */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Frequently Asked Questions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div className="space-y-1.5">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1E1B4B] shrink-0" />
                <span>Do I need a paid subscription to create a 180-question NEET or 200-question OMR PDF?</span>
              </h3>
              <p className="text-slate-600 leading-relaxed text-xs sm:text-sm">
                No. High-density 180Q (NEET pattern) and 200Q A4 OMR sheet creation, custom institute headers, and high-resolution vector PDF exports are 100% free and unlocked right now.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1E1B4B] shrink-0" />
                <span>Can I print OMR sheets on regular A4 printer paper?</span>
              </h3>
              <p className="text-slate-600 leading-relaxed text-xs sm:text-sm">
                Yes. Every OMR sheet includes 4-corner print registration marks and monochrome contrast modes optimized for standard 75–80 GSM A4 laser or inkjet paper.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
