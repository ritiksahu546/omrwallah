import React from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Scale,
  Printer,
  Lock,
  Mail,
  FileText,
  Clock,
  BookOpenCheck,
} from 'lucide-react';

interface TermsPageProps {
  onNavigate: (route: string) => void;
}

const OFFICIAL_EMAIL = 'omrwallah@gmail.com';

export const TermsPage: React.FC<TermsPageProps> = ({ onNavigate }) => {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen">
      {/* Header Banner */}
      <section className="bg-white border-b border-slate-200/80 py-10 sm:py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3.5">
          <div className="ow-kicker inline-flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5" />
            <span>Terms of Use</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Terms &amp; Conditions
          </h1>
          <p className="text-slate-600 text-xs sm:text-sm max-w-2xl leading-relaxed">
            Effective Date: October 1, 2025 &bull; Last Updated: December 2026 &bull; Website:{' '}
            <strong className="text-slate-900">https://omrwallah.in/</strong>
          </p>
        </div>
      </section>

      {/* Main Document */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
        {/* Draft Legal Notice */}
        <div className="p-4 sm:p-5 bg-amber-50 border border-amber-200 rounded-2xl text-xs sm:text-sm text-amber-950 leading-relaxed flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong className="block font-extrabold text-amber-950">
              Draft Policy Text — Pending Owner &amp; Qualified Legal Review
            </strong>
            These Terms &amp; Conditions are provided as a working platform draft pending final
            review by the platform owner and qualified legal counsel. Nothing on this website claims
            registered trademark status or certified statutory legal compliance.
          </div>
        </div>

        {/* 1. Permitted Use & Platform Scope */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              1. Scope of Services &amp; Permitted Educational Use
            </h2>
          </div>
          <p>
            By accessing or using <strong>OMRWallah</strong> (
            <span className="font-mono text-slate-800">https://omrwallah.in/</span>), you agree to
            these Terms &amp; Conditions, our{' '}
            <a
              href="https://omrwallah.in/privacy-policy"
              onClick={(e) => handleLinkClick(e, 'privacy-policy')}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              Privacy Policy
            </a>
            , and our{' '}
            <a
              href="https://omrwallah.in/copyright-policy"
              onClick={(e) => handleLinkClick(e, 'copyright-policy')}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              Copyright &amp; Content Removal Policy
            </a>
            .
          </p>
          <p>
            OMRWallah is a free online exam preparation platform for students, teachers, schools,
            and self-study educators covering four core modules:
          </p>
          <ul className="list-disc list-inside space-y-1.5 text-slate-700">
            <li>
              <strong>OMR Sheet Creator, Templates &amp; Online OMR Practice:</strong> Design custom
              A4 OMR answer sheets (5–200 questions), download printable black-and-white PDFs, and
              practice timed digital bubble filling with custom answer keys.
            </li>
            <li>
              <strong>OMR PYQ Split-View &amp; Local PDF Practice:</strong> Practice authorized or
              demonstration papers side-by-side with a timed Digital OMR sheet, follow official
              examination source links, or open your own local PDF privately in your browser.
            </li>
            <li>
              <strong>Online CBT Exam Simulator:</strong> Practice Computer-Based Tests with section
              navigation, bilingual English/Hindi question switching where available, 5-state
              question palettes, timers, and automated scorecards.
            </li>
            <li>
              <strong>Mock Tests, Daily Practice &amp; Custom Test Builder:</strong> Attempt
              original Full-Length, Subject-Wise, Chapter-Wise, Topic-Wise, and Daily Practice mock
              tests, or assemble private Custom Tests from published practice questions.
            </li>
          </ul>
          <p>
            Core student tools (OMR Creator, printable blank PDFs, templates, local PDF practice
            and static exam guides) are provided free of charge for personal self-study, classroom
            quizzes, and educational assessments. Full PYQ/CBT paper access is available through
            the optional paid Test Pass (Teaching ₹149 / All Govt ₹299 for 6 months), and the Exam
            Planner PDF is a separate paid digital product (₹79 / ₹149). Every exam includes 1
            free demo paper after free registration.
          </p>
        </section>

        {/* 2. User Responsibility for Entered Answers and Data */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              2. User Responsibility for Inputs, Local Files &amp; Accounts
            </h2>
          </div>
          <p>
            You are solely responsible for all configurations, answer keys, custom logos, and local
            PDFs you use inside OMRWallah:
          </p>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Custom Answer Keys:</strong> For custom OMR sheets and Local PDF Practice, you
              supply the answer key used to evaluate your session. Any mistake in a user-entered key
              directly affects the calculated score.
            </li>
            <li>
              <strong>Printer Settings:</strong> When printing downloaded A4 OMR PDFs, select{' '}
              <em>&ldquo;Actual Size&rdquo; (100% scale)</em> on A4 paper and verify that alignment
              marks and bubble rows print crisply.
            </li>
            <li>
              <strong>Local Browser Storage &amp; Private PDFs:</strong> In guest mode, sheets,
              attempts, bookmarks, and custom mock tests are stored in your browser&apos;s local
              storage. Local PDFs opened in Local Practice stay exclusively in your browser memory
              and must be lawfully obtained by you for personal study.
            </li>
            <li>
              <strong>Under-18 Accounts:</strong> Users under 18 years of age may practice freely in
              Guest Mode without an account; creating a synced account requires parent or guardian
              consent as described in our Privacy Policy.
            </li>
          </ul>
        </section>

        {/* 3. Practice Scores, Mock Tests & PYQ Distinction */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              3. Automated Scoring, Original Mock Tests &amp; PYQ Sources
            </h2>
          </div>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Automated Evaluation Limits:</strong> OMR, PYQ, CBT, and Mock Test scorecards
              are calculated automatically from the configured answer key and marking scheme (such as
              +4/-1, +2/-0.5, or +1/0). Unkeyed questions are left ungraded. Scores are strictly for
              self-assessment and do not predict or represent official ranks or cutoffs.
            </li>
            <li>
              <strong>Clear Distinction Between Mock Tests &amp; Official PYQs:</strong> Original
              Mock Tests, Daily Practice sets, Custom Tests, and Demonstration Samples are created
              for practice and are explicitly labelled so they are never confused with official
              examination board papers.
            </li>
            <li>
              <strong>No Physical OMR Scanner:</strong> OMRWallah does not offer optical camera
              scanning of physical paper sheets. All scoring takes place digitally on your marked
              online responses.
            </li>
          </ul>
        </section>

        {/* 4. Independent Educational Platform Disclaimer */}
        <section className="bg-amber-50/80 border border-amber-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              4. Independent Educational Platform Disclaimer &amp; Non-Affiliation
            </h2>
          </div>
          <p>
            OMRWallah is an independent educational platform for practice and self-study. We are{' '}
            <strong>not affiliated with, endorsed by, or connected to</strong> the National Testing
            Agency (NTA), Central Board of Secondary Education (CBSE), Union Public Service
            Commission (UPSC), Staff Selection Commission (SSC), IBPS, RRB, State PSCs, or any
            government body or examination authority.
          </p>
          <p>
            Exam names (such as NEET, JEE, CTET, CUET, and SSC) are referenced solely to describe
            compatible practice formats and study categories. Always verify official notifications,
            syllabi, answer keys, and exam-day instructions directly on the official website of the
            conducting authority.
          </p>
        </section>

        {/* 5. Intellectual Property & Prohibited Content */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              5. Intellectual Property &amp; Acceptable Use
            </h2>
          </div>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Your Generated OMR Sheets:</strong> You may freely print, share, and use the
              custom OMR PDFs and scorecards you generate on OMRWallah for legitimate educational
              purposes.
            </li>
            <li>
              <strong>Platform Software &amp; Original Content:</strong> OMRWallah&apos;s source
              code, interface design, original articles, and original mock practice content remain
              protected by applicable intellectual property laws. You may not scrape, mirror, or
              resell the platform or impersonate OMRWallah.
            </li>
            <li>
              <strong>No Unauthorized Third-Party Logos or Coaching Material:</strong> You must not
              upload government emblems, exam-board logos, third-party trademarks, or copyrighted
              coaching institute test material into custom sheet headers or content fields without
              written permission, and you must not present any practice sheet as an official
              government document.
            </li>
          </ul>
          <p>
            To report suspected copyright infringement or unauthorized material, please follow our{' '}
            <a
              href="https://omrwallah.in/copyright-policy"
              onClick={(e) => handleLinkClick(e, 'copyright-policy')}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              Copyright &amp; Content Removal Policy
            </a>
            .
          </p>
        </section>

        {/* 6. Grievance & Contact Information */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              6. Contact &amp; Grievance Redressal
            </h2>
          </div>
          <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-start gap-3 text-xs text-slate-800">
            <Clock className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
            <div>
              <strong className="font-extrabold text-slate-900">Grievance Timelines:</strong>{' '}
              Complaints, legal notices, and copyright removal requests sent to{' '}
              <strong>{OFFICIAL_EMAIL}</strong> are <strong>acknowledged within 24 hours</strong>{' '}
              and <strong>resolved within 15 days</strong>.
            </div>
          </div>
          <p>
            For questions regarding these Terms &amp; Conditions, contact{' '}
            <a
              href={`mailto:${OFFICIAL_EMAIL}`}
              className="text-[#1E1B4B] font-extrabold hover:underline"
            >
              {OFFICIAL_EMAIL}
            </a>{' '}
            or visit our{' '}
            <a
              href="https://omrwallah.in/contact"
              onClick={(e) => handleLinkClick(e, 'contact')}
              className="text-[#1E1B4B] font-extrabold hover:underline"
            >
              Contact &amp; Grievance
            </a>{' '}
            page.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1 text-xs font-bold">
            <a
              href="https://omrwallah.in/privacy-policy"
              onClick={(e) => handleLinkClick(e, 'privacy-policy')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-[#1E1B4B] border border-slate-200 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Privacy Policy</span>
            </a>
            <a
              href="https://omrwallah.in/copyright-policy"
              onClick={(e) => handleLinkClick(e, 'copyright-policy')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-[#1E1B4B] border border-slate-200 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Copyright &amp; Content Removal Policy</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
