import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  HelpCircle,
  Layers,
  ListChecks,
  Loader2,
  Monitor,
  NotebookPen,
  Printer,
  Repeat,
  ShieldCheck,
  Target,
  AlertCircle,
} from 'lucide-react';
import { Breadcrumbs } from '../components/common/Breadcrumbs';
import { trackOMREvent, trackPurchaseEvent } from '../utils/analytics';
import { APP_CHECKOUT_UNAVAILABLE_MESSAGE, isAndroidApp } from '../utils/appContext';
import { AuthModal } from '../components/common/AuthModal';
import { useAuth } from '../context/AuthContext';

const PENDING_CHECKOUT_KEY = 'omr_pending_checkout';
const PLANNER_PLAN_META: Record<ExamPlannerPlanId, { name: string; priceRupees: number }> = {
  basic: { name: 'Exam Planner Basic', priceRupees: 79 },
  complete: { name: 'Exam Planner Complete Bundle', priceRupees: 149 },
};

function coarseFailureReason(failure: RazorpayPaymentFailedPayload): string {
  const raw = String(failure?.error?.code || failure?.error?.reason || 'payment_failed')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .slice(0, 40);
  return raw || 'payment_failed';
}
import {
  ExamPlannerPlanId,
  PlannerDownloadItem,
  PlannerProductKey,
  RazorpayPaymentFailedPayload,
  RazorpayPaymentSuccessPayload,
  RazorpayVerifySuccessResponse,
  createPlannerOrder,
  downloadPlannerProductPdf,
  getCurrentBuyerPrefill,
  loadPlannerOrderRef,
  loadRazorpayCheckoutScript,
  requestPlannerDownloadLinks,
  savePlannerOrderRef,
  verifyPlannerPayment,
} from '../services/examPlannerPaymentService';

interface ExamPlannerPageProps {
  onNavigate: (route: string) => void;
}

const SAMPLE_PDF_PATH = '/free-kit/01-exam-planner-sample.pdf';

export const EXAM_PLANNER_FAQS = [
  {
    question: 'Kya yeh planner print karna zaroori hai?',
    answer:
      'Print karke use karna sabse asaan aur effective hota hai kyunki roz tick karne, galti diary likhne aur revision date mark karne mein pen-paper se dhyan behtar lagta hai. Aap ise standard A4 paper par 100% scale aur black-and-white mode mein print kar sakte hain.',
  },
  {
    question: 'Kya yeh planner mobile ya tablet par khul jayega?',
    answer:
      'Haan. Yeh ek standard PDF file hai jo mobile, tablet aur laptop par aasani se open ho jaati hai. Aap ise mobile par dekh kar apni notebook mein bhi follow kar sakte hain ya print nikalwa sakte hain.',
  },
  {
    question: 'Yeh Exam Planner kin exams ke liye useful hai?',
    answer:
      'Yeh planner khaas taur par CTET, UPTET, REET aur MP Police aspirants ke liye design kiya gaya hai. Complete Bundle mein alag se CDP One-Liner Sheet PDF bhi shamil hai jo teaching exams ke revision mein kaam aati hai.',
  },
  {
    question: 'Payment kaise karein aur kitna surakshit hai?',
    answer:
      'Aap UPI, Debit/Credit Card, Net Banking ya Wallet se Razorpay ke surakshit checkout par one-time payment kar sakte hain (Basic ₹79, Complete Bundle ₹149). Koi extra hidden charge nahi hai. Payment verification ke baad aap apna private PDF seedhe surakshit button se download kar sakte hain — har download server par verify hota hai. Refund niyam ke liye /refund page dekhein.',
  },
  {
    question: 'Basic (₹79) aur Complete Bundle (₹149) mein kya antar hai?',
    answer:
      'Basic (₹79) mein 47 page ka printable planner milta hai — 30 din plan, Revision tracker (1-7-30 din), 20 mock record, galti diary aur last-7-day plan. Complete Bundle (₹149) mein 97 page ka planner (Basic sab + 60/90 din plan, PYQ tracker, 40 mock record, last-15-day plan aur exam-day checklist) aur 30 page ki alag CDP One-Liner Sheet PDF shamil hai.',
  },
];

const PREVIEW_PAGES = [
  {
    id: 'preview-1',
    src: '/exam-planner-preview-1.png',
    width: 662,
    height: 936,
    title: 'Daily Study Plan Page',
    caption: '30/60/90 din ka rozana target aur task tick-list',
    alt: 'Exam Planner Padhai ka Naksha sample page 1 — daily study plan printable A4 layout',
  },
  {
    id: 'preview-2',
    src: '/exam-planner-preview-2.png',
    width: 662,
    height: 936,
    title: '1-7-30 Revision Tracker',
    caption: 'Dohraai ki dates ek hi jagah track karein',
    alt: 'Exam Planner Padhai ka Naksha sample page 2 — 1-7-30 spaced revision tracker sheet',
  },
  {
    id: 'preview-3',
    src: '/exam-planner-preview-3.png',
    width: 662,
    height: 936,
    title: 'Mock Record & Galti Diary',
    caption: 'Har mock ka score aur repeat hone wali galtiyan note karein',
    alt: 'Exam Planner Padhai ka Naksha sample page 3 — mock test score record and galti diary',
  },
  {
    id: 'preview-4',
    src: '/exam-planner-preview-4.png',
    width: 909,
    height: 1287,
    title: 'PYQ Tracker / CDP Sheet',
    caption: 'Previous year papers aur CDP one-liner revision layout',
    alt: 'Exam Planner Padhai ka Naksha sample page 4 — PYQ tracker and CDP revision sheet preview',
  },
];

const PROBLEM_ITEMS = [
  {
    icon: CalendarDays,
    title: 'Plan nahi banta',
    desc: 'Roz subah yahi sochte reh jaate hain ki aaj kaunsa subject padhein aur kitna cover karein. Bina likhe hue plan ke din nikal jaata hai.',
  },
  {
    icon: Repeat,
    title: 'Dohraai bhool jaate hain',
    desc: 'Chapter ek baar padh lene ke baad uski 1st, 7th ya 30th day revision date miss ho jaati hai, aur exam ke paas sab naya lagta hai.',
  },
  {
    icon: AlertCircle,
    title: 'Mock galti repeat hoti hai',
    desc: 'Mock test dene ke baad sirf score dekh kar chhod dete hain. Galti diary na hone se wahi silly mistakes agle test mein phir hoti hain.',
  },
];

const INCLUDED_ITEMS = [
  {
    icon: CalendarDays,
    title: '30 / 60 / 90 Din Study Plan',
    desc: 'Apni exam date ke hisaab se daily topics aur slots set karein. 30 din Basic mein, aur 60/90 din Complete Bundle mein.',
    tier: 'Basic + Complete',
  },
  {
    icon: Repeat,
    title: '1-7-30 Revision Tracker',
    desc: 'Har topic ki pehli, saathvin aur teesvin din ki dohraai mark karne ka simple tick-box table.',
    tier: 'Basic + Complete',
  },
  {
    icon: ListChecks,
    title: 'Chapter Tick-List',
    desc: 'Har subject ke syllabus chapters ko padhne, notes banane aur revision ke status ke saath tick karein.',
    tier: 'Basic + Complete',
  },
  {
    icon: NotebookPen,
    title: 'Mock Record + Galti Diary',
    desc: 'Mock score, accuracy, time management aur galat sawalon ka kaaran likhne ke liye dedicated pages.',
    tier: 'Basic (20) / Complete (40)',
  },
  {
    icon: Layers,
    title: 'PYQ Tracker',
    desc: 'Previous Year Question papers kis date ko solve kiye, kitne sahi hue aur kaunse topic weak rahe — sab track karein.',
    tier: 'Complete Only',
  },
  {
    icon: BookOpen,
    title: 'CDP One-Liner Sheet (Alag PDF)',
    desc: '30 page ki alag printable PDF: 100 one-liners, key terms glossary aur 50 practice MCQ teaching exams ke liye.',
    tier: 'Complete Only',
  },
  {
    icon: ClipboardCheck,
    title: 'Last-15-Day Revision + Exam Day Checklist',
    desc: 'Exam se pehle ke aakhiri 15 din ka focused revision map aur centre le jaane wali cheezon ki checklist.',
    tier: 'Complete Only',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    icon: Printer,
    title: 'Print karo',
    desc: 'Apni pasand ka planner PDF download karke standard A4 paper par 100% scale aur black-and-white mode mein print lein.',
  },
  {
    step: '02',
    icon: CheckCircle2,
    title: 'Roz tick karo',
    desc: 'Har din apna study target poora karke tick karein, 1-7-30 revision date daalein aur mock dene ke baad galti diary bharein.',
  },
  {
    step: '03',
    icon: Target,
    title: 'Dohraao aur aage badho',
    desc: 'Weak topics aur repeat mistakes ko dobara revise karein. Exam ke aakhiri dinon mein saara progress aapke saamne hoga.',
  },
];

const INTERNAL_PRACTICE_LINKS = [
  {
    title: 'Online OMR Practice',
    desc: 'Live timer aur instant scorecard ke saath free online OMR bubbling practice.',
    route: 'practice',
    href: 'https://omrwallah.in/practice',
    tag: 'OMR Simulator',
    icon: Target,
  },
  {
    title: 'CBT Exam Practice',
    desc: 'Computer-Based Test interface mein timed mock practice karein.',
    route: 'cbt',
    href: 'https://omrwallah.in/cbt',
    tag: 'CBT Mode',
    icon: Monitor,
  },
  {
    title: 'PYQ Practice Papers',
    desc: 'Previous Year Question papers online attempt karke apna level jaanein.',
    route: 'pyq',
    href: 'https://omrwallah.in/pyq',
    tag: 'PYQ Bank',
    icon: FileText,
  },
];

export const ExamPlannerPage: React.FC<ExamPlannerPageProps> = ({ onNavigate }) => {
  const { user, loading: authLoading } = useAuth();
  const inApp = isAndroidApp();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const pendingResumeRef = useRef(false);
  const [sampleAvailable, setSampleAvailable] = useState<boolean>(true);
  const [failedPreviews, setFailedPreviews] = useState<Record<string, boolean>>({});
  const [activePlan, setActivePlan] = useState<ExamPlannerPlanId | null>(null);
  const [checkoutStage, setCheckoutStage] = useState<'idle' | 'creating' | 'verifying'>('idle');
  // Cancel hue checkout ka wahi Razorpay order — Resume par naya order
  // nahi banta, isliye duplicate payment ka chance nahi.
  const [cancelledCheckout, setCancelledCheckout] = useState<{
    planId: ExamPlannerPlanId;
    order: Awaited<ReturnType<typeof createPlannerOrder>>;
  } | null>(null);
  const [paymentFeedback, setPaymentFeedback] = useState<{
    type: 'error' | 'info';
    planId?: ExamPlannerPlanId;
    message: string;
    paymentId?: string;
  } | null>(null);
  const [verifiedOrder, setVerifiedOrder] = useState<RazorpayVerifySuccessResponse | null>(null);
  const [recoveryOrderId, setRecoveryOrderId] = useState('');
  const [recoveryPaymentId, setRecoveryPaymentId] = useState('');
  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryFeedback, setRecoveryFeedback] = useState<string | null>(null);
  const [downloadItems, setDownloadItems] = useState<PlannerDownloadItem[]>([]);
  const [downloadingKey, setDownloadingKey] = useState<PlannerProductKey | null>(null);
  const [deliveryFeedback, setDeliveryFeedback] = useState<string | null>(null);
  const [isRegeneratingLinks, setIsRegeneratingLinks] = useState<boolean>(false);
  const checkoutInFlightRef = useRef(false);
  const pricingSectionRef = useRef<HTMLElement | null>(null);
  const downloadSectionRef = useRef<HTMLDivElement | null>(null);
  const hasTrackedViewRef = useRef(false);
  const hasTrackedPricingRef = useRef(false);

  useEffect(() => {
    const savedOrder = loadPlannerOrderRef();
    if (savedOrder) {
      setRecoveryOrderId(savedOrder.orderId);
      setRecoveryPaymentId(savedOrder.paymentId);
    }
  }, []);

  useEffect(() => {
    if (verifiedOrder) {
      downloadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [verifiedOrder]);

  // Keep the bundled free sample enabled unless the server definitively reports it missing.
  useEffect(() => {
    let cancelled = false;

    const checkSampleFile = async () => {
      try {
        const res = await fetch(SAMPLE_PDF_PATH, { method: 'HEAD' });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (
          !cancelled &&
          (res.status === 404 ||
            res.status === 410 ||
            (res.ok && contentType.includes('text/html')))
        ) {
          setSampleAvailable(false);
        }
      } catch {
        // Transient HEAD failures must not disable the bundled sample link.
      }
    };

    void checkSampleFile();

    return () => {
      cancelled = true;
    };
  }, []);

  // GA4: planner_viewed once per mount
  useEffect(() => {
    if (hasTrackedViewRef.current) return;
    hasTrackedViewRef.current = true;
    trackOMREvent('planner_viewed', {
      source_page: 'exam-planner',
      section_name: 'hero',
    });
  }, []);

  // GA4: planner_pricing_viewed once when pricing section enters viewport
  useEffect(() => {
    const el = pricingSectionRef.current;
    if (!el || hasTrackedPricingRef.current || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !hasTrackedPricingRef.current) {
          hasTrackedPricingRef.current = true;
          trackOMREvent('planner_pricing_viewed', {
            source_page: 'exam-planner',
            section_name: 'pricing',
          });
          (Object.keys(PLANNER_PLAN_META) as ExamPlannerPlanId[]).forEach((planId) => {
            trackOMREvent('view_item', {
              item_id: `exam_planner_${planId}`,
              item_name: PLANNER_PLAN_META[planId].name,
              value: PLANNER_PLAN_META[planId].priceRupees,
              currency: 'INR',
              source_page: 'exam-planner',
            });
          });
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleSampleDownloadClick = () => {
    trackOMREvent('planner_sample_downloaded', {
      source_page: 'exam-planner',
      action_type: 'free_sample_pdf',
      template_id: '01-exam-planner-sample',
    });
  };

  // Login (modal / Google redirect / email confirm) ke baad pending
  // checkout auto-resume — sirf taaza (15 min) pending par, ek hi baar.
  useEffect(() => {
    if (!user || pendingResumeRef.current) return;
    let pending: { product?: string; planId?: string; ts?: number } | null = null;
    try {
      const raw = sessionStorage.getItem(PENDING_CHECKOUT_KEY);
      pending = raw ? JSON.parse(raw) : null;
    } catch {
      pending = null;
    }
    if (!pending || pending.product !== 'exam-planner') return;
    if (!pending.ts || Date.now() - pending.ts > 15 * 60 * 1000) {
      try { sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* ignore */ }
      return;
    }
    if (pending.planId !== 'basic' && pending.planId !== 'complete') return;
    pendingResumeRef.current = true;
    try { sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* ignore */ }
    void handleBuyPlan(pending.planId, { skipAuthGate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleBuyPlan = async (
    planId: ExamPlannerPlanId,
    options?: {
      skipAuthGate?: boolean;
      resumeOrder?: Awaited<ReturnType<typeof createPlannerOrder>>;
    }
  ) => {
    if (inApp) {
      setPaymentFeedback({ type: 'info', planId, message: APP_CHECKOUT_UNAVAILABLE_MESSAGE });
      return;
    }
    // Double-click / concurrent checkout guard
    if (checkoutInFlightRef.current) return;
    // Buy intent login gate se PEHLE measure karo — guest login modal par
    // ruk jaye to login-drop checkout_started vs begin_checkout se dikhega.
    // Login ke baad auto-resume (skipAuthGate) par dobara fire nahi hota.
    if (!options?.resumeOrder) setCancelledCheckout(null);
    if (!options?.skipAuthGate && !options?.resumeOrder) {
      trackOMREvent('checkout_started', {
        item_id: `exam_planner_${planId}`,
        item_name: PLANNER_PLAN_META[planId].name,
        value: PLANNER_PLAN_META[planId].priceRupees,
        currency: 'INR',
        method: 'razorpay',
        source_page: 'exam-planner',
        action_type: user ? 'logged_in' : 'guest_login_required',
      });
    }
    // Buy gate: order banne se pehle login mandatory. Selected plan
    // sessionStorage me preserve hota hai; login success par wahi
    // checkout auto-resume hota hai (guest recovery form alag se chalta hai).
    if (!options?.skipAuthGate && !user) {
      if (authLoading) {
        setPaymentFeedback({ type: 'info', planId, message: 'Ek second, login check ho raha hai...' });
        return;
      }
      try {
        sessionStorage.setItem(
          PENDING_CHECKOUT_KEY,
          JSON.stringify({ product: 'exam-planner', planId, ts: Date.now() })
        );
      } catch {
        // storage fail par bhi login modal khulega
      }
      setPaymentFeedback({
        type: 'info',
        planId,
        message: `${PLANNER_PLAN_META[planId].name} lene ke liye pehle free login karein — login ke baad checkout wahi se shuru hoga.`,
      });
      setAuthModalOpen(true);
      return;
    }
    try {
      sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
    } catch {
      // ignore
    }
    if (!options?.resumeOrder) trackOMREvent('begin_checkout', {
      item_id: `exam_planner_${planId}`,
      item_name: PLANNER_PLAN_META[planId].name,
      value: PLANNER_PLAN_META[planId].priceRupees,
      currency: 'INR',
      method: 'razorpay',
      source_page: 'exam-planner',
    });
    checkoutInFlightRef.current = true;
    setActivePlan(planId);
    setCheckoutStage('creating');
    setPaymentFeedback(null);

    const releaseCheckout = () => {
      checkoutInFlightRef.current = false;
      setActivePlan(null);
      setCheckoutStage('idle');
    };

    try {
      const [orderResult, sdkLoaded] = await Promise.all([
        options?.resumeOrder?.ok
          ? Promise.resolve(options.resumeOrder)
          : createPlannerOrder(planId),
        loadRazorpayCheckoutScript(),
      ]);

      if (!orderResult.ok) {
        setPaymentFeedback({
          type: 'error',
          planId,
          message:
            'userMessage' in orderResult
              ? orderResult.userMessage
              : 'Payment shuru karne mein dikkat aayi. Kripya dobara try karein.',
        });
        releaseCheckout();
        return;
      }

      if (!sdkLoaded || typeof window === 'undefined' || typeof window.Razorpay !== 'function') {
        setPaymentFeedback({
          type: 'error',
          planId,
          message:
            'Razorpay checkout load nahi ho paaya. Kripya internet/ad-blocker check karke dobara koshish karein.',
        });
        releaseCheckout();
        return;
      }

      const prefill = getCurrentBuyerPrefill();
      const rzp = new window.Razorpay({
        key: orderResult.keyId,
        amount: orderResult.amount,
        currency: orderResult.currency,
        name: 'OMRWallah',
        description: orderResult.planName,
        order_id: orderResult.orderId,
        prefill,
        notes: {
          product: 'exam-planner',
          planId: orderResult.planId,
        },
        theme: {
          color: '#047857',
        },
        modal: {
          ondismiss: () => {
            trackOMREvent('payment_cancelled', {
              item_id: `exam_planner_${planId}`,
              item_name: PLANNER_PLAN_META[planId].name,
              value: PLANNER_PLAN_META[planId].priceRupees,
              currency: 'INR',
              method: 'razorpay',
              source_page: 'exam-planner',
            });
            setCancelledCheckout({ planId, order: orderResult });
            setPaymentFeedback({
              type: 'info',
              planId,
              message:
                'Payment cancel ho gaya hai, paise nahi kate. Resume Checkout dabakar wahi order se dobara try karein — duplicate payment nahi hoga.',
            });
            releaseCheckout();
          },
        },
        handler: (response: RazorpayPaymentSuccessPayload) => {
          void (async () => {
            setCheckoutStage('verifying');
            const verifyRes = await verifyPlannerPayment({
              payment: response,
              planId: orderResult.planId,
            });

            if (!verifyRes.ok) {
              setPaymentFeedback({
                type: 'error',
                planId,
                paymentId: response?.razorpay_payment_id,
                message:
                  'userMessage' in verifyRes
                    ? verifyRes.userMessage
                    : 'Payment verify nahi ho saka. Kripya apna Payment ID save rakhein.',
              });
              releaseCheckout();
              return;
            }

            setCancelledCheckout(null);
            // purchase event sirf server verify ke BAAD, sahi value ke saath
            trackPurchaseEvent({
              orderId: verifyRes.orderId,
              value: verifyRes.amount ? verifyRes.amount / 100 : PLANNER_PLAN_META[planId].priceRupees,
              currency: 'INR',
              item_id: `exam_planner_${verifyRes.planId}`,
              item_name: verifyRes.planName,
              method: 'razorpay',
              source_page: 'exam-planner',
            });
            savePlannerOrderRef({
              orderId: verifyRes.orderId,
              planId: verifyRes.planId,
              paymentId: verifyRes.paymentId,
            });
            setRecoveryOrderId(verifyRes.orderId);
            setRecoveryPaymentId(verifyRes.paymentId);
            setVerifiedOrder(verifyRes);
            setDownloadItems(Array.isArray(verifyRes.downloads) ? verifyRes.downloads : []);
            setDeliveryFeedback(null);
            setRecoveryFeedback(null);
            setPaymentFeedback(null);
            releaseCheckout();

            if (!verifyRes.downloads?.length) {
              const links = await requestPlannerDownloadLinks({
                orderId: verifyRes.orderId,
                paymentId: verifyRes.paymentId,
              });
              if (links.ok) {
                setDownloadItems(links.downloads);
                setVerifiedOrder((prev) =>
                  prev
                    ? {
                        ...prev,
                        deliveryStatus: 'delivered',
                        downloads: links.downloads,
                        message: links.message,
                      }
                    : prev
                );
              } else if (links.deliveryStatus === 'pending_assets') {
                setDeliveryFeedback(links.userMessage);
              }
            }
          })();
        },
      });

      rzp.on('payment.failed', (failure: RazorpayPaymentFailedPayload) => {
        trackOMREvent('payment_failed', {
          item_id: `exam_planner_${planId}`,
          item_name: PLANNER_PLAN_META[planId].name,
          value: PLANNER_PLAN_META[planId].priceRupees,
          currency: 'INR',
          method: 'razorpay',
          failure_reason: coarseFailureReason(failure),
          source_page: 'exam-planner',
        });
        const reason = failure?.error?.description?.trim();
        setPaymentFeedback({
          type: 'error',
          planId,
          message: reason
            ? `Payment poora nahi hua: ${reason}. Kripya dobara try karein.`
            : 'Payment poora nahi ho saka. Kripya dobara koshish karein.',
        });
        releaseCheckout();
      });

      rzp.open();
    } catch {
      setPaymentFeedback({
        type: 'error',
        planId,
        message: 'Checkout kholne mein dikkat aayi. Kripya thodi der baad dobara koshish karein.',
      });
      releaseCheckout();
    }
  };

  const handleRegenerateLinks = async () => {
    if (!verifiedOrder || isRegeneratingLinks) return;
    setIsRegeneratingLinks(true);
    setDeliveryFeedback(null);

    try {
      const result = await requestPlannerDownloadLinks({
        orderId: verifiedOrder.orderId,
        paymentId: verifiedOrder.paymentId,
      });

      if (result.ok) {
        setDownloadItems(result.downloads);
        setVerifiedOrder((prev) =>
          prev
            ? {
                ...prev,
                deliveryStatus: 'delivered',
                downloads: result.downloads,
                message: result.message,
              }
            : prev
        );
        setDeliveryFeedback('Download options refresh ho gaye hain — neeche se apna PDF download karein.');
      } else {
        setDeliveryFeedback(
          'userMessage' in result
            ? result.userMessage
            : 'PDF delivery abhi setup ho raha hai. Kripya kuch der baad dobara try karein.'
        );
        if (result.deliveryStatus === 'pending_assets') {
          setDownloadItems([]);
          setVerifiedOrder((prev) =>
            prev ? { ...prev, deliveryStatus: 'pending_assets', downloads: [] } : prev
          );
        }
      }
    } finally {
      setIsRegeneratingLinks(false);
    }
  };

  const handleDownloadProduct = async (item: PlannerDownloadItem) => {
    if (!verifiedOrder || downloadingKey !== null) return;
    setDownloadingKey(item.productKey);
    setDeliveryFeedback(null);

    try {
      const result = await downloadPlannerProductPdf({
        productKey: item.productKey,
        fileName: item.fileName,
        orderId: verifiedOrder.orderId,
        paymentId: verifiedOrder.paymentId,
      });

      if (result.ok) {
        trackOMREvent('paid_pdf_downloaded', {
          item_id: `exam_planner_${verifiedOrder.planId}`,
          item_name: verifiedOrder.planName,
          action_type: item.productKey,
          source: 'planner_download',
          source_page: 'exam-planner',
        });
        setDeliveryFeedback(`${item.label} download shuru ho gaya hai (${result.fileName}).`);
      } else {
        setDeliveryFeedback(
          'userMessage' in result
            ? result.userMessage
            : 'PDF download karne mein dikkat aayi. Kripya dobara try karein.'
        );
        if ('deliveryStatus' in result && result.deliveryStatus === 'pending_assets') {
          setDownloadItems([]);
          setVerifiedOrder((prev) =>
            prev ? { ...prev, deliveryStatus: 'pending_assets', downloads: [] } : prev
          );
        }
      }
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleRecoverPurchase = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isRecovering) return;
    const orderId = recoveryOrderId.trim();
    const paymentId = recoveryPaymentId.trim();
    setIsRecovering(true);
    setDeliveryFeedback(null);
    setRecoveryFeedback(null);
    try {
      const result = await requestPlannerDownloadLinks({ orderId, paymentId });
      if (result.ok) {
        trackOMREvent('purchase_recovered', {
          transaction_id: result.orderId,
          item_id: `exam_planner_${result.planId}`,
          item_name: result.planName,
          source: 'recovery_form',
          source_page: 'exam-planner',
        });
        savePlannerOrderRef({ orderId: result.orderId, paymentId: result.paymentId, planId: result.planId });
        setRecoveryOrderId(result.orderId);
        setRecoveryPaymentId(result.paymentId);
        setVerifiedOrder({
          ok: true,
          verified: true,
          alreadyRecorded: true,
          entitlementRecorded: true,
          orderId: result.orderId,
          paymentId: result.paymentId,
          planId: result.planId,
          planName: result.planName,
          amount: result.planId === 'basic' ? 7900 : 14900,
          currency: 'INR',
          deliveryStatus: 'delivered',
          downloads: result.downloads,
          message: result.message,
        });
        setDownloadItems(result.downloads);
        setDeliveryFeedback('Aapka payment verify ho gaya hai. Neeche diye gaye button se apna PDF download karein.');
        setRecoveryFeedback(null);
      } else {
        if (
          result.deliveryStatus === 'pending_assets' &&
          result.orderId &&
          result.paymentId &&
          result.planId &&
          result.planName
        ) {
          savePlannerOrderRef({
            orderId: result.orderId,
            planId: result.planId,
            paymentId: result.paymentId,
          });
          setVerifiedOrder({
            ok: true,
            verified: true,
            alreadyRecorded: true,
            entitlementRecorded: true,
            orderId: result.orderId,
            paymentId: result.paymentId,
            planId: result.planId,
            planName: result.planName,
            amount: result.planId === 'basic' ? 7900 : 14900,
            currency: 'INR',
            deliveryStatus: 'pending_assets',
            downloads: [],
            message: result.userMessage,
          });
          setDownloadItems([]);
        }
        setRecoveryFeedback(
          'userMessage' in result
            ? result.userMessage
            : 'Download options refresh karne mein dikkat aayi. Kripya dobara koshish karein.'
        );
        setDeliveryFeedback(
          'userMessage' in result
            ? result.userMessage
            : 'Download options refresh karne mein dikkat aayi. Kripya thodi der baad dobara koshish karein.'
        );
      }
    } finally {
      setIsRecovering(false);
    }
  };

  const renderSampleButton = (fullWidthOnMobile = false) => {
    const widthClass = fullWidthOnMobile ? 'w-full sm:w-auto' : '';
    if (sampleAvailable) {
      return (
        <a
          href={SAMPLE_PDF_PATH}
          download="01-exam-planner-sample.pdf"
          onClick={handleSampleDownloadClick}
          className={`inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 bg-[#047857] hover:bg-[#065F46] text-white text-sm font-bold rounded-xl shadow-xs transition cursor-pointer ${widthClass}`}
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Free Sample Download Karo (12 Page)</span>
        </a>
      );
    }

    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        className={`inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 bg-slate-200 text-slate-600 border border-slate-300 text-sm font-bold rounded-xl cursor-not-allowed ${widthClass}`}
      >
        <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Sample Jald Aa Raha Hai</span>
      </button>
    );
  };

  const handlePreviewError = (id: string) => {
    setFailedPreviews((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const handleInternalLink = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-12 sm:space-y-16">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Exam Planner' },
          ]}
          onNavigate={onNavigate}
        />

        {/* 1. Hero Section */}
        <header className="ow-card bg-white p-6 sm:p-10 lg:p-12 text-center space-y-5">
          <div className="ow-kicker">
            Printable PDF Study Planner • CTET • UPTET • REET • MP Police
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.15]">
            Exam Planner — Padhai ka Naksha
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Roz kya padhna hai, dohraai kab hogi — sab ek jagah. Print karo, tick karo, aage badho.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            {renderSampleButton(true)}
            <a
              href="#pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 bg-white hover:bg-emerald-50 text-[#0F172A] border border-slate-300 hover:border-emerald-300 text-sm font-bold rounded-xl transition tabular-nums"
            >
              <span>Basic ₹79 / Complete Bundle ₹149</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          </div>

          <p className="text-xs sm:text-sm font-semibold text-slate-500 pt-1">
            A4 print-friendly black &amp; white PDF • UPI / Card / Net Banking (Razorpay Secure Checkout)
          </p>
        </header>

        {/* 2. Problem Section */}
        <section className="space-y-5">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Taiyari ke dauran yeh 3 dikkatein roz aati hain
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Mehnat poori hoti hai, bas sahi naksha aur tracking na hone se progress ruk jaati hai.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PROBLEM_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="ow-card p-6 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-[#D97706]">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* 3. Kya Milega Section */}
        <section className="space-y-5">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Is Exam Planner mein kya milega
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Seedha aur kaam ka printable system — koi faltu filler pages nahi.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {INCLUDED_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="ow-card p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#047857] shrink-0">
                        <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                      </div>
                      <span className="text-[11px] font-bold text-[#047857] bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md whitespace-nowrap">
                        {item.tier}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 4. Planner Preview Section */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Planner Preview (Sample Pages)
              </h2>
              <p className="text-sm text-slate-600">
                Asli A4 printable sample pages ka jhalak — print karne se pehle layout dekhein.
              </p>
            </div>
            <div>{renderSampleButton(false)}</div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PREVIEW_PAGES.map((page) => {
              const isMissing = Boolean(failedPreviews[page.id]);
              return (
                <figure key={page.id} className="ow-card overflow-hidden flex flex-col">
                  <div className="bg-slate-100 border-b border-slate-200 p-3 flex items-center justify-center">
                    <div className="w-full max-w-[260px] aspect-[662/936] bg-white rounded-lg border border-slate-200 overflow-hidden flex items-center justify-center">
                      {!isMissing ? (
                        <img
                          src={page.src}
                          alt={page.alt}
                          width={page.width}
                          height={page.height}
                          loading="lazy"
                          onError={() => handlePreviewError(page.id)}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center border-2 border-dashed border-slate-300 bg-slate-50 rounded-lg">
                          <FileText className="w-8 h-8 text-slate-400" aria-hidden="true" />
                          <span className="text-xs font-bold text-slate-600">
                            Sample Preview Jald
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Real A4 page image upload hone par yahan dikhegi
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <figcaption className="p-4 space-y-1">
                    <div className="text-sm font-extrabold text-slate-900">{page.title}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{page.caption}</p>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </section>

        {/* 5. Pricing Section */}
        <section id="pricing" ref={pricingSectionRef} className="space-y-6 scroll-mt-24">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Simple aur seedhi pricing
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Ek baar PDF download, jitni baar chahein A4 print nikalein.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {/* Basic Plan */}
            <article className="ow-card p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h3 className="text-xl font-extrabold text-slate-900">Basic</h3>
                  <p className="text-xs sm:text-sm font-semibold text-slate-500">
                    Planner PDF • 47 Pages
                  </p>
                  <div className="pt-2 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-4xl font-extrabold text-slate-900">₹79</span>
                    <span className="text-xs font-semibold text-slate-500">one-time PDF</span>
                  </div>
                </div>

                <ul className="space-y-2.5 text-sm text-slate-700 border-t border-slate-100 pt-4">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>30 din study plan</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Revision tracker (1-7-30 din)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Chapter tick-list</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>20 mock record pages</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Galti diary</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Last-7-day revision plan</span>
                  </li>
                </ul>
              </div>

              {inApp ? (
                <p className="w-full rounded-xl bg-slate-100 px-5 py-3 text-center text-sm font-semibold text-slate-600">
                  {APP_CHECKOUT_UNAVAILABLE_MESSAGE}
                </p>
              ) : (
              <button
                type="button"
                onClick={() => void handleBuyPlan('basic')}
                disabled={activePlan !== null}
                aria-busy={activePlan === 'basic'}
                className="w-full min-h-[46px] px-5 py-3 bg-[#047857] hover:bg-[#065F46] disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
              >
                {activePlan === 'basic' ? (
                  <>
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                    <span>
                      {checkoutStage === 'verifying'
                        ? 'Payment Verify Ho Raha Hai...'
                        : 'Payment Khul Raha Hai...'}
                    </span>
                  </>
                ) : (
                  <>
                    <span>Basic ₹79 Kharidein</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </>
                )}
              </button>
              )}
            </article>

            {/* Complete Bundle Plan */}
            <article className="ow-card p-6 sm:p-7 border-2 border-amber-400 bg-white flex flex-col justify-between gap-6 relative shadow-sm">
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="text-xl font-extrabold text-slate-900">Complete Bundle</h3>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[#F59E0B] text-slate-900">
                      Zyada Faydemand
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-slate-500">
                    Planner 97 Pages + CDP Sheet 30 Pages (alag PDF)
                  </p>
                  <div className="pt-2 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-4xl font-extrabold text-slate-900">₹149</span>
                    <span className="text-xs font-semibold text-slate-500">one-time bundle (2 PDF)</span>
                  </div>
                </div>

                <ul className="space-y-2.5 text-sm text-slate-700 border-t border-slate-100 pt-4">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                    <span><strong>Basic ki sabhi cheezein shamil</strong> (30 din plan, revision tracker, galti diary)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>60 aur 90 din study plans</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>PYQ tracker</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>40 mock record pages</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Last-15-day revision plan + Exam-day checklist</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>CDP One-Liner Sheet PDF (100 one-liners + glossary + 50 practice MCQ)</span>
                  </li>
                </ul>
              </div>

              {inApp ? (
                <p className="w-full rounded-xl bg-slate-100 px-5 py-3 text-center text-sm font-semibold text-slate-600">
                  {APP_CHECKOUT_UNAVAILABLE_MESSAGE}
                </p>
              ) : (
              <button
                type="button"
                onClick={() => void handleBuyPlan('complete')}
                disabled={activePlan !== null}
                aria-busy={activePlan === 'complete'}
                className="w-full min-h-[46px] px-5 py-3 bg-[#C2410C] hover:bg-[#9A3412] disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
              >
                {activePlan === 'complete' ? (
                  <>
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                    <span>
                      {checkoutStage === 'verifying'
                        ? 'Payment Verify Ho Raha Hai...'
                        : 'Payment Khul Raha Hai...'}
                    </span>
                  </>
                ) : (
                  <>
                    <span>Complete Bundle ₹149 Kharidein</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </>
                )}
              </button>
              )}
            </article>
          </div>

          {paymentFeedback && (
            <div
              role="alert"
              className={`max-w-3xl mx-auto rounded-2xl border p-4 sm:p-5 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                paymentFeedback.type === 'error'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    paymentFeedback.type === 'error' ? 'text-amber-700' : 'text-slate-600'
                  }`}
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold leading-relaxed">{paymentFeedback.message}</p>
                  {paymentFeedback.paymentId && (
                    <p className="text-xs font-mono text-amber-900">
                      Payment ID: {paymentFeedback.paymentId}
                    </p>
                  )}
                </div>
              </div>
              {paymentFeedback.planId && !inApp && (
                <button
                  type="button"
                  onClick={() => {
                    if (cancelledCheckout && cancelledCheckout.planId === paymentFeedback.planId) {
                      trackOMREvent('resume_checkout_clicked', {
                        item_id: `exam_planner_${cancelledCheckout.planId}`,
                        value: PLANNER_PLAN_META[cancelledCheckout.planId].priceRupees,
                        currency: 'INR',
                        method: 'razorpay',
                        source_page: 'exam-planner',
                      });
                      void handleBuyPlan(cancelledCheckout.planId, {
                        skipAuthGate: true,
                        resumeOrder: cancelledCheckout.order,
                      });
                    } else {
                      void handleBuyPlan(paymentFeedback.planId!);
                    }
                  }}
                  disabled={activePlan !== null}
                  className="shrink-0 inline-flex items-center justify-center min-h-[40px] px-4 py-2 bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold rounded-lg transition cursor-pointer disabled:opacity-60"
                >
                  {cancelledCheckout && cancelledCheckout.planId === paymentFeedback.planId
                    ? 'Resume Checkout'
                    : 'Dobara Try Karein'}
                </button>
              )}
            </div>
          )}

          <section
            aria-labelledby="planner-recovery-title"
            className="max-w-3xl mx-auto rounded-2xl border border-sky-200 bg-sky-50 p-5 sm:p-6 space-y-4"
          >
            <div>
              <h3 id="planner-recovery-title" className="text-base sm:text-lg font-extrabold text-slate-900">
                Pehle kharid chuke hain? Dobara download karein
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-700 leading-relaxed">
                Apne Order ID aur Payment ID darj karein. Payment Razorpay par dobara verify hoga; private PDF server se hi milegi.
              </p>
            </div>
            <form onSubmit={(event) => void handleRecoverPurchase(event)} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs font-bold text-slate-800">
                <span>Order ID</span>
                <input
                  type="text"
                  value={recoveryOrderId}
                  onChange={(event) => setRecoveryOrderId(event.target.value)}
                  autoComplete="off"
                  required
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-normal"
                  placeholder="order_..."
                />
              </label>
              <label className="space-y-1.5 text-xs font-bold text-slate-800">
                <span>Payment ID</span>
                <input
                  type="text"
                  value={recoveryPaymentId}
                  onChange={(event) => setRecoveryPaymentId(event.target.value)}
                  autoComplete="off"
                  required
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-normal"
                  placeholder="pay_..."
                />
              </label>
              <button
                type="submit"
                disabled={isRecovering}
                className="sm:col-span-2 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 bg-[#047857] hover:bg-[#065F46] disabled:opacity-60 text-white text-sm font-extrabold rounded-xl shadow-xs transition cursor-pointer"
              >
                {isRecovering && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {isRecovering ? 'Payment verify ho raha hai...' : 'Payment verify karke PDF dhoondhein'}
              </button>
            </form>
            {recoveryFeedback && (
              <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs sm:text-sm font-semibold text-amber-950">
                {recoveryFeedback}
              </p>
            )}
          </section>

          {verifiedOrder && (
            <div
              ref={downloadSectionRef}
              role="status"
              className="max-w-3xl mx-auto rounded-2xl border border-emerald-300 bg-emerald-50 p-5 sm:p-6 space-y-4 text-emerald-950"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                    Payment Verify Ho Gaya Hai!
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {verifiedOrder.message}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white border border-emerald-200 rounded-xl p-3.5 text-xs">
                <div>
                  <span className="block font-semibold text-slate-500">Plan</span>
                  <span className="font-bold text-slate-900">{verifiedOrder.planName}</span>
                </div>
                <div>
                  <span className="block font-semibold text-slate-500">Order ID</span>
                  <span className="font-mono font-bold text-slate-900 break-all">
                    {verifiedOrder.orderId}
                  </span>
                </div>
                <div>
                  <span className="block font-semibold text-slate-500">Payment ID</span>
                  <span className="font-mono font-bold text-slate-900 break-all">
                    {verifiedOrder.paymentId}
                  </span>
                </div>
              </div>

              {downloadItems.length > 0 ? (
                <div className="space-y-3 bg-white border border-emerald-200 rounded-xl p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">
                        Aapke Private PDF Downloads
                      </p>
                      <p className="text-xs text-slate-600">
                        Har download server par verify hota hai — koi public link share nahi hota.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRegenerateLinks()}
                      disabled={isRegeneratingLinks || downloadingKey !== null}
                      className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-900 border border-slate-300 text-xs font-bold rounded-lg transition cursor-pointer"
                    >
                      {isRegeneratingLinks ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Naya link banayein</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {downloadItems.map((item) => {
                      const isDownloading = downloadingKey === item.productKey;
                      return (
                        <button
                          key={item.productKey}
                          type="button"
                          onClick={() => void handleDownloadProduct(item)}
                          disabled={downloadingKey !== null}
                          aria-busy={isDownloading}
                          className="inline-flex items-center justify-center gap-2 min-h-[56px] px-5 py-3 bg-[#047857] hover:bg-[#065F46] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm sm:text-base font-extrabold rounded-xl shadow-xs transition cursor-pointer text-center"
                        >
                          {isDownloading ? (
                            <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                          ) : (
                            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {isDownloading
                              ? 'Download Ho Raha Hai...'
                              : `${item.label} Download Karein`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs sm:text-sm text-amber-950">
                  <p className="font-semibold leading-relaxed">
                    Aapka payment recorded hai. PDF delivery abhi setup ho raha hai — kripya apna Order ID aur Payment ID save rakhein aur kuch der baad dobara check karein ya{' '}
                    <span className="font-bold">omrwallah@gmail.com</span> par sampark karein.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRegenerateLinks()}
                    disabled={isRegeneratingLinks}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-2 bg-white hover:bg-amber-100 disabled:opacity-60 text-amber-950 border border-amber-300 text-xs font-bold rounded-lg transition cursor-pointer"
                  >
                    {isRegeneratingLinks ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Naya link banayein</span>
                  </button>
                </div>
              )}

              {deliveryFeedback && (
                <p className="text-xs font-semibold text-slate-700 bg-white/80 border border-slate-200 rounded-lg px-3 py-2">
                  {deliveryFeedback}
                </p>
              )}
            </div>
          )}

          <p className="text-center text-xs sm:text-sm text-slate-600 max-w-xl mx-auto">
            Razorpay ke surakshit checkout se UPI, Card ya Net Banking dwara payment karein. Kisi bhi sahayata ya refund niyam ke liye{' '}
            <a
              href="https://omrwallah.in/refund"
              onClick={(e) => handleInternalLink(e, 'refund')}
              className="text-[#047857] font-bold hover:underline"
            >
              Refund Policy
            </a>{' '}
            dekhein ya <span className="font-semibold text-slate-800">omrwallah@gmail.com</span> par sampark karein.
          </p>
        </section>

        {/* 6. Kaise Kaam Karta Hai (3 Steps) */}
        <section className="ow-card p-6 sm:p-8 space-y-6">
          <div className="text-center max-w-xl mx-auto space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Kaise kaam karta hai — 3 simple steps
            </h2>
            <p className="text-sm text-slate-600">
              Koi app seekhne ki zaroorat nahi. Seedha print aur roz ka simple system.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {HOW_IT_WORKS_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="p-5 rounded-xl bg-[#F8FAFC] border border-slate-200/90 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-[#0F172A]">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="text-xs font-extrabold tracking-widest text-[#047857] tabular-nums">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 7. FAQ Section (matches seoConfig.ts verbatim) */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857]" aria-hidden="true" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Aksar Puche Jaane Wale Sawal (FAQ)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EXAM_PLANNER_FAQS.map((faq) => (
              <div key={faq.question} className="ow-card p-5 space-y-2">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.question}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 8. Honest Note */}
        <section className="ow-card bg-emerald-50/60 border border-emerald-200 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-white border border-emerald-200 flex items-center justify-center text-[#047857] shrink-0">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#047857]">
              Zaroori aur Imaandar Baat
            </h2>
            <p className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed">
              Ye planner padhai ko vyavasthit karne ka sadhan hai, safalta ki guarantee nahi. Mehnat aapki, naksha hamara.
            </p>
          </div>
        </section>

        {/* 9. Internal Links to Free Practice Tools */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Saath mein free online practice karein
            </h2>
            <p className="text-sm text-slate-600">
              Planner ke saath OMRWallah ke free OMR, CBT aur PYQ tools se regular mock practice karein.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {INTERNAL_PRACTICE_LINKS.map((link) => {
              const Icon = link.icon;
              return (
                <a
                  key={link.route}
                  href={link.href}
                  onClick={(e) => handleInternalLink(e, link.route)}
                  className="ow-card p-5 flex flex-col justify-between gap-3 hover:border-emerald-300 transition-colors group"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#047857]">
                        <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        {link.tag}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 group-hover:text-[#047857] transition-colors">
                      {link.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{link.desc}</p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#047857]">
                    <span>Abhi Practice Karein</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      </div>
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
          try {
            const raw = sessionStorage.getItem(PENDING_CHECKOUT_KEY);
            const pending = raw ? JSON.parse(raw) : null;
            if (
              pending?.product === 'exam-planner' &&
              (pending.planId === 'basic' || pending.planId === 'complete') &&
              !pendingResumeRef.current
            ) {
              pendingResumeRef.current = true;
              sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
              void handleBuyPlan(pending.planId, { skipAuthGate: true });
            }
          } catch {
            // pending na mile to user dobara Buy dabayega (ab logged-in hai)
          }
        }}
      />
    </div>
  );
};
