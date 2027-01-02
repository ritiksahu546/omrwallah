import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Download, Eye, Info, Loader2, X } from 'lucide-react';
import { trackOMREvent, trackPurchaseEvent } from '../utils/analytics';
import { APP_CHECKOUT_UNAVAILABLE_MESSAGE, isAndroidApp } from '../utils/appContext';
import { AuthModal } from '../components/common/AuthModal';
import { useAuth } from '../context/AuthContext';
import {
  PlannerDownloadItem,
  RazorpayPaymentFailedPayload,
  RazorpayPaymentSuccessPayload,
  createPlannerOrder,
  downloadPlannerProductPdf,
  getCurrentBuyerPrefill,
  loadPlannerOrderRef,
  loadRazorpayCheckoutScript,
  requestPlannerDownloadLinks,
  savePlannerOrderRef,
  verifyPlannerPayment,
} from '../services/examPlannerPaymentService';

interface NotesPageProps {
  onNavigate: (route: string) => void;
}

const BTN =
  'inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] font-[650] text-[#15233e] transition-[border-color,background-color] duration-150 hover:border-[#9eb8f4] hover:bg-[#f9fbff] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const PRIMARY_BTN =
  'inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-[15px] py-[10px] font-[650] text-white transition-[border-color,background-color] duration-150 hover:border-[#1647bf] hover:bg-[#1647bf] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const NOTES_PLAN_ID = 'ctet-paper-1-notes' as const;
const PENDING_CHECKOUT_KEY = 'omr_pending_checkout';
const SAMPLE_HINDI = '/notes/ctet-paper1-notes-sample-hindi.pdf';
const SAMPLE_ENGLISH = '/notes/ctet-paper1-notes-sample-english.pdf';

const CARDS = [
  {
    title: 'CTET Paper 1 Notes',
    desc: 'CDP + Pedagogy + Content',
    price: '₹149',
    live: true,
    syllabus: 'CDP, Hindi, English, Maths, EVS — 5 subject',
    chapters: '50 chapter · 780 MCQ · Hindi 306 page + English 311 page',
  },
  {
    title: 'CTET Paper 2 Notes',
    desc: 'CDP + Subject Pedagogy',
    price: '₹149',
    live: false,
    syllabus: 'CDP + chuna hua subject (Maths/Science ya Social Science)',
    chapters: 'Chapter-wise · har chapter ke baad MCQ + hal',
  },
  {
    title: 'MP TET Notes',
    desc: 'Varg 2 + Varg 3',
    price: '₹149',
    live: false,
    syllabus: 'Varg 2 + Varg 3 ke mukhya vishay',
    chapters: 'Chapter-wise · har chapter ke baad MCQ + hal',
  },
];

export const NotesPage: React.FC<NotesPageProps> = ({ onNavigate }) => {
  const { user, loading: authLoading } = useAuth();
  const inApp = isAndroidApp();
  const [modal, setModal] = useState<'sample' | null>(null);
  const [sampleTitle, setSampleTitle] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [checkoutStage, setCheckoutStage] = useState<'idle' | 'creating' | 'verifying'>('idle');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'info' | 'success'; message: string } | null>(null);
  const [downloads, setDownloads] = useState<PlannerDownloadItem[]>([]);
  const [orderRef, setOrderRef] = useState<{ orderId: string; paymentId: string } | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [recoveryOrderId, setRecoveryOrderId] = useState('');
  const [recoveryPaymentId, setRecoveryPaymentId] = useState('');
  const [recovering, setRecovering] = useState(false);
  const checkoutInFlightRef = useRef(false);
  const pendingResumeRef = useRef(false);
  const downloadRef = useRef<HTMLDivElement | null>(null);

  const openSample = (title: string) => {
    trackOMREvent('sample_viewed', { item_id: 'handwritten_notes', item_name: title, source: 'notes_page' });
    setSampleTitle(title);
    setModal('sample');
  };

  // Pehle kharida ho to download button wapas dikhao (order/payment ref local).
  useEffect(() => {
    const ref = loadPlannerOrderRef(NOTES_PLAN_ID);
    if (!ref) return;
    setOrderRef({ orderId: ref.orderId, paymentId: ref.paymentId });
    setRecoveryOrderId(ref.orderId);
    setRecoveryPaymentId(ref.paymentId);
    void requestPlannerDownloadLinks({ orderId: ref.orderId, paymentId: ref.paymentId }).then((links) => {
      if (links.ok) setDownloads(links.downloads);
    });
  }, []);

  // Login par server se entitlement check: Play tester email ho to Notes
  // download button bina order/payment ke dikhega (server hi verify karta hai).
  useEffect(() => {
    if (!user) return;
    let alive = true;
    void requestPlannerDownloadLinks({}).then((links) => {
      if (alive && links.ok && links.planId === NOTES_PLAN_ID) {
        setDownloads(links.downloads);
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, [user]);

  useEffect(() => {
    if (downloads.length > 0) {
      downloadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [downloads.length]);

  // Login ke baad pending notes checkout auto-resume (15 min, ek baar).
  useEffect(() => {
    if (!user || pendingResumeRef.current) return;
    let pending: { product?: string; planId?: string; ts?: number } | null = null;
    try {
      const raw = sessionStorage.getItem(PENDING_CHECKOUT_KEY);
      pending = raw ? JSON.parse(raw) : null;
    } catch {
      pending = null;
    }
    if (!pending || pending.product !== 'handwritten-notes' || pending.planId !== NOTES_PLAN_ID) return;
    if (!pending.ts || Date.now() - pending.ts > 15 * 60 * 1000) {
      try { sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* ignore */ }
      return;
    }
    pendingResumeRef.current = true;
    try { sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* ignore */ }
    void handleBuy({ skipAuthGate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleBuy = async (options?: { skipAuthGate?: boolean }) => {
    if (inApp) {
      setFeedback({ type: 'info', message: APP_CHECKOUT_UNAVAILABLE_MESSAGE });
      return;
    }
    if (checkoutInFlightRef.current) return;
    if (!options?.skipAuthGate) {
      trackOMREvent('checkout_started', {
        item_id: 'ctet_paper_1_notes',
        item_name: 'CTET Paper 1 Handwritten Notes',
        value: 149,
        currency: 'INR',
        method: 'razorpay',
        source_page: 'notes',
        action_type: user ? 'logged_in' : 'guest_login_required',
      });
    }
    if (!options?.skipAuthGate && !user) {
      if (authLoading) {
        setFeedback({ type: 'info', message: 'Ek second, login check ho raha hai...' });
        return;
      }
      try {
        sessionStorage.setItem(
          PENDING_CHECKOUT_KEY,
          JSON.stringify({ product: 'handwritten-notes', planId: NOTES_PLAN_ID, ts: Date.now() })
        );
      } catch { /* storage fail par bhi modal khulega */ }
      setFeedback({
        type: 'info',
        message: 'CTET Paper 1 Notes lene ke liye pehle free login karein — login ke baad checkout wahi se shuru hoga.',
      });
      setAuthModalOpen(true);
      return;
    }
    try { sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* ignore */ }

    trackOMREvent('begin_checkout', {
      item_id: 'ctet_paper_1_notes',
      item_name: 'CTET Paper 1 Handwritten Notes',
      value: 149,
      currency: 'INR',
      method: 'razorpay',
      source_page: 'notes',
    });
    checkoutInFlightRef.current = true;
    setCheckoutStage('creating');
    setFeedback(null);
    const release = () => {
      checkoutInFlightRef.current = false;
      setCheckoutStage('idle');
    };

    try {
      const [orderResult, sdkLoaded] = await Promise.all([
        createPlannerOrder(NOTES_PLAN_ID),
        loadRazorpayCheckoutScript(),
      ]);
      if (!orderResult.ok) {
        setFeedback({ type: 'error', message: 'userMessage' in orderResult ? orderResult.userMessage : 'Payment shuru karne mein dikkat aayi.' });
        release();
        return;
      }
      if (!sdkLoaded || typeof window === 'undefined' || typeof window.Razorpay !== 'function') {
        setFeedback({
          type: 'error',
          message: 'Razorpay checkout load nahi ho paaya. Kripya internet/ad-blocker check karke dobara koshish karein.',
        });
        release();
        return;
      }
      const rzp = new window.Razorpay({
        key: orderResult.keyId,
        amount: orderResult.amount,
        currency: orderResult.currency,
        name: 'OMRWallah',
        description: orderResult.planName,
        order_id: orderResult.orderId,
        prefill: getCurrentBuyerPrefill(),
        notes: { product: 'handwritten-notes', planId: orderResult.planId },
        theme: { color: '#235ee8' },
        modal: {
          ondismiss: () => {
            trackOMREvent('payment_cancelled', {
              item_id: 'ctet_paper_1_notes',
              item_name: 'CTET Paper 1 Handwritten Notes',
              value: 149,
              currency: 'INR',
              method: 'razorpay',
              source_page: 'notes',
            });
            setFeedback({ type: 'info', message: 'Payment cancel ho gaya hai, paise nahi kate. Dobara try kar sakte hain.' });
            release();
          },
        },
        handler: (response: RazorpayPaymentSuccessPayload) => {
          void (async () => {
            setCheckoutStage('verifying');
            const verifyRes = await verifyPlannerPayment({ payment: response, planId: NOTES_PLAN_ID });
            if (!verifyRes.ok) {
              setFeedback({
                type: 'error',
                message: `${'userMessage' in verifyRes ? verifyRes.userMessage : 'Payment verify nahi ho saka.'} Payment ID: ${response?.razorpay_payment_id || ''}`,
              });
              release();
              return;
            }
            trackPurchaseEvent({
              orderId: verifyRes.orderId,
              value: verifyRes.amount ? verifyRes.amount / 100 : 149,
              currency: 'INR',
              item_id: 'ctet_paper_1_notes',
              item_name: verifyRes.planName,
              method: 'razorpay',
              source_page: 'notes',
            });
            savePlannerOrderRef({
              orderId: verifyRes.orderId,
              planId: NOTES_PLAN_ID,
              paymentId: verifyRes.paymentId,
            });
            setOrderRef({ orderId: verifyRes.orderId, paymentId: verifyRes.paymentId });
            setRecoveryOrderId(verifyRes.orderId);
            setRecoveryPaymentId(verifyRes.paymentId);
            setDownloads(Array.isArray(verifyRes.downloads) ? verifyRes.downloads : []);
            setFeedback({
              type: verifyRes.downloads?.length ? 'success' : 'info',
              message: verifyRes.message,
            });
            release();
            if (!verifyRes.downloads?.length) {
              const links = await requestPlannerDownloadLinks({
                orderId: verifyRes.orderId,
                paymentId: verifyRes.paymentId,
              });
              if (links.ok) {
                setDownloads(links.downloads);
                setFeedback({ type: 'success', message: links.message });
              }
            }
          })();
        },
      });
      rzp.on('payment.failed', (failure: RazorpayPaymentFailedPayload) => {
        trackOMREvent('payment_failed', {
          item_id: 'ctet_paper_1_notes',
          item_name: 'CTET Paper 1 Handwritten Notes',
          value: 149,
          currency: 'INR',
          method: 'razorpay',
          failure_reason: String(failure?.error?.code || 'payment_failed').slice(0, 40),
          source_page: 'notes',
        });
        setFeedback({ type: 'error', message: 'Payment poora nahi ho saka. Kripya dobara koshish karein.' });
        release();
      });
      rzp.open();
    } catch {
      setFeedback({ type: 'error', message: 'Checkout kholne mein dikkat aayi. Kripya thodi der baad dobara koshish karein.' });
      release();
    }
  };

  const handleDownload = async (item: PlannerDownloadItem) => {
    if (downloadingKey) return;
    setDownloadingKey(item.productKey);
    try {
      const result = await downloadPlannerProductPdf({
        productKey: item.productKey,
        fileName: item.fileName,
        orderId: orderRef?.orderId,
        paymentId: orderRef?.paymentId,
      });
      if (result.ok) {
        trackOMREvent('paid_pdf_downloaded', {
          item_id: 'ctet_paper_1_notes',
          source: 'notes_download',
        });
        setFeedback({ type: 'success', message: `${item.label} download shuru ho gaya hai.` });
      } else {
        setFeedback({ type: 'error', message: 'userMessage' in result ? result.userMessage : 'PDF download karne mein dikkat aayi.' });
      }
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleRecovery = async () => {
    const orderId = recoveryOrderId.trim();
    const paymentId = recoveryPaymentId.trim();
    if (!paymentId) {
      setFeedback({ type: 'error', message: 'Sirf Payment ID darj karein. Order ID optional hai.' });
      return;
    }
    setRecovering(true);
    try {
      const links = await requestPlannerDownloadLinks({ orderId: orderId || undefined, paymentId });
      if (links.ok) {
        // Server Payment ID se resolved Order ID bhejta hai; wahi save karo
        // taaki download bhi bina Order ID diye chale.
        const resolvedOrderId = links.orderId || orderId;
        savePlannerOrderRef({ orderId: resolvedOrderId, planId: NOTES_PLAN_ID, paymentId });
        setOrderRef({ orderId: resolvedOrderId, paymentId });
        setRecoveryOrderId(resolvedOrderId);
        setDownloads(links.downloads);
        setFeedback({ type: 'success', message: links.message });
      } else {
        setFeedback({ type: 'error', message: 'userMessage' in links ? links.userMessage : 'Download access verify nahi ho saka.' });
      }
    } finally {
      setRecovering(false);
    }
  };

  return (
    <div className="bg-[#f3f6fb] text-[14px] leading-[1.5] text-[#15233e] [font-family:Inter,'Segoe_UI',Arial,sans-serif]">
      <div className="mx-auto w-[calc(100%-28px)] pb-[34px] pt-[25px] md:w-[calc(100%-36px)] min-[1001px]:w-[min(1320px,calc(100%-56px))]">
        <div className="mb-[18px] flex items-center gap-2 text-[12px] text-[#79879b]">
          <a
            href="/"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onNavigate('home');
              }
            }}
            className="font-semibold text-[#5876bb] hover:underline"
          >
            Home
          </a>
          <ChevronRight className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
          <span>हाथ की लिखाई वाले Notes</span>
        </div>

        <div className="mb-5 flex items-end justify-between gap-4 max-[720px]:flex-col max-[720px]:items-start">
          <div>
            <span className="mb-[7px] block text-[12px] font-[650] text-[#3570d8]">नया · CTET · MP TET</span>
            <h1 className="m-0 mb-[7px] text-[31px] font-bold leading-[1.15] tracking-[-1.1px] max-[720px]:text-[25px]">
              हाथ की लिखाई वाले Notes
            </h1>
            <p className="m-0 max-w-[780px] text-[14px] text-[#66758c]">
              शुद्ध हिंदी और शुद्ध English अलग-अलग PDF · Basic to Advance · उदाहरण · हर अध्याय के बाद MCQ और हल।
              {inApp ? 'CTET Paper 1 तैयार है — Hindi + English dono PDF.' : 'CTET Paper 1 तैयार है — ₹149 me Hindi + English dono PDF.'}
            </p>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mb-5 rounded-[11px] border px-[15px] py-[13px] text-[13px] ${
              feedback.type === 'success'
                ? 'border-[#bfe3c8] bg-[#effaf1] text-[#1d5c2e]'
                : feedback.type === 'error'
                  ? 'border-[#f3c2c2] bg-[#fff1f1] text-[#8a2323]'
                  : 'border-[#efdfaf] bg-[#fff9ed] text-[#7d5623]'
            }`}
          >
            {feedback.message}
          </div>
        )}

        {downloads.length > 0 && (
          <div ref={downloadRef} className="mb-5 rounded-[15px] border border-[#bfe3c8] bg-white p-[19px]">
            <h2 className="m-0 mb-2 text-[18px] font-bold">Aapke Notes taiyaar hain — download karein</h2>
            <p className="m-0 mb-4 text-[#66758c]">Har download server par verify hota hai — koi public link share nahi hota.</p>
            <div className="flex flex-wrap gap-2">
              {downloads.map((item) => (
                <button
                  key={item.productKey}
                  type="button"
                  disabled={downloadingKey !== null}
                  onClick={() => void handleDownload(item)}
                  className={PRIMARY_BTN}
                >
                  {downloadingKey === item.productKey ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
                  )}
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-[14px] min-[721px]:grid-cols-2 min-[1001px]:grid-cols-3">
          {CARDS.map(({ title, desc, price, live, syllabus, chapters }) => (
            <article
              key={title}
              className="flex min-h-[294px] flex-col gap-3 rounded-[15px] border border-[#dfe6ef] bg-white p-[19px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]"
            >
              <div className="flex items-center justify-between gap-2">
                {live ? (
                  <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#e7f6ec] px-2.5 py-1 text-[11px] font-bold text-[#1d5c2e]">Live — abhi milega</span>
                ) : (
                  <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#fff2dd] px-2.5 py-1 text-[11px] font-bold text-[#935c17]">Coming Soon</span>
                )}
                <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#f1f4f8] px-2.5 py-1 text-[11px] font-bold text-[#53647c]">हिंदी + English</span>
              </div>
              <button type="button" onClick={() => openSample(title)} aria-label={`${title} sample preview dekhen`} className="block overflow-hidden rounded-[10px] border border-[#e3d9b8] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff]">
                <img src="/images/notes/notes-page.webp" alt={`${title} sample page preview`} className="block h-[150px] w-full object-cover object-top" loading="lazy" decoding="async" />
                <span className="block bg-[#fffdf3] px-3 py-2 text-left text-[12px] font-bold text-[#1647bf]">Sample preview — tap karke bada dekhen</span>
              </button>
              <h3 className="m-0 text-[18px] font-bold leading-[1.35]">{title}</h3>
              <p className="m-0 text-[#66758c]">{desc}</p>
              <dl className="m-0 grid gap-[6px] rounded-[9px] bg-[#f6f8fc] p-[11px] text-[12.5px] leading-[1.45]">
                <div className="flex gap-2"><dt className="w-[74px] shrink-0 font-bold text-[#15233e]">Bhasha</dt><dd className="m-0 text-[#516078]">शुद्ध हिंदी + शुद्ध English, alag PDF</dd></div>
                <div className="flex gap-2"><dt className="w-[74px] shrink-0 font-bold text-[#15233e]">Syllabus</dt><dd className="m-0 text-[#516078]">{syllabus}</dd></div>
                <div className="flex gap-2"><dt className="w-[74px] shrink-0 font-bold text-[#15233e]">Chapters</dt><dd className="m-0 text-[#516078]">{chapters}</dd></div>
              </dl>
              {!inApp && <div className="text-[26px] font-extrabold">{price}</div>}
              <div className="mt-auto flex gap-2 pt-[5px]">
                <button type="button" onClick={() => openSample(title)} className={`${BTN} flex-1`}>
                  <Eye className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
                  मुफ़्त Sample
                </button>
                {live && inApp ? (
                  <span className="flex flex-1 items-center justify-center rounded-[9px] bg-[#f1f4f8] px-[15px] py-[10px] text-center text-[12.5px] font-semibold text-[#53647c]">
                    {downloads.length > 0 ? 'Upar se download karein' : 'App me uplabdh nahi'}
                  </span>
                ) : live ? (
                  <button
                    type="button"
                    disabled={checkoutStage !== 'idle'}
                    onClick={() => void handleBuy()}
                    className={`${PRIMARY_BTN} flex-1`}
                  >
                    {checkoutStage !== 'idle' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {checkoutStage === 'creating'
                      ? 'Checkout khul raha hai...'
                      : checkoutStage === 'verifying'
                        ? 'Payment verify ho raha hai...'
                        : 'खरीदें ₹149'}
                  </button>
                ) : (
                  <button type="button" disabled aria-disabled="true" className={`${BTN} flex-1`}>
                    Coming Soon
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>

        {!inApp && (
        <div className="mt-7 rounded-[15px] border border-[#dfe6ef] bg-white p-[19px]">
          <h2 className="m-0 mb-2 text-[17px] font-bold">Pehle kharid chuke hain? Dobara download karein</h2>
          <p className="m-0 mb-4 text-[#66758c]">
            Sirf apna Payment ID darj karein, Order ID optional hai. Payment Razorpay par dobara verify hoga; private PDF server se hi milegi.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-[12px] font-bold">
              Order ID (optional)
              <input
                value={recoveryOrderId}
                onChange={(e) => setRecoveryOrderId(e.target.value)}
                placeholder="order_... (optional)"
                className="min-h-[44px] w-[220px] rounded-[9px] border border-[#dfe6ef] px-3 font-normal"
              />
            </label>
            <label className="grid gap-1 text-[12px] font-bold">
              Payment ID
              <input
                value={recoveryPaymentId}
                onChange={(e) => setRecoveryPaymentId(e.target.value)}
                placeholder="pay_..."
                className="min-h-[44px] w-[220px] rounded-[9px] border border-[#dfe6ef] px-3 font-normal"
              />
            </label>
            <button type="button" disabled={recovering} onClick={() => void handleRecovery()} className={PRIMARY_BTN}>
              {recovering && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Download nikalein
            </button>
          </div>
        </div>
        )}

        <div className="mt-7 flex items-center gap-[10px] rounded-[11px] border border-[#efdfaf] bg-[#fff9ed] px-[15px] py-[13px] text-[13px] text-[#7d5623]">
          <Info className="h-5 w-5 shrink-0 stroke-[1.8]" aria-hidden="true" />
          <div>CTET Paper 1 Notes live hain. Paper 2 aur MP TET taiyaar ho rahe hain. Har page par OMRWallah branding hai.</div>
        </div>
      </div>

      {modal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#0f1e3d]/50 p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Notes sample"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-[460px] rounded-[15px] bg-white p-[22px] shadow-[0_20px_50px_rgba(9,37,76,0.35)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <h3 className="m-0 text-[17px] font-bold leading-[1.35]">{`${sampleTitle} — मुफ़्त Sample`}</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setModal(null)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border border-[#dfe6ef] bg-white text-[#516078] hover:bg-[#f9fbff]"
              >
                <X className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
              </button>
            </div>
            <img
              src="/images/notes/notes-page.webp"
              alt={`${sampleTitle} ka sample page preview`}
              className="mx-auto block max-h-[46vh] w-auto rounded-[8px] border border-[#e3d9b8]"
              loading="lazy"
              decoding="async"
            />
            {sampleTitle === 'CTET Paper 1 Notes' ? (
              <>
                <p className="mb-0 mt-3 text-[#66758c]">
                  Asli notes ke pehle 8 page muft — Hindi aur English dono sample download karke dekhein.
                </p>
                <div className="mt-4 flex gap-2">
                  <a
                    href={SAMPLE_HINDI}
                    download
                    onClick={() => trackOMREvent('sample_viewed', { item_id: 'ctet_paper_1_notes', action_type: 'hindi_sample', source: 'notes_page' })}
                    className={`${PRIMARY_BTN} flex-1`}
                  >
                    <Download className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
                    Hindi Sample
                  </a>
                  <a
                    href={SAMPLE_ENGLISH}
                    download
                    onClick={() => trackOMREvent('sample_viewed', { item_id: 'ctet_paper_1_notes', action_type: 'english_sample', source: 'notes_page' })}
                    className={`${PRIMARY_BTN} flex-1`}
                  >
                    <Download className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
                    English Sample
                  </a>
                </div>
              </>
            ) : (
              <p className="mb-0 mt-3 text-[#66758c]">
                {sampleTitle} abhi taiyaar ho raha hai — sample aisa dikhega, शुद्ध हिंदी + शुद्ध English alag PDF.
              </p>
            )}
            <button type="button" onClick={() => setModal(null)} className={`${BTN} mt-4 w-full`}>
              Close
            </button>
          </div>
        </div>
      )}

      <AuthModal
        isOpen={authModalOpen}
        mode="login"
        onClose={() => {
          setAuthModalOpen(false);
          if (!user) {
            try { sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* ignore */ }
          }
        }}
        onSuccess={() => {
          setAuthModalOpen(false);
          if (!pendingResumeRef.current) {
            pendingResumeRef.current = true;
            try { sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* ignore */ }
            void handleBuy({ skipAuthGate: true });
          }
        }}
      />
    </div>
  );
};
