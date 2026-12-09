import React, { useState } from 'react';
import {
  Mail,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  ExternalLink,
  Copy,
  Check,
  Info,
} from 'lucide-react';

interface ContactPageProps {
  onNavigate: (route: string) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface PreparedDraft {
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
}

const OFFICIAL_EMAIL = 'omrwallah@gmail.com';

export const ContactPage: React.FC<ContactPageProps> = ({ onNavigate, showToast }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState('Technical Support');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [preparedDraft, setPreparedDraft] = useState<PreparedDraft | null>(null);
  const [emailCopied, setEmailCopied] = useState(false);
  const [draftCopied, setDraftCopied] = useState(false);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  const handleCopyOfficialEmail = async () => {
    try {
      await navigator.clipboard.writeText(OFFICIAL_EMAIL);
      setEmailCopied(true);
      showToast?.(`Copied ${OFFICIAL_EMAIL} to clipboard`, 'info');
      setTimeout(() => setEmailCopied(false), 2500);
    } catch {
      showToast?.(`Official Email: ${OFFICIAL_EMAIL}`, 'info');
    }
  };

  const buildMailtoHref = (draft: PreparedDraft) => {
    const mailSubject = encodeURIComponent(`[OMRWallah ${draft.category}] ${draft.subject}`);
    const mailBody = encodeURIComponent(
      `Name: ${draft.name}\nReply-To Email: ${draft.email}\nCategory: ${draft.category}\n\nMessage:\n${draft.message}`
    );
    return `mailto:${OFFICIAL_EMAIL}?subject=${mailSubject}&body=${mailBody}`;
  };

  const handlePrepareEmailDraft = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (!cleanName || cleanName.length < 2) {
      setFormError('Please enter your name (at least 2 characters).');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setFormError('Please enter a valid email address so we can reply to you.');
      return;
    }

    if (!cleanSubject || cleanSubject.length < 4) {
      setFormError('Please enter a clear subject line (at least 4 characters).');
      return;
    }

    if (!cleanMessage || cleanMessage.length < 15) {
      setFormError('Please enter at least 15 characters describing your question or feedback.');
      return;
    }

    const draft: PreparedDraft = {
      name: cleanName,
      email: cleanEmail,
      category,
      subject: cleanSubject,
      message: cleanMessage,
    };

    setPreparedDraft(draft);
    // Open the visitor's default email client with the pre-filled message
    window.location.href = buildMailtoHref(draft);
  };

  const handleCopyDraftText = async () => {
    if (!preparedDraft) return;
    const text = `To: ${OFFICIAL_EMAIL}\nSubject: [OMRWallah ${preparedDraft.category}] ${preparedDraft.subject}\nName: ${preparedDraft.name}\nEmail: ${preparedDraft.email}\n\n${preparedDraft.message}`;
    try {
      await navigator.clipboard.writeText(text);
      setDraftCopied(true);
      showToast?.('Formatted message copied! Paste it into your email app and send to omrwallah@gmail.com.', 'info');
      setTimeout(() => setDraftCopied(false), 3000);
    } catch {
      // ignore clipboard error
    }
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen">
      {/* Header Banner */}
      <section className="bg-white border-b border-slate-200/80 py-10 sm:py-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3.5">
          <div className="ow-kicker">
            <span>Contact &amp; Support</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Contact Us
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-2xl leading-relaxed">
            Have a question about OMR sheet generation, A4 PDF printing, online practice evaluation, or website policies? Reach us directly via our official contact email below.
          </p>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Official Email & Help Links */}
          <div className="lg:col-span-5 space-y-6">
            <div className="ow-card p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900">Official Contact Email</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                For technical support, template requests, bug reports, copyright/content removal
                notices, or privacy and grievance inquiries regarding https://omrwallah.in/, email
                us directly:
              </p>

              <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-950 leading-relaxed">
                <strong>Grievance &amp; Copyright Redressal SLA:</strong> Formal privacy,
                copyright removal, and user grievance notices sent to{' '}
                <strong>{OFFICIAL_EMAIL}</strong> are{' '}
                <strong>acknowledged within 24 hours</strong> and{' '}
                <strong>resolved within 15 days</strong>.
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
                    <Mail className="w-4 h-4 text-[#1E1B4B]" />
                    <span>Official Email</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyOfficialEmail}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 text-slate-700 hover:text-[#1E1B4B] border border-slate-300 text-[11px] font-bold transition-colors cursor-pointer"
                    title="Copy official email address"
                  >
                    {emailCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        <span className="text-[#15803D]">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Email</span>
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={`mailto:${OFFICIAL_EMAIL}`}
                  className="text-base sm:text-lg font-extrabold text-[#1E1B4B] hover:text-[#C2410C] hover:underline break-all inline-flex items-center gap-1.5"
                >
                  <span>{OFFICIAL_EMAIL}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>

                <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-200/80">
                  Clicking the email address above opens your device&apos;s default email application (such as Gmail, Outlook, or Apple Mail) addressed to <strong>{OFFICIAL_EMAIL}</strong>.
                </p>
              </div>

              <div className="p-4 bg-indigo-50/60 border border-indigo-200/80 rounded-xl space-y-1.5 text-xs text-slate-700">
                <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#1E1B4B] shrink-0" />
                  <span>Helpful Details to Include in Your Email</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-600">
                  <li>Question count &amp; template name (e.g., NEET 200Q, CTET 150Q)</li>
                  <li>Browser and device type (e.g., Chrome on Android / Windows)</li>
                  <li>Printer settings or screenshot if reporting an A4 PDF issue</li>
                </ul>
              </div>
            </div>

            {/* Quick Self-Help Links */}
            <div className="ow-card p-6 space-y-3">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#1E1B4B]" />
                <span>Quick Help &amp; Legal Pages</span>
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Common questions about A4 print settings, answer keys, and platform policies are answered on these pages:
              </p>
              <div className="space-y-2 pt-1 text-xs font-bold">
                <a
                  href="https://omrwallah.in/faq"
                  onClick={(e) => handleLinkClick(e, 'faq')}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-slate-800 hover:text-[#1E1B4B] border border-slate-200 transition-colors"
                >
                  <span>Frequently Asked Questions (FAQ)</span>
                  <span>→</span>
                </a>
                <a
                  href="https://omrwallah.in/about"
                  onClick={(e) => handleLinkClick(e, 'about')}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-slate-800 hover:text-[#1E1B4B] border border-slate-200 transition-colors"
                >
                  <span>About OMRWallah</span>
                  <span>→</span>
                </a>
                <a
                  href="https://omrwallah.in/privacy-policy"
                  onClick={(e) => handleLinkClick(e, 'privacy-policy')}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-slate-800 hover:text-[#1E1B4B] border border-slate-200 transition-colors"
                >
                  <span>Privacy Policy</span>
                  <span>→</span>
                </a>
                <a
                  href="https://omrwallah.in/terms"
                  onClick={(e) => handleLinkClick(e, 'terms')}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-slate-800 hover:text-[#1E1B4B] border border-slate-200 transition-colors"
                >
                  <span>Terms &amp; Conditions</span>
                  <span>→</span>
                </a>
                <a
                  href="https://omrwallah.in/copyright-policy"
                  onClick={(e) => handleLinkClick(e, 'copyright-policy')}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-slate-800 hover:text-[#1E1B4B] border border-slate-200 transition-colors"
                >
                  <span>Copyright &amp; Content Removal Policy</span>
                  <span>→</span>
                </a>
              </div>
            </div>
          </div>

          {/* Right Column: Honest Email Composer Helper */}
          <div className="lg:col-span-7">
            <div className="ow-card p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                    Compose an Email Inquiry
                  </h2>
                  <p className="text-xs text-slate-500">
                    Format your message below to open a pre-filled email draft to {OFFICIAL_EMAIL}.
                  </p>
                </div>
              </div>

              {/* Explicit Disclosure about Form Behavior */}
              <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>How This Form Works:</strong> This website does not use a backend mail server to transmit form submissions automatically. Clicking <strong>&ldquo;Open in Email App to Send&rdquo;</strong> formats your inquiry and opens your device&apos;s email application addressed to <strong>{OFFICIAL_EMAIL}</strong>, where you must click send to deliver your message.
                </div>
              </div>

              {preparedDraft && (
                <div className="p-4 bg-indigo-50/80 border border-indigo-200 rounded-2xl space-y-3 text-xs text-slate-800">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-extrabold text-sm text-slate-900">
                        Email Draft Prepared — Please Send via Your Email Application
                      </p>
                      <p className="text-slate-700 leading-relaxed">
                        Your message has <strong>not</strong> been delivered automatically by a server. If your email application did not open automatically, click <strong>Open Email App</strong> below or copy the formatted message and email it directly to <strong>{OFFICIAL_EMAIL}</strong>.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <a
                      href={buildMailtoHref(preparedDraft)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold rounded-xl shadow-xs transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Open Email App ({OFFICIAL_EMAIL})</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyDraftText}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 font-bold rounded-xl border border-slate-300 cursor-pointer"
                    >
                      {draftCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Copied Message Text!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Formatted Message</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {formError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handlePrepareEmailDraft} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-bold text-slate-700 mb-1">
                      Your Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Rahul Sharma"
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
                    />
                  </div>

                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-bold text-slate-700 mb-1">
                      Your Email Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-category" className="block text-xs font-bold text-slate-700 mb-1">
                      Inquiry Category
                    </label>
                    <select
                      id="contact-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B] font-medium text-slate-800"
                    >
                      <option value="Technical Support">Technical Support &amp; Bug Report</option>
                      <option value="OMR Creator & PDF Printing">OMR Creator &amp; PDF Printing</option>
                      <option value="Online Practice, PYQ, CBT & Mock Tests">Online Practice, PYQ, CBT &amp; Mock Tests</option>
                      <option value="Copyright / Content Removal / Grievance">Copyright / Content Removal / Grievance</option>
                      <option value="Privacy & Data Deletion Request">Privacy &amp; Data Deletion Request</option>
                      <option value="Custom Template Request">Custom Exam Template Request</option>
                      <option value="General Feedback">General Feedback</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contact-subject" className="block text-xs font-bold text-slate-700 mb-1">
                      Subject <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="contact-subject"
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="e.g., Custom 120Q State PSC layout question"
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-message" className="block text-xs font-bold text-slate-700 mb-1">
                    Message / Details <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe your question, custom OMR requirement, or feedback in detail..."
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                  <p className="text-[11px] text-slate-500">
                    Read our{' '}
                    <a
                      href="https://omrwallah.in/privacy-policy"
                      onClick={(e) => handleLinkClick(e, 'privacy-policy')}
                      className="text-[#1E1B4B] font-bold hover:underline"
                    >
                      Privacy Policy
                    </a>{' '}
                    for information on how we handle support emails.
                  </p>
                  <button
                    type="submit"
                    className="px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-xs sm:text-sm rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Open in Email App to Send</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
