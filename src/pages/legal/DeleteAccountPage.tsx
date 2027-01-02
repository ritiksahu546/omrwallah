import React from 'react';
import { Trash2, Mail, Clock, ShieldCheck, Database } from 'lucide-react';

interface DeleteAccountPageProps {
  onNavigate: (route: string) => void;
}

const OFFICIAL_EMAIL = 'omrwallah@gmail.com';

export const DeleteAccountPage: React.FC<DeleteAccountPageProps> = ({ onNavigate }) => {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen">
      <section className="bg-white border-b border-slate-200/80 py-10 sm:py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3.5">
          <div className="ow-kicker inline-flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5" />
            <span>Account &amp; Data Deletion</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Delete Your OMRWallah Account
          </h1>
          <p className="text-slate-600 text-xs sm:text-sm max-w-2xl leading-relaxed">
            Last Updated: January 2027 &bull; Website:{' '}
            <strong className="text-slate-900">https://omrwallah.in/</strong> &bull; App:
            OMRWallah (Android)
          </p>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Mail className="w-5 h-5 text-[#2463eb]" /> How to Request Account Deletion
          </h2>
          <p>
            You can ask us to delete your OMRWallah account and its associated data at any time,
            whether you use the website or the Android app. Send an email from the{' '}
            <strong>same email address you used to sign in</strong> to:
          </p>
          <p>
            <a
              href={`mailto:${OFFICIAL_EMAIL}?subject=${encodeURIComponent(
                'Delete my OMRWallah account'
              )}&body=${encodeURIComponent(
                'Hello OMRWallah team,\n\nPlease delete my OMRWallah account and its associated data.\n\nAccount email: (the email I signed in with)\n\nThank you.'
              )}`}
              className="inline-flex items-center gap-2 bg-[#2463eb] text-white font-bold px-5 py-3 rounded-xl"
            >
              <Mail className="w-4 h-4" /> Email {OFFICIAL_EMAIL}
            </a>
          </p>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>Use the subject line: &ldquo;Delete my OMRWallah account&rdquo;.</li>
            <li>Send the email from your registered account email so we can verify it is you.</li>
            <li>We may reply to confirm before deleting. No password is ever asked for.</li>
          </ol>
        </section>

        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Database className="w-5 h-5 text-[#2463eb]" /> What Will Be Deleted
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Your account profile (name and email linked to sign-in).</li>
            <li>Your saved OMR sheets, practice attempts, results and progress.</li>
            <li>Your active Test Pass / Notes access linked to the account.</li>
          </ul>
          <p>
            <strong>What may be kept:</strong> payment and invoice records (such as Razorpay order
            and payment IDs, amount and date) are retained as required for tax, accounting and
            fraud-prevention purposes. These records are not used for marketing and are not linked
            to an active account after deletion.
          </p>
          <p>
            Deleting your account is permanent. Active paid access ends with the account and cannot
            be restored; please think before requesting deletion during an active pass.
          </p>
        </section>

        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#2463eb]" /> How Long It Takes
          </h2>
          <p>
            We complete verified deletion requests within <strong>30 days</strong> of receiving
            your email, and confirm by reply once done. Backups, if any, are cleared in the normal
            backup cycle.
          </p>
        </section>

        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#2463eb]" /> More Information
          </h2>
          <p>
            Read our{' '}
            <a
              href="https://omrwallah.in/privacy-policy"
              onClick={(e) => handleLinkClick(e, 'privacy-policy')}
              className="font-bold text-[#2463eb]"
            >
              Privacy Policy
            </a>{' '}
            for how data is collected and used, or contact us at{' '}
            <a href={`mailto:${OFFICIAL_EMAIL}`} className="font-bold text-[#2463eb]">
              {OFFICIAL_EMAIL}
            </a>{' '}
            with any question about your data.
          </p>
        </section>
      </div>
    </div>
  );
};
