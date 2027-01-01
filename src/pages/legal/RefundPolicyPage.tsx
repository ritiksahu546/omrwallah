import React from 'react';
import { testPassPriceLabel } from '../../lib/testPassOffer';
import {
  RotateCcw,
  CheckCircle2,
  XCircle,
  Mail,
  Clock,
  Ban,
  FileText,
  IndianRupee,
  Globe,
} from 'lucide-react';

interface RefundPolicyPageProps {
  onNavigate: (route: string) => void;
}

const OFFICIAL_EMAIL = 'omrwallah@gmail.com';

export const RefundPolicyPage: React.FC<RefundPolicyPageProps> = ({ onNavigate }) => {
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
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Billing &amp; Digital Delivery Policy</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Refund &amp; Cancellation Policy
          </h1>
          <p className="text-slate-600 text-xs sm:text-sm max-w-2xl leading-relaxed">
            Last Updated: January 2027 &bull; Website:{' '}
            <strong className="text-slate-900">https://omrwallah.in/</strong> &bull; Digital
            Products: Exam Planner PDF (Basic ₹79 / Complete ₹149) &bull; Test Pass (Teaching {testPassPriceLabel('teaching')} / All Govt {testPassPriceLabel('all-govt')}, 6 months) &bull; Handwritten Notes (CTET Paper 1 ₹149)
          </p>
        </div>
      </section>

      {/* Main Document */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
        {/* Product & Instant Delivery Summary */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <IndianRupee className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              1. Digital Product &amp; Instant Delivery
            </h2>
          </div>
          <p>
            OMRWallah ke core online OMR practice tools, blank templates aur har exam ka 1 demo
            paper (free registration ke baad) muft hain. Paid digital products me{' '}
            <strong>Exam Planner digital PDF</strong> aur full PYQ/CBT access ke liye{' '}
            <strong>Test Pass</strong> (Teaching {testPassPriceLabel('teaching')} / All Govt {testPassPriceLabel('all-govt')}, 6 months, one-time payment,
            koi auto-renewal nahi) uplabdh hain. Exam Planner plans:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Basic Plan
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">₹79</div>
              <p className="text-xs text-slate-600 mt-1">
                Digital PDF — payment successful hote hi turant download.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200">
              <div className="text-xs font-bold uppercase tracking-wider text-[#1E1B4B]">
                Complete Plan
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">₹149</div>
              <p className="text-xs text-slate-700 mt-1">
                Digital PDF — payment successful hote hi turant download.
              </p>
            </div>
          </div>
          <p className="pt-1">
            Kyunki yeh ek <strong>digital downloadable PDF</strong> hai, successful payment ke
            baad iski delivery <strong>turant (instant)</strong> hoti hai.
          </p>
        </section>

        {/* When Refund Is Eligible */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              2. Refund Kab Milega (Eligible Cases)
            </h2>
          </div>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>Payment kat gaya, PDF download nahi hui:</strong> Agar aapke account se paise
              kat gaye hain lekin technical wajah se PDF download nahi hua aur hamari team{' '}
              <strong>48 ghante</strong> ke andar problem fix nahi kar paati, to aapko{' '}
              <strong>poora refund (100%)</strong> diya jayega.
            </li>
            <li>
              <strong>Dohra (duplicate) payment:</strong> Agar ek hi order ke liye galti se do baar
              payment kat gaya hai, to extra kata hua amount refund kar diya jayega.
            </li>
            <li>
              <strong>Galat amount kata:</strong> Agar plan ki keemat (Basic ₹79 / Complete ₹149) se
              zyada amount kat gaya hai, to <strong>fark (difference)</strong> ka refund kiya
              jayega.
            </li>
            <li>
              <strong>Test Pass payment kat gaya, pass active nahi hua:</strong> Agar Test Pass
              ka payment successful hai lekin pass activate nahi hua aur hamari team{' '}
              <strong>48 ghante</strong> ke andar access theek nahi kar paati, to{' '}
              <strong>poora refund (100%)</strong> diya jayega. Duplicate Test Pass payment par
              extra amount bhi refund hoga.
            </li>
          </ul>
        </section>

        {/* When Refund Is Not Eligible */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <XCircle className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              3. Refund Kab Nahi Milega (Non-Eligible Cases)
            </h2>
          </div>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              <strong>PDF download ho chuka hai:</strong> Ek baar digital PDF successfully download
              ho jaane ke baad refund nahi diya jayega.
            </li>
            <li>
              <strong>Exam date nikal gayi hai:</strong> Exam date nikal jaane ya study plan use na
              karne ke kaaran refund manzoor nahi hoga.
            </li>
            <li>
              <strong>Handwritten Notes payment kat gaya, PDF nahi mili:</strong> CTET Paper 1
              Handwritten Notes (₹149, Hindi + English PDF) ka payment successful hai lekin
              download nahi mil raha aur hamari team <strong>48 ghante</strong> ke andar access
              theek nahi kar paati, to <strong>poora refund (100%)</strong> diya jayega.
              Duplicate payment par extra amount bhi refund hoga.
            </li>
            <li>
              <strong>Test Pass use ho chuka hai:</strong> Ek baar Test Pass activate hokar paid
              papers ka access mil jaane ke baad, sirf mann badalne ya exam date nikal jaane par
              refund nahi diya jayega.
            </li>
          </ul>
        </section>

        {/* Cancellation Policy */}
        <section className="bg-amber-50/80 border border-amber-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Ban className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              4. Cancellation Policy
            </h2>
          </div>
          <p>
            Exam Planner ek <strong>instant digital PDF product</strong> hai jo payment ke turant
            baad deliver ho jata hai. Isliye order confirm hone ke baad{' '}
            <strong>cancellation uplabdh nahi hai</strong>. Sirf upar diye gaye refund rules ke
            antargat hi refund request li jaati hai.
          </p>
        </section>

        {/* How to Request a Refund */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              5. Refund Kaise Mangein &amp; Timeline
            </h2>
          </div>
          <ul className="list-disc list-inside space-y-2 text-slate-700">
            <li>
              Payment date ke <strong>7 din ke andar</strong> hume email karein:{' '}
              <a
                href={`mailto:${OFFICIAL_EMAIL}?subject=Refund%20Request`}
                className="text-[#1E1B4B] font-extrabold hover:underline"
              >
                {OFFICIAL_EMAIL}
              </a>
            </li>
            <li>
              Email subject line rakhein: <strong className="text-slate-900">Refund Request</strong>
            </li>
            <li>
              Email me yeh details zaroor likhein: <strong>Payment ID / Transaction ID</strong> aur
              apna <strong>Mobile Number ya Email ID</strong> (jisse payment kiya gaya tha).
            </li>
          </ul>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-start gap-3 text-xs text-slate-800">
              <Clock className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
              <div>
                <strong className="block font-extrabold text-slate-900">Support Jawab</strong>
                Refund request ka jawab <strong>2–3 working days</strong> ke andar diya jayega.
              </div>
            </div>
            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-start gap-3 text-xs text-slate-800">
              <RotateCcw className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-extrabold text-slate-900">Approved Refund</strong>
                Approval ke baad refund <strong>usi payment method</strong> me{' '}
                <strong>5–7 working days</strong> ke andar aa jayega.
              </div>
            </div>
          </div>
        </section>

        {/* English Summary */}
        <section className="ow-card p-6 sm:p-8 space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              English Summary
            </h2>
          </div>
          <p>
            OMRWallah&apos;s paid products are the <strong>Exam Planner digital PDF</strong> (Basic:{' '}
            <strong>₹79</strong>, Complete: <strong>₹149</strong>) and the{' '}
            <strong>Test Pass</strong> for full PYQ/CBT access (Teaching:{' '}
            <strong>{testPassPriceLabel('teaching')}</strong>, All Govt:{' '}
            <strong>{testPassPriceLabel('all-govt')}</strong>, 6 months, one-time payment, no
            auto-renewal), and <strong>Handwritten Notes</strong> (CTET Paper 1,{' '}
            <strong>₹149</strong>, Hindi + English PDF),
            delivered <strong>instantly</strong> after successful payment. Because these are
            instant digital products, <strong>orders cannot be cancelled</strong> once completed.
          </p>
          <ul className="list-disc list-inside space-y-1.5 text-slate-700">
            <li>
              <strong>Refunds are granted</strong> if: (a) payment was deducted but the PDF could
              not be downloaded, or the Test Pass could not be activated, and the issue is not
              fixed within <strong>48 hours</strong> (full refund), (b) a{' '}
              <strong>duplicate payment</strong> occurred, or (c) an{' '}
              <strong>incorrect amount</strong> was charged (difference refunded).
            </li>
            <li>
              <strong>Refunds are not granted</strong> if the PDF has already been downloaded, if
              the Test Pass has been activated and used, or if the exam date has passed.
            </li>
            <li>
              <strong>How to request:</strong> Within <strong>7 days</strong> of payment, email{' '}
              <a
                href={`mailto:${OFFICIAL_EMAIL}?subject=Refund%20Request`}
                className="text-[#1E1B4B] font-bold hover:underline"
              >
                {OFFICIAL_EMAIL}
              </a>{' '}
              with subject <strong>&ldquo;Refund Request&rdquo;</strong>, your{' '}
              <strong>Payment ID</strong>, and your registered <strong>mobile number or email</strong>.
            </li>
            <li>
              <strong>Timelines:</strong> We respond within <strong>2–3 working days</strong>.
              Approved refunds are returned to the original payment method within{' '}
              <strong>5–7 working days</strong>.
            </li>
          </ul>
        </section>

        {/* Contact & Related Policy Links */}
        <section className="ow-card p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            6. Sampark (Contact)
          </h2>
          <p>
            Kisi bhi billing ya refund sawal ke liye hume email karein:{' '}
            <a
              href={`mailto:${OFFICIAL_EMAIL}`}
              className="text-[#1E1B4B] font-extrabold hover:underline"
            >
              {OFFICIAL_EMAIL}
            </a>{' '}
            ya hamare{' '}
            <a
              href="https://omrwallah.in/contact"
              onClick={(e) => handleLinkClick(e, 'contact')}
              className="text-[#1E1B4B] font-extrabold hover:underline"
            >
              omrwallah.in/contact
            </a>{' '}
            page par jayein.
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
              href="https://omrwallah.in/terms"
              onClick={(e) => handleLinkClick(e, 'terms')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-[#1E1B4B] border border-slate-200 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Terms &amp; Conditions</span>
            </a>
            <a
              href="https://omrwallah.in/contact"
              onClick={(e) => handleLinkClick(e, 'contact')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-[#1E1B4B] border border-slate-200 transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Contact Us</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
