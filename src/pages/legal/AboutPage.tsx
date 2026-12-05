import React from 'react';
import {
  FileText,
  Printer,
  ScanLine,
  Clock,
  ShieldCheck,
  GraduationCap,
  School,
  Layers,
  ArrowRight,
  BookOpen,
  Lock,
  Mail,
} from 'lucide-react';
import { TEMPLATES_DATA } from '../../data/templates';

interface AboutPageProps {
  onNavigate: (route: string) => void;
}

const OFFICIAL_EMAIL = 'omrwallah@gmail.com';

export const AboutPage: React.FC<AboutPageProps> = ({ onNavigate }) => {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* Hero Banner */}
      <section className="bg-gradient-to-br from-[#0b132b] via-[#101b3b] to-blue-950 text-white py-12 sm:py-16 border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-sky-300 text-xs font-extrabold uppercase tracking-wider">
            <span>About OMRWallah</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
            Online OMR Sheet Creator, Printable A4 Templates &amp; Practice Platform
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-3xl leading-relaxed">
            OMRWallah (<span className="text-white font-semibold">https://omrwallah.in/</span>) is a web-based OMR utility built for students and educators. It allows you to design custom A4 OMR answer sheets, download print-ready PDFs, practice timed bubble filling online, and evaluate practice sheets against your own answer keys.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
        {/* What OMRWallah Does & Its Purpose for Students */}
        <section className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-4">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            What OMRWallah Does &amp; Why It Helps Students
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Many major entrance and recruitment examinations in India—such as NEET UG, CTET, UPSC Prelims, and State PSC exams—require candidates to mark their answers on physical OMR (Optical Mark Recognition) sheets. During home preparation, students often lack properly formatted blank OMR sheets that match their mock test question counts, or they struggle with bubbling speed, time management, and row-alignment mistakes.
          </p>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            OMRWallah solves this by providing free browser-based tools to generate and print custom A4 OMR sheets for offline pen-and-paper mock tests, as well as an interactive digital OMR sheet with a countdown timer for online practice and self-evaluation.
          </p>
        </section>

        {/* Core Platform Features */}
        <section className="space-y-5">
          <div>
            <span className="text-xs font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
              Platform Tools
            </span>
            <h2 className="text-2xl font-black text-slate-900 mt-2 tracking-tight">
              Available Tools &amp; Features on OMRWallah
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                1. OMR Sheet Generation &amp; A4 PDF Tools
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Our visual OMR Creator lets you configure any question count from 5 to 200 questions, choose 1 to 5 column layouts, select bubble labels (A–D, A–E, or 1–4), add roll number grids, divide questions into subject sections, and export a clean A4 (210mm × 297mm) PDF ready for standard home or office printers.
              </p>
              <a
                href="https://omrwallah.in/creator"
                onClick={(e) => handleLinkClick(e, 'creator')}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-600 hover:underline"
              >
                <span>Open OMR Sheet Creator</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                {`2. ${TEMPLATES_DATA.length} Pre-Built Exam Templates`}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {`Browse and customize ${TEMPLATES_DATA.length} ready-to-use templates designed for common practice formats, including 180-question (and legacy 200-question) NEET mock layouts, 75-question (and legacy 90-question) JEE practice sheets, 100-question SSC/UPSC sheets, 150-question CTET layouts, 50-question CUET sheets, and 20–30 question classroom quiz sheets.`}
              </p>
              <a
                href="https://omrwallah.in/templates"
                onClick={(e) => handleLinkClick(e, 'templates')}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-600 hover:underline"
              >
                <span>Explore Template Gallery</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                3. Online OMR Practice &amp; Answer Key Evaluation
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Practice filling an interactive digital OMR sheet with a live countdown timer, question palette, review flags, and keyboard shortcuts. Enter your test&apos;s official answer key to evaluate your net score, accuracy percentage, and subject-wise performance, and download a PDF scorecard.
              </p>
              <a
                href="https://omrwallah.in/practice"
                onClick={(e) => handleLinkClick(e, 'practice')}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-600 hover:underline"
              >
                <span>Start Online OMR Practice</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <ScanLine className="w-5 h-5" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                4. Browser-Based OMR Image &amp; Camera Scanner (Beta)
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Upload a photo or capture a frame of a filled OMR sheet to detect darkened bubbles directly inside your browser using HTML5 Canvas pixel analysis. Because camera scanning is in Beta and depends on lighting and alignment, it includes an interactive review grid to verify or adjust detected marks before grading against your answer key.
              </p>
              <a
                href="https://omrwallah.in/scan"
                onClick={(e) => handleLinkClick(e, 'scan')}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-600 hover:underline"
              >
                <span>Open OMR Scanner</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </section>

        {/* How Students and Educators Use OMRWallah */}
        <section className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Designed for Self-Study &amp; Classroom Practice
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs sm:text-sm">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 font-extrabold text-slate-900">
                <GraduationCap className="w-4 h-4 text-blue-600" />
                <span>Students &amp; Aspirants</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Print blank A4 OMR sheets to practice with a ballpoint pen at home, or use the timed online simulator to track accuracy and negative marking across mock tests.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 font-extrabold text-slate-900">
                <School className="w-4 h-4 text-indigo-600" />
                <span>Teachers &amp; Schools</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Create 20 to 50 question multiple-choice answer sheets with school headers, class/section fields, and 2-up paper-saving layouts for regular classroom quizzes.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 font-extrabold text-slate-900">
                <Printer className="w-4 h-4 text-emerald-600" />
                <span>Test-Prep Educators</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Design custom multi-section OMR sheets (such as Physics, Chemistry, Botany, Zoology, or Mathematics) formatted for standard A4 laser and copier paper.
              </p>
            </div>
          </div>
        </section>

        {/* Privacy, Disclaimer & Contact */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-extrabold text-base">
              <Lock className="w-5 h-5 text-emerald-600" />
              <h3>Transparency &amp; Contact</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              OMRWallah can be used immediately without an account. If you have questions, feedback, or feature requests, reach out to us at our official email address:
            </p>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2 text-xs font-extrabold text-blue-600">
              <Mail className="w-4 h-4 shrink-0" />
              <a href={`mailto:${OFFICIAL_EMAIL}`} className="hover:underline break-all">
                {OFFICIAL_EMAIL}
              </a>
            </div>
            <div className="flex flex-wrap gap-3 pt-1 text-xs font-bold">
              <a
                href="https://omrwallah.in/contact"
                onClick={(e) => handleLinkClick(e, 'contact')}
                className="text-blue-600 hover:underline"
              >
                Contact Us →
              </a>
              <a
                href="https://omrwallah.in/privacy-policy"
                onClick={(e) => handleLinkClick(e, 'privacy-policy')}
                className="text-blue-600 hover:underline"
              >
                Privacy Policy →
              </a>
              <a
                href="https://omrwallah.in/terms"
                onClick={(e) => handleLinkClick(e, 'terms')}
                className="text-blue-600 hover:underline"
              >
                Terms &amp; Conditions →
              </a>
            </div>
          </div>

          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-6 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-extrabold text-base">
              <ShieldCheck className="w-5 h-5 text-amber-600" />
              <h3>Independent Educational Tool Disclaimer</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              OMRWallah is an independent educational tool created for student practice and classroom test preparation. We are <strong>not affiliated with, endorsed by, or connected to</strong> the National Testing Agency (NTA), CBSE, UPSC, SSC, or any official examination board. All examination names are referenced solely to describe compatible practice sheet layouts.
            </p>
          </div>
        </section>

        {/* Bottom Navigation Links */}
        <section className="bg-[#0b132b] text-white rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <h2 className="text-lg sm:text-xl font-black">Explore OMRWallah Tools &amp; Guides</h2>
            <p className="text-xs sm:text-sm text-slate-300">
              Start designing custom A4 answer sheets or explore our exam preparation guides.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 shrink-0">
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => handleLinkClick(e, 'creator')}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs rounded-xl shadow-md transition-colors"
            >
              Launch OMR Creator
            </a>
            <a
              href="https://omrwallah.in/blog"
              onClick={(e) => handleLinkClick(e, 'blog')}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl border border-slate-700 transition-colors flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Knowledge Hub</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
