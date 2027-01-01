import { auth } from '../lib/firebase';
import { ensureSupabaseAccessToken, isSupabaseActive } from '../lib/supabase';
import { APP_CHECKOUT_UNAVAILABLE_MESSAGE, isAndroidApp } from '../utils/appContext';

export type ExamPlannerPlanId = 'basic' | 'complete';
export type NotesPlanId = 'ctet-paper-1-notes';
export type PaidPdfPlanId = ExamPlannerPlanId | NotesPlanId;

export interface PlannerOrderRef {
  orderId: string;
  planId: PaidPdfPlanId;
  paymentId: string;
}

const PLANNER_ORDER_REF_KEY = 'omrwallah_planner_order_ref';
const NOTES_ORDER_REF_KEY = 'omrwallah_notes_order_ref';

function orderRefKey(planId: PaidPdfPlanId): string {
  return planId === 'ctet-paper-1-notes' ? NOTES_ORDER_REF_KEY : PLANNER_ORDER_REF_KEY;
}

export function savePlannerOrderRef(orderRef: PlannerOrderRef): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      orderRefKey(orderRef.planId),
      JSON.stringify({
        orderId: orderRef.orderId,
        planId: orderRef.planId,
        paymentId: orderRef.paymentId,
      })
    );
  } catch {
    // Storage may be disabled; keep the verified payment flow usable in memory.
  }
}

export function loadPlannerOrderRef(planId?: PaidPdfPlanId): PlannerOrderRef | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(planId ? orderRefKey(planId) : PLANNER_ORDER_REF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlannerOrderRef>;
    if (
      typeof parsed.orderId !== 'string' ||
      typeof parsed.paymentId !== 'string' ||
      (parsed.planId !== 'basic' &&
        parsed.planId !== 'complete' &&
        parsed.planId !== 'ctet-paper-1-notes')
    ) {
      return null;
    }
    return {
      orderId: parsed.orderId,
      planId: parsed.planId,
      paymentId: parsed.paymentId,
    };
  } catch {
    return null;
  }
}

export function clearPlannerOrderRef(planId?: PaidPdfPlanId): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(planId ? orderRefKey(planId) : PLANNER_ORDER_REF_KEY);
  } catch {
    // Clearing a disabled browser storage area is a no-op.
  }
}

export interface RazorpayCheckoutOrderResponse {
  ok: true;
  orderId: string;
  amount: number;
  currency: 'INR';
  keyId: string;
  planId: PaidPdfPlanId;
  planName: string;
  description: string;
}

export type PlannerProductKey =
  | 'basic'
  | 'complete'
  | 'cdp'
  | 'ctet-paper-1-notes-hindi'
  | 'ctet-paper-1-notes-english';

export interface PlannerDownloadItem {
  productKey: PlannerProductKey;
  label: string;
  fileName: string;
}

export interface RazorpayVerifySuccessResponse {
  ok: true;
  verified: true;
  alreadyRecorded: boolean;
  entitlementRecorded: boolean;
  orderId: string;
  paymentId: string;
  planId: PaidPdfPlanId;
  planName: string;
  amount: number;
  currency: 'INR';
  deliveryStatus: 'pending_assets' | 'delivered';
  downloads?: PlannerDownloadItem[];
  message: string;
}

export interface PlannerDownloadLinksResponse {
  ok: true;
  deliveryStatus: 'delivered';
  orderId: string;
  paymentId: string;
  planId: PaidPdfPlanId;
  planName: string;
  downloads: PlannerDownloadItem[];
  message: string;
}

export interface PlannerDownloadLinksPendingOrError {
  ok: false;
  code?: string;
  status?: number;
  deliveryStatus?: 'pending_assets';
  orderId?: string;
  paymentId?: string;
  planId?: PaidPdfPlanId;
  planName?: string;
  userMessage: string;
}

export type PlannerPdfDownloadResult =
  | { ok: true; fileName: string }
  | PlannerDownloadLinksPendingOrError;

export interface PaymentApiErrorResult {
  ok: false;
  code?: string;
  status?: number;
  userMessage: string;
}

export interface RazorpayPaymentSuccessPayload {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpayPaymentFailedPayload {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (response: RazorpayPaymentFailedPayload) => void) => void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

const RAZORPAY_CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let checkoutScriptPromise: Promise<boolean> | null = null;

/**
 * Loads Razorpay Checkout.js once on demand in the browser.
 * Safe under SSR (no-op returning false) and deduplicates concurrent loads.
 */
export function loadRazorpayCheckoutScript(): Promise<boolean> {
  // Android app me Razorpay checkout kabhi load/open nahi hoga.
  if (isAndroidApp()) return Promise.resolve(false);
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(true);
  }
  if (checkoutScriptPromise) {
    return checkoutScriptPromise;
  }

  checkoutScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SRC}"]`
    );
    if (existing) {
      if (typeof window.Razorpay === 'function') {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(typeof window.Razorpay === 'function'), {
        once: true,
      });
      existing.addEventListener(
        'error',
        () => {
          checkoutScriptPromise = null;
          resolve(false);
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SRC;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve(typeof window.Razorpay === 'function');
    script.onerror = () => {
      checkoutScriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return checkoutScriptPromise;
}

async function buildAuthHeaders(forceSessionRefresh = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    // Server ko batao ki request Android app se hai — wahan order banta hi nahi.
    ...(isAndroidApp() ? { 'X-OMR-App': 'android-twa' } : {}),
  };
  // VITE_BACKEND=supabase par SIRF Supabase session token bhejo — server
  // supabase mode me sirf wahi verify karta hai. Session missing/expired
  // ho to central helper Firebase login se bridge karke naya Supabase
  // session banata hai (2026-12-30 fix); pehle Firebase token fallback
  // API ko chala jata tha aur 401 'session verify nahi ho saka' aata tha.
  // Firebase token API ko kabhi nahi jata. Flag off = purana behaviour.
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
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    }
  } catch {
    // Proceed cleanly as guest if token retrieval fails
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


function mapServerErrorToHinglish(code?: string, status?: number): string {
  if (code === 'DELIVERY_NOT_READY') {
    return 'Notes abhi upload ho rahe hain — payment abhi nahi lagega. Free Sample dekhein aur kuch der baad dobara try karein.';
  }
  if (code === 'PAYMENTS_NOT_CONFIGURED' || status === 503) {
    return 'Online payment abhi chalu nahi hua hai. Kripya thodi der baad dobara koshish karein ya Free Sample PDF download karein.';
  }
  if (code === 'RATE_LIMITED' || status === 429) {
    return 'Bahut zyada koshish ki gayi hain. Kripya 1 minute ruk kar dobara try karein.';
  }
  if (code === 'INVALID_PAYMENT_SIGNATURE') {
    return 'Payment signature verify nahi ho saka. Agar paise kat gaye hain to apna Payment ID omrwallah@gmail.com par bhejein.';
  }
  if (code === 'INVALID_AUTH_TOKEN' || status === 401) {
    return 'Aapka login session expire ho gaya hai. Kripya dobara sign in karein ya refresh karke guest ke roop mein try karein.';
  }
  if (code === 'ORDER_OWNERSHIP_MISMATCH' || status === 403) {
    return 'Yeh payment order kisi aur account se juda hai.';
  }
  if (code === 'PLAN_MISMATCH' || code === 'ORDER_AMOUNT_MISMATCH') {
    return 'Order amount verify nahi ho saka. Madad ke liye omrwallah@gmail.com par Payment ID ke saath sampark karein.';
  }
  if (status === 404) {
    return 'Payment service is environment mein uplabdh nahi hai. Live site par checkout chalega.';
  }
  return 'Payment shuru karne mein dikkat aayi. Kripya apna internet check karein aur dobara koshish karein.';
}

/**
 * Calls server endpoint with planId ONLY — price is determined strictly on the server.
 */
export async function createPlannerOrder(
  planId: PaidPdfPlanId
): Promise<RazorpayCheckoutOrderResponse | PaymentApiErrorResult> {
  if (isAndroidApp()) {
    return { ok: false, code: 'APP_CHECKOUT_UNAVAILABLE', userMessage: APP_CHECKOUT_UNAVAILABLE_MESSAGE };
  }
  if (typeof fetch === 'undefined') {
    return {
      ok: false,
      userMessage: 'Is browser mein payment uplabdh nahi hai.',
    };
  }

  try {
    const res = await authFetch('/api/payments/create-order', {
      makeBody: () => JSON.stringify({ planId }),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: res.status,
        userMessage: mapServerErrorToHinglish(undefined, res.status),
      };
    }

    const data = (await res.json().catch(() => ({}))) as Partial<RazorpayCheckoutOrderResponse> & {
      ok?: boolean;
      code?: string;
    };

    if (!res.ok || !data.ok || !data.orderId || !data.keyId || !data.amount) {
      return {
        ok: false,
        status: res.status,
        code: data.code,
        userMessage: mapServerErrorToHinglish(data.code, res.status),
      };
    }

    return data as RazorpayCheckoutOrderResponse;
  } catch {
    return {
      ok: false,
      userMessage: 'Server se connect nahi ho paaya. Kripya internet check karke dobara try karein.',
    };
  }
}

/**
 * Sends Razorpay Checkout response to server for HMAC-SHA256 verification and
 * idempotent entitlement recording.
 */
export async function verifyPlannerPayment(params: {
  payment: RazorpayPaymentSuccessPayload;
  planId: PaidPdfPlanId;
}): Promise<RazorpayVerifySuccessResponse | PaymentApiErrorResult> {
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

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: res.status,
        userMessage:
          'Payment verify karne mein server issue aaya. Agar paise kat gaye hain to apna Payment ID save rakhein aur omrwallah@gmail.com par bhejein.',
      };
    }

    const data = (await res.json().catch(() => ({}))) as Partial<RazorpayVerifySuccessResponse> & {
      ok?: boolean;
      code?: string;
    };

    if (!res.ok || !data.ok || !data.verified) {
      return {
        ok: false,
        status: res.status,
        code: data.code,
        userMessage: mapServerErrorToHinglish(data.code, res.status),
      };
    }

    return data as RazorpayVerifySuccessResponse;
  } catch {
    return {
      ok: false,
      userMessage:
        'Payment verify karne ke dauran network error aaya. Agar paise kat gaye hain to apna Payment ID save rakhein aur omrwallah@gmail.com par sampark karein.',
    };
  }
}

export function getCurrentBuyerPrefill(): { name?: string; email?: string } {
  const user = auth?.currentUser;
  if (!user) return {};
  return {
    ...(user.displayName ? { name: user.displayName } : {}),
    ...(user.email ? { email: user.email } : {}),
  };
}

/**
 * Refreshes entitled PDF availability from POST /api/planner/download-links.
 * Uses the signed-in Firebase ID token (when available), in-memory Razorpay proof,
 * or non-secret order/payment IDs for server-verified recovery.
 */
export async function requestPlannerDownloadLinks(params: {
  orderId?: string;
  paymentId?: string;
  paymentProof?: RazorpayPaymentSuccessPayload | null;
}): Promise<PlannerDownloadLinksResponse | PlannerDownloadLinksPendingOrError> {
  if (typeof fetch === 'undefined') {
    return {
      ok: false,
      userMessage: 'Is browser mein download service uplabdh nahi hai.',
    };
  }

  try {
    const payload: Record<string, string> = {};
    if (params.orderId) {
      payload.orderId = params.orderId;
    }
    if (params.paymentId) {
      payload.paymentId = params.paymentId;
    }
    if (params.paymentProof) {
      payload.razorpay_order_id = params.paymentProof.razorpay_order_id;
      payload.razorpay_payment_id = params.paymentProof.razorpay_payment_id;
      payload.razorpay_signature = params.paymentProof.razorpay_signature;
    }

    const res = await authFetch('/api/planner/download-links', {
      makeBody: () => JSON.stringify(payload),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: res.status,
        userMessage:
          'Download service abhi uplabdh nahi hai. Kripya thodi der baad dobara try karein ya omrwallah@gmail.com par sampark karein.',
      };
    }

    const data = (await res.json().catch(() => ({}))) as Omit<
      Partial<PlannerDownloadLinksResponse>,
      'deliveryStatus'
    > & {
      ok?: boolean;
      code?: string;
      deliveryStatus?: 'pending_assets' | 'delivered';
      orderId?: string;
      paymentId?: string;
      planId?: PaidPdfPlanId;
      planName?: string;
      error?: string;
      message?: string;
    };

    if (!res.ok || !data.ok || !Array.isArray(data.downloads) || data.downloads.length === 0) {
      if (res.status === 503 || data.code === 'DELIVERY_NOT_READY' || data.deliveryStatus === 'pending_assets') {
        return {
          ok: false,
          status: res.status || 503,
          code: data.code || 'DELIVERY_NOT_READY',
          deliveryStatus: 'pending_assets',
          orderId: data.orderId,
          paymentId: data.paymentId,
          planId: data.planId,
          planName: data.planName,
          userMessage:
            typeof data.error === 'string' && data.error
              ? data.error
              : 'Aapka payment recorded hai, PDF delivery abhi setup ho raha hai — kripya kuch der mein dobara try karein ya Order ID aur Payment ID ke saath omrwallah@gmail.com par sampark karein.',
        };
      }
      if (res.status === 429 || data.code === 'RATE_LIMITED') {
        return {
          ok: false,
          status: 429,
          code: data.code,
          userMessage: 'Bahut zyada requests aayi hain. Kripya 1 minute baad dobara try karein.',
        };
      }
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: res.status,
          code: data.code,
          userMessage:
            typeof data.error === 'string' && data.error
              ? data.error
              : 'Download access verify nahi ho saka. Kripya sahi account se sign in karein ya Order/Payment ID ke saath omrwallah@gmail.com par sampark karein.',
        };
      }
      return {
        ok: false,
        status: res.status,
        code: data.code,
        userMessage:
          'Download options refresh karne mein dikkat aayi. Kripya thodi der baad dobara koshish karein.',
      };
    }

    return data as PlannerDownloadLinksResponse;
  } catch {
    return {
      ok: false,
      userMessage: 'Server se connect nahi ho paaya. Kripya internet check karke dobara try karein.',
    };
  }
}

function extractFilenameFromDisposition(headerVal: string | null, fallback: string): string {
  if (!headerVal) return fallback;
  const match = headerVal.match(/filename\*?=(?:UTF-8'')?"?([^";\r\n]+)"?/i);
  if (!match || !match[1]) return fallback;
  try {
    return decodeURIComponent(match[1]).replace(/[^a-zA-Z0-9._-]/g, '_') || fallback;
  } catch {
    return fallback;
  }
}

/**
 * Downloads a single entitled private PDF via authenticated POST /api/planner/download.
 * Sends ID token in Authorization header, in-memory Razorpay proof, or non-secret
 * order/payment IDs in the POST body (never in URL query strings or browser storage).
 */
export async function downloadPlannerProductPdf(params: {
  productKey: PlannerProductKey;
  fileName: string;
  orderId?: string;
  paymentId?: string;
  paymentProof?: RazorpayPaymentSuccessPayload | null;
}): Promise<PlannerPdfDownloadResult> {
  if (typeof fetch === 'undefined' || typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      ok: false,
      userMessage: 'Is browser mein PDF download uplabdh nahi hai.',
    };
  }

  try {
    const payload: Record<string, string> = {
      productKey: params.productKey,
    };
    if (params.orderId) {
      payload.orderId = params.orderId;
    }
    if (params.paymentId) {
      payload.paymentId = params.paymentId;
    }
    if (params.paymentProof) {
      payload.razorpay_order_id = params.paymentProof.razorpay_order_id;
      payload.razorpay_payment_id = params.paymentProof.razorpay_payment_id;
      payload.razorpay_signature = params.paymentProof.razorpay_signature;
    }

    const res = await authFetch('/api/planner/download', {
      makeBody: () => JSON.stringify(payload),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !contentType.includes('application/pdf')) {
      let code: string | undefined;
      let deliveryStatus: 'pending_assets' | undefined;
      let serverError: string | undefined;

      if (contentType.includes('application/json')) {
        const errBody = (await res.json().catch(() => ({}))) as {
          code?: string;
          deliveryStatus?: string;
          error?: string;
        };
        code = errBody.code;
        if (errBody.deliveryStatus === 'pending_assets') {
          deliveryStatus = 'pending_assets';
        }
        if (typeof errBody.error === 'string' && errBody.error) {
          serverError = errBody.error;
        }
      }

      if (res.status === 503 || code === 'DELIVERY_NOT_READY' || deliveryStatus === 'pending_assets') {
        return {
          ok: false,
          status: res.status || 503,
          code: code || 'DELIVERY_NOT_READY',
          deliveryStatus: 'pending_assets',
          userMessage:
            serverError ||
            'Aapka payment recorded hai, PDF delivery abhi setup ho raha hai — kripya kuch der mein dobara try karein ya Order ID aur Payment ID ke saath omrwallah@gmail.com par sampark karein.',
        };
      }
      if (res.status === 429 || code === 'RATE_LIMITED') {
        return {
          ok: false,
          status: 429,
          code,
          userMessage: 'Bahut zyada download requests aayi hain. Kripya 1 minute baad dobara try karein.',
        };
      }
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: res.status,
          code,
          userMessage:
            serverError ||
            'Download access verify nahi ho saka. Kripya sahi account se sign in karein ya Order/Payment ID ke saath omrwallah@gmail.com par sampark karein.',
        };
      }

      return {
        ok: false,
        status: res.status,
        code,
        userMessage: 'PDF download karne mein dikkat aayi. Kripya thodi der baad dobara try karein.',
      };
    }

    const pdfBlob = await res.blob();
    const downloadFileName = extractFilenameFromDisposition(
      res.headers.get('content-disposition'),
      params.fileName
    );
    const objectUrl = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = downloadFileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

    return { ok: true, fileName: downloadFileName };
  } catch {
    return {
      ok: false,
      userMessage: 'Download ke dauran network error aaya. Kripya internet check karke dobara try karein.',
    };
  }
}
