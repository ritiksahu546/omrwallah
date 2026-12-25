import crypto from 'node:crypto';
import {
  FetchLike,
  ServerProjectConfig,
  firestoreBeginTransaction,
  firestoreCommitTransaction,
  firestoreDocumentName,
  firestoreGetInTransaction,
  firestoreRollbackTransaction,
  toFirestoreFields,
} from './firebaseServerAuth.js';

export type PlannerPlanId = 'basic' | 'complete';

export interface PlannerPlan {
  planId: PlannerPlanId;
  name: string;
  shortName: string;
  amountPaise: number;
  amountRupees: number;
  currency: 'INR';
  description: string;
  /** Internal asset keys only — NOT public URLs (paid PDFs await private storage upload). */
  assetKeys: string[];
}

/**
 * Single server-authoritative price catalog for Exam Planner digital PDFs.
 * Client-supplied amounts or currencies are NEVER trusted.
 */
export const PLANNER_PLANS: Record<PlannerPlanId, PlannerPlan> = {
  basic: {
    planId: 'basic',
    name: 'Exam Planner — Basic (47 Pages)',
    shortName: 'Basic',
    amountPaise: 7900,
    amountRupees: 79,
    currency: 'INR',
    description: '47-page printable A4 study planner PDF',
    assetKeys: ['exam-planner-basic-47p'],
  },
  complete: {
    planId: 'complete',
    name: 'Exam Planner — Complete Bundle (97 Pages + CDP Sheet)',
    shortName: 'Complete Bundle',
    amountPaise: 14900,
    amountRupees: 149,
    currency: 'INR',
    description: '97-page planner PDF + 30-page CDP One-Liner Sheet PDF (2 PDFs)',
    assetKeys: ['exam-planner-complete-97p', 'cdp-one-liner-30p'],
  },
};

export function getPlannerPlan(rawPlanId: unknown): PlannerPlan | null {
  if (typeof rawPlanId !== 'string') return null;
  const normalized = rawPlanId.trim().toLowerCase();
  if (normalized === 'basic') return PLANNER_PLANS.basic;
  if (normalized === 'complete') return PLANNER_PLANS.complete;
  return null;
}

export function getPlannerPlanByAmountPaise(amountPaise: number, currency: string): PlannerPlan | null {
  if (typeof currency !== 'string' || currency.toUpperCase() !== 'INR') return null;
  if (!Number.isInteger(amountPaise)) return null;
  if (amountPaise === PLANNER_PLANS.basic.amountPaise) return PLANNER_PLANS.basic;
  if (amountPaise === PLANNER_PLANS.complete.amountPaise) return PLANNER_PLANS.complete;
  return null;
}

export interface RazorpayConfigResult {
  configured: boolean;
  keyId?: string;
  keySecret?: string;
  missing?: string[];
}

export function getRazorpayConfig(): RazorpayConfigResult {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const missing: string[] = [];
  if (!keyId) missing.push('RAZORPAY_KEY_ID');
  if (!keySecret) missing.push('RAZORPAY_KEY_SECRET');
  if (missing.length > 0) {
    return { configured: false, missing };
  }
  return { configured: true, keyId, keySecret };
}

export function getRazorpayWebhookSecret(): string | null {
  const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return secret ? secret : null;
}

const RAZORPAY_ORDER_ID_RE = /^order_[a-zA-Z0-9]{6,64}$/;
const RAZORPAY_PAYMENT_ID_RE = /^pay_[a-zA-Z0-9]{6,64}$/;
const HEX_SHA256_RE = /^[a-f0-9]{64}$/i;

export function isValidRazorpayOrderId(val: unknown): val is string {
  return typeof val === 'string' && RAZORPAY_ORDER_ID_RE.test(val.trim());
}

export function isValidRazorpayPaymentId(val: unknown): val is string {
  return typeof val === 'string' && RAZORPAY_PAYMENT_ID_RE.test(val.trim());
}

export function isValidHexSignature(val: unknown): val is string {
  return typeof val === 'string' && HEX_SHA256_RE.test(val.trim());
}

export function sanitizeEmail(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim().toLowerCase();
  if (!trimmed || trimmed.length > 160) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

export function sanitizePhone(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const digits = val.replace(/[^\d+]/g, '').slice(0, 20);
  if (digits.length < 8) return null;
  return digits;
}

/**
 * Verifies Razorpay Checkout signature using HMAC-SHA256(order_id + "|" + payment_id, keySecret)
 * with constant-time buffer comparison.
 */
export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  if (!params.keySecret) return false;
  if (!isValidRazorpayOrderId(params.orderId)) return false;
  if (!isValidRazorpayPaymentId(params.paymentId)) return false;
  if (!isValidHexSignature(params.signature)) return false;

  const expectedHex = crypto
    .createHmac('sha256', params.keySecret)
    .update(`${params.orderId.trim()}|${params.paymentId.trim()}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(params.signature.trim(), 'hex');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies Razorpay webhook X-Razorpay-Signature against the exact raw request bytes
 * using HMAC-SHA256 and constant-time comparison.
 */
export function verifyRazorpayWebhookSignature(params: {
  rawBody: Buffer | string;
  signature: string;
  webhookSecret: string;
}): boolean {
  if (!params.webhookSecret) return false;
  if (!isValidHexSignature(params.signature)) return false;
  const payloadBuf = Buffer.isBuffer(params.rawBody)
    ? params.rawBody
    : Buffer.from(params.rawBody, 'utf8');
  if (payloadBuf.length === 0) return false;

  const expectedHex = crypto
    .createHmac('sha256', params.webhookSecret)
    .update(payloadBuf)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(params.signature.trim(), 'hex');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function buildRazorpayBasicAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
}

export interface RecordEntitlementInput {
  config: ServerProjectConfig;
  accessToken: string | null;
  fetchFn: FetchLike;
  orderId: string;
  paymentId: string;
  plan: PlannerPlan;
  userId: string | null;
  buyerEmail: string | null;
  buyerPhone: string | null;
  source: 'checkout_verify' | 'webhook';
  nowIso: string;
}

export interface RecordEntitlementResult {
  recorded: boolean;
  alreadyRecorded: boolean;
  paymentIdMismatch?: boolean;
  existingPaymentId?: string;
  existingPlanId?: string;
  existingGrantedAt?: string;
  reason?: 'store_not_configured' | 'tx_error' | 'conflict';
}

/**
 * Atomically and idempotently records a verified Exam Planner payment in Firestore:
 *  - `plannerEntitlements/{orderId}` (immutable grant keyed strictly by orderId)
 *  - `plannerOrders/{orderId}` (transitions status -> 'paid')
 *
 * Returns `alreadyRecorded: true` when the same orderId+paymentId was already processed
 * (e.g. duplicate client verification call or webhook arriving after checkout verify).
 */
export async function recordPlannerEntitlementIdempotent(
  input: RecordEntitlementInput
): Promise<RecordEntitlementResult> {
  if (!input.accessToken) {
    return { recorded: false, alreadyRecorded: false, reason: 'store_not_configured' };
  }

  const orderRelPath = `plannerOrders/${encodeURIComponent(input.orderId)}`;
  const entRelPath = `plannerEntitlements/${encodeURIComponent(input.orderId)}`;
  const orderFullName = firestoreDocumentName(input.config, `plannerOrders/${input.orderId}`);
  const entFullName = firestoreDocumentName(input.config, `plannerEntitlements/${input.orderId}`);

  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const txStart = await firestoreBeginTransaction(input.config, input.accessToken, input.fetchFn);
    if (!txStart.ok || !txStart.transaction) {
      return { recorded: false, alreadyRecorded: false, reason: 'tx_error' };
    }
    const tx = txStart.transaction;

    const existingEnt = await firestoreGetInTransaction(
      input.config,
      input.accessToken,
      entRelPath,
      tx,
      input.fetchFn
    );

    if (existingEnt.status === 'error') {
      await firestoreRollbackTransaction(input.config, input.accessToken, tx, input.fetchFn);
      return { recorded: false, alreadyRecorded: false, reason: 'tx_error' };
    }

    if (existingEnt.status === 'found') {
      await firestoreRollbackTransaction(input.config, input.accessToken, tx, input.fetchFn);
      const prevPaymentId =
        typeof existingEnt.data.paymentId === 'string' ? existingEnt.data.paymentId : '';
      if (prevPaymentId && prevPaymentId !== input.paymentId) {
        return {
          recorded: false,
          alreadyRecorded: true,
          paymentIdMismatch: true,
          existingPaymentId: prevPaymentId,
        };
      }
      return {
        recorded: true,
        alreadyRecorded: true,
        existingPaymentId: prevPaymentId || input.paymentId,
        existingPlanId:
          typeof existingEnt.data.planId === 'string'
            ? existingEnt.data.planId
            : input.plan.planId,
        existingGrantedAt:
          typeof existingEnt.data.grantedAt === 'string'
            ? existingEnt.data.grantedAt
            : input.nowIso,
      };
    }

    const existingOrder = await firestoreGetInTransaction(
      input.config,
      input.accessToken,
      orderRelPath,
      tx,
      input.fetchFn
    );

    if (existingOrder.status === 'error') {
      await firestoreRollbackTransaction(input.config, input.accessToken, tx, input.fetchFn);
      return { recorded: false, alreadyRecorded: false, reason: 'tx_error' };
    }

    const resolvedUserId =
      existingOrder.status === 'found' && typeof existingOrder.data.userId === 'string' && existingOrder.data.userId
        ? existingOrder.data.userId
        : input.userId;
    const resolvedEmail =
      existingOrder.status === 'found' && typeof existingOrder.data.buyerEmail === 'string' && existingOrder.data.buyerEmail
        ? existingOrder.data.buyerEmail
        : input.buyerEmail;
    const resolvedPhone =
      existingOrder.status === 'found' && typeof existingOrder.data.buyerPhone === 'string' && existingOrder.data.buyerPhone
        ? existingOrder.data.buyerPhone
        : input.buyerPhone;
    const createdAt =
      existingOrder.status === 'found' && typeof existingOrder.data.createdAt === 'string' && existingOrder.data.createdAt
        ? existingOrder.data.createdAt
        : input.nowIso;

    const entitlementFields = toFirestoreFields({
      id: input.orderId,
      orderId: input.orderId,
      paymentId: input.paymentId,
      planId: input.plan.planId,
      planName: input.plan.name,
      amountPaise: input.plan.amountPaise,
      currency: input.plan.currency,
      assetKeys: input.plan.assetKeys,
      userId: resolvedUserId || null,
      buyerEmail: resolvedEmail || null,
      buyerPhone: resolvedPhone || null,
      verifiedSource: input.source,
      deliveryStatus: 'pending_assets',
      status: 'active',
      grantedAt: input.nowIso,
      updatedAt: input.nowIso,
    });

    const orderFields = toFirestoreFields({
      id: input.orderId,
      orderId: input.orderId,
      paymentId: input.paymentId,
      planId: input.plan.planId,
      planName: input.plan.name,
      amountPaise: input.plan.amountPaise,
      currency: input.plan.currency,
      userId: resolvedUserId || null,
      buyerEmail: resolvedEmail || null,
      buyerPhone: resolvedPhone || null,
      status: 'paid',
      verifiedSource: input.source,
      deliveryStatus: 'pending_assets',
      createdAt,
      paidAt: input.nowIso,
      updatedAt: input.nowIso,
    });

    const commitRes = await firestoreCommitTransaction(
      input.config,
      input.accessToken,
      tx,
      [
        {
          update: { name: entFullName, fields: entitlementFields },
          currentDocument: { exists: false },
        },
        {
          update: { name: orderFullName, fields: orderFields },
          currentDocument:
            existingOrder.status === 'found' && existingOrder.updateTime
              ? { updateTime: existingOrder.updateTime }
              : existingOrder.status === 'found'
              ? { exists: true }
              : { exists: false },
        },
      ],
      input.fetchFn
    );

    if (commitRes.ok) {
      return {
        recorded: true,
        alreadyRecorded: false,
        existingPaymentId: input.paymentId,
        existingPlanId: input.plan.planId,
        existingGrantedAt: input.nowIso,
      };
    }

    if (commitRes.conflict && attempt < maxAttempts - 1) {
      continue;
    }

    return {
      recorded: false,
      alreadyRecorded: false,
      reason: commitRes.conflict ? 'conflict' : 'tx_error',
    };
  }

  return { recorded: false, alreadyRecorded: false, reason: 'conflict' };
}
