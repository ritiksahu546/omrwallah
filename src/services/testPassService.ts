import { auth } from '../lib/firebase';
import { getTestPassPrice } from '../lib/testPassOffer';
import { ensureSupabaseAccessToken, isSupabaseActive } from '../lib/supabase';
import { APP_CHECKOUT_UNAVAILABLE_MESSAGE, isAndroidApp } from '../utils/appContext';
import {
  RazorpayPaymentFailedPayload,
  RazorpayPaymentSuccessPayload,
  getCurrentBuyerPrefill,
  loadRazorpayCheckoutScript,
} from './examPlannerPaymentService';

export type { RazorpayPaymentFailedPayload, RazorpayPaymentSuccessPayload };
export { getCurrentBuyerPrefill, loadRazorpayCheckoutScript };

export type TestPassPlanId = 'teaching' | 'all-govt';
export const TEST_PASS_VERIFY_TIMEOUT_MS = 10_000;

export interface TestPassPlanMeta {
  planId: TestPassPlanId;
  name: string;
  shortName: string;
  /** Abhi lagne wala price — New Year Offer window (1-3 Jan) me offer price. */
  priceRupees: number;
  amountPaise: number;
  /** Kata hua dikhane ke liye regular price (149 / 299). */
  regularPriceRupees: number;
  isOffer: boolean;
  durationLabel: string;
  tagline: string;
  coveredExams: string;
  highlights: string[];
}

const teachingPrice = getTestPassPrice('teaching');
const allGovtPrice = getTestPassPrice('all-govt');

export const TEST_PASS_PLAN_LIST: TestPassPlanMeta[] = [
  {
    planId: 'teaching',
    name: 'Teaching Pass',
    shortName: 'Teaching Pass',
    priceRupees: teachingPrice.priceRupees,
    amountPaise: teachingPrice.amountPaise,
    regularPriceRupees: teachingPrice.regularPriceRupees,
    isOffer: teachingPrice.isOffer,
    durationLabel: '6 months',
    tagline: 'Teaching exams ke liye 6 mahine ka poora access',
    coveredExams: 'Teaching-category exams ke jo papers catalog me live hain (exam-wise demo/locked counts neeche availability table me dekhein; jin teaching exams ke papers abhi live nahi hain, wo abhi shamil nahi hain)',
    highlights: [
      'Catalog me live covered papers: PYQ PDF download + OMR mode + CBT mode',
      '6 mahine ke dauran jo bhi naye teaching papers add honge, automatic shamil',
      'Jin exams ke papers live hain, unme 1 demo paper sabke liye free (free registration ke baad, bina payment)',
      'One-time payment — koi auto-renewal nahi',
    ],
  },
  {
    planId: 'all-govt',
    name: 'All Govt Exam Pass',
    shortName: 'All Govt Pass',
    priceRupees: allGovtPrice.priceRupees,
    amountPaise: allGovtPrice.amountPaise,
    regularPriceRupees: allGovtPrice.regularPriceRupees,
    isOffer: allGovtPrice.isOffer,
    durationLabel: '6 months',
    tagline: 'Teaching + baaki sabhi categories ke live papers ke liye 6 mahine ka access',
    coveredExams: 'Teaching + baaki sabhi exam categories ke jo papers catalog me live hain (exam-wise demo/locked counts neeche availability table me dekhein; jin exams ke papers abhi live nahi hain, wo abhi shamil nahi hain)',
    highlights: [
      'Catalog me live sabhi categories ke papers: PYQ PDF download + OMR mode + CBT mode',
      '6 mahine ke dauran judne wale sabhi naye papers automatic shamil',
      'Jin exams ke papers live hain, unme 1 demo paper sabke liye free (free registration ke baad, bina payment)',
      'One-time payment — koi auto-renewal nahi',
    ],
  },
];

export interface ActiveTestPassInfo {
  orderId: string;
  paymentId: string;
  planId: TestPassPlanId;
  planName: string;
  grantedAt: string;
  expiresAt: string;
  status: 'active';
}

export interface ExpiredTestPassInfo {
  orderId: string;
  paymentId: string;
  planId: TestPassPlanId;
  planName: string;
  grantedAt: string;
  expiresAt: string;
}

export interface TestPassOrderResponse {
  ok: true;
  orderId: string;
  amount: number;
  currency: 'INR';
  keyId: string;
  planId: TestPassPlanId;
  productFamily: 'test-pass';
  planName: string;
  description: string;
  durationMonths: number;
}

export interface TestPassVerifySuccessResponse {
  ok: true;
  verified: true;
  alreadyRecorded: boolean;
  entitlementRecorded: boolean;
  orderId: string;
  paymentId: string;
  planId: TestPassPlanId;
  productFamily: 'test-pass';
  planName: string;
  amount: number;
  currency: 'INR';
  durationMonths: number;
  grantedAt?: string;
  expiresAt?: string;
  deliveryStatus: 'active';
  message: string;
}

export interface TestPassStatusResponse {
  ok: true;
  hasActivePass: boolean;
  expired?: boolean;
  code?: string;
  authMethod?: string;
  pass: ActiveTestPassInfo | null;
  expiredPass?: ExpiredTestPassInfo | null;
  error?: string;
}

export interface TestPassApiErrorResult {
  ok: false;
  code?: string;
  status?: number;
  userMessage: string;
}

export interface SavedTestPassOrderRef {
  orderId: string;
  planId: TestPassPlanId;
  paymentId: string;
}

export const TEST_PASS_ORDER_REF_STORAGE_KEY = 'omrwallah_test_pass_order_ref';

const ORDER_ID_RE = /^order_[a-zA-Z0-9]{6,64}$/;
const PAYMENT_ID_RE = /^pay_[a-zA-Z0-9]{6,64}$/;

export function isValidTestPassOrderId(value: unknown): value is string {
  return typeof value === 'string' && ORDER_ID_RE.test(value.trim());
}

export function isValidTestPassPaymentId(value: unknown): value is string {
  return typeof value === 'string' && PAYMENT_ID_RE.test(value.trim());
}

/**
 * Persists ONLY non-secret identifiers ({ orderId, planId, paymentId }) in localStorage
 * so returning buyers can recover their pass status cleanly across page reloads.
 * NEVER stores razorpay_signature, auth tokens, or PDF URLs.
 */
export function saveTestPassOrderRef(ref: SavedTestPassOrderRef): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  const orderId = typeof ref.orderId === 'string' ? ref.orderId.trim() : '';
  const paymentId = typeof ref.paymentId === 'string' ? ref.paymentId.trim() : '';
  const planId = ref.planId === 'teaching' || ref.planId === 'all-govt' ? ref.planId : null;
  if (!isValidTestPassOrderId(orderId) || !isValidTestPassPaymentId(paymentId) || !planId) {
    return false;
  }
  try {
    window.localStorage.setItem(
      TEST_PASS_ORDER_REF_STORAGE_KEY,
      JSON.stringify({ orderId, planId, paymentId })
    );
    return true;
  } catch {
    return false;
  }
}

export function loadTestPassOrderRef(): SavedTestPassOrderRef | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(TEST_PASS_ORDER_REF_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const orderId = typeof parsed.orderId === 'string' ? parsed.orderId.trim() : '';
    const paymentId = typeof parsed.paymentId === 'string' ? parsed.paymentId.trim() : '';
    const planId = parsed.planId === 'teaching' || parsed.planId === 'all-govt' ? parsed.planId : null;
    if (!isValidTestPassOrderId(orderId) || !isValidTestPassPaymentId(paymentId) || !planId) {
      return null;
    }
    return { orderId, planId, paymentId };
  } catch {
    return null;
  }
}

async function buildAuthHeaders(forceSessionRefresh = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(isAndroidApp() ? { 'X-OMR-App': 'android-twa' } : {}),
  };
  // VITE_BACKEND=supabase par SIRF Supabase session token bhejo.
  // Server supabase mode me sirf Supabase token verify karta hai; Firebase
  // token bhejne par /api/test-pass/status 401 deta tha (gig unlock bug).
  // Session missing/expired ho to central helper Firebase login se bridge
  // karke naya Supabase session banata hai (2026-12-30 fix) — pehle bina
  // token request jati thi aur Account Pass Check 401 'session expire'
  // deta tha, jabki navbar signed-in dikhta tha. Firebase token API ko
  // kabhi nahi jata; bridge endpoint hi uska ekmatra istemal hai.
  if (isSupabaseActive()) {
    const token = await ensureSupabaseAccessToken(
      async () => (auth?.currentUser ? auth.currentUser.getIdToken() : null),
      { force: forceSessionRefresh },
    ).catch(() => null);
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }
  try {
    const user = auth?.currentUser;
    if (user) {
      const idToken = await user.getIdToken();
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
    }
  } catch {
    // Continue cleanly as guest if token lookup fails
  }
  return headers;
}

/**
 * Auth header ke saath fetch; 401 aaye to ek baar session re-bridge/refresh
 * karke retry (2026-12-30 session fix). Dusri baar bhi 401 ho to wahi
 * response caller ko jata hai — 'session expire' loop kabhi nahi.
 * makeBody headers dekh kar body banata hai (guest order/payment IDs sirf
 * bina-token request me jate hain).
 */
async function authFetch(
  url: string,
  init: { method?: string; signal?: AbortSignal; makeBody?: (headers: Record<string, string>) => string },
): Promise<Response> {
  const headers = await buildAuthHeaders();
  const res = await fetch(url, {
    method: init.method || 'POST',
    headers,
    body: init.makeBody ? init.makeBody(headers) : undefined,
    signal: init.signal || AbortSignal.timeout(30000),
  });
  if (res.status !== 401 || !isSupabaseActive()) return res;
  const retryHeaders = await buildAuthHeaders(true);
  if (!retryHeaders.Authorization || retryHeaders.Authorization === headers.Authorization) {
    return res;
  }
  return fetch(url, {
    method: init.method || 'POST',
    headers: retryHeaders,
    body: init.makeBody ? init.makeBody(retryHeaders) : undefined,
    signal: init.signal || AbortSignal.timeout(30000),
  });
}


function mapError(code?: string, status?: number, fallback?: string): string {
  if (code === 'APP_CHECKOUT_UNAVAILABLE') {
    return APP_CHECKOUT_UNAVAILABLE_MESSAGE;
  }
  if (code === 'PAYMENTS_NOT_CONFIGURED' || status === 503) {
    return 'Online payment abhi is environment mein configure nahi hai. Kripya thodi der baad dobara try karein.';
  }
  if (code === 'RATE_LIMITED' || status === 429) {
    return 'Bahut zyada requests aayi hain. Kripya 1 minute baad dobara try karein.';
  }
  if (code === 'INVALID_AUTH_TOKEN' || status === 401) {
    return 'Aapka login session expire ho gaya hai. Kripya dobara sign in karein ya Order ID + Payment ID se check karein.';
  }
  if (code === 'ORDER_OWNERSHIP_MISMATCH') {
    return 'Yeh Test Pass order kisi aur account se juda hai.';
  }
  if (code === 'ENTITLEMENT_RECORDING_PENDING') {
    return fallback || 'Payment verify ho gaya hai, lekin Test Pass abhi activate nahi ho paaya hai. Kripya kuch der baad Order ID + Payment ID se recover try karein.';
  }
  if (code === 'PRODUCT_MISMATCH') {
    return 'Yeh order Test Pass ka nahi hai. Kripya sahi Test Pass Order ID aur Payment ID dalein.';
  }
  if (code === 'PAYMENT_NOT_CAPTURED' || code === 'ORDER_NOT_ACTIVE') {
    return 'Yeh payment abhi active/captured nahi hai (ya refund ho chuka hai).';
  }
  if (status === 404) {
    return 'Test Pass service is environment mein uplabdh nahi hai. Live site par checkout chalega.';
  }
  return fallback || 'Request poora nahi ho saka. Kripya internet check karke dobara koshish karein.';
}

export async function createTestPassOrder(
  planId: TestPassPlanId
): Promise<TestPassOrderResponse | TestPassApiErrorResult> {
  if (isAndroidApp()) {
    return { ok: false, code: 'APP_CHECKOUT_UNAVAILABLE', userMessage: APP_CHECKOUT_UNAVAILABLE_MESSAGE };
  }
  if (typeof fetch === 'undefined') {
    return { ok: false, userMessage: 'Is browser mein payment uplabdh nahi hai.' };
  }
  try {
    const res = await authFetch('/api/payments/create-order', {
      makeBody: () => JSON.stringify({ planId }),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return { ok: false, status: res.status, userMessage: mapError(undefined, res.status) };
    }
    const data = (await res.json().catch(() => ({}))) as Partial<TestPassOrderResponse> & {
      ok?: boolean;
      code?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.orderId || !data.keyId || !data.amount) {
      return { ok: false, status: res.status, code: data.code, userMessage: mapError(data.code, res.status, data.error) };
    }
    return data as TestPassOrderResponse;
  } catch {
    return { ok: false, userMessage: 'Server se connect nahi ho paaya. Kripya dobara try karein.' };
  }
}

export async function verifyTestPassPayment(params: {
  payment: RazorpayPaymentSuccessPayload;
  planId: TestPassPlanId;
}): Promise<TestPassVerifySuccessResponse | TestPassApiErrorResult> {
  try {
    const res = await authFetch('/api/payments/verify', {
      makeBody: () =>
        JSON.stringify({
          razorpay_order_id: params.payment.razorpay_order_id,
          razorpay_payment_id: params.payment.razorpay_payment_id,
          razorpay_signature: params.payment.razorpay_signature,
          planId: params.planId,
        }),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return { ok: false, status: res.status, userMessage: mapError(undefined, res.status) };
    }
    const data = (await res.json().catch(() => ({}))) as Partial<TestPassVerifySuccessResponse> & {
      ok?: boolean;
      code?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.verified) {
      return { ok: false, status: res.status, code: data.code, userMessage: mapError(data.code, res.status, data.error) };
    }
    return data as TestPassVerifySuccessResponse;
  } catch {
    return {
      ok: false,
      userMessage:
        'Payment verify karte waqt network error aaya. Apna Order ID aur Payment ID save rakhein aur omrwallah@gmail.com par sampark karein.',
    };
  }
}

export async function checkTestPassStatus(params?: {
  orderId?: string;
  paymentId?: string;
  paymentProof?: RazorpayPaymentSuccessPayload | null;
}): Promise<TestPassStatusResponse | TestPassApiErrorResult> {
  if (typeof fetch === 'undefined') {
    return { ok: false, userMessage: 'Status check abhi uplabdh nahi hai.' };
  }
  try {
    const payload: Record<string, string> = {};
    if (params?.paymentProof) {
      payload.razorpay_order_id = params.paymentProof.razorpay_order_id;
      payload.razorpay_payment_id = params.paymentProof.razorpay_payment_id;
      payload.razorpay_signature = params.paymentProof.razorpay_signature;
    } else if (params?.orderId && params?.paymentId) {
      payload.orderId = params.orderId.trim();
      payload.paymentId = params.paymentId.trim();
    } else if (params?.orderId) {
      payload.orderId = params.orderId.trim();
    }

    const res = await authFetch('/api/test-pass/status', {
      makeBody: () => JSON.stringify(payload),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return { ok: false, status: res.status, userMessage: mapError(undefined, res.status) };
    }
    const data = (await res.json().catch(() => ({}))) as Partial<TestPassStatusResponse> & {
      ok?: boolean;
      code?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, status: res.status, code: data.code, userMessage: mapError(data.code, res.status, data.error) };
    }
    return data as TestPassStatusResponse;
  } catch {
    return { ok: false, userMessage: 'Server se connect nahi ho paaya. Kripya dobara try karein.' };
  }
}

export async function fetchAuthorizedTestPassPaper(params: {
  kind: 'pyq' | 'cbt';
  examSlug: string;
  slug: string;
  orderId?: string;
  paymentId?: string;
}, timeoutMs = TEST_PASS_VERIFY_TIMEOUT_MS): Promise<
  | { ok: true; paper: Record<string, any>; isFreeDemo: boolean; hasAuthorizedPdf?: boolean }
  | { ok: false; code?: string; locked?: boolean; requiredPassPlan?: TestPassPlanId; userMessage: string }
> {
  if (typeof fetch === 'undefined') {
    return {
      ok: false,
      code: 'TEST_PASS_UNAVAILABLE',
      locked: true,
      userMessage: 'Browser environment required.',
    };
  }
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  try {
    const savedRef = loadTestPassOrderRef();
    const orderId = params.orderId || savedRef?.orderId;
    const paymentId = params.paymentId || savedRef?.paymentId;
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller?.abort();
    }, timeoutMs);
    const res = await authFetch('/api/test-pass/paper', {
      ...(controller ? { signal: controller.signal } : {}),
      makeBody: (headers) => {
        const payload: Record<string, string> = {
          kind: params.kind,
          examSlug: params.examSlug,
          slug: params.slug,
        };
        if (orderId && paymentId && !headers.Authorization) {
          payload.orderId = orderId;
          payload.paymentId = paymentId;
        }
        return JSON.stringify(payload);
      },
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return {
        ok: false,
        code: 'TEST_PASS_UNAVAILABLE',
        locked: true,
        userMessage: mapError(undefined, res.status),
      };
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || !data.ok || !data.paper) {
      return {
        ok: false,
        code:
          typeof data.code === 'string' && data.code
            ? data.code
            : 'TEST_PASS_UNAVAILABLE',
        locked: typeof data.locked === 'boolean' ? data.locked : true,
        requiredPassPlan:
          data.requiredPassPlan === 'teaching' || data.requiredPassPlan === 'all-govt'
            ? data.requiredPassPlan
            : undefined,
        userMessage: mapError(data.code, res.status, data.error),
      };
    }
    return {
      ok: true,
      paper: data.paper,
      isFreeDemo: Boolean(data.isFreeDemo),
      hasAuthorizedPdf: Boolean(data.hasAuthorizedPdf),
    };
  } catch (error) {
    if (timedOut || (error instanceof Error && error.name === 'AbortError')) {
      return {
        ok: false,
        code: 'TIMEOUT',
        locked: true,
        userMessage: 'Test Pass verification timed out. Kripya dobara koshish karein ya Test Pass page check karein.',
      };
    }
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      locked: true,
      userMessage: 'Paper load karne mein network error aaya.',
    };
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export async function downloadAuthorizedTestPassPdf(params: {
  kind: 'pyq' | 'cbt';
  examSlug: string;
  slug: string;
  fallbackFileName: string;
  orderId?: string;
  paymentId?: string;
}): Promise<{ ok: true; fileName: string } | TestPassApiErrorResult> {
  if (typeof fetch === 'undefined' || typeof window === 'undefined' || typeof document === 'undefined') {
    return { ok: false, userMessage: 'Is browser mein PDF download uplabdh nahi hai.' };
  }
  try {
    const savedRef = loadTestPassOrderRef();
    const orderId = params.orderId || savedRef?.orderId;
    const paymentId = params.paymentId || savedRef?.paymentId;
    const res = await authFetch('/api/test-pass/paper-pdf', {
      makeBody: (headers) => {
        const payload: Record<string, string> = {
          kind: params.kind,
          examSlug: params.examSlug,
          slug: params.slug,
        };
        if (orderId && paymentId && !headers.Authorization) {
          payload.orderId = orderId;
          payload.paymentId = paymentId;
        }
        return JSON.stringify(payload);
      },
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !ct.includes('application/pdf')) {
      const errBody = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};
      return {
        ok: false,
        status: res.status,
        code: typeof errBody.code === 'string' ? errBody.code : undefined,
        userMessage: mapError(errBody.code, res.status, errBody.error),
      };
    }

    const blob = await res.blob();
    const disp = res.headers.get('content-disposition') || '';
    const match = disp.match(/filename\*?=(?:UTF-8'')?"?([^";\r\n]+)"?/i);
    const fileName =
      (match && match[1] ? decodeURIComponent(match[1]).replace(/[^a-zA-Z0-9._-]/g, '_') : '') ||
      params.fallbackFileName;

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return { ok: true, fileName };
  } catch {
    return { ok: false, userMessage: 'PDF download ke dauran network error aaya.' };
  }
}

export function formatPassExpiryDate(iso: string | undefined | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}
