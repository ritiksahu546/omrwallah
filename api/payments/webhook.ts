import {
  FetchLike,
  ServerProjectConfig,
  firestoreRequest,
  fromFirestoreDoc,
  getServerAccessToken,
  getServerProjectConfig,
  toFirestoreFields,
} from '../_lib/firebaseServerAuth.js';
import {
  getRazorpayWebhookSecret,
  isValidHexSignature,
  isValidRazorpayOrderId,
  isValidRazorpayPaymentId,
  recordPlannerEntitlementIdempotent,
  resolvePaidPlanForOrder,
  sanitizeEmail,
  sanitizePhone,
  verifyRazorpayWebhookSignature,
} from '../_lib/razorpay.js';
import { dualWriteTestPassEntitlement, getSupabaseServerConfig } from '../_lib/supabaseServer.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

export interface VercelLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  on?: (event: string, listener: (...args: any[]) => void) => void;
}

export interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

export interface WebhookHandlerDeps {
  getConfig?: () => ServerProjectConfig;
  getWebhookSecret?: () => string | null;
  getAccessToken?: () => Promise<string | null>;
  dualWriteTestPass?: typeof dualWriteTestPassEntitlement;
  fetchFn?: FetchLike;
  nowMs?: () => number;
}

const MAX_WEBHOOK_BYTES = 256 * 1024;

function getHeader(headers: Record<string, string | string[] | undefined>, name: string): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers || {})) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? String(v[0] || '') : String(v || '');
    }
  }
  return '';
}

interface RawBodyResult {
  ok: boolean;
  raw?: Buffer;
  status?: number;
  code?: string;
  error?: string;
}

async function readRawBody(req: VercelLikeRequest): Promise<RawBodyResult> {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.byteLength > MAX_WEBHOOK_BYTES) {
      return { ok: false, status: 413, code: 'PAYLOAD_TOO_LARGE', error: 'Webhook payload too large.' };
    }
    return { ok: true, raw: req.body };
  }
  if (typeof req.body === 'string') {
    const buf = Buffer.from(req.body, 'utf8');
    if (buf.byteLength > MAX_WEBHOOK_BYTES) {
      return { ok: false, status: 413, code: 'PAYLOAD_TOO_LARGE', error: 'Webhook payload too large.' };
    }
    return { ok: true, raw: buf };
  }
  // Stream reading for Vercel bodyParser: false
  if (typeof req.on === 'function') {
    return await new Promise((resolve) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      let settled = false;

      req.on!('data', (chunk: Buffer | string) => {
        if (settled) return;
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
        totalBytes += buf.byteLength;
        if (totalBytes > MAX_WEBHOOK_BYTES) {
          settled = true;
          resolve({ ok: false, status: 413, code: 'PAYLOAD_TOO_LARGE', error: 'Webhook payload too large.' });
          return;
        }
        chunks.push(buf);
      });
      req.on!('end', () => {
        if (settled) return;
        settled = true;
        resolve({ ok: true, raw: Buffer.concat(chunks) });
      });
      req.on!('error', () => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, status: 400, code: 'RAW_BODY_READ_ERROR', error: 'Unable to read webhook request body.' });
      });
    });
  }

  return {
    ok: false,
    status: 400,
    code: 'RAW_BODY_REQUIRED',
    error: 'Raw webhook request body is required for signature verification.',
  };
}


/** Refund/cancel ke baad access band karne wale order/entitlement statuses. */
const REVOKED_ORDER_STATUSES = new Set([
  'refunded',
  'partially_refunded',
  'revoked',
  'cancelled',
  'canceled',
  'disputed',
  'chargeback',
]);

interface SupabaseOrderLookup {
  state: 'not_configured' | 'not_found' | 'found' | 'error';
  status?: string;
  razorpayOrderId?: string;
}

function supabaseServiceHeaders(serviceRoleKey: string): Record<string, string> {
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };
}

/** Supabase orders row (payment id se) — refund-resurrection guard ke liye. */
async function lookupSupabaseOrderByPaymentId(
  fetchFn: FetchLike,
  paymentId: string
): Promise<SupabaseOrderLookup> {
  const config = getSupabaseServerConfig();
  if (!config) return { state: 'not_configured' };
  try {
    const res = await fetchFn(
      `${config.url}/rest/v1/orders?razorpay_payment_id=eq.${encodeURIComponent(paymentId)}` +
        '&select=status,razorpay_order_id&limit=1',
      { method: 'GET', headers: supabaseServiceHeaders(config.serviceRoleKey) }
    );
    if (!res.ok) return { state: 'error' };
    const rows = await res.json().catch(() => null);
    if (!Array.isArray(rows)) return { state: 'error' };
    if (rows.length === 0) return { state: 'not_found' };
    return {
      state: 'found',
      status: typeof rows[0]?.status === 'string' ? rows[0].status : undefined,
      razorpayOrderId:
        typeof rows[0]?.razorpay_order_id === 'string' ? rows[0].razorpay_order_id : undefined,
    };
  } catch {
    return { state: 'error' };
  }
}

/**
 * Supabase orders.status flip (refund/failed). Entitlements table me status
 * column nahi hai — has_active_pass orders.status='paid' check karta hai,
 * isliye yahi flip access band karta hai. Row na mile (guest/Firebase buyer)
 * to ok hai; sirf existing columns (status) patch hote hain taaki
 * stabilization-migration chalne se pehle bhi webhook na toote.
 */
async function flipSupabaseOrderStatus(
  fetchFn: FetchLike,
  paymentId: string,
  status: string
): Promise<{ ok: boolean; flipped: boolean; razorpayOrderId?: string }> {
  const config = getSupabaseServerConfig();
  if (!config) return { ok: true, flipped: false };
  try {
    const res = await fetchFn(
      `${config.url}/rest/v1/orders?razorpay_payment_id=eq.${encodeURIComponent(paymentId)}`,
      {
        method: 'PATCH',
        headers: {
          ...supabaseServiceHeaders(config.serviceRoleKey),
          Prefer: 'return=representation',
        },
        body: JSON.stringify({ status }),
      }
    );
    if (!res.ok) return { ok: false, flipped: false };
    const rows = await res.json().catch(() => []);
    const row = Array.isArray(rows) ? rows[0] : null;
    return {
      ok: true,
      flipped: Boolean(row),
      razorpayOrderId:
        typeof row?.razorpay_order_id === 'string' ? row.razorpay_order_id : undefined,
    };
  } catch {
    return { ok: false, flipped: false };
  }
}

type FirestoreDocRead =
  | { state: 'found'; data: Record<string, any> }
  | { state: 'not_found' }
  | { state: 'error' };

async function readFirestoreDoc(
  config: ServerProjectConfig,
  accessToken: string,
  fetchFn: FetchLike,
  collection: string,
  docId: string
): Promise<FirestoreDocRead> {
  try {
    const res = await firestoreRequest(
      config,
      accessToken,
      `documents/${collection}/${encodeURIComponent(docId)}`,
      { method: 'GET' },
      fetchFn
    );
    if (res.status === 404) return { state: 'not_found' };
    if (!res.ok) return { state: 'error' };
    return { state: 'found', data: fromFirestoreDoc(await res.json()) };
  } catch {
    return { state: 'error' };
  }
}

/** Existing doc ke sirf diye gaye fields patch karo (doc kabhi create nahi hota). */
async function patchFirestoreDocFields(
  config: ServerProjectConfig,
  accessToken: string,
  fetchFn: FetchLike,
  collection: string,
  docId: string,
  fields: Record<string, unknown>
): Promise<boolean> {
  try {
    const mask = Object.keys(fields)
      .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
      .join('&');
    const res = await firestoreRequest(
      config,
      accessToken,
      `documents/${collection}/${encodeURIComponent(docId)}?${mask}`,
      { method: 'PATCH', body: JSON.stringify({ fields: toFirestoreFields(fields) }) },
      fetchFn
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Refund event me order_id nahi aata — paymentId field se order doc dhoondho. */
async function findFirestoreOrderIdByPaymentId(
  config: ServerProjectConfig,
  accessToken: string,
  fetchFn: FetchLike,
  paymentId: string
): Promise<{ state: 'found'; orderId: string } | { state: 'not_found' } | { state: 'error' }> {
  for (const collectionId of ['plannerOrders', 'plannerEntitlements']) {
    try {
      const res = await firestoreRequest(
        config,
        accessToken,
        'documents:runQuery',
        {
          method: 'POST',
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId }],
              where: {
                fieldFilter: {
                  field: { fieldPath: 'paymentId' },
                  op: 'EQUAL',
                  value: { stringValue: paymentId },
                },
              },
              limit: 1,
            },
          }),
        },
        fetchFn
      );
      if (!res.ok) return { state: 'error' };
      const rows = await res.json().catch(() => null);
      if (!Array.isArray(rows)) return { state: 'error' };
      const name = rows.find((r: any) => typeof r?.document?.name === 'string')?.document?.name;
      if (typeof name === 'string' && name) {
        return { state: 'found', orderId: name.split('/').pop() || '' };
      }
    } catch {
      return { state: 'error' };
    }
  }
  return { state: 'not_found' };
}

/**
 * POST /api/payments/webhook
 * Verifies X-Razorpay-Signature against exact raw bytes using RAZORPAY_WEBHOOK_SECRET
 * and idempotently grants entitlements for payment.captured / order.paid.
 * refund.created / refund.processed / payment.failed par existing
 * entitlement + order status flip karke access band karta hai (doc kabhi
 * create nahi hota). Store/dual-write fail par 503 taaki Razorpay retry
 * kare — saare writes idempotent hain, duplicate event safe hai.
 */
export function createRazorpayWebhookHandler(deps: WebhookHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;

  return async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed. Use POST.' });
      return;
    }

    const webhookSecret = deps.getWebhookSecret ? deps.getWebhookSecret() : getRazorpayWebhookSecret();
    if (!webhookSecret) {
      res.status(503).json({
        ok: false,
        code: 'WEBHOOK_NOT_CONFIGURED',
        error: 'Webhook handler is not configured.',
      });
      return;
    }

    const signature = getHeader(req.headers, 'x-razorpay-signature').trim();
    if (!isValidHexSignature(signature)) {
      res.status(401).json({
        ok: false,
        code: 'INVALID_WEBHOOK_SIGNATURE',
        error: 'Missing or invalid webhook signature.',
      });
      return;
    }

    const rawResult = await readRawBody(req);
    if (!rawResult.ok || !rawResult.raw) {
      res.status(rawResult.status || 400).json({
        ok: false,
        code: rawResult.code || 'RAW_BODY_REQUIRED',
        error: rawResult.error || 'Raw webhook request body is required.',
      });
      return;
    }

    const sigOk = verifyRazorpayWebhookSignature({
      rawBody: rawResult.raw,
      signature,
      webhookSecret,
    });

    if (!sigOk) {
      res.status(401).json({
        ok: false,
        code: 'INVALID_WEBHOOK_SIGNATURE',
        error: 'Webhook signature verification failed.',
      });
      return;
    }

    let eventPayload: Record<string, any>;
    try {
      const parsed = JSON.parse(rawResult.raw.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Not an object');
      }
      eventPayload = parsed as Record<string, any>;
    } catch {
      res.status(400).json({ ok: false, code: 'MALFORMED_JSON', error: 'Invalid webhook JSON payload.' });
      return;
    }

    const eventName = typeof eventPayload.event === 'string' ? eventPayload.event : '';
    const isActivationEvent = eventName === 'payment.captured' || eventName === 'order.paid';
    const isRefundEvent = eventName === 'refund.created' || eventName === 'refund.processed';
    const isFailedEvent = eventName === 'payment.failed';
    if (eventName === 'refund.failed') {
      // Refund fail hua = paisa wapas nahi gaya, access band mat karo.
      res.status(200).json({ ok: true, ignored: true, event: eventName, reason: 'refund_failed_access_unchanged' });
      return;
    }
    if (!isActivationEvent && !isRefundEvent && !isFailedEvent) {
      res.status(200).json({ ok: true, ignored: true, event: eventName });
      return;
    }

    const paymentEntity = eventPayload?.payload?.payment?.entity || {};
    const orderEntity = eventPayload?.payload?.order?.entity || {};
    const refundEntity = eventPayload?.payload?.refund?.entity || {};

    if (isRefundEvent || isFailedEvent) {
      const revokePaymentId = refundEntity.payment_id ?? paymentEntity.id;
      let revokeOrderId: string | null =
        typeof (paymentEntity.order_id ?? orderEntity.id) === 'string'
          ? String(paymentEntity.order_id ?? orderEntity.id)
          : null;
      if (revokeOrderId && !isValidRazorpayOrderId(revokeOrderId)) revokeOrderId = null;
      if (!isValidRazorpayPaymentId(revokePaymentId)) {
        // Signed lekin malformed event retry se theek nahi hoga — ack karo.
        res.status(200).json({ ok: true, ignored: true, event: eventName, reason: 'invalid_event_ids' });
        return;
      }
      const refundAmount = Number(refundEntity.amount);
      const paidAmount = Number(paymentEntity.amount);
      const statusToFlip = isFailedEvent
        ? 'failed'
        : Number.isFinite(refundAmount) &&
            refundAmount > 0 &&
            Number.isFinite(paidAmount) &&
            paidAmount > 0 &&
            refundAmount < paidAmount
          ? 'partially_refunded'
          : 'refunded';
      const revokeNowIso = new Date(deps.nowMs ? deps.nowMs() : Date.now()).toISOString();

      const revokeConfig = deps.getConfig ? deps.getConfig() : getServerProjectConfig();
      let revokeAccessToken: string | null = null;
      let revokeTokenError = false;
      try {
        revokeAccessToken = deps.getAccessToken
          ? await deps.getAccessToken()
          : await getServerAccessToken(fetchFn);
      } catch {
        revokeTokenError = true;
      }
      if (revokeTokenError) {
        // Revocation kho na jaye — Razorpay retry karega, flip idempotent hai.
        res.status(503).json({
          ok: false,
          code: 'ENTITLEMENT_STORE_UNAVAILABLE',
          error: 'Could not reach entitlement store for revocation; please retry.',
        });
        return;
      }

      const supabaseFlip = await flipSupabaseOrderStatus(fetchFn, revokePaymentId, statusToFlip);
      if (!supabaseFlip.ok) {
        res.status(503).json({
          ok: false,
          code: 'SUPABASE_REVOCATION_FAILED',
          error: 'Could not persist revocation in Supabase; please retry.',
        });
        return;
      }
      if (!revokeOrderId && supabaseFlip.razorpayOrderId && isValidRazorpayOrderId(supabaseFlip.razorpayOrderId)) {
        revokeOrderId = supabaseFlip.razorpayOrderId;
      }

      const firestoreFlipped: string[] = [];
      if (revokeAccessToken) {
        if (!revokeOrderId) {
          const lookup = await findFirestoreOrderIdByPaymentId(
            revokeConfig,
            revokeAccessToken,
            fetchFn,
            revokePaymentId
          );
          if (lookup.state === 'error') {
            res.status(503).json({
              ok: false,
              code: 'ENTITLEMENT_STORE_UNAVAILABLE',
              error: 'Could not look up order for revocation; please retry.',
            });
            return;
          }
          if (lookup.state === 'found' && isValidRazorpayOrderId(lookup.orderId)) {
            revokeOrderId = lookup.orderId;
          }
        }
        if (revokeOrderId) {
          for (const collection of ['plannerEntitlements', 'plannerOrders']) {
            const existing = await readFirestoreDoc(
              revokeConfig,
              revokeAccessToken,
              fetchFn,
              collection,
              revokeOrderId
            );
            if (existing.state === 'error') {
              res.status(503).json({
                ok: false,
                code: 'ENTITLEMENT_STORE_UNAVAILABLE',
                error: 'Could not read entitlement for revocation; please retry.',
              });
              return;
            }
            // Doc nahi hai to kuch revoke karne ko nahi — tombstone kabhi mat
            // banao, warna baad ka successful payment block ho jayega.
            if (existing.state === 'not_found') continue;
            const docPaymentId =
              typeof existing.data.paymentId === 'string' ? existing.data.paymentId : '';
            const docStatus =
              typeof existing.data.status === 'string'
                ? existing.data.status.trim().toLowerCase()
                : '';
            // Sirf usi payment ka grant flip karo jiska refund/fail aaya hai —
            // dusre successful payment se paid order ka access mat kaato.
            const mayFlip =
              docPaymentId === revokePaymentId ||
              (collection === 'plannerOrders' &&
                !docPaymentId &&
                docStatus !== 'paid' &&
                docStatus !== 'active');
            if (!mayFlip) continue;
            if (docStatus === statusToFlip) {
              firestoreFlipped.push(collection);
              continue;
            }
            const fields: Record<string, unknown> = {
              status: statusToFlip,
              updatedAt: revokeNowIso,
              ...(isRefundEvent ? { refundedAt: revokeNowIso } : {}),
              ...(collection === 'plannerEntitlements' ? { deliveryStatus: statusToFlip } : {}),
            };
            const patched = await patchFirestoreDocFields(
              revokeConfig,
              revokeAccessToken,
              fetchFn,
              collection,
              revokeOrderId,
              fields
            );
            if (!patched) {
              res.status(503).json({
                ok: false,
                code: 'ENTITLEMENT_STORE_UNAVAILABLE',
                error: 'Could not persist revocation; please retry.',
              });
              return;
            }
            firestoreFlipped.push(collection);
          }
        }
      }

      res.status(200).json({
        ok: true,
        event: eventName,
        orderId: revokeOrderId,
        paymentId: revokePaymentId,
        status: statusToFlip,
        firestoreFlipped,
        supabaseFlipped: supabaseFlip.flipped,
      });
      return;
    }

    const orderId = paymentEntity.order_id ?? orderEntity.id;
    const paymentId = paymentEntity.id;
    const amountPaise = Number(paymentEntity.amount ?? orderEntity.amount);
    const currency = String(paymentEntity.currency ?? orderEntity.currency ?? '');

    if (!isValidRazorpayOrderId(orderId) || !isValidRazorpayPaymentId(paymentId)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_EVENT_IDS',
        error: 'Webhook event missing valid order_id or payment_id.',
      });
      return;
    }

    // Activation sirf sach-much captured, bina-refund payment par.
    const paymentStatus =
      typeof paymentEntity.status === 'string' ? paymentEntity.status.trim().toLowerCase() : '';
    if (paymentStatus && paymentStatus !== 'captured') {
      res.status(200).json({ ok: true, ignored: true, event: eventName, reason: 'payment_not_captured', orderId });
      return;
    }
    if (Number(paymentEntity.amount_refunded ?? 0) > 0) {
      res.status(200).json({ ok: true, ignored: true, event: eventName, reason: 'payment_refunded', orderId });
      return;
    }
    if (
      paymentEntity.amount != null &&
      orderEntity.amount != null &&
      Number.isFinite(Number(paymentEntity.amount)) &&
      Number.isFinite(Number(orderEntity.amount)) &&
      Number(paymentEntity.amount) !== Number(orderEntity.amount)
    ) {
      res.status(200).json({ ok: true, ignored: true, event: eventName, reason: 'payment_order_amount_mismatch', orderId });
      return;
    }

    const noteProductRaw =
      typeof paymentEntity?.notes?.product === 'string'
        ? paymentEntity.notes.product
        : typeof orderEntity?.notes?.product === 'string'
        ? orderEntity.notes.product
        : '';
    const notePlanIdRaw =
      typeof paymentEntity?.notes?.planId === 'string'
        ? paymentEntity.notes.planId
        : typeof orderEntity?.notes?.planId === 'string'
        ? orderEntity.notes.planId
        : '';

    const plan = resolvePaidPlanForOrder({
      amountPaise,
      currency,
      productFamily: noteProductRaw || undefined,
      planId: notePlanIdRaw || undefined,
      strictAmbiguous14900: true,
    });
    if (!plan) {
      res.status(200).json({
        ok: true,
        ignored: true,
        reason:
          amountPaise === 14900 && !noteProductRaw && !notePlanIdRaw
            ? 'ambiguous_14900_missing_product'
            : noteProductRaw
              ? 'product_amount_mismatch'
              : 'unrecognized_plan_amount',
        orderId,
      });
      return;
    }

    const projectConfig = deps.getConfig ? deps.getConfig() : getServerProjectConfig();
    let accessToken: string | null = null;
    let accessTokenError = false;
    try {
      accessToken = deps.getAccessToken
        ? await deps.getAccessToken()
        : await getServerAccessToken(fetchFn);
    } catch {
      accessTokenError = true;
    }
    if (accessTokenError) {
      // Service account configured hai lekin token nahi mila — grant kho
      // jaane se achha Razorpay retry kare (writes idempotent hain).
      res.status(503).json({
        ok: false,
        code: 'ENTITLEMENT_STORE_UNAVAILABLE',
        error: 'Could not reach entitlement store; please retry.',
      });
      return;
    }

    // Refund ke baad captured event ka retry grant resurrect na kare:
    // existing entitlement/order revoked hai to activation ignore karo.
    if (accessToken) {
      const existingEnt = await readFirestoreDoc(
        projectConfig,
        accessToken,
        fetchFn,
        'plannerEntitlements',
        orderId
      );
      if (existingEnt.state === 'error') {
        res.status(503).json({
          ok: false,
          code: 'ENTITLEMENT_STORE_UNAVAILABLE',
          error: 'Could not verify existing entitlement; please retry.',
        });
        return;
      }
      if (existingEnt.state === 'found') {
        const entStatus =
          typeof existingEnt.data.status === 'string'
            ? existingEnt.data.status.trim().toLowerCase()
            : '';
        if (REVOKED_ORDER_STATUSES.has(entStatus) && existingEnt.data.paymentId === paymentId) {
          res.status(200).json({ ok: true, ignored: true, event: eventName, reason: 'already_revoked', orderId });
          return;
        }
      }
    }
    const supabaseExisting = await lookupSupabaseOrderByPaymentId(fetchFn, paymentId);
    if (supabaseExisting.state === 'error') {
      res.status(503).json({
        ok: false,
        code: 'SUPABASE_DUAL_WRITE_FAILED',
        error: 'Could not verify Supabase order state; please retry.',
      });
      return;
    }
    if (
      supabaseExisting.state === 'found' &&
      supabaseExisting.status &&
      REVOKED_ORDER_STATUSES.has(supabaseExisting.status.trim().toLowerCase())
    ) {
      res.status(200).json({ ok: true, ignored: true, event: eventName, reason: 'already_revoked', orderId });
      return;
    }

    const noteUserId =
      typeof paymentEntity?.notes?.userId === 'string' && paymentEntity.notes.userId
        ? paymentEntity.notes.userId
        : typeof orderEntity?.notes?.userId === 'string' && orderEntity.notes.userId
        ? orderEntity.notes.userId
        : null;

    const nowIso = new Date(deps.nowMs ? deps.nowMs() : Date.now()).toISOString();
    const recordRes = await recordPlannerEntitlementIdempotent({
      config: projectConfig,
      accessToken,
      fetchFn,
      orderId,
      paymentId,
      plan,
      userId: noteUserId,
      buyerEmail: sanitizeEmail(paymentEntity.email),
      buyerPhone: sanitizePhone(paymentEntity.contact),
      source: 'webhook',
      nowIso,
    });

    if (recordRes.paymentIdMismatch) {
      res.status(409).json({
        ok: false,
        code: 'ORDER_ALREADY_VERIFIED_WITH_DIFFERENT_PAYMENT',
        error: 'Order already granted with a different payment reference.',
      });
      return;
    }

    // Supabase dual-write: asal failure par 503 taaki Razorpay retry kare
    // (Firestore record + Supabase upsert dono idempotent hain, duplicate
    // event par dusri entitlement nahi banti). Skipped cases (planner plan,
    // guest/Firebase buyer, Supabase not configured) par ack hi sahi hai.
    const dualWrite = deps.dualWriteTestPass || dualWriteTestPassEntitlement;
    const supabaseDualWrite = await dualWrite({
      planId: plan.planId,
      productFamily: plan.productFamily,
      amountPaise: plan.amountPaise,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      userId: noteUserId,
      months: plan.durationMonths || 6,
      fetchFn: fetchFn as typeof fetch,
    }).catch(() => ({ ok: false, skipped: false, reason: 'exception' }));

    if (!recordRes.recorded && recordRes.reason !== 'store_not_configured') {
      res.status(503).json({
        ok: false,
        code: 'ENTITLEMENT_STORE_UNAVAILABLE',
        error: 'Could not persist webhook entitlement; please retry.',
      });
      return;
    }

    if (!supabaseDualWrite.ok && !supabaseDualWrite.skipped) {
      res.status(503).json({
        ok: false,
        code: 'SUPABASE_DUAL_WRITE_FAILED',
        error: 'Could not persist Supabase entitlement; please retry.',
        supabaseEntitlementRecorded: false,
      });
      return;
    }

    const isTestPass = plan.productFamily === 'test-pass';
    res.status(200).json({
      ok: true,
      event: eventName,
      orderId,
      paymentId,
      planId: plan.planId,
      productFamily: plan.productFamily,
      entitlementRecorded: recordRes.recorded,
      supabaseEntitlementRecorded: supabaseDualWrite.ok,
      alreadyRecorded: recordRes.alreadyRecorded,
      deliveryStatus: isTestPass ? 'active' : 'pending_assets',
      ...(isTestPass && plan.durationMonths ? { durationMonths: plan.durationMonths } : {}),
      ...(isTestPass && recordRes.existingExpiresAt ? { expiresAt: recordRes.existingExpiresAt } : {}),
    });
  };
}

export default createRazorpayWebhookHandler();
