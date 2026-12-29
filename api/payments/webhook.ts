import {
  FetchLike,
  ServerProjectConfig,
  getServerAccessToken,
  getServerProjectConfig,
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
import { dualWriteTestPassEntitlement } from '../_lib/supabaseServer.js';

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

/**
 * POST /api/payments/webhook
 * Verifies X-Razorpay-Signature against exact raw bytes using RAZORPAY_WEBHOOK_SECRET
 * and idempotently grants Exam Planner entitlements for payment.captured / order.paid.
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
    if (eventName !== 'payment.captured' && eventName !== 'order.paid') {
      res.status(200).json({ ok: true, ignored: true, event: eventName });
      return;
    }

    const paymentEntity = eventPayload?.payload?.payment?.entity || {};
    const orderEntity = eventPayload?.payload?.order?.entity || {};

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
    try {
      accessToken = deps.getAccessToken
        ? await deps.getAccessToken()
        : await getServerAccessToken(fetchFn);
    } catch {
      accessToken = null;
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

    // Supabase dual-write (fail-safe: fail ho to sirf log, webhook response
    // nahi rukta; Firestore store fail par 503-retry idempotent rahega)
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
    }).catch(() => ({ ok: false, reason: 'exception' }));

    if (!recordRes.recorded && recordRes.reason !== 'store_not_configured') {
      res.status(503).json({
        ok: false,
        code: 'ENTITLEMENT_STORE_UNAVAILABLE',
        error: 'Could not persist webhook entitlement; please retry.',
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
