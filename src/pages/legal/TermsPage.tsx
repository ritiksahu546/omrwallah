import React from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Scale,
  Printer,
  Lock,
  Mail,
  FileText,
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
    <div className="bg-slate-50 min-h-screen">
      {/* Header Banner */}
      <section className="bg-gradient-to-br from-[#0b132b] via-[#101b3b] to-blue-950 text-white py-12 sm:py-14 border-b border-slate-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-sky-300 text-xs font-extrabold uppercase tracking-wider">
            <Scale className="w-3.5 h-3.5" />
            <span>Terms of Use</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            Terms &amp; Conditions
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
            Effective Date: October 1, 2025 &bull; Last Updated: November 18, 2026 &bull; Website:{' '}
            <strong className="text-white">https://omrwallah.in/</strong>
          </p>
        </div>
      </section>

      {/* Main Document */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
        {/* 1. Permitted Use */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              1. Permitted Use of OMRWallah
            </h2>
          </div>
          <p>
            By accessing or using <strong>OMRWallah</strong> (<span className="font-mono text-slate-800">https://omrwallah.in/</span>), you agree to these Terms &amp; Conditions and our{' '}
            <a
              href="https://omrwallah.in/privacy-policy"
              onClick={(e) => handleLinkClick(e, 'privacy-policy')}
              className="text-blue-600 font-bold hover:underline"
            >
              Privacy Policy
            </a>
            .
          </p>
          <p>
            OMRWallah is an educational web application designed to help students, teachers, schools, and coaching centers create custom A4 OMR sheets, download printable PDFs, practice timed bubble filling online, and check practice sheets. You may freely use the OMR sheets and PDFs you generate for:
          </p>
          <ul className="list-disc list-inside space-y-1.5 text-slate-700">
            <li>Personal exam preparation, mock tests, and self-study.</li>
            <li>School quizzes, classroom tests, and educational assessments.</li>
            <li>Coaching institute practice test series and student practice sessions.</li>
          </ul>
        </section>

        {/* 2. User Responsibility for Entered Answers and Data */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              2. User Responsibility for Entered Answers &amp; Data
            </h2>
          </div>
          <p>
            You are solely responsible for all data, configurations, and answer keys you enter into OMRWallah:
          </p>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Answer Key Accuracy:</strong> OMRWallah does not supply official examination answer keys. To evaluate a practice test or scanned OMR sheet, you must enter a valid answer key yourself. Any error in the answer key you enter will directly affect the resulting score.
            </li>
            <li>
              <strong>Printer Settings:</strong> When printing downloaded A4 OMR PDFs, you are responsible for selecting <em>&ldquo;Actual Size&rdquo; (100% scale)</em> in your printer dialog and checking that corner registration marks and bubble rows print clearly.
            </li>
            <li>
              <strong>Local Browser Storage:</strong> If you use OMRWallah in guest mode without signing in, your saved sheets and results are stored in your browser&apos;s local storage. Clearing your browser data will remove locally saved items.
            </li>
          </ul>
        </section>

        {/* 3. Limitations of Automatically Generated Scores */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              3. Limitations of Automatically Generated Scores
            </h2>
          </div>
          <p>
            The Online Practice Simulator and the OMR Image/Camera Scanner generate scores automatically based on mathematical rules and pixel darkness thresholds. Please understand these important limitations:
          </p>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>No Score Without a Valid Answer Key:</strong> OMRWallah will not calculate a score if the answer key is missing or empty. Only questions that have a valid answer key entry configured by the user are graded.
            </li>
            <li>
              <strong>Optical Scanner Limitations:</strong> Camera and image scanning results depend heavily on lighting conditions, shadows, camera focus, paper folds, tilt, and pen ink darkness. Faint marks, smudges, or double-filled bubbles may be misread.
            </li>
            <li>
              <strong>Mandatory Manual Verification:</strong> Teachers and students should always verify the detected answers in the post-scan review grid before treating any generated scorecard as final.
            </li>
          </ul>
        </section>

        {/* 4. No Guarantee of Official Examination Accuracy */}
        <section className="bg-amber-50/80 border border-amber-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              4. No Guarantee of Official Examination Accuracy &amp; Non-Affiliation
            </h2>
          </div>
          <p>
            OMRWallah is an independent educational tool for mock practice. We are <strong>not affiliated with, endorsed by, or connected to</strong> the National Testing Agency (NTA), Central Board of Secondary Education (CBSE), Union Public Service Commission (UPSC), Staff Selection Commission (SSC), or any government examination board.
          </p>
          <p>
            Exam names (such as NEET, JEE, CTET, CUET, and SSC) are used strictly to indicate compatible practice formats (such as 180-question, 200-question, or 150-question layouts). Using OMRWallah templates or practice tools does not guarantee how an official examination body&apos;s hardware OMR machines will evaluate physical response sheets on exam day. Always follow the official instructions printed on your actual examination admit card and test booklet.
          </p>
        </section>

        {/* 5. Intellectual Property and Permitted Content Use */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              5. Intellectual Property &amp; Permitted Content Use
            </h2>
          </div>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Your Generated OMR Sheets:</strong> You retain full rights to print, share, and use the custom OMR answer sheet PDFs and scorecards you create on OMRWallah for legitimate educational and testing purposes.
            </li>
            <li>
              <strong>Platform Code &amp; Branding:</strong> The OMRWallah name, logo, website design, original articles, and software code are protected by intellectual property laws. You may not copy, republish, or resell the website source code or impersonate OMRWallah.
            </li>
            <li>
              <strong>Prohibited Misuse:</strong> You must not upload unlawful or infringing logos into custom sheet headers, attempt to disrupt website security, or misrepresent a practice OMR sheet as an official government document.
            </li>
          </ul>
        </section>

        {/* 6. Contact Information */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              6. Contact Information
            </h2>
          </div>
          <p>
            If you have any questions about these Terms &amp; Conditions, please contact us at{' '}
            <a
              href={`mailto:${OFFICIAL_EMAIL}`}
              className="text-blue-600 font-extrabold hover:underline"
            >
              {OFFICIAL_EMAIL}
            </a>{' '}
            or visit our{' '}
            <a
              href="https://omrwallah.in/contact"
              onClick={(e) => handleLinkClick(e, 'contact')}
              className="text-blue-600 font-extrabold hover:underline"
            >
              Contact Us
            </a>{' '}
            page.
          </p>
        </section>
      </div>
    </div>
  );
};
