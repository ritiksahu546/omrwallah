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
  PlannerPlanId,
  RazorpayConfigResult,
  getPlannerPlan,
  getPlannerPlanByAmountPaise,
  getRazorpayConfig,
  isValidHexSignature,
  isValidRazorpayOrderId,
  isValidRazorpayPaymentId,
  verifyRazorpayPaymentSignature,
} from './razorpay.js';

export type PlannerProductKey = 'basic' | 'complete' | 'cdp';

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
};

/**
 * Authoritative plan-to-product mapping (server-side only).
 * Basic buyers can ONLY ever obtain `basic`. Complete buyers obtain `complete` + `cdp`.
 */
export const PLAN_ENTITLED_PRODUCTS: Record<PlannerPlanId, PlannerProductKey[]> = {
  basic: ['basic'],
  complete: ['complete', 'cdp'],
};

export function getEntitledAssetsForPlan(planId: PlannerPlanId): PlannerPrivateAsset[] {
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
    if (normalized === 'basic' || normalized === 'complete' || normalized === 'cdp') {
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
  planId: PlannerPlanId,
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
  planId: PlannerPlanId;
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
  const plan =
    getPlannerPlanByAmountPaise(amountPaise, currency) ||
    getPlannerPlan(doc.planId);
  if (!plan) return null;

  const orderId = typeof doc.orderId === 'string' && doc.orderId ? doc.orderId : fallbackOrderId;
  const paymentId = typeof doc.paymentId === 'string' ? doc.paymentId : '';
  if (!orderId || !paymentId) return null;

  return {
    orderId,
    paymentId,
    planId: plan.planId,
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
}): Promise<AuthorizePlannerRequestResult> {
  const { body, projectConfig, fetchFn } = params;

  let verifiedUid: string | null = null;
  const rawBearer = extractBearerToken(params.headers?.authorization ?? params.headers?.Authorization);
  if (rawBearer) {
    try {
      const decoded = params.verifyIdToken
        ? await params.verifyIdToken(rawBearer, projectConfig.projectId)
        : await verifyFirebaseIdToken(rawBearer, projectConfig.projectId, { fetchFn });
      verifiedUid = decoded.uid;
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
    const claimed = getPlannerPlan(body.planId);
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
