import React, { useState } from 'react';
import {
  Shield,
  Cookie,
  Camera,
  Database,
  UserCheck,
  Mail,
  ExternalLink,
  FileText,
  Server,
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
    <div className="bg-slate-50 min-h-screen">
      {/* Header Banner */}
      <section className="bg-gradient-to-br from-[#0b132b] via-[#101b3b] to-blue-950 text-white py-12 sm:py-14 border-b border-slate-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-sky-300 text-xs font-extrabold uppercase tracking-wider">
            <Shield className="w-3.5 h-3.5" />
            <span>Privacy &amp; Data Transparency</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            Privacy Policy
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
            Effective Date: October 1, 2025 &bull; Last Updated: November 18, 2026 &bull; Website:{' '}
            <strong className="text-white">https://omrwallah.in/</strong>
          </p>
        </div>
      </section>

      {/* Policy Document */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
        {/* 1. Overview & Website Usage */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2 className="text-lg sm:text-xl font-black text-slate-900">
            1. Introduction &amp; Website Usage
          </h2>
          <p>
            Welcome to <strong>OMRWallah</strong> (<span className="font-mono text-slate-800">https://omrwallah.in/</span>). This Privacy Policy explains how information is handled when you use our OMR Sheet Creator, Template Gallery, Online OMR Practice Simulator, and Optical Camera Scanner.
          </p>
          <p>
            <strong>Guest Access Without Registration:</strong> You can design custom A4 OMR sheets, download print-ready PDFs, and practice online without creating an account or submitting personal identification details.
          </p>
          <p>
            <strong>Website Hosting &amp; Privacy-Safe Analytics:</strong> OMRWallah uses privacy-configured Google Analytics 4 (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">{GA_MEASUREMENT_ID}</code>) with advertising signals disabled to understand aggregated page visits and non-personal tool interactions (such as PDF downloads, template selections, and practice sessions). Standard web hosting infrastructure also processes basic technical request data (such as IP address, browser user-agent, requested URL path, and timestamp) strictly to deliver web pages and maintain platform security.
          </p>
        </section>

        {/* 2. Cookies, Local Storage & User-Generated OMR Data */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              2. Browser Local Storage &amp; User-Generated OMR Data
            </h2>
          </div>

          <div className="space-y-3">
            <p>
              To provide a fast, responsive experience without requiring a login, OMRWallah uses your web browser&apos;s first-party <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">localStorage</code> to save your work directly on your device:
            </p>
            <ul className="list-disc list-inside space-y-1.5 text-slate-700">
              <li>
                <strong>Saved OMR Sheet Configurations (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">omrwallah_saved_sheets</code>):</strong> Custom question counts, column layouts, header titles, and roll number settings you create in the OMR Creator.
              </li>
              <li>
                <strong>Practice &amp; Scanner Answer Keys (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">omrwallah_custom_answer_key</code>, <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">omrwallah_scan_key_*</code>):</strong> Official answer keys you enter to evaluate your practice or scanned sheets.
              </li>
              <li>
                <strong>Evaluated Test Scorecards (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">omrwallah_test_results</code>):</strong> Your marked bubble responses, scores, and accuracy breakdowns from completed practice tests.
              </li>
              <li>
                <strong>Workspace Preferences (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">omrwallah_app_settings</code>):</strong> Display preferences, default marking schemes, and scanner sensitivity settings.
              </li>
            </ul>
            <p>
              Data stored in <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">localStorage</code> stays on your device browser and is not transmitted to our servers unless you voluntarily sign in to synchronize your workspace.
            </p>
          </div>
        </section>

        {/* 3. Third-Party Services Actually Integrated (Firebase) */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              3. Integrated Third-Party Services (Google Firebase)
            </h2>
          </div>

          <p>
            If you choose to register or sign in to an account to sync your OMR sheets and test results across devices, OMRWallah integrates the following Google Firebase services (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">omrwallah.firebaseapp.com</code>):
          </p>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Firebase Authentication:</strong> Manages user sign-in via Email/Password or Google Sign-In. It stores your email address, display name, authentication tokens, and unique Firebase User ID (UID).
            </li>
            <li>
              <strong>Cloud Firestore Database:</strong> Stores your account profile (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">users</code> collection), saved OMR sheet layouts (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">omr_sheets</code> collection), and evaluated test scorecards (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">test_results</code> collection).
            </li>
          </ul>
          <p>
            Our Cloud Firestore security rules enforce strict owner-level access (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">request.auth.uid == userId</code>) so your private profile and test history cannot be accessed by other users.
          </p>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-slate-900">
              Google Analytics 4 &amp; Your Consent Choice
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              We use Google Analytics 4 (<code className="bg-white px-1 py-0.5 rounded font-mono border border-slate-200">{GA_MEASUREMENT_ID}</code>) with Google Consent Mode v2 and ad personalization disabled. We never send student answers, answer keys, emails, names, roll numbers, or uploaded OMR sheet images to Google Analytics. Browser Global Privacy Control (GPC) and Do Not Track (DNT) signals are respected automatically.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs font-semibold text-slate-700">
                Current browser preference:{' '}
                <strong className={analyticsAllowed ? 'text-emerald-700' : 'text-slate-900'}>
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

        {/* 4. Camera Permissions & Local Image Processing */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              4. Camera Permissions &amp; Client-Side OMR Image Processing
            </h2>
          </div>
          <p>
            When you use the <strong>Scan OMR</strong> tool (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">/scan</code>), your browser may ask for permission to access your camera (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">navigator.mediaDevices.getUserMedia</code>) or allow you to select an image file from your device.
          </p>
          <p>
            <strong>100% In-Browser Processing:</strong> All camera frames and uploaded OMR sheet images are analyzed locally inside your browser using HTML5 Canvas pixel darkness detection. OMRWallah does <strong>not</strong> upload, transmit, or store raw camera video streams or uploaded OMR sheet photographs on any remote server.
          </p>
        </section>

        {/* 5. Google AdSense & Advertising Cookies Disclosure */}
        <section className="bg-white border-2 border-blue-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Cookie className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              5. Google AdSense &amp; Advertising Cookies Disclosure
            </h2>
          </div>

          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 font-medium">
            <strong>Current Advertising Status:</strong> Google AdSense and third-party advertisements are <strong>not currently active</strong> on OMRWallah. No advertising cookies are currently being set by this website. The disclosures below explain how advertising cookies will operate if and when Google AdSense or third-party advertising services are enabled in the future.
          </div>

          <p>
            To support the free availability of our educational tools, OMRWallah may enable <strong>Google AdSense</strong> in the future. If and when advertising services are activated on <strong>https://omrwallah.in/</strong>, the following practices and user controls will apply:
          </p>

          <ul className="list-disc list-inside space-y-2.5 text-slate-700">
            <li>
              <strong>Third-Party Vendor Cookies:</strong> Third-party vendors, including Google, use cookies (such as Google advertising and DoubleClick cookies) to serve ads based on a user&apos;s prior visits to this website or other websites on the Internet.
            </li>
            <li>
              <strong>Ad Personalization:</strong> Google&apos;s use of advertising cookies enables Google and its partners to serve relevant ads to users based on their visit to OMRWallah and/or other sites on the Internet.
            </li>
            <li>
              <strong>Opting Out of Personalized Google Ads:</strong> Users may opt out of personalized advertising at any time by visiting{' '}
              <a
                href="https://adssettings.google.com/authenticated"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>Google Ads Settings</span>
                <ExternalLink className="w-3 h-3" />
              </a>{' '}
              (or{' '}
              <a
                href="https://www.google.com/settings/ads"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>www.google.com/settings/ads</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              ).
            </li>
            <li>
              <strong>Third-Party Advertising Opt-Out:</strong> Users can also opt out of third-party vendors&apos; use of cookies for personalized advertising by visiting{' '}
              <a
                href="https://www.aboutads.info/choices/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>www.aboutads.info/choices</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              .
            </li>
            <li>
              <strong>Google Partner Sites Policy:</strong> For more details on how Google uses data when you use partner sites or apps, please visit{' '}
              <a
                href="https://policies.google.com/technologies/partner-sites"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>How Google uses information from sites or apps that use our services</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              .
            </li>
          </ul>
        </section>

        {/* 6. Your Data Controls & Deletion */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              6. Your Data Controls &amp; Deletion Rights
            </h2>
          </div>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Deleting Saved Sheets &amp; Test Results:</strong> You can delete any saved OMR sheet or test result directly from the <em>Saved Sheets</em>, <em>My Tests</em>, or <em>Results</em> pages.
            </li>
            <li>
              <strong>Clearing Local Storage:</strong> You can clear all browser-stored OMR data at any time from the <em>Settings</em> page or through your browser&apos;s site data settings.
            </li>
            <li>
              <strong>Account Removal:</strong> Registered users may request deletion of their Firebase Authentication account and stored Firestore documents by emailing us at <strong>{OFFICIAL_EMAIL}</strong> from their registered email address.
            </li>
          </ul>
        </section>

        {/* 7. Contact Information */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              7. Contact Us Regarding Privacy
            </h2>
          </div>
          <p>
            If you have any questions about this Privacy Policy or how data is handled on <strong>https://omrwallah.in/</strong>, please contact us at:
          </p>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-slate-500 uppercase block">Official Contact Email</span>
              <a
                href={`mailto:${OFFICIAL_EMAIL}`}
                className="text-sm sm:text-base font-extrabold text-blue-600 hover:underline"
              >
                {OFFICIAL_EMAIL}
              </a>
            </div>
            <a
              href="https://omrwallah.in/contact"
              onClick={(e) => handleLinkClick(e, 'contact')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Visit Contact Page</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
