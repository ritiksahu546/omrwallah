import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Crown,
  FileText,
  HelpCircle,
  Info,
  ChevronRight,
  Loader2,
  LockOpen,
  Monitor,
  Repeat,
  ShieldCheck,
} from 'lucide-react';
import { listExams } from '../services/adminDataService';
import { listPublishedPYQPapers } from '../services/pyqDataService';
import { listPublishedCBTPapers } from '../services/cbtDataService';
import { subscribeToCMSUpdates } from '../services/cmsFirestoreService';
import {
  getRequiredPassPlanClient,
  resolvePaperAccessBadge,
  selectFreeDemoPaperIdsClient,
} from '../utils/testPassAccess';
import { trackOMREvent, trackPurchaseEvent } from '../utils/analytics';
import { APP_CHECKOUT_UNAVAILABLE_MESSAGE, isAndroidApp } from '../utils/appContext';
import {
  TEST_PASS_OFFER_LABEL,
  getTestPassPrice,
  isTestPassOfferActive,
  testPassPriceLabel,
  testPassPriceTextLabel,
} from '../lib/testPassOffer';
import { AuthModal } from '../components/common/AuthModal';
import { useAuth } from '../context/AuthContext';
import {
  MobileBadge,
  MobileInfoStrip,
  MobileListRow,
  MobilePrototypePage,
  MobileSectionTitle,
  mobileInputClass,
  mobilePrimaryButtonClass,
  mobileSecondaryButtonClass,
} from '../components/common/MobilePrototype';

const PENDING_CHECKOUT_KEY = 'omr_pending_checkout';

function coarseFailureReason(failure: RazorpayPaymentFailedPayload): string {
  const raw = String(failure?.error?.code || failure?.error?.reason || 'payment_failed')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .slice(0, 40);
  return raw || 'payment_failed';
}
import {
  ActiveTestPassInfo,
  ExpiredTestPassInfo,
  RazorpayPaymentFailedPayload,
  RazorpayPaymentSuccessPayload,
  TEST_PASS_PLAN_LIST,
  TestPassPlanId,
  TestPassPlanMeta,
  checkTestPassStatus,
  createTestPassOrder,
  formatPassExpiryDate,
  getCurrentBuyerPrefill,
  isValidTestPassOrderId,
  isValidTestPassPaymentId,
  loadRazorpayCheckoutScript,
  loadTestPassOrderRef,
  saveTestPassOrderRef,
  verifyTestPassPayment,
} from '../services/testPassService';

interface TestPassPageProps {
  onNavigate: (route: string) => void;
}

export const TEST_PASS_FAQS = [
  {
    question: `Teaching Pass (${testPassPriceTextLabel('teaching')}) aur All Govt Exam Pass (${testPassPriceTextLabel('all-govt')}) mein kya antar hai?`,
    answer:
      `Teaching Pass (${testPassPriceTextLabel('teaching')} / 6 months) mein teaching-category exams ke catalog me live papers (PYQ PDF + OMR + CBT) khulte hain. All Govt Exam Pass (${testPassPriceTextLabel('all-govt')} / 6 months) mein Teaching ke saath baaki sabhi exam categories ke live papers shamil hain. Jin exams ke papers abhi live nahi hain, wo abhi shamil nahi hain — exam-wise demo/locked counts Test Pass page ki availability table me dekhein; validity ke dauran papers add hone par wo shamil ho jayenge.`,
  },
  {
    question: 'Kya har exam mein free demo paper milega?',
    answer:
      'Jahan PYQ aur CBT dono live hain, wahan free registration ke baad 1 OMR demo (PYQ Library) + 1 CBT demo (CBT Library) milta hai. Jahan sirf ek mode live hai, wahan sirf usi mode ka demo milta hai. Jin exams ke papers abhi live nahi hain, unme abhi demo paper bhi uplabdh nahi hai.',
  },
  {
    question: 'Pass ki validity ke dauran naye papers add honge to kya extra pay karna hoga?',
    answer:
      'Nahi. Aapka pass category aur expiry date ke hisaab se chalta hai. 6 mahine ki validity ke dauran aapki category mein jo bhi naye papers add honge, woh apne aap include ho jayenge.',
  },
  {
    question: 'Kya yeh subscription hai ya auto-renew hota hai?',
    answer:
      'Nahi. Dono passes one-time payment hain aur 6 calendar months tak valid rehte hain. Koi auto-renewal ya recurring debit nahi hota.',
  },
  {
    question: 'Agar maine guest ke roop mein kharida tha to pass wapas kaise check karoon?',
    answer:
      'Neeche diye gaye "Already bought? Recover Pass" form mein sirf apna Razorpay Payment ID (pay_...) dalein. Order ID optional hai. Server Razorpay aur order record se verify karke aapka pass active dikha dega. Signed-in buyers seedhe apna active pass check kar sakte hain.',
  },
  {
    question: 'Kya blank OMR sheet generator, local PDF practice aur exam guides free rahenge?',
    answer:
      'Haan, bilkul. OMR Sheet Creator, Printable Blank OMR PDFs, Local PDF Practice aur sabhi static exam guides 100% free hain. Test Pass sirf paid PYQ/CBT papers ke full access ke liye hai.',
  },
];

export const TestPassPage: React.FC<TestPassPageProps> = ({ onNavigate }) => {
  const { user, loading: authLoading } = useAuth();
  const inApp = isAndroidApp();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const pendingResumeRef = useRef(false);
  const pendingAccountCheckRef = useRef(false);
  const [checkingOutPlan, setCheckingOutPlan] = useState<TestPassPlanId | null>(null);
  const [checkoutStage, setCheckoutStage] = useState<'idle' | 'creating' | 'verifying'>('idle');
  // Cancel hue checkout ka wahi Razorpay order — Resume par naya order
  // nahi banta, isliye duplicate payment ka chance nahi.
  const [cancelledCheckout, setCancelledCheckout] = useState<{
    plan: TestPassPlanMeta;
    order: Awaited<ReturnType<typeof createTestPassOrder>>;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'info' | 'success';
    message: string;
    paymentId?: string;
  } | null>(null);
  const [activePass, setActivePass] = useState<ActiveTestPassInfo | null>(null);
  const [expiredPass, setExpiredPass] = useState<ExpiredTestPassInfo | null>(null);

  // Guest Order ID + Payment ID recovery state
  const [recoveryOrderId, setRecoveryOrderId] = useState('');
  const [recoveryPaymentId, setRecoveryPaymentId] = useState('');
  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [isCheckingAccount, setIsCheckingAccount] = useState(false);

  const checkoutInFlightRef = useRef(false);
  const hasTrackedViewRef = useRef(false);
  // Live catalog availability (PYQ library wala hi catalog/cache reuse):
  // exam-wise free demo vs Test Pass locked counts, zero-paper exams samet.
  const [cmsVersion, setCmsVersion] = useState<number>(0);

  useEffect(() => {
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, []);

  const availability = useMemo(() => {
    const exams = listExams().filter((e) => e.status === 'published');
    const pyqPapers = listPublishedPYQPapers();
    const cbtPapers = listPublishedCBTPapers();
    const papers = [...pyqPapers, ...cbtPapers];
    const demoIds = selectFreeDemoPaperIdsClient(papers);
    type AvailabilityRow = {
      slug: string;
      name: string;
      categoryId?: string;
      demo: number;
      locked: number;
      total: number;
      pyq: number;
      cbt: number;
    };
    const bySlug = new Map<string, AvailabilityRow>();
    for (const exam of exams) {
      const examSlugKey = (exam.slug || '').trim().toLowerCase();
      if (!examSlugKey || bySlug.has(examSlugKey)) continue;
      // MP TET ke live papers 'mp-tet' slug par hain (Varg 3 PSTET);
      // alag 'mptet-varg-3' exam row zero dikha kar 'jald aa rahe' bolti
      // thi jabki 20 papers live hain — duplicate row mat banao.
      if (examSlugKey === 'mptet-varg-3') continue;
      bySlug.set(examSlugKey, {
        slug: examSlugKey,
        name:
          examSlugKey === 'mp-tet'
            ? 'MP TET (Varg 3)'
            : exam.name || exam.slug,
        categoryId: exam.categoryId,
        demo: 0,
        locked: 0,
        total: 0,
        pyq: 0,
        cbt: 0,
      });
    }
    for (const paper of papers) {
      const slug = (paper.examSlug || '').trim().toLowerCase();
      if (!slug) continue;
      let row = bySlug.get(slug);
      if (!row) {
        row = {
          slug,
          name: paper.examName || slug,
          categoryId: paper.categoryId,
          demo: 0,
          locked: 0,
          total: 0,
          pyq: 0,
          cbt: 0,
        };
        bySlug.set(slug, row);
      }
      if (!row.categoryId && paper.categoryId) row.categoryId = paper.categoryId;
      const access = resolvePaperAccessBadge(
        paper as unknown as Record<string, any>,
        demoIds
      );
      if (access.isFreeDemo) row.demo += 1;
      else row.locked += 1;
      row.total += 1;
      if ((paper as { examMode?: string }).examMode === 'cbt') row.cbt += 1;
      else row.pyq += 1;
    }
    const rows = [...bySlug.values()].sort(
      (a, b) => b.total - a.total || a.name.localeCompare(b.name)
    );
    return {
      rows,
      totalPapers: papers.length,
      liveExamCount: rows.filter((r) => r.total > 0).length,
      demoTotal: rows.reduce((sum, r) => sum + r.demo, 0),
      lockedTotal: rows.reduce((sum, r) => sum + r.locked, 0),
    };
    // cmsVersion catalog updates par dobara ginne ke liye hai.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmsVersion]);


  useEffect(() => {
    if (hasTrackedViewRef.current) return;
    hasTrackedViewRef.current = true;
    trackOMREvent('test_pass_viewed', { source_page: 'test-pass' });
    for (const plan of TEST_PASS_PLAN_LIST) {
      trackOMREvent('view_item', {
        item_id: `test_pass_${plan.planId}`,
        item_name: plan.name,
        value: plan.priceRupees,
        currency: 'INR',
        source_page: 'test-pass',
      });
    }
  }, []);

  // On client load, silently check saved non-secret ref or signed-in session
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = loadTestPassOrderRef();
    if (saved) {
      setRecoveryOrderId(saved.orderId);
      setRecoveryPaymentId(saved.paymentId);
    }
    // Guest (bina login, bina saved ref) status call mat karo - server
    // 401 deta tha, console me bekar error. Login hote hi ye effect
    // user dependency se dobara chalega.
    if (!saved && !user) return;
    let mounted = true;
    void (async () => {
      const res = await checkTestPassStatus(
        saved ? { orderId: saved.orderId, paymentId: saved.paymentId } : undefined
      );
      if (!mounted || !res.ok) return;
      if (res.hasActivePass && res.pass) {
        setActivePass(res.pass);
        setExpiredPass(null);
      } else if (res.expired && res.expiredPass) {
        setExpiredPass(res.expiredPass);
      }
    })();
    return () => {
      mounted = false;
    };
    // Login baad me ho to bhi active pass auto-detect ho (duplicate
    // purchase rokne ke liye Buy button covered state isi par hai).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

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
    if (!pending || pending.product !== 'test-pass') return;
    if (!pending.ts || Date.now() - pending.ts > 15 * 60 * 1000) {
      try { sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* ignore */ }
      return;
    }
    const plan = TEST_PASS_PLAN_LIST.find((item) => item.planId === pending?.planId);
    if (!plan) return;
    pendingResumeRef.current = true;
    try { sessionStorage.removeItem(PENDING_CHECKOUT_KEY); } catch { /* ignore */ }
    void handleBuyPlan(plan, { skipAuthGate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const isPlanCovered = (planId: string) =>
    Boolean(
      activePass &&
        (activePass.planId === planId || activePass.planId === 'all-govt')
    );

  const handleBuyPlan = async (
    plan: TestPassPlanMeta,
    options?: {
      skipAuthGate?: boolean;
      resumeOrder?: Awaited<ReturnType<typeof createTestPassOrder>>;
    }
  ) => {
    if (inApp) {
      setFeedback({ type: 'info', message: APP_CHECKOUT_UNAVAILABLE_MESSAGE });
      return;
    }
    if (checkoutInFlightRef.current) return;
    // Duplicate purchase guard: active pass se covered plan dobara mat becho.
    if (isPlanCovered(plan.planId)) {
      setFeedback({
        type: 'info',
        message: `Aapka ${activePass?.planName || 'Test Pass'} pehle se active hai${
          activePass?.expiresAt
            ? ` (valid till ${formatPassExpiryDate(activePass.expiresAt)})`
            : ''
        } — dobara kharidne ki zaroorat nahi hai.`,
      });
      return;
    }
    // Buy intent login gate se PEHLE measure karo — guest login modal par
    // ruk jaye to login-drop checkout_started vs begin_checkout se dikhega.
    // Login ke baad auto-resume (skipAuthGate) par dobara fire nahi hota.
    if (!options?.resumeOrder) setCancelledCheckout(null);
    if (!options?.skipAuthGate && !options?.resumeOrder) {
      trackOMREvent('checkout_started', {
        item_id: `test_pass_${plan.planId}`,
        item_name: plan.name,
        value: plan.priceRupees,
        currency: 'INR',
        method: 'razorpay',
        source_page: 'test-pass',
        action_type: user ? 'logged_in' : 'guest_login_required',
      });
    }
    // Buy gate: order banne se pehle login mandatory. Selected plan
    // sessionStorage me preserve hota hai; login success par wahi
    // checkout auto-resume hota hai (guest recovery form alag se chalta hai).
    if (!options?.skipAuthGate && !user) {
      if (authLoading) {
        setFeedback({ type: 'info', message: 'Ek second, login check ho raha hai...' });
        return;
      }
      try {
        sessionStorage.setItem(
          PENDING_CHECKOUT_KEY,
          JSON.stringify({ product: 'test-pass', planId: plan.planId, ts: Date.now() })
        );
      } catch {
        // storage fail par bhi login modal khulega; plan dobara chunna padega
      }
      setFeedback({
        type: 'info',
        message: `${plan.name} lene ke liye pehle free login karein — login ke baad checkout wahi se shuru hoga.`,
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
      item_id: `test_pass_${plan.planId}`,
      item_name: plan.name,
      value: plan.priceRupees,
      currency: 'INR',
      method: 'razorpay',
      source_page: 'test-pass',
    });
    checkoutInFlightRef.current = true;
    setCheckingOutPlan(plan.planId);
    setCheckoutStage('creating');
    setFeedback(null);

    const release = () => {
      checkoutInFlightRef.current = false;
      setCheckingOutPlan(null);
      setCheckoutStage('idle');
    };

    try {
      const [orderResult, sdkLoaded] = await Promise.all([
        options?.resumeOrder?.ok
          ? Promise.resolve(options.resumeOrder)
          : createTestPassOrder(plan.planId),
        loadRazorpayCheckoutScript(),
      ]);

      if (!orderResult.ok) {
        setFeedback({
          type: 'error',
          message:
            'userMessage' in orderResult
              ? orderResult.userMessage
              : 'Payment shuru karne mein dikkat aayi.',
        });
        release();
        return;
      }

      if (!sdkLoaded || typeof window === 'undefined' || typeof window.Razorpay !== 'function') {
        setFeedback({
          type: 'error',
          message:
            'Razorpay checkout load nahi ho paaya. Kripya internet/ad-blocker check karke dobara try karein.',
        });
        release();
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
          product: 'test-pass',
          planId: orderResult.planId,
        },
        theme: { color: '#047857' },
        modal: {
          ondismiss: () => {
            trackOMREvent('payment_cancelled', {
              item_id: `test_pass_${plan.planId}`,
              item_name: plan.name,
              value: plan.priceRupees,
              currency: 'INR',
              method: 'razorpay',
              source_page: 'test-pass',
            });
            setCancelledCheckout({ plan, order: orderResult });
            setFeedback({
              type: 'info',
              message:
                'Payment cancel ho gaya hai, paise nahi kate. Resume Checkout dabakar wahi order se dobara try karein — duplicate payment nahi hoga.',
            });
            release();
          },
        },
        handler: (response: RazorpayPaymentSuccessPayload) => {
          void (async () => {
            setCheckoutStage('verifying');
            const verifyRes = await verifyTestPassPayment({
              payment: response,
              planId: plan.planId,
            });
            if (!verifyRes.ok) {
              setFeedback({
                type: 'error',
                paymentId: response?.razorpay_payment_id,
                message:
                  'userMessage' in verifyRes
                    ? verifyRes.userMessage
                    : 'Payment verify nahi ho saka.',
              });
              release();
              return;
            }

            setCancelledCheckout(null);
            // purchase event sirf server verify ke BAAD, sahi value ke saath
            trackPurchaseEvent({
              orderId: verifyRes.orderId,
              value: verifyRes.amount ? verifyRes.amount / 100 : plan.priceRupees,
              currency: 'INR',
              item_id: `test_pass_${verifyRes.planId}`,
              item_name: verifyRes.planName,
              method: 'razorpay',
              source_page: 'test-pass',
            });
            saveTestPassOrderRef({
              orderId: verifyRes.orderId,
              paymentId: verifyRes.paymentId,
              planId: verifyRes.planId,
            });
            setRecoveryOrderId(verifyRes.orderId);
            setRecoveryPaymentId(verifyRes.paymentId);
            setExpiredPass(null);
            setActivePass({
              orderId: verifyRes.orderId,
              paymentId: verifyRes.paymentId,
              planId: verifyRes.planId,
              planName: verifyRes.planName,
              grantedAt: verifyRes.grantedAt || new Date().toISOString(),
              expiresAt: verifyRes.expiresAt || '',
              status: 'active',
            });
            setFeedback({
              type: 'success',
              message: verifyRes.message,
            });
            release();
          })();
        },
      });

      rzp.on('payment.failed', (failure: RazorpayPaymentFailedPayload) => {
        trackOMREvent('payment_failed', {
          item_id: `test_pass_${plan.planId}`,
          item_name: plan.name,
          value: plan.priceRupees,
          currency: 'INR',
          method: 'razorpay',
          failure_reason: coarseFailureReason(failure),
          source_page: 'test-pass',
        });
        const reason = failure?.error?.description?.trim();
        setFeedback({
          type: 'error',
          message: reason
            ? `Payment poora nahi hua: ${reason}. Kripya dobara try karein.`
            : 'Payment poora nahi ho saka. Kripya dobara koshish karein.',
        });
        release();
      });

      rzp.open();
    } catch {
      setFeedback({
        type: 'error',
        message: 'Checkout kholne mein dikkat aayi. Kripya thodi der baad dobara try karein.',
      });
      release();
    }
  };

  const handleRecoverByIds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRecovering) return;
    setRecoveryError(null);
    setFeedback(null);

    const trimmedOrder = recoveryOrderId.trim();
    const trimmedPayment = recoveryPaymentId.trim();
    if (!isValidTestPassPaymentId(trimmedPayment) || (trimmedOrder && !isValidTestPassOrderId(trimmedOrder))) {
      setRecoveryError('Kripya sahi Payment ID (pay_...) dalein. Order ID optional hai.');
      return;
    }

    setIsRecovering(true);
    try {
      const res = await checkTestPassStatus({
        orderId: trimmedOrder,
        paymentId: trimmedPayment,
      });
      if (!res.ok) {
        setRecoveryError('userMessage' in res ? res.userMessage : 'Pass verify nahi ho saka.');
        return;
      }
      if (res.hasActivePass && res.pass) {
        trackOMREvent('purchase_recovered', {
          transaction_id: res.pass.orderId,
          item_id: `test_pass_${res.pass.planId}`,
          item_name: res.pass.planName,
          source: 'recovery_form',
          source_page: 'test-pass',
        });
        saveTestPassOrderRef({
          orderId: res.pass.orderId,
          paymentId: res.pass.paymentId,
          planId: res.pass.planId,
        });
        setActivePass(res.pass);
        setExpiredPass(null);
        setFeedback({
          type: 'success',
          message: `${res.pass.planName} active hai! Validity: ${formatPassExpiryDate(res.pass.expiresAt) || '6 months'}.`,
        });
      } else if (res.expired && res.expiredPass) {
        setActivePass(null);
        setExpiredPass(res.expiredPass);
        setRecoveryError(
          `Aapka ${res.expiredPass.planName} ${formatPassExpiryDate(res.expiredPass.expiresAt)} ko expire ho chuka hai.`
        );
      } else {
        setRecoveryError('Is Payment ID se koi active Test Pass nahi mila.');
      }
    } finally {
      setIsRecovering(false);
    }
  };

  const handleCheckSignedInPass = async (options?: { skipAuthGate?: boolean }) => {
    if (isCheckingAccount) return;
    // Guest ke paas session hai hi nahi — 'session expire' ki jagah
    // seedha login modal kholo, login ke baad check auto chalega.
    if (!options?.skipAuthGate && !user) {
      if (authLoading) {
        setFeedback({ type: 'info', message: 'Ek second, login check ho raha hai...' });
        return;
      }
      pendingAccountCheckRef.current = true;
      setRecoveryError(null);
      setFeedback({
        type: 'info',
        message: 'Account ka pass check karne ke liye pehle free login karein — login ke baad pass apne aap check ho jayega.',
      });
      setAuthModalOpen(true);
      return;
    }
    setIsCheckingAccount(true);
    setRecoveryError(null);
    setFeedback(null);
    try {
      const res = await checkTestPassStatus();
      if (!res.ok) {
        // Session re-bridge/refresh + ek retry service layer me ho chuka
        // hai (2026-12-30 fix). Fir bhi 401 ho to 'session expire' loop ki
        // jagah saaf message + login modal; login ke baad check auto chalega.
        if ('status' in res && res.status === 401) {
          pendingAccountCheckRef.current = true;
          setRecoveryError(null);
          setFeedback({
            type: 'info',
            message:
              'Login session connect nahi ho saka. Dobara sign in karein — login ke baad account ka pass apne aap check ho jayega.',
          });
          setAuthModalOpen(true);
          return;
        }
        setRecoveryError('userMessage' in res ? res.userMessage : 'Account pass check nahi ho saka.');
        return;
      }
      if (res.hasActivePass && res.pass) {
        setActivePass(res.pass);
        setExpiredPass(null);
        setFeedback({
          type: 'success',
          message: `${res.pass.planName} aapke account par active hai.`,
        });
      } else if (res.expired && res.expiredPass) {
        setActivePass(null);
        setExpiredPass(res.expiredPass);
        setRecoveryError(
          `Aapka ${res.expiredPass.planName} ${formatPassExpiryDate(res.expiredPass.expiresAt)} ko expire ho chuka hai.`
        );
      } else {
        setRecoveryError('Is account par koi active Test Pass nahi mila.');
      }
    } finally {
      setIsCheckingAccount(false);
    }
  };

  const handleInternalLink = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  const teachingRows = availability.rows.filter((row) => row.categoryId === 'cat-teaching' && row.total > 0);
  const teachingPaperCount = teachingRows.reduce((sum, row) => sum + row.total, 0);
  const teachingExamNames = teachingRows.map((row) => row.name).join(', ');

  // Demo count live catalog se — FAQ me hardcoded purana count nahi.
  const liveFaqs = TEST_PASS_FAQS.map((faq) =>
    faq.question.startsWith('Kya har exam')
      ? {
          ...faq,
          answer: `Jahan PYQ aur CBT dono live hain, wahan free registration ke baad 1 OMR demo (PYQ Library) + 1 CBT demo (CBT Library) milta hai. Jahan sirf ek mode live hai, wahan sirf usi mode ka demo milta hai${availability.demoTotal > 0 ? ` \u2014 kul ${availability.demoTotal} demo papers` : ''}. Jin exams ke papers abhi live nahi hain, unme abhi demo paper bhi uplabdh nahi hai.`,
        }
      : faq
  );

  // New Year Offer banner — sirf offer window (1–3 Jan) me, mobile + desktop dono.
  const offerBanner = !inApp && isTestPassOfferActive() ? (
    <section
      aria-label="New Year Offer"
      className="overflow-hidden rounded-[16px] bg-[#15233e] text-white shadow-[0_10px_24px_rgba(21,35,62,0.22)]"
    >
      <div className="flex items-center gap-4 p-5 sm:p-6">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#ffd54d]">
            New Year Offer · 1–3 Jan
          </p>
          <h2 className="mt-1.5 text-[22px] font-extrabold leading-tight sm:text-[28px]">
            Test Pass sasta, sirf 3 din
          </h2>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[14px] font-semibold">
            <span>
              Teaching <s className="text-[#93a5c4]">₹149</s>{' '}
              <strong className="text-[22px] font-extrabold text-[#ffd54d]">₹99</strong>
            </span>
            <span>
              All Govt <s className="text-[#93a5c4]">₹299</s>{' '}
              <strong className="text-[22px] font-extrabold text-[#ffd54d]">₹199</strong>
            </span>
          </p>
          <p className="mt-1.5 text-[12.5px] font-medium text-[#c7d7f5]">
            6 mahine · ek payment · auto-renewal nahi · 3 Jan ke baad regular price
          </p>
        </div>
        <div
          aria-hidden="true"
          className="hidden w-[96px] shrink-0 rotate-2 rounded-[8px] bg-white p-2.5 min-[420px]:block"
        >
          <p className="mb-1.5 text-center text-[8px] font-extrabold tracking-[0.12em] text-[#15233e]">
            OMR ANSWER SHEET
          </p>
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="mb-1 flex items-center justify-between last:mb-0">
              <span className="text-[8px] font-bold text-[#66758c]">{row}</span>
              {['A', 'B', 'C', 'D'].map((letter, i) => (
                <span
                  key={letter}
                  className={`grid h-[15px] w-[15px] place-items-center rounded-full border text-[8px] font-bold ${
                    i === row - 1
                      ? 'border-[#15233e] bg-[#15233e] text-white'
                      : 'border-[#b9c6de] text-[#66758c]'
                  }`}
                >
                  {letter}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  ) : null;

  return (
    <>
      <MobilePrototypePage
        routeLabel="/test-pass"
        title="Test Pass"
        onBack={() => onNavigate('home')}
      >
        <div className="space-y-4">
          {offerBanner}
          <section className="rounded-[16px] bg-[#1f5fe0] px-[22px] py-[26px] text-center text-white shadow-[0_8px_20px_rgba(23,72,181,0.25)]">
            <span className="mx-auto mb-[12px] grid h-[56px] w-[56px] place-items-center rounded-[14px] border border-[#fbbf24]/35 bg-[#f59e0b]/[0.16] text-[#fbbf24]">
              <Crown className="h-[27px] w-[27px]" aria-hidden="true" />
            </span>
            <p className="mb-0 text-[15px] font-bold leading-snug text-white">
              {`Ek pass · saare ${availability.totalPapers} papers unlock`}
            </p>
            <p className="mb-0 mt-[4px] text-[13px] font-medium text-[#c7d7f5]">
              {inApp ? (
                'Free demo papers app me hi use karein'
              ) : isTestPassOfferActive() ? (
                <>
                  <s>₹149</s> ₹99 Teaching · <s>₹299</s> ₹199 All Govt
                  <span className="mt-[2px] block font-extrabold text-[#ffd54d]">{TEST_PASS_OFFER_LABEL} · 6 mahine</span>
                </>
              ) : (
                '₹149 Teaching · ₹299 All Govt · 6 mahine'
              )}
            </p>
          </section>

          {activePass && (
            <section className="rounded-[16px] border border-[#bfe9dc] bg-[#e6f8f1] p-4">
              <p className="text-[16px] font-extrabold text-[#087f68]">{activePass.planName} active hai</p>
              <p className="mt-1 text-[13px] font-medium leading-relaxed text-[#1a2436]">
                Valid till {formatPassExpiryDate(activePass.expiresAt) || '6 calendar months'}
                {activePass.orderId ? ` • Order ${activePass.orderId}` : ' • Account par grant kiya gaya pass'}
              </p>
            </section>
          )}
          {!activePass && expiredPass && (
            <section className="rounded-[16px] border border-[#f3d5a4] bg-[#fff2de] p-4">
              <p className="text-[16px] font-extrabold text-[#b76c20]">{expiredPass.planName} expire ho chuka hai</p>
              <p className="mt-1 text-[13px] font-medium text-[#1a2436]">Validity {formatPassExpiryDate(expiredPass.expiresAt)} ko khatam hui thi.</p>
            </section>
          )}
          {feedback && (
            <section className={`rounded-[16px] border p-4 text-[14px] font-semibold leading-relaxed ${feedback.type === 'success' ? 'border-[#bfe9dc] bg-[#e6f8f1] text-[#087f68]' : feedback.type === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-[#c9dcff] bg-[#e9f0ff] text-[#2463eb]'}`}>
              {feedback.message}
              {feedback.paymentId && <span className="mt-1 block break-all font-mono text-[12px]">Payment ID: {feedback.paymentId}</span>}
              {cancelledCheckout && !inApp && (
                <button
                  type="button"
                  disabled={checkoutStage !== 'idle'}
                  onClick={() => {
                    trackOMREvent('resume_checkout_clicked', {
                      item_id: `test_pass_${cancelledCheckout.plan.planId}`,
                      value: cancelledCheckout.plan.priceRupees,
                      currency: 'INR',
                      method: 'razorpay',
                      source_page: 'test-pass',
                    });
                    void handleBuyPlan(cancelledCheckout.plan, {
                      skipAuthGate: true,
                      resumeOrder: cancelledCheckout.order,
                    });
                  }}
                  className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#047857] px-4 py-2 text-[13px] font-bold text-white disabled:opacity-60"
                >
                  Resume Checkout — {cancelledCheckout.plan.name}
                </button>
              )}
            </section>
          )}

          {TEST_PASS_PLAN_LIST.map((plan) => {
            const covered = isPlanCovered(plan.planId);
            const isTeaching = plan.planId === 'teaching';
            const checklist = isTeaching
              ? [
                  teachingPaperCount > 0
                    ? `${teachingPaperCount} live teaching papers${teachingExamNames ? ` • ${teachingExamNames}` : ''}`
                    : 'Teaching papers catalog me live hote hi shamil honge',
                  'PYQ PDF + Digital OMR + CBT, jahan available hai',
                  'Validity ke dauran naye teaching papers automatic shamil',
                  'Jahan PYQ + CBT dono live, wahan 1 OMR + 1 CBT demo free',
                ]
              : [
                  `${availability.totalPapers} live papers • ${availability.liveExamCount} exams`,
                  'Teaching + baaki sabhi live exam categories',
                  'PYQ PDF + Digital OMR + CBT, jahan available hai',
                  'Validity ke dauran naye papers automatic shamil',
                ];
            return (
              <section key={plan.planId} className={`relative rounded-[14px] border bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.05)] ${isTeaching ? 'border-[#1f5fe0] shadow-[0_0_0_1px_#1f5fe0]' : 'border-[#e3e8f1]'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[15.5px] font-extrabold leading-tight text-[#1a2436]">{plan.name}</h2>
                    {!inApp && (
                    <p className="mt-2 text-[23px] font-extrabold leading-none tracking-[-0.4px] text-[#1a2436]">
                      {plan.isOffer && (
                        <s className="mr-[6px] text-[15px] font-bold text-[#8a97a8]">₹{plan.regularPriceRupees}</s>
                      )}
                      ₹{plan.priceRupees} <span className="text-[12px] font-bold text-[#5d6b82]">/ 6 mahine</span>
                      {plan.isOffer && (
                        <span className="ml-[6px] rounded-[6px] bg-[#c62828] px-[7px] py-[3px] align-middle text-[10px] font-extrabold uppercase tracking-[0.04em] text-white">
                          New Year Offer
                        </span>
                      )}
                    </p>
                    )}
                  </div>
                  {isTeaching && <span className="absolute -top-[11px] right-[18px] rounded-[6px] bg-[#f59e0b] px-[11px] py-[5px] text-[10.5px] font-extrabold uppercase tracking-[0.05em] text-white">Popular</span>}
                </div>
                <ul className="mt-5 space-y-3">
                  {checklist.map((item) => (
                    <li key={item} className="flex gap-2.5 text-[13.5px] font-medium leading-snug text-[#3d4c68]">
                      <CheckCircle2 className="mt-0.5 h-[17px] w-[17px] shrink-0 text-[#16a34a]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                {inApp && !covered ? (
                  <p className="mt-5 rounded-[9px] bg-[#f1f4f8] px-[15px] py-[10px] text-center text-[13px] font-semibold text-[#53647c]">
                    {APP_CHECKOUT_UNAVAILABLE_MESSAGE}
                  </p>
                ) : (
                <button
                  type="button"
                  disabled={covered || checkingOutPlan !== null}
                  onClick={() => void handleBuyPlan(plan)}
                  className={`${mobilePrimaryButtonClass} mt-5 w-full`}
                >
                  {covered
                    ? activePass?.planId === plan.planId
                      ? 'Ye pass active hai'
                      : 'All Govt Pass me shamil hai'
                    : checkingOutPlan === plan.planId
                      ? checkoutStage === 'verifying' ? 'Payment verify ho raha hai…' : 'Checkout khul raha hai…'
                      : `Choose ${plan.name}`}
                </button>
                )}
              </section>
            );
          })}

          <MobileSectionTitle className="pt-3">Coverage — dono plan ki tulna</MobileSectionTitle>
          <section className="overflow-hidden rounded-[14px] border-2 border-[#1f5fe0] bg-white">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="bg-[#1f5fe0] text-white">
                  <th className="px-3 py-2.5 font-extrabold">Feature</th>
                  <th className="px-3 py-2.5 font-extrabold">Teaching{inApp ? '' : ` ${testPassPriceLabel('teaching')}`}</th>
                  <th className="px-3 py-2.5 font-extrabold">All Govt{inApp ? '' : ` ${testPassPriceLabel('all-govt')}`}</th>
                </tr>
              </thead>
              <tbody className="font-medium text-[#43536b]">
                {[
                  ['Live papers', `${teachingPaperCount} teaching`, `${availability.totalPapers} sabhi`],
                  ['Teaching exams', '✓', '✓'],
                  ['Baaki govt exams', '—', '✓'],
                  ['PYQ PDF + OMR + CBT', '✓', '✓'],
                  ['Naye papers automatic', '✓', '✓'],
                  ['Validity', '6 months', '6 months'],
                  ['Auto-renewal', 'Nahi', 'Nahi'],
                ].map(([feature, teaching, allGovt]) => (
                  <tr key={feature} className="border-t border-[#e3e8f1]">
                    <td className="px-3 py-2.5 font-bold text-[#1a2436]">{feature}</td>
                    <td className="px-3 py-2.5">{teaching}</td>
                    <td className="px-3 py-2.5">{allGovt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <MobileSectionTitle className="pt-3">Live availability</MobileSectionTitle>
          <div className="space-y-3">
            {availability.rows.map((row) => (
              <MobileListRow
                key={row.slug}
                icon={row.cbt > 0 && row.pyq === 0 ? <Monitor className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}
                title={row.name}
                subtitle={row.total > 0 ? `${row.total} live • ${row.pyq} PYQ • ${row.cbt} CBT • ${row.demo} demo • ${row.locked} pass` : 'Papers jald aa rahe hain'}
                onClick={() => onNavigate(`pyq/${row.slug}`)}
              />
            ))}
          </div>

          <MobileSectionTitle className="pt-3">Already bought?</MobileSectionTitle>
          <section className="rounded-[14px] border border-[#e3e8f1] bg-white p-4">
            <p className="text-[14px] font-medium leading-relaxed text-[#5d6b82]">
              Guest buyers sirf Payment ID daal kar pass recover karein. Order ID optional hai. Signed-in buyers account se check karein.
            </p>
            <button type="button" disabled={isCheckingAccount} onClick={() => void handleCheckSignedInPass()} className={`${mobileSecondaryButtonClass} mt-4 w-full`}>
              {isCheckingAccount ? 'Account check ho raha hai…' : 'Check account pass'}
            </button>
            <form onSubmit={(event) => void handleRecoverByIds(event)} className="mt-4 space-y-3">
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#1a2436]">Order ID (optional)</span>
                <input id="mobile-tp-recovery-order" type="text" value={recoveryOrderId} onChange={(event) => setRecoveryOrderId(event.target.value)} placeholder="order_... (optional)" autoComplete="off" className={`${mobileInputClass} font-mono`} />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#1a2436]">Payment ID</span>
                <input id="mobile-tp-recovery-payment" type="text" value={recoveryPaymentId} onChange={(event) => setRecoveryPaymentId(event.target.value)} placeholder="pay_..." autoComplete="off" className={`${mobileInputClass} font-mono`} />
              </label>
              <button type="submit" disabled={isRecovering} className={`${mobilePrimaryButtonClass} sticky bottom-[84px] z-10 w-full shadow-[0_6px_16px_rgba(31,95,224,0.28)]`}>
                {isRecovering ? 'Verify ho raha hai…' : 'Recover Test Pass'}
              </button>
            </form>
            {recoveryError && <p className="mt-3 rounded-[13px] bg-[#fff2de] px-3.5 py-3 text-[13px] font-semibold leading-relaxed text-[#8a5414]">{recoveryError}</p>}
          </section>

          <MobileInfoStrip>
            Kuch papers key-only hote hain — answer key + OMR sheet, question text nahi. Kharidne se pehle paper card par content label dekho. Refund rules ke liye Refund Policy page dekho.
          </MobileInfoStrip>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => onNavigate('pyq')} className={mobileSecondaryButtonClass}>PYQ demos</button>
            <button type="button" onClick={() => onNavigate('cbt')} className={mobileSecondaryButtonClass}>CBT demos</button>
          </div>
          <button type="button" onClick={() => onNavigate('refund')} className={`${mobileSecondaryButtonClass} w-full`}>Refund Policy</button>

          <MobileSectionTitle className="pt-3">Questions</MobileSectionTitle>
          <div className="space-y-3">
            {liveFaqs.map((faq) => (
              <details key={faq.question} className="rounded-[14px] border border-[#e3e8f1] bg-white p-4">
                <summary className="cursor-pointer text-[15px] font-bold leading-snug text-[#1a2436]">{faq.question}</summary>
                <p className="mt-2 text-[14px] font-medium leading-relaxed text-[#5d6b82]">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </MobilePrototypePage>
    <div className="hidden min-h-screen bg-[#f3f6fb] px-7 pb-[34px] pt-[25px] text-[#15233e] md:block">
      <div className="mx-auto w-full max-w-[1320px]">
        <nav aria-label="Breadcrumb" className="mb-[18px] flex items-center gap-2 text-[12px] text-[#79879b]">
          <button type="button" onClick={() => onNavigate('home')} className="cursor-pointer font-semibold text-[#5876bb] hover:underline">Home</button>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span aria-current="page">Test Pass</span>
        </nav>
        <header className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h1 className="mb-[7px] text-[31px] font-bold leading-[1.15] tracking-[-1.1px] text-[#15233e]">Choose your Test Pass</h1>
            <p className="max-w-[780px] text-[14px] leading-[1.5] text-[#66758c]">6 months · ek payment · auto-renewal nahi.</p>
          </div>
          <button type="button" onClick={() => onNavigate('pyq')} className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]"><BookOpen className="h-4 w-4" aria-hidden="true" />Browse free demos</button>
        </header>
        {offerBanner && <div className="mb-[15px]">{offerBanner}</div>}
        {/* Active / Expired Pass Status */}
        {activePass && (
          <section
            role="status"
            className="mb-[15px] flex items-center justify-between gap-4 rounded-[15px] border-2 border-emerald-300 bg-emerald-50 p-5"
          >
            <div className="flex items-start gap-3">
              <LockOpen className="w-6 h-6 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {activePass.planName} Active Hai
                </h2>
                <p className="text-xs sm:text-sm text-slate-700">
                  {activePass.orderId ? (
                    <>
                      Order: <span className="font-mono font-bold">{activePass.orderId}</span> •{' '}
                    </>
                  ) : (
                    <>Account par grant kiya gaya pass • </>
                  )}
                  Valid
                  till:{' '}
                  <strong className="text-slate-900">
                    {formatPassExpiryDate(activePass.expiresAt) || '6 calendar months'}
                  </strong>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('pyq')}
                className="px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-bold rounded-xl transition cursor-pointer"
              >
                PYQ Library Kholein
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cbt')}
                className="px-4 py-2.5 bg-white hover:bg-emerald-100 text-[#0F172A] border border-emerald-300 text-xs sm:text-sm font-bold rounded-xl transition cursor-pointer"
              >
                CBT Library Kholein
              </button>
            </div>
          </section>
        )}

        {!activePass && expiredPass && (
          <section
            role="status"
            className="mb-[15px] flex items-start gap-3 rounded-[15px] border border-amber-300 bg-amber-50 p-5 text-[13px] text-amber-950"
          >
            <CalendarClock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Aapka {expiredPass.planName} expire ho chuka hai</p>
              <p className="mt-0.5">
                Validity {formatPassExpiryDate(expiredPass.expiresAt)} ko khatam hui thi. Jahan PYQ
                aur CBT dono live hain, wahan 1 OMR demo + 1 CBT demo free hai; jahan sirf ek mode live hai, wahan usi ka demo free hai; baaki live papers unlock
                karne ke liye neeche se naya pass chunein.
              </p>
            </div>
          </section>
        )}

        {/* Feedback Banner */}
        {feedback && (
          <div
            role="alert"
            className={`mb-[15px] flex items-start gap-2.5 rounded-[15px] border p-4 text-[13px] ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : feedback.type === 'error'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-slate-50 border-slate-300 text-slate-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="space-y-1">
              <p className="font-semibold">{feedback.message}</p>
              {feedback.paymentId && (
                <p className="font-mono text-xs">Payment ID: {feedback.paymentId}</p>
              )}
              {cancelledCheckout && !inApp && (
                <button
                  type="button"
                  disabled={checkoutStage !== 'idle'}
                  onClick={() => {
                    trackOMREvent('resume_checkout_clicked', {
                      item_id: `test_pass_${cancelledCheckout.plan.planId}`,
                      value: cancelledCheckout.plan.priceRupees,
                      currency: 'INR',
                      method: 'razorpay',
                      source_page: 'test-pass',
                    });
                    void handleBuyPlan(cancelledCheckout.plan, {
                      skipAuthGate: true,
                      resumeOrder: cancelledCheckout.order,
                    });
                  }}
                  className="mt-2 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#047857] hover:bg-[#065F46] px-4 py-2 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                >
                  Resume Checkout — {cancelledCheckout.plan.name}
                </button>
              )}
            </div>
          </div>
        )}

        <section id="plans">
          <div className="grid grid-cols-2 gap-[15px]">
            {TEST_PASS_PLAN_LIST.map((plan) => {
              const isAllGovt = plan.planId === 'all-govt';
              const isLoading = checkingOutPlan === plan.planId;
              const covered = isPlanCovered(plan.planId);
              const isUpgrade =
                Boolean(activePass) && !covered && plan.planId === 'all-govt';
              return (
                <article
                  key={plan.planId}
                  className={`relative flex flex-col gap-[14px] rounded-[15px] bg-white p-6 shadow-[0_2px_8px_rgba(25,45,80,0.045)] ${isAllGovt ? 'border-2 border-[#235ee8]' : 'border border-[#dfe6ef]'}`}
                >
                  <div className="flex flex-col gap-[14px]">
                    <div className="flex flex-col gap-[14px]">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[22px] font-bold leading-[1.25] tracking-[-0.55px] text-[#15233e]">
                          {plan.name}
                        </h2>
                        <span className={`inline-flex items-center rounded-[6px] px-2 py-1 text-[11px] font-bold ${isAllGovt ? 'bg-[#edf2fc] text-[#2b50a4]' : 'bg-[#f1f4f8] text-[#53647c]'}`}>
                          {isAllGovt ? 'ALL EXAM CATEGORIES' : 'TEACHING EXAMS'}
                        </span>
                      </div>
                      <p className="text-[14px] leading-[1.5] text-[#66758c]">
                        {isAllGovt ? 'Sabhi live exam categories.' : 'Sirf teaching exams.'}
                      </p>
                      {!inApp && (
                      <div className="flex items-baseline gap-2 tabular-nums">
                        {plan.isOffer && (
                          <s className="text-[20px] font-bold text-[#8a97a8]">₹{plan.regularPriceRupees}</s>
                        )}
                        <span className="text-[38px] font-extrabold leading-none tracking-[-1px] text-[#15233e]">
                          ₹{plan.priceRupees}
                        </span>
                        {plan.isOffer && (
                          <span className="rounded-[6px] bg-[#c62828] px-2 py-1 text-[11px] font-bold uppercase text-white">
                            New Year Offer
                          </span>
                        )}
                        <span className="text-[13px] font-semibold text-[#66758c]">/ 6 months</span>
                      </div>
                      )}
                    </div>

                    <div className="rounded-[9px] bg-[#f6f8fc] p-[11px] text-[13px] leading-[1.5] text-[#15233e]">
                      <strong className="block">Covered exams</strong>
                      {plan.coveredExams}
                    </div>

                    <ul className="grid list-none gap-[10px] p-0 text-[14px] text-[#15233e]">
                      {plan.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-[9px]">
                          <CheckCircle2
                            className="mt-[2px] h-4 w-4 shrink-0 text-[#087e69]"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {inApp && !covered ? (
                    <p className="mt-auto rounded-[9px] bg-[#f1f4f8] px-[15px] py-[10px] text-center text-[13px] font-semibold text-[#53647c]">
                      {APP_CHECKOUT_UNAVAILABLE_MESSAGE}
                    </p>
                  ) : (
                  <button
                    type="button"
                    onClick={() => void handleBuyPlan(plan)}
                    disabled={checkingOutPlan !== null || covered}
                    aria-busy={isLoading}
                    className="mt-auto inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-[15px] py-[10px] text-[14px] font-[650] text-white transition hover:border-[#1647bf] hover:bg-[#1647bf] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>
                          {checkoutStage === 'verifying'
                            ? 'Payment Verify Ho Raha Hai...'
                            : 'Payment Khul Raha Hai...'}
                        </span>
                      </>
                    ) : covered ? (
                      <span>
                        {activePass?.planId === plan.planId
                          ? '✓ Ye pass active hai'
                          : '✓ All Govt Pass me shamil hai'}
                        {activePass?.expiresAt
                          ? ` (valid till ${formatPassExpiryDate(activePass.expiresAt)})`
                          : ''}
                      </span>
                    ) : (
                      <>
                        <span>
                          {isUpgrade ? 'Upgrade to All Govt' : `Buy ${plan.name}`} — ₹{plan.priceRupees}
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </>
                    )}
                  </button>
                  )}
                </article>
              );
            })}
          </div>

          <div className="mt-7 flex items-center gap-[10px] rounded-[11px] border border-[#efdfaf] bg-[#fff9ed] px-[15px] py-[13px] text-[13px] text-[#7d5623]">
            <Info className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="text-[#7d5623]"><strong className="text-[#6d451b]">Check paper availability before buying.</strong> Some papers provide only the answer key and OMR sheet; the question paper is not included. Check each paper label in the live library.</p>
          </div>

          <section className="mt-7" aria-labelledby="compare-access-heading">
            <h2 id="compare-access-heading" className="mb-[14px] text-[24px] font-extrabold leading-[1.25] tracking-[-0.55px] text-[#15233e]">Coverage — Compare access</h2>
          <div className="overflow-hidden rounded-[15px] border-2 border-[#235ee8] bg-white shadow-[0_4px_16px_rgba(35,94,232,0.12)]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[#1647bf] bg-[#235ee8] font-bold text-white">
                    <th className="py-3 px-4 sm:px-6">Feature</th>
                    <th className="py-3 px-4">Teaching Pass</th>
                    <th className="py-3 px-4">All Govt Exam Pass</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-3 px-4 sm:px-6 font-semibold text-slate-900">Price</td>
                    <td className="py-3 px-4 font-bold text-slate-900 tabular-nums">
                      {getTestPassPrice('teaching').isOffer && <s className="mr-1.5 font-semibold text-slate-400">₹149</s>}
                      {testPassPriceLabel('teaching')}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 tabular-nums">
                      {getTestPassPrice('all-govt').isOffer && <s className="mr-1.5 font-semibold text-slate-400">₹299</s>}
                      {testPassPriceLabel('all-govt')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 sm:px-6 font-semibold text-slate-900">Validity</td>
                    <td className="py-3 px-4 text-slate-700">6 calendar months</td>
                    <td className="py-3 px-4 text-slate-700">6 calendar months</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 sm:px-6 font-semibold text-slate-900">
                      Teaching Exams (live papers)
                    </td>
                    <td className="py-3 px-4 text-[#047857] font-bold">
                      Included — jin teaching exams ke papers live hain
                    </td>
                    <td className="py-3 px-4 text-[#047857] font-bold">
                      Included — jin teaching exams ke papers live hain
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 sm:px-6 font-semibold text-slate-900">
                      Baaki Exam Categories (live papers)
                    </td>
                    <td className="py-3 px-4 text-slate-500">Not included</td>
                    <td className="py-3 px-4 text-[#047857] font-bold">
                      Included — jin exams ke papers live hain; zero-paper exams abhi shamil nahi
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 sm:px-6 font-semibold text-slate-900">
                      Modes Included
                    </td>
                    <td className="py-3 px-4 text-slate-700">PYQ PDF + OMR + CBT</td>
                    <td className="py-3 px-4 text-slate-700">PYQ PDF + OMR + CBT</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 sm:px-6 font-semibold text-slate-900">
                      New Papers Added During 6 Months
                    </td>
                    <td className="py-3 px-4 text-slate-700">Teaching category automatic</td>
                    <td className="py-3 px-4 text-slate-700">All categories automatic</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 sm:px-6 font-semibold text-slate-900">
                      Free Demo Paper (live-paper exams me)
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      Jahan PYQ + CBT dono live, wahan 1 OMR + 1 CBT demo free; sirf ek mode live ho to usi ka demo (everyone)
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      Jahan PYQ + CBT dono live, wahan 1 OMR + 1 CBT demo free; sirf ek mode live ho to usi ka demo (everyone)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          </section>
        </section>

        {/* Live Catalog Availability (dynamic, catalog se) */}
        <section id="availability" className="mt-7">
          <div className="mb-[14px] max-w-[780px]">
            <h2 className="mb-1 text-[22px] font-bold leading-[1.25] tracking-[-0.55px] text-[#15233e]">
              Abhi Kaun Se Exams Ke Papers Live Hain?
            </h2>
            <p className="text-[14px] leading-[1.5] text-[#66758c]">
              Ye counts live catalog se aate hain aur papers judne par badalte rehte hain. Jin
              exams ke papers abhi live nahi hain, wo abhi pass me shamil nahi hain — pass ki
              validity ke dauran unke papers add hone par wo shamil ho jayenge.
            </p>
            {availability.totalPapers > 0 && (
              <p className="text-xs sm:text-sm font-semibold text-slate-700">
                Abhi {availability.liveExamCount} exams ke {availability.totalPapers} papers
                live hain ({availability.demoTotal} free demo + {availability.lockedTotal} Test
                Pass locked).
              </p>
            )}
          </div>

          <div className="overflow-hidden rounded-[15px] border border-[#dfe6ef] bg-white shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                    <th className="py-3 px-4 sm:px-6">Exam</th>
                    <th className="py-3 px-4">Kaunsa Pass</th>
                    <th className="py-3 px-4">Total Papers (PYQ + CBT)</th>
                    <th className="py-3 px-4">Free Demo Papers</th>
                    <th className="py-3 px-4">Locked Papers (Test Pass)</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {availability.rows.map((row) => {
                    const planLabel =
                      getRequiredPassPlanClient({
                        examSlug: row.slug,
                        categoryId: row.categoryId,
                      }) === 'teaching'
                        ? `Teaching ${testPassPriceLabel('teaching')}`
                        : `All Govt ${testPassPriceLabel('all-govt')}`;
                    // First paint par catalog loaded nahi hota (sirf bundled
                    // demo papers) — tab zero rows ko 'jald aa rahe' mat bolo.
                    const catalogReady =
                      cmsVersion > 0 || availability.totalPapers > 20;
                    const statusLabel =
                      !catalogReady
                        ? 'Catalog load ho raha hai'
                        : row.total === 0
                          ? 'Papers jald aa rahe hain — abhi shamil nahi'
                          : row.locked === 0
                            ? 'Sirf demo live hai — locked papers abhi nahi'
                            : 'Live hai';
                    return (
                      <tr key={row.slug}>
                        <td className="py-3 px-4 sm:px-6 font-semibold text-slate-900">
                          {row.name}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{planLabel}</td>
                        <td className="py-3 px-4 text-slate-700 tabular-nums">
                          {cmsVersion === 0 && availability.totalPapers <= 20
                            ? '—'
                            : `${row.total} (${row.pyq} PYQ + ${row.cbt} CBT)`}
                        </td>
                        <td className="py-3 px-4 text-slate-700 tabular-nums">
                          {cmsVersion === 0 && availability.totalPapers <= 20 ? '—' : row.demo}
                        </td>
                        <td className="py-3 px-4 text-slate-700 tabular-nums">
                          {cmsVersion === 0 && availability.totalPapers <= 20 ? '—' : row.locked}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{statusLabel}</td>
                      </tr>
                    );
                  })}
                  {availability.rows.length === 0 && (
                    <tr>
                      <td className="py-3 px-4 sm:px-6 text-slate-600" colSpan={6}>
                        Catalog load ho raha hai — exam-wise counts jald dikhenge.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mt-7 grid grid-cols-2 items-start gap-[15px]">
          {/* Guest & Signed-in Pass Recovery */}
        <div>
            <h2 className="mb-[14px] text-[22px] font-bold leading-[1.25] tracking-[-0.55px] text-[#15233e]">Already purchased?</h2>
            <section id="recover-pass" className="rounded-[15px] border border-[#dfe6ef] bg-white p-[22px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Repeat className="w-5 h-5 text-[#047857]" aria-hidden="true" />
                <h3 className="text-[17px] font-bold leading-[1.35] text-[#15233e]">Recover your access</h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                Guest buyers sirf Payment ID daal kar pass recover karein. Order ID optional hai. Signed-in buyers seedhe
                account se check kar sakte hain.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCheckSignedInPass()}
              disabled={isCheckingAccount}
              className="shrink-0 inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-900 border border-slate-300 text-xs font-bold rounded-xl transition cursor-pointer"
            >
              {isCheckingAccount ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
              )}
              <span>Account Pass Check Karein</span>
            </button>
          </div>

          <form onSubmit={(e) => void handleRecoverByIds(e)} className="mt-4 grid gap-3">
            <div>
              <label
                htmlFor="tp-recovery-order"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Order ID (optional)
              </label>
              <input
                id="tp-recovery-order"
                type="text"
                value={recoveryOrderId}
                onChange={(e) => setRecoveryOrderId(e.target.value)}
                placeholder="order_... (optional)"
                autoComplete="off"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#047857]/30 focus:border-[#047857]"
              />
            </div>
            <div>
              <label
                htmlFor="tp-recovery-payment"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Payment ID
              </label>
              <input
                id="tp-recovery-payment"
                type="text"
                value={recoveryPaymentId}
                onChange={(e) => setRecoveryPaymentId(e.target.value)}
                placeholder="pay_..."
                autoComplete="off"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#047857]/30 focus:border-[#047857]"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={isRecovering}
                className="w-full min-h-[44px] px-5 py-2.5 border border-[#235ee8] bg-[#235ee8] hover:bg-[#1647bf] disabled:opacity-60 text-white text-[14px] font-[650] rounded-[9px] inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {isRecovering && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>Recover Test Pass</span>
              </button>
            </div>
          </form>

          {recoveryError && (
            <p className="text-xs sm:text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              {recoveryError}
            </p>
          )}
        </section>
            </div>
          {/* FAQs */}
        <div>
            <h2 className="mb-[14px] text-[22px] font-bold leading-[1.25] tracking-[-0.55px] text-[#15233e]">Frequently asked questions</h2>
          <div className="overflow-hidden rounded-[15px] border border-[#dfe6ef] bg-white shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
            {liveFaqs.map((faq) => (
              <details key={faq.question} className="border-b border-[#dfe6ef] px-4 py-[14px] last:border-b-0">
                <summary className="cursor-pointer text-[14px] font-[650] text-[#15233e]">{faq.question}</summary>
                <p className="mt-2 text-[13px] leading-[1.5] text-[#66758c]">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
        </section>

        {/* Honest Notice */}
        <section className="mt-7 flex items-center gap-4 rounded-[15px] border border-emerald-200 bg-emerald-50/60 p-6">
          <div className="w-11 h-11 rounded-xl bg-white border border-emerald-200 flex items-center justify-center text-[#047857] shrink-0">
            <FileText className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <h2 className="font-extrabold uppercase tracking-wider text-[#047857]">
              Saaf aur Imaandar Jankari
            </h2>
            <p>
              OMRWallah par live papers catalog samay ke saath badhta rehta hai, isliye upar
              availability table ke live counts hi sahi jaankari hain — koi fixed paper count ya
              guarantee nahi likhi gayi hai. Kharidne se pehle apne exam ke live papers aur 1 free
              demo paper (jahan papers live hain) zaroor practice karke dekhein. Refund niyam ke
              liye{' '}
              <a
                href="/refund"
                onClick={(e) => handleInternalLink(e, 'refund')}
                className="text-[#047857] font-bold hover:underline"
              >
                Refund Policy
              </a>{' '}
              dekhein.
            </p>
          </div>
        </section>

        {/* Explore Free Tools */}
        <section className="mt-7 grid grid-cols-2 gap-[14px]">
          <a
            href="/pyq"
            onClick={(e) => handleInternalLink(e, 'pyq')}
            className="ow-card bg-white p-5 flex items-center justify-between gap-4 hover:border-emerald-300 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#047857] flex items-center justify-center">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                  PYQ Library Dekhein
                </h3>
                <p className="text-xs text-slate-600">Live-paper exams me OMR + CBT demo try karein</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
          </a>
          <a
            href="/cbt"
            onClick={(e) => handleInternalLink(e, 'cbt')}
            className="ow-card bg-white p-5 flex items-center justify-between gap-4 hover:border-emerald-300 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#047857] flex items-center justify-center">
                <Monitor className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                  CBT Library Dekhein
                </h3>
                <p className="text-xs text-slate-600">Computer-based exam simulator experience</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
          </a>
        </section>
      </div>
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
          if (pendingAccountCheckRef.current) {
            pendingAccountCheckRef.current = false;
            void handleCheckSignedInPass({ skipAuthGate: true });
          }
          // Login success par pending checkout yahin resume karo
          // (user state effect bhi chalega, par pending pehle hi saaf
          // ho jayega isliye double checkout nahi hoga).
          try {
            const raw = sessionStorage.getItem(PENDING_CHECKOUT_KEY);
            const pending = raw ? JSON.parse(raw) : null;
            const plan = TEST_PASS_PLAN_LIST.find(
              (item) => pending?.product === 'test-pass' && item.planId === pending?.planId
            );
            if (plan && !pendingResumeRef.current) {
              pendingResumeRef.current = true;
              sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
              void handleBuyPlan(plan, { skipAuthGate: true });
            }
          } catch {
            // pending na mile to user dobara Buy dabayega (ab logged-in hai)
          }
        }}
      />
    </>
  );
};
