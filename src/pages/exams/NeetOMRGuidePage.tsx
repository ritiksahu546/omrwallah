import React from 'react';
import {
  FileText,
  AlertTriangle,
  CheckCircle2,
  Printer,
  Download,
  ArrowRight,
  HelpCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';

interface ExamPageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
}

export const NeetOMRGuidePage: React.FC<ExamPageProps> = ({ onNavigate, onSelectTemplate }) => {
  const faqs = [
    {
      q: 'What is the structure of the NEET UG OMR sheet?',
      a: 'Under the current NTA NEET UG pattern (2025 onwards), the exam contains 180 compulsory multiple-choice questions for 720 marks in 180 minutes (3 hours) — Physics (45), Chemistry (45), and Biology (90: Botany and Zoology), with +4 for correct answers, -1 for wrong answers, and no optional Section B.',
    },
    {
      q: 'Which pen should be used for NEET OMR bubbling?',
      a: 'A ballpoint pen (blue or black) with a medium tip is standard. Gel pens and fountain pens should never be used as ink bleeds through the paper.',
    },
    {
      q: 'How much time should I reserve for bubbling in NEET?',
      a: 'Experienced educators recommend allocating 25 to 30 minutes for bubbling, using a batch strategy (e.g. solving and bubbling 20-30 questions per subject block) rather than leaving all 180 questions for the last 15 minutes.',
    },
    {
      q: 'Is this an official NTA NEET OMR sheet?',
      a: 'No. This is an independent educational practice sheet created by OMRWallah for student mock preparation and self-assessment. We have no affiliation with the National Testing Agency (NTA).',
    },
  ];

  const relatedExamsAndTools = [
    {
      title: 'JEE Mock OMR Sheet',
      desc: 'PCM engineering entrance layout with Section A MCQs and numerical value questions.',
      route: 'jee-omr-sheet',
      path: 'jee-omr-sheet',
      tag: 'Related Exam',
    },
    {
      title: 'CUET 50Q OMR Sheet',
      desc: 'Standardized 50-question double-column practice sheet for CUET UG domain mock tests.',
      route: 'cuet-omr-sheet',
      path: 'cuet-omr-sheet',
      tag: 'Related Exam',
    },
    {
      title: 'OMR Sheet Generator',
      desc: 'Create custom question count answer sheets with personalized coaching headers.',
      route: 'omr-sheet-generator',
      path: 'omr-sheet-generator',
      tag: 'Custom Builder',
    },
    {
      title: 'Free OMR Sheet Templates',
      desc: 'Preview ready-made NEET 180Q, JEE 75Q (Legacy 90Q), SSC 100Q, and school exam A4 OMR templates.',
      route: 'templates',
      path: 'templates',
      tag: 'Templates',
    },
    {
      title: 'OMR Sheet PDF Download',
      desc: 'Download printable vector A4 PDF sheets calibrated to standard office printers.',
      route: 'omr-sheet-pdf',
      path: 'omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'OMR Practice Speed Training',
      desc: 'Master the "Solve 20, Bubble 20" batch strategy to eliminate negative marking and row mismatch.',
      route: 'omr-practice',
      path: 'omr-practice',
      tag: 'Practice Guide',
    },
    {
      title: 'All Competitive Exam OMR Sheets',
      desc: 'Browse our full catalog of exam-specific mock practice sheets and templates.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Hub',
    },
  ];

  return (
    <div className="bg-slate-50 min-h-screen py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-12">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-100 text-rose-800 text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>NEET PRACTICE &amp; FORMAT GUIDE</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight">
            NEET OMR Sheet Format &amp; Practice Guide
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Practice the official 180-question NEET UG pen-and-paper OMR format (45 Physics, 45 Chemistry, 90 Biology; 720 marks; 180 minutes; +4/-1; no optional Section B). Customize 180Q or legacy 200Q mock sheets using our{' '}
            <a
              href="https://omrwallah.in/omr-sheet-generator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-sheet-generator');
                }
              }}
              className="text-rose-700 font-bold hover:underline"
            >
              OMR Sheet Generator
            </a>{' '}
            or browse ready-to-print{' '}
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="text-rose-700 font-bold hover:underline"
            >
              free OMR sheet templates
            </a>{' '}
            and{' '}
            <a
              href="https://omrwallah.in/omr-exams"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-exams');
                }
              }}
              className="text-rose-700 font-bold hover:underline"
            >
              competitive exam OMR sheets
            </a>
            .
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  if (onSelectTemplate) onSelectTemplate('neet-style-180');
                  else onNavigate('creator');
                }
              }}
              className="px-6 py-3 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-xl shadow-md transition flex items-center gap-2"
            >
              <span>Download NEET 180Q Practice Sheet</span>
              <Download className="w-4 h-4" />
            </a>
            <a
              href="https://omrwallah.in/practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('practice');
                }
              }}
              className="px-6 py-3 bg-white hover:bg-slate-100 text-slate-800 font-bold text-sm rounded-xl border border-slate-300 shadow-xs transition"
            >
              Practice Online With Timer
            </a>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-900 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Informational Notice:</strong> OMRWallah is an educational practice platform. This guide and our downloadable templates are mock materials intended solely for student exam readiness. OMRWallah is strictly independent and is not affiliated with, endorsed by, or authorized by the National Testing Agency (NTA).
          </p>
        </div>

        {/* Structure Breakdown */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            NEET UG Exam Pattern Breakdown (180 Compulsory Questions)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-rose-600 uppercase">Physics</span>
              <h3 className="font-bold text-slate-900 text-base">45 Questions</h3>
              <p className="text-xs text-slate-600">Q1–45 (All compulsory • 180 Marks • +4 / -1 marking).</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-rose-600 uppercase">Chemistry</span>
              <h3 className="font-bold text-slate-900 text-base">45 Questions</h3>
              <p className="text-xs text-slate-600">Q46–90 (All compulsory • 180 Marks • +4 / -1 marking).</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-rose-600 uppercase">Botany (Biology I)</span>
              <h3 className="font-bold text-slate-900 text-base">45 Questions</h3>
              <p className="text-xs text-slate-600">Q91–135 (All compulsory • part of 90-question Biology block).</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-rose-600 uppercase">Zoology (Biology II)</span>
              <h3 className="font-bold text-slate-900 text-base">45 Questions</h3>
              <p className="text-xs text-slate-600">Q136–180 (All compulsory • 360 Marks total for Biology).</p>
            </div>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Pattern Update Note:</strong> NTA discontinued the optional Section B (200-question) format from NEET UG 2025 onwards, restoring 180 compulsory questions in 180 minutes (3 hours). Legacy 200-question sheets remain available in our{' '}
            <a
              href="https://omrwallah.in/omr-sheet-pdf"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-sheet-pdf');
                }
              }}
              className="text-rose-700 font-bold hover:underline"
            >
              Blank OMR Sheet PDF library
            </a>{' '}
            for older test series.
          </p>
        </div>

        {/* Actionable Bubbling Strategies */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Top 4 Bubbling Strategies for NEET Aspirants
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">1. Adopt the Subject Batch Method</h3>
              <p className="text-xs leading-relaxed">Solve Biology completely in your question booklet, then bubble Biology all at once. This protects cognitive momentum and avoids row confusion.</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">2. Verify Subject Boundary Numbers</h3>
              <p className="text-xs leading-relaxed">Double-check question numbers at every transition (Q45, Q90, Q135, Q180) so an unattempted question never shifts the remaining rows in the 180-minute exam.</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">3. Spiral Inward or Outward</h3>
              <p className="text-xs leading-relaxed">Start bubbling from the inside center and spiral outward to avoid pushing ink outside the perimeter border.</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">4. Finger Anchor Checkpoint</h3>
              <p className="text-xs leading-relaxed">Keep your non-writing index finger firmly anchored on the question number in your booklet while your writing hand darkens the sheet. Check our complete <a href="https://omrwallah.in/omr-practice" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && e.button === 0) { e.preventDefault(); onNavigate('omr-practice'); } }} className="text-rose-700 font-bold hover:underline">OMR Practice Guide</a> for more speed drills.</p>
            </div>
          </div>
        </div>

        {/* FAQs */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-rose-600" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions About NEET OMR
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {faqs.map((faq, idx) => (
              <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-xs">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.q}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Related Exam OMR Sheets Section */}
        <RelatedToolsSection
          title="Related Exam OMR Sheets &amp; Tools"
          subtitle="Explore mock formats for engineering, central university, and competitive entrance exams."
          links={relatedExamsAndTools}
          onNavigate={onNavigate}
        />

        {/* CTA */}
        <div className="p-6 sm:p-8 bg-rose-700 rounded-2xl text-white text-center space-y-4 shadow-md">
          <h2 className="text-2xl sm:text-3xl font-black">Download Your Free NEET Practice Sheet</h2>
          <p className="text-sm sm:text-base text-rose-100 max-w-xl mx-auto">
            Get an authentic A4 PDF format ready to print for your next full-length mock exam.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  if (onSelectTemplate) onSelectTemplate('neet-style-180');
                  else onNavigate('creator');
                }
              }}
              className="inline-block px-6 py-3 bg-white text-rose-700 hover:bg-rose-50 font-bold text-sm rounded-xl transition shadow-xs"
            >
              Open NEET Template in Creator
            </a>
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="inline-block px-6 py-3 bg-rose-800/70 hover:bg-rose-800 text-white border border-rose-400/40 font-bold text-sm rounded-xl transition shadow-xs"
            >
              Browse All OMR Templates
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

