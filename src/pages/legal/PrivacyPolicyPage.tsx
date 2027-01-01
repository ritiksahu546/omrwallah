import React, { useState } from 'react';
import {
  Shield,
  Cookie,
  Database,
  UserCheck,
  Mail,
  FileText,
  Server,
  Clock,
  Users,
  Trash2,
} from 'lucide-react';
import {
  getAnalyticsConsent,
  setAnalyticsConsent,
  GA_MEASUREMENT_ID,
} from '../../utils/analytics';

interface PrivacyPolicyPageProps {
  onNavigate: (route: string) => void;
}

const OFFICIAL_EMAIL = 'omrwallah@gmail.com';

export const PrivacyPolicyPage: React.FC<PrivacyPolicyPageProps> = ({ onNavigate }) => {
  const [analyticsAllowed, setAnalyticsAllowed] = useState<boolean>(
    () => getAnalyticsConsent() === 'granted'
  );

  const handleToggleAnalyticsConsent = () => {
    const next = !analyticsAllowed;
    setAnalyticsAllowed(next);
    setAnalyticsConsent(next ? 'granted' : 'denied');
  };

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
            <Shield className="w-3.5 h-3.5" />
            <span>Privacy &amp; Data Transparency</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Privacy Policy
          </h1>
          <p className="text-slate-600 text-xs sm:text-sm max-w-2xl leading-relaxed">
            Effective Date: October 1, 2025 &bull; Last Updated: January 2027 &bull; Website:{' '}
            <strong className="text-slate-900">https://omrwallah.in/</strong>
          </p>
        </div>
      </section>

      {/* Policy Document */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
        {/* 1. Overview, Scope & Non-Affiliation */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            1. Introduction, Platform Scope &amp; Independent Status
          </h2>
          <p>
            Welcome to <strong>OMRWallah</strong> (
            <span className="font-mono text-slate-800">https://omrwallah.in/</span>). This Privacy
            Policy explains how information is collected, stored, and processed when you use our
            free educational tools: the OMR Sheet Creator, Printable A4 Templates, Online OMR
            Practice Simulator, OMR PYQ Split-View &amp; Local PDF Practice, Online CBT Simulator,
            Mock Tests (including Daily Practice and Custom Tests), Student/PDF/Image/Teacher
            utility tools, Brain Games, Kids Games, Daily Learning, and Free Resources.
          </p>
          <p>
            <strong>Independent Educational Platform:</strong> OMRWallah is an independent
            educational platform and is{' '}
            <strong>not affiliated with, endorsed by, or connected to</strong> CBSE, NTA, SSC,
            UPSC, IBPS, RRB, or any government body or official examination authority.
          </p>
          <p>
            <strong>Guest Access Without Registration:</strong> You can design custom A4 OMR
            sheets, download printable PDFs, and use the free tools without creating an account.
            PYQ/CBT paper practice (including the free demo paper for each exam) requires free
            registration, and full PYQ/CBT access is available through the optional paid Test
            Pass.
          </p>
          <p>
            <strong>Private Local PDF Mode &amp; Browser-Side Utility Tools:</strong> When you open
            your own question paper PDF inside Local PDF Practice (
            <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
              /pyq/local-practice
            </code>
            ) or use our PDF Tools, Image Tools, Student Calculators, Teacher Tools, Brain Games,
            or Kids Games, processing happens strictly in your browser&apos;s local memory. Your
            uploaded PDFs, photos, worksheets, and game progress are{' '}
            <strong>never uploaded</strong> to our servers or third-party storage.
          </p>
          <p>
            <strong>Payments via Razorpay:</strong> Paid products (Test Pass, Handwritten Notes PDFs and Exam Planner PDF) are paid through <strong>Razorpay</strong>, our payment gateway. Card, UPI and
            net-banking details are entered on Razorpay&apos;s secure checkout and are{' '}
            <strong>not stored on OMRWallah servers</strong>. We store only the order/payment
            references (such as Order ID and Payment ID), plan, amount and the email/phone you
            provide, so we can verify payment, activate your purchase and help with recovery or
            refund requests.
          </p>
          <p>
            <strong>Handwritten Notes:</strong> The Handwritten Notes product (for example CTET
            Paper 1 Hindi and English PDFs) is a paid digital download. A free sample is
            available before purchase. After successful payment, the purchased PDFs are linked
            to your signed-in account for download; we store the purchase entitlement and
            payment references described above so you can re-download and recover access.
          </p>
        </section>

        {/* 2. Hosting Providers & Cloud Infrastructure */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <Server className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              2. Hosting Providers &amp; Integrated Cloud Services
            </h2>
          </div>

          <p>
            OMRWallah relies on the following actual infrastructure providers to serve the website
            and power optional signed-in features:
          </p>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Vercel (Web Hosting &amp; Edge Delivery):</strong> Serves the public web
              application for <span className="font-mono text-slate-800">omrwallah.in</span>.
              Standard HTTP request metadata (such as IP address, browser user-agent, requested URL,
              and timestamp) is processed by Vercel&apos;s edge network to deliver pages reliably
              and protect against abuse.
            </li>
            <li>
              <strong>Google Firebase Authentication:</strong> Used only if you voluntarily create
              an account or sign in via Email/Password or Google Sign-In. Processes your email
              address, display name, authentication tokens, and unique Firebase User ID (UID).
            </li>
            <li>
              <strong>Google Cloud Firestore:</strong> Used when you sign in to synchronize your
              account profile and privacy/age-bracket preferences (
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">users</code>{' '}
              collection), saved OMR sheet layouts (
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">omr_sheets</code>{' '}
              collection), and evaluated test scorecards (
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                test_results
              </code>{' '}
              collection). Owner-scoped security rules (
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                request.auth.uid == userId
              </code>
              ) restrict private user documents to the signed-in account owner.
            </li>
            <li>
              <strong>Supabase (Database &amp; Account Data):</strong> Our production database
              runs on Supabase. It stores the published PYQ/CBT paper catalog and questions,
              your account profile and role, Test Pass and Handwritten Notes purchase
              entitlements, payment order/payment references used for verification and recovery,
              and homepage banner configuration. Access is restricted with row-level security
              and server-side checks so private purchase records are visible only to the
              signed-in account owner (or to someone who provides the matching Payment ID for
              recovery).
            </li>
            <li>
              <strong>Vercel Blob (Private Paid-Product Storage):</strong> Paid Handwritten
              Notes PDFs and other paid downloads are stored in private Vercel Blob storage and
              are delivered only after server-side payment/entitlement verification. There is no
              public download link for paid files.
            </li>
            <li>
              <strong>Google Analytics 4 (GA4):</strong> Configured with Measurement ID{' '}
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                {GA_MEASUREMENT_ID}
              </code>{' '}
              using Google Consent Mode v2 with advertising signals disabled (see Section 4 below).
            </li>
          </ul>
          <p className="text-xs text-slate-500">
            Note: OMRWallah does not operate a physical OMR image scanner and does not collect or
            upload photographs of physical answer sheets.
          </p>
        </section>

        {/* 3. Browser Local Storage, Session Storage & Cookies */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              3. Cookies, Browser Local Storage &amp; Student Practice Data
            </h2>
          </div>

          <div className="space-y-3">
            <p>
              To provide fast, login-free practice and persist your workspace across page reloads,
              OMRWallah stores data in your browser&apos;s first-party{' '}
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                localStorage
              </code>{' '}
              and{' '}
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                sessionStorage
              </code>
              :
            </p>
            <ul className="list-disc list-inside space-y-1.5 text-slate-700">
              <li>
                <strong>Saved OMR Sheet Layouts &amp; Custom Keys:</strong>{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                  omrwallah_saved_sheets
                </code>{' '}
                and{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                  omrwallah_custom_answer_key
                </code>
                .
              </li>
              <li>
                <strong>Practice, PYQ, CBT &amp; Mock Test Attempts &amp; Sessions:</strong>{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                  omrwallah_test_results
                </code>{' '}
                and{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                  omrwallah_v23_*
                </code>{' '}
                keys storing in-progress exam timers/responses, completed attempts, bookmarks,
                download history, and private Custom Mock Tests.
              </li>
              <li>
                <strong>Workspace &amp; Privacy Preferences:</strong>{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                  omrwallah_app_settings
                </code>
                ,{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                  omrwallah_analytics_consent
                </code>
                , and{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                  omrwallah_dpdp_privacy_prefs
                </code>
                .
              </li>
              <li>
                <strong>Cookies:</strong> Essential authentication session state (maintained by
                Firebase Auth when signed in) and first-party GA4 analytics cookies (
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">_ga</code>)
                only when analytics consent is granted and not blocked by your browser or under-18
                settings.
              </li>
            </ul>
            <p>
              Browser-local data stays on your device and is not transmitted to our servers unless
              you sign in to synchronize OMR sheets and test scorecards with Firestore.
            </p>
          </div>
        </section>

        {/* 4. Google Analytics 4 & Advertising Status */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <Cookie className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              4. Google Analytics 4, Consent Mode &amp; Advertising Disclosure
            </h2>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800">
            <strong>Current Advertising Status (Verification Only — No Active Ad Units):</strong>{' '}
            OMRWallah tools are free for students (full PYQ/CBT access is available with the optional Test Pass) and the site currently displays{' '}
            <strong>no active ad units or ad placements</strong> on any page. Google AdSense
            verification code and a publisher{' '}
            <code className="bg-slate-200/70 px-1 py-0.5 rounded font-mono text-[11px]">
              ads.txt
            </code>{' '}
            entry have been added to verify site ownership for potential future advertising on
            eligible general-audience pages. Ad storage and ad personalization remain explicitly
            denied by default in our Google Analytics 4 Consent Mode v2 configuration, and Kids
            Games (
            <code className="bg-slate-200/70 px-1 py-0.5 rounded font-mono text-[11px]">
              /kids-games
            </code>
            ) remain permanently ad-free and tracking-free.
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Google AdSense &amp; Third-Party Advertising Cookies
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              When Google AdSense or third-party advertising is enabled on eligible general-audience
              pages of <strong>https://omrwallah.in/</strong>, third-party vendors — including
              Google and its advertising partners — may use cookies (including advertising cookies)
              and similar technologies to serve ads based on a user&apos;s prior visits to this
              website or other websites on the internet.
            </p>
            <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700 leading-relaxed">
              <li>
                Google&apos;s use of advertising cookies enables it and its partners to serve ads to
                users based on their visit to OMRWallah and/or other sites on the internet.
              </li>
              <li>
                You may opt out of personalized advertising by visiting{' '}
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1E1B4B] font-bold hover:underline"
                >
                  Google Ads Settings (adssettings.google.com)
                </a>
                .
              </li>
              <li>
                Alternatively, you can opt out of a third-party vendor&apos;s use of cookies for
                personalized advertising by visiting{' '}
                <a
                  href="https://www.aboutads.info"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1E1B4B] font-bold hover:underline"
                >
                  aboutads.info
                </a>
                .
              </li>
              <li>
                Learn how Google collects and processes data from partner websites in{' '}
                <a
                  href="https://policies.google.com/technologies/partner-sites"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1E1B4B] font-bold hover:underline"
                >
                  Google&apos;s Partner Sites Policy (policies.google.com/technologies/partner-sites)
                </a>
                .
              </li>
            </ul>
            <p className="text-xs text-slate-500 leading-relaxed">
              Note: No active ad placements are currently displayed. If advertising is activated
              later on eligible general-audience pages, Kids Games (
              <code className="bg-slate-200/70 px-1 py-0.5 rounded font-mono text-[11px]">
                /kids-games
              </code>
              ) and under-18/minor privacy protections described in Section 5 remain strictly
              enforced.
            </p>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-slate-900">
              Google Analytics 4 ({GA_MEASUREMENT_ID}) &amp; Your Consent Choice
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              We use privacy-configured Google Analytics 4 with Consent Mode v2 (production host
              only) to measure aggregated page visits and tool usage (such as template previews, PDF
              downloads, practice starts/completions, and coarse viewport device category:{' '}
              <em>mobile</em>, <em>tablet</em>, or <em>desktop</em>). We never transmit student
              marked answers, answer keys, emails, names, roll numbers, or local PDF/image files to
              Google Analytics. Browser Global Privacy Control (GPC) and Do Not Track (DNT) signals
              are respected automatically, GA4 is completely disabled on all{' '}
              <code className="bg-slate-200/70 px-1 py-0.5 rounded font-mono text-[11px]">
                /kids-games
              </code>{' '}
              routes, and analytics is disabled by default for users who indicate they are under 18.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs font-semibold text-slate-700">
                Current browser preference:{' '}
                <strong className={analyticsAllowed ? 'text-[#15803D]' : 'text-slate-900'}>
                  {analyticsAllowed ? 'Analytics Enabled' : 'Analytics Opted Out'}
                </strong>
              </span>
              <button
                type="button"
                onClick={handleToggleAnalyticsConsent}
                className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-xs rounded-lg transition-colors cursor-pointer"
              >
                {analyticsAllowed ? 'Opt Out of Analytics' : 'Enable Analytics'}
              </button>
            </div>
          </div>
        </section>

        {/* 5. Children's & Under-18 Privacy (DPDP Act Preparation) */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              5. Children&apos;s &amp; Under-18 Privacy (DPDP Act Preparation)
            </h2>
          </div>
          <p>
            Many students preparing for school, NEET, JEE, or entrance exams are under 18 years of
            age. In preparation for India&apos;s Digital Personal Data Protection (DPDP) Act, 2023:
          </p>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>No Account Required:</strong> Under-18 learners can use OMR Creator, Templates,
              PYQ Practice, CBT Practice, and Mock Tests in Guest Mode without providing an email
              address or personal profile.
            </li>
            <li>
              <strong>Parental / Guardian Consent Flow for Accounts:</strong> During account sign-up
              and in{' '}
              <a
                href="https://omrwallah.in/settings"
                onClick={(e) => handleLinkClick(e, 'settings')}
                className="text-[#1E1B4B] font-bold hover:underline"
              >
                Settings
              </a>
              , users who indicate they are under 18 are asked to provide a parent/guardian name and
              contact email and confirm parental/guardian permission before creating a synced
              account.
            </li>
            <li>
              <strong>Ad-Free &amp; Tracking-Free Kids Games:</strong> All routes under{' '}
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                /kids-games
              </code>{' '}
              block Google Analytics loading completely, run 100% offline in the browser using local
              progress storage only, require zero login, and display zero advertisements.
            </li>
            <li>
              <strong>No Behavioral Tracking or Ads for Minors:</strong> When an under-18 profile is
              selected, optional Google Analytics is automatically opted out, and OMRWallah displays
              no behavioral advertising or profiling.
            </li>
            <li>
              <strong>Parent / Guardian Rights:</strong> A parent or guardian may review, withdraw
              consent for, or permanently delete a minor&apos;s account and associated data at any
              time via{' '}
              <a
                href="https://omrwallah.in/settings"
                onClick={(e) => handleLinkClick(e, 'settings')}
                className="text-[#1E1B4B] font-bold hover:underline"
              >
                Settings
              </a>{' '}
              or by emailing <strong>{OFFICIAL_EMAIL}</strong>.
            </li>
          </ul>
          <p className="text-xs text-slate-500">
            Transparency note: Current parental consent relies on self-declaration and parent email
            recording while formal DPDP verifiable parental consent rules and identity mechanisms
            continue to be finalized under Indian regulations.
          </p>
        </section>

        {/* 6. Data Retention & Self-Service Deletion */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              6. Data Retention, Controls &amp; Self-Service Deletion
            </h2>
          </div>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Browser-Local Data Retention:</strong> Data saved in{' '}
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                localStorage
              </code>{' '}
              and{' '}
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                sessionStorage
              </code>{' '}
              remains on your device until you clear it. Using{' '}
              <strong>Settings &rarr; Clear Local Browser Data</strong> erases your local sheets,
              practice attempts, bookmarks, downloads, and custom mock tests{' '}
              <strong>immediately</strong>.
            </li>
            <li>
              <strong>Signed-In Account &amp; Cloud Firestore Retention:</strong> Your Firebase
              Authentication account and Cloud Firestore documents (
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">users</code>,{' '}
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">omr_sheets</code>
              ,{' '}
              <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">
                test_results
              </code>
              ) are retained while your account remains active.
            </li>
            <li>
              <strong>Immediate Self-Service Account Deletion:</strong> Signed-in users can
              permanently delete their account and cloud records directly from{' '}
              <a
                href="https://omrwallah.in/settings"
                onClick={(e) => handleLinkClick(e, 'settings')}
                className="text-[#1E1B4B] font-bold hover:underline"
              >
                Settings
              </a>{' '}
              or{' '}
              <a
                href="https://omrwallah.in/profile"
                onClick={(e) => handleLinkClick(e, 'profile')}
                className="text-[#1E1B4B] font-bold hover:underline"
              >
                Profile
              </a>
              . Upon confirmation (and recent-login verification when required by Firebase Auth),
              your Firestore documents and Firebase Auth account are{' '}
              <strong>deleted immediately</strong>, and local browser data is cleared. Standard
              automated infrastructure backups managed by Google Cloud / Firebase rotate out
              automatically within their standard retention window (typically up to 30 days).
            </li>
            <li>
              <strong>Email Deletion Requests:</strong> You may also request deletion of your
              account or personal data by emailing <strong>{OFFICIAL_EMAIL}</strong> from your
              registered email address.
            </li>
          </ul>
          <div className="pt-1 flex flex-wrap gap-2.5">
            <a
              href="https://omrwallah.in/settings"
              onClick={(e) => handleLinkClick(e, 'settings')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1E1B4B] hover:bg-[#0F172A] text-white font-bold text-xs rounded-xl transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Manage Privacy &amp; Delete Data in Settings</span>
            </a>
          </div>
        </section>

        {/* 7. Grievance Redressal & Contact */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              7. Grievance Redressal &amp; Privacy Contact
            </h2>
          </div>
          <p>
            For any privacy questions, personal data correction or deletion requests, parental
            consent withdrawal, copyright complaints, or platform grievances regarding{' '}
            <strong>https://omrwallah.in/</strong>, please contact our Grievance &amp; Privacy Desk:
          </p>
          <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-start gap-3 text-xs text-slate-800">
            <Clock className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
            <div>
              <strong className="font-extrabold text-slate-900">Grievance Response Timelines:</strong>{' '}
              Complaints and privacy requests received at <strong>{OFFICIAL_EMAIL}</strong> are{' '}
              <strong>acknowledged within 24 hours</strong> and{' '}
              <strong>resolved within 15 days</strong> from the date of receipt.
            </div>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-slate-500 uppercase block">
                Official Privacy &amp; Grievance Email
              </span>
              <a
                href={`mailto:${OFFICIAL_EMAIL}`}
                className="text-sm sm:text-base font-extrabold text-[#1E1B4B] hover:underline"
              >
                {OFFICIAL_EMAIL}
              </a>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="https://omrwallah.in/copyright-policy"
                onClick={(e) => handleLinkClick(e, 'copyright-policy')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 text-[#1E1B4B] border border-slate-300 font-bold text-xs rounded-xl transition-colors"
              >
                <span>Copyright Policy</span>
              </a>
              <a
                href="https://omrwallah.in/contact"
                onClick={(e) => handleLinkClick(e, 'contact')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-xl transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Visit Contact Page</span>
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
