import React from 'react';
import {
  PenTool,
  Timer,
  TrendingUp,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  HelpCircle,
  Zap,
  Target,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';

interface SEOPageProps {
  onNavigate: (route: string) => void;
}

export const OMRPracticeLanding: React.FC<SEOPageProps> = ({ onNavigate }) => {
  const faqs = [
    {
      q: 'Why should I practice bubbling on an OMR sheet before the actual exam?',
      a: 'In exams like NEET, UPSC, and State PSCs, bubbling takes 25 to 35 minutes of your total exam time. Incomplete darkening, row misalignment errors, or slow motor speed often cost candidates 10 to 30 marks. Regular timed practice builds physical muscle memory.',
    },
    {
      q: 'Can I practice online or should I practice on physical paper?',
      a: 'Both! OMRWallah allows you to download printable A4 PDFs to practice with an actual ballpoint pen, or use our digital practice mode with countdown timers and automated negative marking calculations on your phone or laptop.',
    },
    {
      q: 'What is the "Solve 20, Bubble 20" batching strategy?',
      a: 'Instead of bubbling after every single question (which breaks solving flow) or saving all bubbling for the last 10 minutes (which causes panic and catastrophic row misalignment), top scorers solve a batch of 15-20 questions in their booklet and then bubble that entire batch methodically.',
    },
    {
      q: 'How does OMRWallah calculate negative marking during practice?',
      a: 'Our practice engine allows you to configure marking schemes (e.g. +4 for correct, -1 for incorrect, 0 for unattempted) and provides an itemized score breakdown instantly.',
    },
  ];

  const relatedPracticeTools = [
    {
      title: 'Online OMR Practice Simulator',
      desc: 'Interactive timed bubbling simulator with live countdown timer and instant evaluation.',
      route: 'practice',
      path: 'practice',
      tag: 'Interactive Test',
    },
    {
      title: 'Online OMR Sheet Guide',
      desc: 'Learn digital bubbling mechanics, keyboard shortcuts, and full-screen exam simulation.',
      route: 'online-omr-sheet',
      path: 'online-omr-sheet',
      tag: 'Guide & Tool',
    },
    {
      title: 'Competitive Exam OMR Sheets',
      desc: 'Practice guides and formats for NEET UG, JEE Main, SSC CGL, CTET, and CUET.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Hub',
    },
    {
      title: 'OMR Sheet Generator',
      desc: 'Create custom question count answer sheets with personalized coaching headers.',
      route: 'omr-sheet-generator',
      path: 'omr-sheet-generator',
      tag: 'Generator',
    },
    {
      title: 'Free OMR Sheet Templates',
      desc: 'Pre-calibrated 20Q to 200Q printable A4 answer sheet formats.',
      route: 'templates',
      path: 'templates',
      tag: 'Templates',
    },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-screen py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-12 sm:space-y-14">
        {/* Hero Section */}
        <div className="text-center space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Target className="w-3.5 h-3.5" />
            <span>EXAM SIMULATION &amp; SPEED TRAINING</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
            OMR Practice Online – Build Speed &amp; Accuracy
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Eliminate negative marking, avoid row mismatch errors, and master bubbling speed under timed mock conditions with OMRWallah's{' '}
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
              interactive practice platform
            </a>
            .
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href="https://omrwallah.in/practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('practice');
                }
              }}
              className="px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl shadow-xs transition flex items-center gap-2"
            >
              <span>Start Interactive Practice</span>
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
              Print Practice Sheets
            </a>
          </div>
        </div>

        {/* The 3 Pillars of OMR Practice */}
        <div className="ow-card p-6 sm:p-8 space-y-6">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            The 3 Pillars of Effective OMR Practice
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="p-5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
              <Timer className="w-5 h-5 text-[#1E1B4B]" />
              <h3 className="font-bold text-slate-900 text-sm">Time Allocation Discipline</h3>
              <p className="text-xs text-slate-600 leading-relaxed">Train yourself to complete bubbling within 7-10 seconds per question without rushing or hesitating.</p>
            </div>
            <div className="p-5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
              <TrendingUp className="w-5 h-5 text-[#1E1B4B]" />
              <h3 className="font-bold text-slate-900 text-sm">Row Drift Prevention</h3>
              <p className="text-xs text-slate-600 leading-relaxed">Develop the mental checkpoint habit: glance at booklet question number, then locate the exact row before darkening.</p>
            </div>
            <div className="p-5 bg-[#F8FAFC] border border-slate-200/90 rounded-xl space-y-2">
              <Zap className="w-5 h-5 text-[#1E1B4B]" />
              <h3 className="font-bold text-slate-900 text-sm">Negative Marking Control</h3>
              <p className="text-xs text-slate-600 leading-relaxed">Know when to skip doubtful questions rather than losing hard-earned marks to guessing penalties.</p>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 pt-2 leading-relaxed">
            Preparing for national competitive entrance tests? Check our dedicated{' '}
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
            guide for exam-specific question layouts, or learn digital mechanics with our{' '}
            <a
              href="https://omrwallah.in/online-omr-sheet"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('online-omr-sheet');
                }
              }}
              className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
            >
              online OMR sheet guide
            </a>
            .
          </p>
        </div>

        {/* FAQs */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions About OMR Practice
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
          title="Related OMR Tools & Exam Guides"
          subtitle="Explore our digital practice simulator, exam guides, and printable A4 templates."
          links={relatedPracticeTools}
          onNavigate={onNavigate}
        />

        {/* CTA */}
        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-7 sm:p-10 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Begin Your OMR Practice Session</h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Test your answering speed and accuracy with timed mock assessments.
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
            Launch Practice Mode Now
          </a>
        </div>
      </div>
    </div>
  );
};

