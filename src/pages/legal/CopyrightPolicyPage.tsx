import React from 'react';
import {
  FileWarning,
  ShieldAlert,
  BookOpenCheck,
  Mail,
  Clock,
  CheckCircle2,
  ExternalLink,
  Scale,
  Ban,
} from 'lucide-react';

interface CopyrightPolicyPageProps {
  onNavigate: (route: string) => void;
}

const OFFICIAL_EMAIL = 'omrwallah@gmail.com';

export const CopyrightPolicyPage: React.FC<CopyrightPolicyPageProps> = ({ onNavigate }) => {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  const takedownMailto = `mailto:${OFFICIAL_EMAIL}?subject=${encodeURIComponent(
    '[OMRWallah Copyright / Content Removal Request]'
  )}&body=${encodeURIComponent(
    [
      '1. Complainant Name / Organization:',
      '2. Contact Email & Phone (optional):',
      '3. Exact URL(s) on omrwallah.in where the material appears:',
      '4. Description of the copyrighted work / trademark / rights claimed:',
      '5. Proof of ownership or authorization to act on behalf of the rights holder:',
      '6. Action requested (removal / link update / attribution correction):',
      '7. Good-faith declaration that the information provided is accurate:',
    ].join('\n')
  )}`;

  return (
    <div className="bg-[#F8FAFC] min-h-screen">
      {/* Header Banner */}
      <section className="bg-white border-b border-slate-200/80 py-10 sm:py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3.5">
          <div className="ow-kicker inline-flex items-center gap-1.5">
            <FileWarning className="w-3.5 h-3.5" />
            <span>Intellectual Property &amp; Content Governance</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Copyright &amp; Content Removal Policy
          </h1>
          <p className="text-slate-600 text-xs sm:text-sm max-w-2xl leading-relaxed">
            Effective Date: December 2026 &bull; Website:{' '}
            <strong className="text-slate-900">https://omrwallah.in/</strong> &bull; Grievance &amp;
            Removal Contact: <strong className="text-slate-900">{OFFICIAL_EMAIL}</strong>
          </p>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
        {/* Draft Legal Notice */}
        <div className="p-4 sm:p-5 bg-amber-50 border border-amber-200 rounded-2xl text-xs sm:text-sm text-amber-950 leading-relaxed flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong className="block font-extrabold text-amber-950">
              Draft Policy Text — Pending Owner &amp; Qualified Legal Review
            </strong>
            This Copyright &amp; Content Removal Policy is published as a structured operational
            draft for review by the platform owner and qualified legal counsel. It does not
            constitute legal advice or a claim of complete regulatory certification, nor does
            OMRWallah claim any registered trademark status.
          </div>
        </div>

        {/* 1. Independent Platform Disclaimer */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              1. Independent Educational Platform Disclaimer
            </h2>
          </div>
          <p>
            <strong>OMRWallah</strong> (<span className="font-mono text-slate-800">https://omrwallah.in/</span>) is an independent, free educational practice platform built for students, teachers, and self-study aspirants. OMRWallah is{' '}
            <strong>not affiliated with, endorsed by, sponsored by, or connected to</strong> the
            Central Board of Secondary Education (CBSE), National Testing Agency (NTA), Staff
            Selection Commission (SSC), Union Public Service Commission (UPSC), IBPS, RRB, State
            PSCs, or any government body or examination authority.
          </p>
          <p>
            Examination names (such as NEET, JEE, CTET, CUET, SSC, UPSC, and State PSC) are used
            solely for descriptive identification of compatible practice sheet formats, syllabus
            alignment, and official-source references. All third-party examination names, acronyms,
            and official publications belong solely to their respective authorities.
          </p>
        </section>

        {/* 2. Content Sourcing & Distinction */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              2. Content Ownership, Official-Source Links &amp; Mock Test Distinction
            </h2>
          </div>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Original OMR Templates &amp; Practice Mock Tests:</strong> Blank printable A4
              OMR templates, interactive practice sheets, demonstration samples, and Original Mock
              Tests (Full-Length, Subject-Wise, Chapter-Wise, Topic-Wise, Daily Practice, and Custom
              Tests) created on OMRWallah are clearly labelled as original practice material and are
              never presented as official examination board question papers.
            </li>
            <li>
              <strong>Third-Party Question Papers &amp; Official Links:</strong> OMRWallah requires
              documented source attribution and authorization metadata before publishing any
              third-party question paper. Where redistribution of a third-party PDF is not permitted
              or is restricted to link-only access, OMRWallah provides an external link to the
              official examination portal rather than copying, mirroring, or embedding unauthorized
              PDFs.
            </li>
            <li>
              <strong>Browser-Local Private PDF Practice:</strong> When a student opens their own
              local PDF in <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">/pyq/local-practice</code>, the file stays strictly in browser memory on the student&apos;s own device and is never uploaded, stored, or redistributed by OMRWallah.
            </li>
          </ul>
        </section>

        {/* 3. Prohibited Third-Party Material */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <Ban className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              3. Prohibition on Unauthorized Logos, Trademarks &amp; Coaching Material
            </h2>
          </div>
          <p>
            OMRWallah respects intellectual property rights under applicable Indian copyright and
            information technology laws. Both administrators and users are strictly prohibited from:
          </p>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              Uploading or displaying official government emblems, exam-board logos (such as CBSE,
              NTA, SSC, UPSC, or university crests), or third-party trademarks without written
              authorization.
            </li>
            <li>
              Copying, scraping, or publishing copyrighted coaching institute test series, paid
              question banks, proprietary answer explanations, or book chapters without explicit
              licence or written permission from the rights holder.
            </li>
            <li>
              Misrepresenting custom or practice OMR sheets as official government or examination
              authority documents.
            </li>
          </ul>
        </section>

        {/* 4. How to Submit a Copyright / Content Removal Request */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              4. How to Request Content Removal or Copyright Review
            </h2>
          </div>
          <p>
            If you are a copyright owner, examination authority, publisher, coaching institute, or
            authorized representative and believe that any question, paper, PDF link, text, or asset
            on <strong>https://omrwallah.in/</strong> infringes your rights or lacks proper
            authorization, please email <strong>{OFFICIAL_EMAIL}</strong> with the following
            details:
          </p>
          <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
            <li>Your full name, organization (if applicable), and reply email address.</li>
            <li>
              The exact URL(s) on <span className="font-mono text-slate-800">omrwallah.in</span>{' '}
              identifying the specific page, paper, question, or asset.
            </li>
            <li>
              A clear description of the copyrighted work or rights claimed and reasonable proof of
              ownership or authorization to act on behalf of the rights holder.
            </li>
            <li>
              The action requested (immediate removal, replacement with an official portal link, or
              attribution correction).
            </li>
            <li>
              A good-faith statement that the complaint information is accurate and made in good
              faith.
            </li>
          </ol>

          <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-start gap-3 text-xs text-slate-800">
            <Clock className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
            <div>
              <strong className="font-extrabold text-slate-900">
                Grievance &amp; Takedown Response Timeline:
              </strong>{' '}
              In line with standard Indian IT Rules grievance practices, all copyright, content
              removal, and user grievance emails sent to <strong>{OFFICIAL_EMAIL}</strong> are{' '}
              <strong>acknowledged within 24 hours</strong> and{' '}
              <strong>resolved within 15 days</strong> of receipt. Verified unauthorized third-party
              content is unpublished or removed promptly upon verification.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={takedownMailto}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-xs rounded-xl transition-colors"
            >
              <Mail className="w-4 h-4" />
              <span>Email Content Removal Request</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href="https://omrwallah.in/contact"
              onClick={(e) => handleLinkClick(e, 'contact')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-[#1E1B4B] border border-slate-300 font-bold text-xs rounded-xl transition-colors"
            >
              <span>Open Contact &amp; Grievance Form</span>
            </a>
          </div>
        </section>

        {/* 5. Related Policies */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2 className="text-lg font-extrabold text-slate-900">5. Related Platform Policies</h2>
          <div className="flex flex-wrap gap-3 text-xs font-bold">
            <a
              href="https://omrwallah.in/privacy-policy"
              onClick={(e) => handleLinkClick(e, 'privacy-policy')}
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-[#1E1B4B] border border-slate-200 transition-colors"
            >
              Privacy Policy →
            </a>
            <a
              href="https://omrwallah.in/terms"
              onClick={(e) => handleLinkClick(e, 'terms')}
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-[#1E1B4B] border border-slate-200 transition-colors"
            >
              Terms &amp; Conditions →
            </a>
            <a
              href="https://omrwallah.in/contact"
              onClick={(e) => handleLinkClick(e, 'contact')}
              className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-[#1E1B4B] border border-slate-200 transition-colors"
            >
              Contact &amp; Grievance Desk →
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
