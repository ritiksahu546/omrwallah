import { get as vercelBlobGet, head as vercelBlobHead } from '@vercel/blob';
import {
  DecodedFirebaseIdToken,
  FetchLike,
  ServerProjectConfig,
  extractBearerToken,
  firestoreRequest,
  fromFirestoreDoc,
  verifyFirebaseIdToken,
} from './firebaseServerAuth.js';
import {
  NotesPlanId,
  PlannerPlanId,
  RazorpayConfigResult,
  getPaidPlan,
  getPlannerPlanByAmountPaise,
  buildRazorpayBasicAuthHeader,
  getRazorpayConfig,
  isValidHexSignature,
  isValidRazorpayOrderId,
  isValidRazorpayPaymentId,
  verifyRazorpayPaymentSignature,
} from './razorpay.js';
import {
  isSupabaseBackendEnabled,
  verifySupabaseAccessToken,
} from './supabaseServer.js';
import { isPlayTesterEmail } from './testerAccess.js';

export type PlannerProductKey =
  | 'basic'
  | 'complete'
  | 'cdp'
  | 'ctet-paper-1-notes-hindi'
  | 'ctet-paper-1-notes-english';

export type PaidPdfPlanId = PlannerPlanId | NotesPlanId;

export interface PlannerPrivateAsset {
  productKey: PlannerProductKey;
  label: string;
  fileName: string;
  pathname: string;
}

/**
 * Client-safe download descriptor (NO blob URL, NO pathname, NO token).
 * Downloads are streamed strictly through POST /api/planner/download after auth/proof check.
 */
export interface PlannerDownloadItem {
  productKey: PlannerProductKey;
  label: string;
  fileName: string;
}

/**
 * Fixed server-only private Vercel Blob pathnames (access: 'private', never public).
 * Client-supplied paths, pathnames, URLs, or store IDs are NEVER used.
 */
export const PLANNER_PRIVATE_ASSETS: Record<PlannerProductKey, PlannerPrivateAsset> = {
  basic: {
    productKey: 'basic',
    label: 'Exam Planner — Basic (47 Pages)',
    fileName: 'omrwallah-exam-planner-basic-47p.pdf',
    pathname: 'paid-products/exam-planner/basic.pdf',
  },
  complete: {
    productKey: 'complete',
    label: 'Exam Planner — Complete (97 Pages)',
    fileName: 'omrwallah-exam-planner-complete-97p.pdf',
    pathname: 'paid-products/exam-planner/complete.pdf',
  },
  cdp: {
    productKey: 'cdp',
    label: 'CDP One-Liner Sheet (30 Pages)',
    fileName: 'omrwallah-cdp-one-liner-30p.pdf',
    pathname: 'paid-products/exam-planner/cdp.pdf',
  },
  'ctet-paper-1-notes-hindi': {
    productKey: 'ctet-paper-1-notes-hindi',
    label: 'CTET Paper 1 Notes — Hindi (306 Pages)',
    fileName: 'omrwallah-ctet-paper-1-notes-hindi.pdf',
    pathname: 'paid-products/handwritten-notes/ctet-paper-1-hindi.pdf',
  },
  'ctet-paper-1-notes-english': {
    productKey: 'ctet-paper-1-notes-english',
    label: 'CTET Paper 1 Notes — English (311 Pages)',
    fileName: 'omrwallah-ctet-paper-1-notes-english.pdf',
    pathname: 'paid-products/handwritten-notes/ctet-paper-1-english.pdf',
  },
};

/**
 * Authoritative plan-to-product mapping (server-side only).
 * Basic buyers can ONLY ever obtain `basic`. Complete buyers obtain `complete` + `cdp`.
 */
export const PLAN_ENTITLED_PRODUCTS: Record<PaidPdfPlanId, PlannerProductKey[]> = {
  basic: ['basic'],
  complete: ['complete', 'cdp'],
  'ctet-paper-1-notes': ['ctet-paper-1-notes-hindi', 'ctet-paper-1-notes-english'],
};

export function getEntitledAssetsForPlan(planId: PaidPdfPlanId): PlannerPrivateAsset[] {
  const keys = PLAN_ENTITLED_PRODUCTS[planId] || [];
  return keys.map((k) => PLANNER_PRIVATE_ASSETS[k]);
}

export function getBlobReadWriteToken(): string | null {
  const token = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
  return token ? token : null;
}

export function normalizeRequestedProductKeys(raw: unknown): PlannerProductKey[] | null {
  if (raw === undefined || raw === null) return null;
  const list = Array.isArray(raw) ? raw : [raw];
  if (list.length === 0) return null;

  const out: PlannerProductKey[] = [];
  for (const item of list) {
    if (typeof item !== 'string') return [];
    const normalized = item.trim().toLowerCase();
    if (
      normalized === 'basic' ||
      normalized === 'complete' ||
      normalized === 'cdp' ||
      normalized === 'ctet-paper-1-notes-hindi' ||
      normalized === 'ctet-paper-1-notes-english'
    ) {
      if (!out.includes(normalized)) out.push(normalized);
    } else {
      return [];
    }
  }
  return out;
}

export interface ProductSelectionResult {
  allowed: boolean;
  assets: PlannerPrivateAsset[];
  forbiddenProduct?: string;
}

/**
 * Ensures requested product keys (if supplied by client) are strictly a subset of the
 * caller's verified plan entitlement. Basic can never request complete or cdp.
 */
export function resolveEntitledAssetsSelection(
  planId: PaidPdfPlanId,
  rawRequested: unknown
): ProductSelectionResult {
  const allowedKeys = PLAN_ENTITLED_PRODUCTS[planId];
  const requested = normalizeRequestedProductKeys(rawRequested);

  if (requested === null) {
    return {
      allowed: true,
      assets: allowedKeys.map((k) => PLANNER_PRIVATE_ASSETS[k]),
    };
  }

  if (requested.length === 0) {
    return {
      allowed: false,
      assets: [],
      forbiddenProduct: 'invalid_product',
    };
  }

  for (const key of requested) {
    if (!allowedKeys.includes(key)) {
      return {
        allowed: false,
        assets: [],
        forbiddenProduct: key,
      };
    }
  }

  return {
    allowed: true,
    assets: requested.map((k) => PLANNER_PRIVATE_ASSETS[k]),
  };
}

export type BlobHeadFn = (
  urlOrPathname: string,
  options: { token: string }
) => Promise<{ size: number; contentType?: string; pathname?: string } | null>;

export type BlobGetPrivateFn = (
  urlOrPathname: string,
  options: { access: 'private'; token: string; useCache?: boolean }
) => Promise<{
  statusCode: number;
  stream: ReadableStream<Uint8Array> | null;
  blob: { size: number | null; contentType: string | null; pathname?: string };
} | null>;

export interface CheckPlannerAssetsInput {
  assets: PlannerPrivateAsset[];
  blobToken?: string | null;
  headFn?: BlobHeadFn;
}

export type CheckPlannerAssetsResult =
  | {
      ok: true;
      deliveryStatus: 'delivered';
      items: PlannerDownloadItem[];
    }
  | {
      ok: false;
      deliveryStatus: 'pending_assets';
      reason: 'blob_not_configured' | 'asset_missing';
    };

/**
 * Verifies private Vercel Blob configuration and object existence (non-zero size)
 * for ALL entitled Exam Planner PDFs. Never exposes blob URLs, pathnames, or tokens.
 */
export async function checkPlannerAssetsAvailability(
  input: CheckPlannerAssetsInput
): Promise<CheckPlannerAssetsResult> {
  const token = input.blobToken !== undefined ? input.blobToken : getBlobReadWriteToken();
  if (!token || !Array.isArray(input.assets) || input.assets.length === 0) {
    return {
      ok: false,
      deliveryStatus: 'pending_assets',
      reason: 'blob_not_configured',
    };
  }

  const headFn: BlobHeadFn = input.headFn || vercelBlobHead;

  for (const asset of input.assets) {
    try {
      const meta = await headFn(asset.pathname, { token });
      if (!meta || !Number.isFinite(Number(meta.size)) || Number(meta.size) <= 0) {
        return {
          ok: false,
          deliveryStatus: 'pending_assets',
          reason: 'asset_missing',
        };
      }
    } catch {
      return {
        ok: false,
        deliveryStatus: 'pending_assets',
        reason: 'asset_missing',
      };
    }
  }

  return {
    ok: true,
    deliveryStatus: 'delivered',
    items: input.assets.map((a) => ({
      productKey: a.productKey,
      label: a.label,
      fileName: a.fileName,
    })),
  };
}

export interface FetchPrivatePlannerBlobInput {
  asset: PlannerPrivateAsset;
  blobToken?: string | null;
  getFn?: BlobGetPrivateFn;
}

export type FetchPrivatePlannerBlobResult =
  | {
      ok: true;
      productKey: PlannerProductKey;
      label: string;
      fileName: string;
      contentType: 'application/pdf';
      contentLength: number | null;
      stream: ReadableStream<Uint8Array>;
    }
  | {
      ok: false;
      deliveryStatus: 'pending_assets';
      reason: 'blob_not_configured' | 'asset_missing' | 'read_error';
    };

/**
 * Fetches a private Exam Planner PDF from Vercel Blob with `access: 'private'`
 * and returns a ReadableStream so the server streams bytes without buffering the full PDF.
 * Never returns a blob URL or logs credentials.
 */
export async function fetchPrivatePlannerBlobStream(
  input: FetchPrivatePlannerBlobInput
): Promise<FetchPrivatePlannerBlobResult> {
  const token = input.blobToken !== undefined ? input.blobToken : getBlobReadWriteToken();
  if (!token) {
    return {
      ok: false,
      deliveryStatus: 'pending_assets',
      reason: 'blob_not_configured',
    };
  }

  const getFn: BlobGetPrivateFn = input.getFn || vercelBlobGet;

  try {
    const result = await getFn(input.asset.pathname, {
      access: 'private',
      token,
      useCache: false,
    });

    if (!result || result.statusCode !== 200 || !result.stream) {
      return {
        ok: false,
        deliveryStatus: 'pending_assets',
        reason: 'asset_missing',
      };
    }

    const size = result.blob?.size;
    if (size !== null && size !== undefined && (!Number.isFinite(Number(size)) || Number(size) <= 0)) {
      return {
        ok: false,
        deliveryStatus: 'pending_assets',
        reason: 'asset_missing',
      };
    }

    return {
      ok: true,
      productKey: input.asset.productKey,
      label: input.asset.label,
      fileName: input.asset.fileName,
      contentType: 'application/pdf',
      contentLength: size !== null && size !== undefined && Number(size) > 0 ? Number(size) : null,
      stream: result.stream,
    };
  } catch {
    return {
      ok: false,
      deliveryStatus: 'pending_assets',
      reason: 'read_error',
    };
  }
}

export interface VerifiedPlannerEntitlement {
  orderId: string;
  paymentId: string;
  planId: PaidPdfPlanId;
  planName: string;
  userId: string | null;
  status: string;
}

function parseEntitlementDoc(doc: Record<string, any>, fallbackOrderId: string): VerifiedPlannerEntitlement | null {
  const status = typeof doc.status === 'string' ? doc.status.toLowerCase() : '';
  const isPaidOrActive = status === 'active' || status === 'paid' || status === 'captured';
  if (!isPaidOrActive) return null;

  const amountPaise = Number(doc.amountPaise);
  const currency = String(doc.currency || 'INR');
  // ₹149 teen product ka hai (planner complete / teaching / notes) —
  // isliye pehle stored planId + productFamily, amount sirf cross-check.
  const planById = getPaidPlan(doc.planId);
  const family = typeof doc.productFamily === 'string' ? doc.productFamily.trim().toLowerCase() : '';
  const plan =
    planById &&
    (planById.productFamily === 'exam-planner' || planById.productFamily === 'handwritten-notes') &&
    (!family || family === planById.productFamily) &&
    planById.amountPaise === amountPaise &&
    currency.toUpperCase() === 'INR'
      ? planById
      : !doc.planId && !family
        ? getPlannerPlanByAmountPaise(amountPaise, currency)
        : null;
  if (!plan) return null;

  const orderId = typeof doc.orderId === 'string' && doc.orderId ? doc.orderId : fallbackOrderId;
  const paymentId = typeof doc.paymentId === 'string' ? doc.paymentId : '';
  if (!orderId || !paymentId) return null;

  return {
    orderId,
    paymentId,
    planId: plan.planId as PaidPdfPlanId,
    planName: plan.name,
    userId: typeof doc.userId === 'string' && doc.userId ? doc.userId : null,
    status,
  };
}

export async function loadPlannerEntitlementByOrderId(params: {
  config: ServerProjectConfig;
  accessToken: string;
  orderId: string;
  fetchFn: FetchLike;
}): Promise<
  | { state: 'found'; entitlement: VerifiedPlannerEntitlement }
  | { state: 'not_found' }
  | { state: 'error' }
> {
  try {
    const entRes = await firestoreRequest(
      params.config,
      params.accessToken,
      `documents/plannerEntitlements/${encodeURIComponent(params.orderId)}`,
      { method: 'GET' },
      params.fetchFn
    );
    if (entRes.ok) {
      const entDoc = fromFirestoreDoc(await entRes.json());
      const parsed = parseEntitlementDoc(entDoc, params.orderId);
      if (parsed) return { state: 'found', entitlement: parsed };
      return { state: 'not_found' };
    }
    if (entRes.status !== 404) {
      return { state: 'error' };
    }

    const orderRes = await firestoreRequest(
      params.config,
      params.accessToken,
      `documents/plannerOrders/${encodeURIComponent(params.orderId)}`,
      { method: 'GET' },
      params.fetchFn
    );
    if (orderRes.ok) {
      const orderDoc = fromFirestoreDoc(await orderRes.json());
      const parsed = parseEntitlementDoc(orderDoc, params.orderId);
      if (parsed) return { state: 'found', entitlement: parsed };
      return { state: 'not_found' };
    }
    if (orderRes.status === 404) {
      return { state: 'not_found' };
    }
    return { state: 'error' };
  } catch {
    return { state: 'error' };
  }
}

export async function loadPlannerEntitlementByUserId(params: {
  config: ServerProjectConfig;
  accessToken: string;
  userId: string;
  fetchFn: FetchLike;
}): Promise<
  | { state: 'found'; entitlement: VerifiedPlannerEntitlement }
  | { state: 'not_found' }
  | { state: 'error' }
> {
  try {
    const res = await firestoreRequest(
      params.config,
      params.accessToken,
      'documents:runQuery',
      {
        method: 'POST',
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'plannerEntitlements' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'userId' },
                op: 'EQUAL',
                value: { stringValue: params.userId },
              },
            },
            limit: 20,
          },
        }),
      },
      params.fetchFn
    );

    if (!res.ok) return { state: 'error' };
    const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, any> } }>;
    const valid: VerifiedPlannerEntitlement[] = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      const docObj = row?.document;
      if (!docObj?.fields) continue;
      const docId = (docObj.name || '').split('/').pop() || '';
      const parsed = parseEntitlementDoc(fromFirestoreDoc(docObj), docId);
      if (parsed && parsed.userId === params.userId) {
        valid.push(parsed);
      }
    }

    if (valid.length === 0) return { state: 'not_found' };
    const completeEnt = valid.find((e) => e.planId === 'complete');
    return { state: 'found', entitlement: completeEnt || valid[0] };
  } catch {
    return { state: 'error' };
  }
}

export interface PlannerAuthBodyInput {
  orderId?: unknown;
  paymentId?: unknown;
  entitlementProof?: unknown;
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
  planId?: unknown;
}

export type AuthorizePlannerRequestResult =
  | {
      ok: true;
      entitlement: VerifiedPlannerEntitlement;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
      deliveryStatus?: 'pending_assets';
      orderId?: string;
      paymentId?: string;
    };

export function isPlannerRecoveryRequest(body: PlannerAuthBodyInput): boolean {
    // Order ID optional (Test Pass jaisa): sirf Payment ID se bhi recovery.
    return (
      body.paymentId !== undefined &&
      body.paymentId !== null &&
      body.paymentId !== '' &&
      body.entitlementProof === undefined &&
      body.razorpay_order_id === undefined &&
      body.razorpay_payment_id === undefined &&
      body.razorpay_signature === undefined
    );
}

export interface VerifiedCapturedPlannerPayment {
    orderId: string;
    paymentId: string;
    planId: PaidPdfPlanId;
    planName: string;
}

export type VerifyCapturedPlannerPaymentResult =
    | { ok: true; payment: VerifiedCapturedPlannerPayment }
    | { ok: false; status: number; code: string; error: string };

export async function verifyCapturedPlannerPaymentWithRazorpay(params: {
    orderId: unknown;
    paymentId: unknown;
    getRazorpayConfig?: () => RazorpayConfigResult;
    fetchFn: FetchLike;
}): Promise<VerifyCapturedPlannerPaymentResult> {
    // Order ID optional hai; diya gaya ho to valid hona chahiye, na diya ho
    // to Razorpay payment record se order_id nikal kar wahi verify hoga.
    const suppliedOrderId =
      typeof params.orderId === 'string' && params.orderId.trim() ? params.orderId.trim() : null;
    if ((suppliedOrderId && !isValidRazorpayOrderId(suppliedOrderId)) || !isValidRazorpayPaymentId(params.paymentId)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_RECOVERY_IDS',
        error: 'Kripya valid Payment ID darj karein. Order ID optional hai.',
      };
    }

    const paymentId = params.paymentId.trim();
    const config = params.getRazorpayConfig ? params.getRazorpayConfig() : getRazorpayConfig();
    if (!config.configured || !config.keyId || !config.keySecret) {
      return {
        ok: false,
        status: 503,
        code: 'PAYMENT_VERIFICATION_UNAVAILABLE',
        error: 'Payment verification abhi uplabdh nahi hai. Kripya thodi der baad dobara try karein.',
      };
    }

    const headers = { Authorization: buildRazorpayBasicAuthHeader(config.keyId, config.keySecret) };
    let payment: Record<string, any>;
    let order: Record<string, any>;
    let orderId = suppliedOrderId || '';
    try {
      const paymentResponse = await params.fetchFn(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
        { method: 'GET', headers }
      );
      if (!paymentResponse.ok) {
        return {
          ok: false,
          status: paymentResponse.status === 404 ? 403 : 503,
          code: paymentResponse.status === 404 ? 'PAYMENT_NOT_FOUND' : 'PAYMENT_VERIFICATION_UNAVAILABLE',
          error:
            paymentResponse.status === 404
              ? 'Yeh captured payment verify nahi ho saka.'
              : 'Payment verification abhi uplabdh nahi hai. Kripya thodi der baad dobara try karein.',
        };
      }
      payment = (await paymentResponse.json()) as Record<string, any>;

      orderId = suppliedOrderId || (typeof payment.order_id === 'string' ? payment.order_id : '');
      if (!isValidRazorpayOrderId(orderId)) {
        return {
          ok: false,
          status: 403,
          code: 'PAYMENT_ORDER_MISMATCH',
          error: 'Is Payment ID se koi order nahi mila.',
        };
      }
      const orderResponse = await params.fetchFn(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`,
        { method: 'GET', headers }
      );
      if (!orderResponse.ok) {
        return {
          ok: false,
          status: orderResponse.status === 404 ? 403 : 503,
          code: orderResponse.status === 404 ? 'ORDER_NOT_FOUND' : 'PAYMENT_VERIFICATION_UNAVAILABLE',
          error:
            orderResponse.status === 404
              ? 'Yeh Razorpay order verify nahi ho saka.'
              : 'Payment verification abhi uplabdh nahi hai. Kripya thodi der baad dobara try karein.',
        };
      }
      order = (await orderResponse.json()) as Record<string, any>;
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'PAYMENT_VERIFICATION_UNAVAILABLE',
        error: 'Payment verification abhi uplabdh nahi hai. Kripya thodi der baad dobara try karein.',
      };
    }

    if (payment.id !== paymentId || order.id !== orderId || payment.order_id !== orderId) {
      return {
        ok: false,
        status: 403,
        code: 'PAYMENT_ORDER_MISMATCH',
        error: 'Payment ID aur Order ID match nahi hue.',
      };
    }

    if (payment.status !== 'captured') {
      return {
        ok: false,
        status: 403,
        code: 'PAYMENT_NOT_CAPTURED',
        error: 'Payment captured nahi hua hai; PDF download nahi diya ja sakta.',
      };
    }

    const amountRefunded = Number(payment.amount_refunded ?? 0);
    if (!Number.isFinite(amountRefunded) || amountRefunded > 0) {
      return {
        ok: false,
        status: 403,
        code: 'PAYMENT_REFUNDED',
        error: 'Is payment ka refund ho chuka hai; PDF download nahi diya ja sakta.',
      };
    }

    const paymentAmount = Number(payment.amount);
    const orderAmount = Number(order.amount);
    if (
      payment.currency !== 'INR' ||
      order.currency !== 'INR' ||
      !Number.isFinite(paymentAmount) ||
      paymentAmount !== orderAmount
    ) {
      return {
        ok: false,
        status: 403,
        code: 'NOT_EXAM_PLANNER_ORDER',
        error: 'Yeh order Exam Planner purchase se match nahi hua.',
      };
    }

    // Strict notes (Test Pass recovery jaisa): product note kahin bhi galat ho
    // ya dono jagah missing ho to reject — warna ₹149 Teaching Pass order
    // (amount same) planner Complete / Notes unlock kar sakta hai.
    // Create-order hamesha notes.product + notes.planId set karta hai.
    const productNotes = [payment.notes, order.notes]
      .filter((notes) => notes && typeof notes === 'object')
      .map((notes) => notes.product)
      .filter((product) => product !== undefined && product !== null && product !== '')
      .map((product) => String(product).trim().toLowerCase());
    const planIdNotes = [payment.notes, order.notes]
      .filter((notes) => notes && typeof notes === 'object')
      .map((notes) => notes.planId)
      .filter((planId) => planId !== undefined && planId !== null && planId !== '')
      .map((planId) => String(planId).trim().toLowerCase());
    const planByNote = planIdNotes.length > 0 ? getPaidPlan(planIdNotes[0]) : null;
    const plan =
      planByNote &&
      (planByNote.productFamily === 'exam-planner' ||
        planByNote.productFamily === 'handwritten-notes') &&
      planByNote.amountPaise === paymentAmount &&
      productNotes.length > 0 &&
      productNotes.every((product) => product === planByNote.productFamily) &&
      planIdNotes.every((planId) => planId === planByNote.planId)
        ? planByNote
        : null;
    if (!plan) {
      return {
        ok: false,
        status: 403,
        code: 'NOT_EXAM_PLANNER_ORDER',
        error: 'Yeh order is PDF purchase se match nahi hua.',
      };
    }

    return {
      ok: true,
      payment: { orderId, paymentId, planId: plan.planId as PaidPdfPlanId, planName: plan.name },
    };
}

export async function crossCheckFirestoreRecordForRecovery(params: {
    config: ServerProjectConfig;
    accessToken: string;
    fetchFn: FetchLike;
    payment: VerifiedCapturedPlannerPayment;
}): Promise<{ ok: true } | { ok: false; status: number; code: string; error: string }> {
    for (const collection of ['plannerEntitlements', 'plannerOrders']) {
      let response: Response;
      try {
        response = await firestoreRequest(
          params.config,
          params.accessToken,
          `documents/${collection}/${encodeURIComponent(params.payment.orderId)}`,
          { method: 'GET' },
          params.fetchFn
        );
      } catch {
        return {
          ok: false,
          status: 503,
          code: 'RECOVERY_RECORD_UNAVAILABLE',
          error: DELIVERY_PENDING_HINGLISH_MESSAGE,
        };
      }

      if (response.status === 404) continue;
      if (!response.ok) {
        return {
          ok: false,
          status: 503,
          code: 'RECOVERY_RECORD_UNAVAILABLE',
          error: DELIVERY_PENDING_HINGLISH_MESSAGE,
        };
      }

      let record: Record<string, any>;
      try {
        record = fromFirestoreDoc(await response.json());
      } catch {
        return {
          ok: false,
          status: 503,
          code: 'RECOVERY_RECORD_UNAVAILABLE',
          error: DELIVERY_PENDING_HINGLISH_MESSAGE,
        };
      }

      const status = typeof record.status === 'string' ? record.status.toLowerCase() : '';
      const allowedStatus = collection === 'plannerEntitlements' ? ['active', 'paid', 'captured'] : ['paid', 'active', 'captured'];
      const amountPaise = Number(record.amountPaise);
      if (
        !allowedStatus.includes(status) ||
        (record.orderId !== undefined && record.orderId !== params.payment.orderId) ||
        record.paymentId !== params.payment.paymentId ||
        record.planId !== params.payment.planId ||
        amountPaise !== getPaidPlan(params.payment.planId)?.amountPaise ||
        String(record.currency || '').toUpperCase() !== 'INR'
      ) {
        return {
          ok: false,
          status: 403,
          code: 'RECOVERY_RECORD_MISMATCH',
          error: 'Is payment ka saved order record match nahi hua; PDF download nahi diya ja sakta.',
        };
      }
    }

    return { ok: true };
}

export async function authorizePlannerRecoveryRequest(params: {
  body: PlannerAuthBodyInput;
  projectConfig: ServerProjectConfig;
  getRazorpayConfig?: () => RazorpayConfigResult;
  getAccessToken: () => Promise<string | null>;
  fetchFn: FetchLike;
}): Promise<AuthorizePlannerRequestResult> {
  const verification = await verifyCapturedPlannerPaymentWithRazorpay({
    orderId: params.body.orderId,
    paymentId: params.body.paymentId,
    getRazorpayConfig: params.getRazorpayConfig,
    fetchFn: params.fetchFn,
  });
  if (verification.ok === false) {
    return {
      ok: false,
      status: verification.status,
      code: verification.code,
      error: verification.error,
    };
  }

  let accessToken: string | null = null;
  try {
    accessToken = await params.getAccessToken();
  } catch {
    accessToken = null;
  }
  if (accessToken) {
    const crossCheck = await crossCheckFirestoreRecordForRecovery({
      config: params.projectConfig,
      accessToken,
      fetchFn: params.fetchFn,
      payment: verification.payment,
    });
    if (crossCheck.ok === false) {
      return {
        ok: false,
        status: crossCheck.status,
        code: crossCheck.code,
        error: crossCheck.error,
      };
    }
  }

  const plan = getPaidPlan(verification.payment.planId);
  if (!plan) {
    return {
      ok: false,
      status: 403,
      code: 'NOT_EXAM_PLANNER_ORDER',
      error: 'Yeh order is PDF purchase se match nahi hua.',
    };
  }
  return {
    ok: true,
    entitlement: {
      ...verification.payment,
      userId: null,
      status: 'captured',
    },
  };
}

/**
 * Single source of truth for authorizing both /api/planner/download-links and
 * /api/planner/download:
 *  (a) Signed-in: verifies Firebase ID token & checks active/paid ownership in Firestore.
 *  (b) Guest: verifies timing-safe Razorpay HMAC proof & checks matching paid record in Firestore.
 *  Rejects explicit client planId tampering. Never issues access without a real paid record.
 */
export async function authorizePlannerDownloadRequest(params: {
  headers: Record<string, string | string[] | undefined>;
  body: PlannerAuthBodyInput;
  projectConfig: ServerProjectConfig;
  getRazorpayConfig?: () => RazorpayConfigResult;
  getAccessToken: () => Promise<string | null>;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  fetchFn: FetchLike;
  /** Test/override ke liye; default env flag (VITE_BACKEND/BACKEND=supabase). */
  backendMode?: 'firebase' | 'supabase';
  verifySupabaseToken?: (token: string) => Promise<{ id: string; email: string } | null>;
}): Promise<AuthorizePlannerRequestResult> {
  const { body, projectConfig, fetchFn } = params;

  // Play closed-test tester ko CTET Notes entitlement seedha yahin milta hai
  // (koi fake payment/order nahi). Sirf server-verified login email par.
  const testerNotesEntitlement = (userId: string): AuthorizePlannerRequestResult => ({
    ok: true,
    entitlement: {
      orderId: '',
      paymentId: '',
      planId: 'ctet-paper-1-notes',
      planName: getPaidPlan('ctet-paper-1-notes')?.name || 'CTET Paper 1 Handwritten Notes',
      userId,
      status: 'tester',
    },
  });

  let verifiedUid: string | null = null;
  let supabaseSignedInNonTester = false;
  const rawBearer = extractBearerToken(params.headers?.authorization ?? params.headers?.Authorization);
  const supabaseMode = params.backendMode
    ? params.backendMode === 'supabase'
    : isSupabaseBackendEnabled();
  if (rawBearer && supabaseMode) {
    // Client Supabase mode me Supabase access token bhejta hai — use Firebase
    // se verify karne par har signed-in user 401 khata tha. Supabase token
    // yahin verify karo; tester ho to Notes unlock, warna neeche wala
    // payment-proof / recovery path hi chalega (Firestore lookup Supabase
    // uid se match nahi karega, isliye verifiedUid set nahi karte).
    const supabaseUser = params.verifySupabaseToken
      ? await params.verifySupabaseToken(rawBearer).catch(() => null)
      : await verifySupabaseAccessToken(rawBearer, fetchFn as typeof fetch).catch(() => null);
    if (!supabaseUser?.id) {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_AUTH_TOKEN',
        error: 'Aapka login session expire ho gaya hai. Kripya dobara sign in karein.',
      };
    }
    if (isPlayTesterEmail(supabaseUser.email)) {
      return testerNotesEntitlement(supabaseUser.id);
    }
    supabaseSignedInNonTester = true;
  } else if (rawBearer) {
    try {
      const decoded = params.verifyIdToken
        ? await params.verifyIdToken(rawBearer, projectConfig.projectId)
        : await verifyFirebaseIdToken(rawBearer, projectConfig.projectId, { fetchFn });
      verifiedUid = decoded.uid;
      if (decoded.emailVerified && isPlayTesterEmail(decoded.email)) {
        return testerNotesEntitlement(decoded.uid);
      }
    } catch {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_AUTH_TOKEN',
        error: 'Aapka login session expire ho gaya hai. Kripya dobara sign in karein.',
      };
    }
  }

  const proofOrderId = body.razorpay_order_id;
  const proofPaymentId = body.razorpay_payment_id;
  const proofSignature = body.razorpay_signature;
  const hasAnyProofField =
    proofOrderId !== undefined || proofPaymentId !== undefined || proofSignature !== undefined;

  let verifiedGuestOrderId: string | null = null;
  let verifiedGuestPaymentId: string | null = null;

  if (supabaseSignedInNonTester && !hasAnyProofField) {
    return {
      ok: false,
      status: 403,
      code: 'ENTITLEMENT_NOT_FOUND',
      error: 'Is account par koi verified paid PDF entitlement nahi mila.',
    };
  }

  if (!verifiedUid && !hasAnyProofField) {
    return {
      ok: false,
      status: 401,
      code: 'AUTH_OR_PROOF_REQUIRED',
      error: 'PDF download ke liye sign in karein ya apna verified payment proof bhejein.',
    };
  }

  if (hasAnyProofField) {
    if (
      !isValidRazorpayOrderId(proofOrderId) ||
      !isValidRazorpayPaymentId(proofPaymentId) ||
      !isValidHexSignature(proofSignature)
    ) {
      return {
        ok: false,
        status: 403,
        code: 'INVALID_PAYMENT_PROOF',
        error: 'Payment proof sahi nahi hai. PDF download issue nahi kiya ja sakta.',
      };
    }

    const rzpConfig = params.getRazorpayConfig ? params.getRazorpayConfig() : getRazorpayConfig();
    if (!rzpConfig.configured || !rzpConfig.keySecret) {
      return {
        ok: false,
        status: 503,
        code: 'DELIVERY_NOT_READY',
        deliveryStatus: 'pending_assets',
        error: DELIVERY_PENDING_HINGLISH_MESSAGE,
      };
    }

    const sigOk = verifyRazorpayPaymentSignature({
      orderId: proofOrderId,
      paymentId: proofPaymentId,
      signature: proofSignature,
      keySecret: rzpConfig.keySecret,
    });

    if (!sigOk) {
      return {
        ok: false,
        status: 403,
        code: 'INVALID_PAYMENT_PROOF',
        error: 'Payment signature verify nahi hua. PDF download issue nahi kiya ja sakta.',
      };
    }

    verifiedGuestOrderId = proofOrderId.trim();
    verifiedGuestPaymentId = proofPaymentId.trim();
  }

  let accessToken: string | null = null;
  try {
    accessToken = await params.getAccessToken();
  } catch {
    accessToken = null;
  }

  if (!accessToken) {
    return {
      ok: false,
      status: 503,
      code: 'DELIVERY_NOT_READY',
      deliveryStatus: 'pending_assets',
      orderId: verifiedGuestOrderId || undefined,
      paymentId: verifiedGuestPaymentId || undefined,
      error: DELIVERY_PENDING_HINGLISH_MESSAGE,
    };
  }

  const explicitOrderId =
    verifiedGuestOrderId ||
    (isValidRazorpayOrderId(body.orderId) ? body.orderId.trim() : null);

  let lookup;
  if (explicitOrderId) {
    lookup = await loadPlannerEntitlementByOrderId({
      config: projectConfig,
      accessToken,
      orderId: explicitOrderId,
      fetchFn,
    });
  } else if (verifiedUid) {
    lookup = await loadPlannerEntitlementByUserId({
      config: projectConfig,
      accessToken,
      userId: verifiedUid,
      fetchFn,
    });
  } else {
    return {
      ok: false,
      status: 403,
      code: 'ENTITLEMENT_NOT_FOUND',
      error: 'Koi verified paid Exam Planner order nahi mila.',
    };
  }

  if (lookup.state === 'error') {
    return {
      ok: false,
      status: 503,
      code: 'DELIVERY_NOT_READY',
      deliveryStatus: 'pending_assets',
      error: DELIVERY_PENDING_HINGLISH_MESSAGE,
    };
  }

  if (lookup.state === 'not_found') {
    return {
      ok: false,
      status: 403,
      code: 'ENTITLEMENT_NOT_FOUND',
      error:
        'Is order ke liye koi verified paid entitlement nahi mila. Agar paise kat gaye hain to omrwallah@gmail.com par sampark karein.',
    };
  }

  const entitlement = lookup.entitlement;

  if (verifiedUid && entitlement.userId && entitlement.userId !== verifiedUid) {
    return {
      ok: false,
      status: 403,
      code: 'ORDER_OWNERSHIP_MISMATCH',
      error: 'Yeh Exam Planner order kisi aur account se juda hai.',
    };
  }

  if (verifiedUid && !verifiedGuestPaymentId && entitlement.userId !== verifiedUid) {
    return {
      ok: false,
      status: 403,
      code: 'ORDER_OWNERSHIP_MISMATCH',
      error: 'Is order ko access karne ke liye sahi account ya payment proof zaroori hai.',
    };
  }

  if (verifiedGuestPaymentId && entitlement.paymentId !== verifiedGuestPaymentId) {
    return {
      ok: false,
      status: 403,
      code: 'PAYMENT_PROOF_MISMATCH',
      error: 'Payment proof is order ke record se match nahi hua.',
    };
  }

  if (body.planId !== undefined && body.planId !== null && body.planId !== '') {
    const claimed = getPaidPlan(body.planId);
    if (!claimed || claimed.planId !== entitlement.planId) {
      return {
        ok: false,
        status: 403,
        code: 'PLAN_ACCESS_DENIED',
        error: 'Requested plan aapke verified purchase se match nahi karta.',
      };
    }
  }

  return { ok: true, entitlement };
}

export const DELIVERY_PENDING_HINGLISH_MESSAGE =
  'Aapka payment recorded hai, PDF delivery abhi setup ho raha hai — kripya kuch der mein dobara try karein ya Order ID aur Payment ID ke saath omrwallah@gmail.com par sampark karein.';

export const DELIVERY_READY_HINGLISH_MESSAGE =
  'Aapka payment verify ho gaya hai. Neeche diye gaye surakshit download buttons se apna PDF turant download karein — har download server par verify hota hai.';
