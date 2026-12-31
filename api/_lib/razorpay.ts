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

export type ProductFamily = 'exam-planner' | 'pyq-bundle' | 'test-pass' | 'handwritten-notes';
export type PlannerPlanId = 'basic' | 'complete';
export type PyqBundlePlanId = 'pyq-bundle';
export type TestPassPlanId = 'teaching' | 'all-govt';
export type NotesPlanId = 'ctet-paper-1-notes';
export type PaidPlanId = PlannerPlanId | PyqBundlePlanId | TestPassPlanId | NotesPlanId;

export interface PaidPlan<TPlanId extends PaidPlanId = PaidPlanId> {
  planId: TPlanId;
  productFamily: ProductFamily;
  name: string;
  shortName: string;
  amountPaise: number;
  amountRupees: number;
  currency: 'INR';
  description: string;
  /** Internal asset keys only — NOT public URLs (paid PDFs live in private Vercel Blob storage). */
  assetKeys: string[];
  /** Present on subscription/pass plans (e.g. 6 calendar months for Test Pass). */
  durationMonths?: number;
}

export type PlannerPlan = PaidPlan<PlannerPlanId>;
export type PyqBundlePlan = PaidPlan<PyqBundlePlanId>;
export type TestPassPlan = PaidPlan<TestPassPlanId>;
export type NotesPlan = PaidPlan<NotesPlanId>;

/**
 * Single server-authoritative price catalog for Exam Planner digital PDFs.
 * Client-supplied amounts or currencies are NEVER trusted.
 */
export const PLANNER_PLANS: Record<PlannerPlanId, PlannerPlan> = {
  basic: {
    planId: 'basic',
    productFamily: 'exam-planner',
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
    productFamily: 'exam-planner',
    name: 'Exam Planner — Complete Bundle (97 Pages + CDP Sheet)',
    shortName: 'Complete Bundle',
    amountPaise: 14900,
    amountRupees: 149,
    currency: 'INR',
    description: '97-page planner PDF + 30-page CDP One-Liner Sheet PDF (2 PDFs)',
    assetKeys: ['exam-planner-complete-97p', 'cdp-one-liner-30p'],
  },
};

/**
 * Single server-authoritative price definition for PYQ Bundle digital PDF.
 * Client-supplied amounts or currencies are NEVER trusted.
 */
export const PYQ_BUNDLE_PLAN: PyqBundlePlan = {
  planId: 'pyq-bundle',
  productFamily: 'pyq-bundle',
  name: 'PYQ Bundle (Digital PDF)',
  shortName: 'PYQ Bundle',
  amountPaise: 9900,
  amountRupees: 99,
  currency: 'INR',
  description: 'Previous Year Question Papers Bundle (Digital PDF)',
  assetKeys: ['pyq-bundle-pdf'],
};

/**
 * Single server-authoritative price catalog for Test Pass (6 calendar months).
 * IMPORTANT: `teaching` shares ₹149 (14900 paise) with Exam Planner `complete`.
 * Always use `resolvePaidPlanForOrder()` with `productFamily`/`planId` in verify/webhook!
 */
export const TEST_PASS_PLANS: Record<TestPassPlanId, TestPassPlan> = {
  teaching: {
    planId: 'teaching',
    productFamily: 'test-pass',
    name: 'Teaching Pass (6 Months)',
    shortName: 'Teaching Pass',
    amountPaise: 14900,
    amountRupees: 149,
    currency: 'INR',
    description: 'Teaching exams pass (6 months): PYQ PDF + OMR mode + CBT mode',
    assetKeys: [],
    durationMonths: 6,
  },
  'all-govt': {
    planId: 'all-govt',
    productFamily: 'test-pass',
    name: 'All Govt Exam Pass (6 Months)',
    shortName: 'All Govt Pass',
    amountPaise: 29900,
    amountRupees: 299,
    currency: 'INR',
    description: 'All govt exam categories pass (6 months): PYQ PDF + OMR mode + CBT mode',
    assetKeys: [],
    durationMonths: 6,
  },
};


/**
 * Handwritten Notes — CTET Paper 1 (Hindi 306 page + English 311 page,
 * dono PDF ek hi ₹149 kharid me). ₹149 planner complete / teaching se
 * takrata hai, isliye hamesha productFamily/planId hint se pehchano.
 */
export const NOTES_PLAN: NotesPlan = {
  planId: 'ctet-paper-1-notes',
  productFamily: 'handwritten-notes',
  name: 'CTET Paper 1 Handwritten Notes (Hindi + English PDF)',
  shortName: 'CTET Paper 1 Notes',
  amountPaise: 14900,
  amountRupees: 149,
  currency: 'INR',
  description: 'CTET Paper 1 handwritten notes: Hindi PDF (306 pages) + English PDF (311 pages), 50 chapters, chapter MCQ + solutions',
  assetKeys: ['ctet-paper-1-notes-hindi', 'ctet-paper-1-notes-english'],
};

export const ALL_PAID_PLANS: Record<PaidPlanId, PaidPlan> = {
  basic: PLANNER_PLANS.basic,
  complete: PLANNER_PLANS.complete,
  'pyq-bundle': PYQ_BUNDLE_PLAN,
  teaching: TEST_PASS_PLANS.teaching,
  'all-govt': TEST_PASS_PLANS['all-govt'],
  'ctet-paper-1-notes': NOTES_PLAN,
};

/**
 * Test Pass New Year Offer — server-authoritative window.
 * 1 Jan 2027 00:00 IST se 4 Jan 2027 00:00 IST tak (1-3 Jan).
 * IST = UTC+5:30, isliye UTC me start 31 Dec 2026 18:30, end 3 Jan 2027 18:30.
 * Client (src/lib/testPassOffer.ts) me yahi window sirf display ke liye hai;
 * order amount hamesha yahan server date se banta hai, client amount kabhi
 * trust nahi hota.
 */
export const TEST_PASS_OFFER_START_MS = Date.UTC(2026, 11, 31, 18, 30, 0, 0);
export const TEST_PASS_OFFER_END_MS = Date.UTC(2027, 0, 3, 18, 30, 0, 0);

export const TEST_PASS_OFFER_AMOUNT_PAISE: Record<TestPassPlanId, number> = {
  teaching: 9900,
  'all-govt': 19900,
};

export function isTestPassOfferActive(nowMs: number = Date.now()): boolean {
  return nowMs >= TEST_PASS_OFFER_START_MS && nowMs < TEST_PASS_OFFER_END_MS;
}

/** Plan ki copy asal amount ke saath (offer ya regular) — catalog mutate nahi hota. */
function withAmountPaise<T extends PaidPlan>(plan: T, amountPaise: number): T {
  if (plan.amountPaise === amountPaise) return plan;
  return { ...plan, amountPaise, amountRupees: amountPaise / 100 };
}

/**
 * Order banate waqt ka plan: offer window me Test Pass teaching 9900 /
 * all-govt 19900, window ke bahar regular 14900 / 29900. Baaki plans
 * (planner, pyq-bundle) par offer ka koi asar nahi.
 */
export function getPaidPlanForOrderCreation(
  rawPlanId: unknown,
  nowMs: number = Date.now()
): PaidPlan | null {
  const plan = getPaidPlan(rawPlanId);
  if (!plan) return null;
  if (plan.productFamily === 'test-pass' && isTestPassOfferActive(nowMs)) {
    return withAmountPaise(plan, TEST_PASS_OFFER_AMOUNT_PAISE[plan.planId as TestPassPlanId]);
  }
  return plan;
}

/**
 * Adds exact calendar months in UTC, clamping to the last valid day of the target month
 * (e.g. Aug 31 + 6 months -> Feb 28 / Feb 29 UTC).
 */
export function addCalendarMonthsUtc(input: string | number | Date, months = 6): string {
  const baseDate = input instanceof Date ? new Date(input.getTime()) : new Date(input);
  if (!Number.isFinite(baseDate.getTime())) {
    throw new Error('Invalid date supplied to addCalendarMonthsUtc.');
  }
  const totalMonths = baseDate.getUTCMonth() + months;
  const targetYear = baseDate.getUTCFullYear() + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(baseDate.getUTCDate(), daysInTargetMonth);
  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      targetDay,
      baseDate.getUTCHours(),
      baseDate.getUTCMinutes(),
      baseDate.getUTCSeconds(),
      baseDate.getUTCMilliseconds()
    )
  ).toISOString();
}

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

export function getPyqBundlePlan(rawPlanId: unknown): PyqBundlePlan | null {
  if (typeof rawPlanId !== 'string') return null;
  const normalized = rawPlanId.trim().toLowerCase();
  if (normalized === 'pyq-bundle') return PYQ_BUNDLE_PLAN;
  return null;
}

export function getPyqBundlePlanByAmountPaise(amountPaise: number, currency: string): PyqBundlePlan | null {
  if (typeof currency !== 'string' || currency.toUpperCase() !== 'INR') return null;
  if (!Number.isInteger(amountPaise)) return null;
  if (amountPaise === PYQ_BUNDLE_PLAN.amountPaise) return PYQ_BUNDLE_PLAN;
  return null;
}

export function getTestPassPlan(rawPlanId: unknown): TestPassPlan | null {
  if (typeof rawPlanId !== 'string') return null;
  const normalized = rawPlanId.trim().toLowerCase();
  if (normalized === 'teaching') return TEST_PASS_PLANS.teaching;
  if (normalized === 'all-govt') return TEST_PASS_PLANS['all-govt'];
  return null;
}

/**
 * Test Pass amount -> plan. Regular (14900/29900) ke saath New Year Offer
 * amount (teaching 9900 / all-govt 19900) bhi maanta hai, taaki offer window
 * me bana order window ke BAAD bhi verify/recover ho jaye. Returned plan ka
 * amountPaise asal order amount hota hai (warna amount mismatch hoga).
 * Ye function sirf test-pass context me call hota hai (resolver me family
 * hint ke saath, recovery me notes.product='test-pass' check ke baad) —
 * bina hint ke 9900 ab bhi PYQ Bundle hi hai, dekho getPaidPlanByAmountPaise.
 */
export function getTestPassPlanByAmountPaise(amountPaise: number, currency: string): TestPassPlan | null {
  if (typeof currency !== 'string' || currency.toUpperCase() !== 'INR') return null;
  if (!Number.isInteger(amountPaise)) return null;
  if (amountPaise === TEST_PASS_PLANS.teaching.amountPaise) return TEST_PASS_PLANS.teaching;
  if (amountPaise === TEST_PASS_PLANS['all-govt'].amountPaise) return TEST_PASS_PLANS['all-govt'];
  if (amountPaise === TEST_PASS_OFFER_AMOUNT_PAISE.teaching) {
    return withAmountPaise(TEST_PASS_PLANS.teaching, amountPaise);
  }
  if (amountPaise === TEST_PASS_OFFER_AMOUNT_PAISE['all-govt']) {
    return withAmountPaise(TEST_PASS_PLANS['all-govt'], amountPaise);
  }
  return null;
}

export function getNotesPlan(rawPlanId: unknown): NotesPlan | null {
  if (typeof rawPlanId !== 'string') return null;
  return rawPlanId.trim().toLowerCase() === 'ctet-paper-1-notes' ? NOTES_PLAN : null;
}

export function getNotesPlanByAmountPaise(amountPaise: number, currency: string): NotesPlan | null {
  if (typeof currency !== 'string' || currency.toUpperCase() !== 'INR') return null;
  return amountPaise === NOTES_PLAN.amountPaise ? NOTES_PLAN : null;
}

export function getPaidPlan(rawPlanId: unknown): PaidPlan | null {
  return (
    getPlannerPlan(rawPlanId) ||
    getPyqBundlePlan(rawPlanId) ||
    getTestPassPlan(rawPlanId) ||
    getNotesPlan(rawPlanId)
  );
}

/**
 * Legacy amount-only resolver (returns Exam Planner `complete` for 14900 paise).
 * For verify/webhook where 14900 paise can be EITHER Exam Planner `complete` OR
 * Test Pass `teaching`, ALWAYS prefer `resolvePaidPlanForOrder()`.
 */
export function getPaidPlanByAmountPaise(amountPaise: number, currency: string): PaidPlan | null {
  if (typeof currency !== 'string' || currency.toUpperCase() !== 'INR') return null;
  if (!Number.isInteger(amountPaise)) return null;
  if (amountPaise === PLANNER_PLANS.basic.amountPaise) return PLANNER_PLANS.basic;
  if (amountPaise === PLANNER_PLANS.complete.amountPaise) return PLANNER_PLANS.complete;
  if (amountPaise === PYQ_BUNDLE_PLAN.amountPaise) return PYQ_BUNDLE_PLAN;
  if (amountPaise === TEST_PASS_PLANS['all-govt'].amountPaise) return TEST_PASS_PLANS['all-govt'];
  return null;
}

/**
 * Resolves the authoritative PaidPlan from amount + currency + productFamily/planId hints,
 * strictly disambiguating the ₹149 (14900 paise) collision between Exam Planner `complete`
 * and Test Pass `teaching`. New Year Offer amount (teaching 9900 / all-govt 19900) sirf
 * test-pass family ya sahi planId hint ke saath accept hota hai; bina hint ke 9900
 * PYQ Bundle hi rehta hai aur strict ambiguous 14900 wala rule waisa hi hai.
 */
export function resolvePaidPlanForOrder(params: {
  amountPaise: number;
  currency: string;
  productFamily?: unknown;
  planId?: unknown;
  /** When true, an ambiguous 14900 paise order with NO productFamily/planId hint is rejected (null). */
  strictAmbiguous14900?: boolean;
}): PaidPlan | null {
  const { amountPaise, currency } = params;
  if (typeof currency !== 'string' || currency.toUpperCase() !== 'INR') return null;
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) return null;

  const rawFamily =
    typeof params.productFamily === 'string' ? params.productFamily.trim().toLowerCase() : '';
  const planById =
    params.planId !== undefined && params.planId !== null && params.planId !== ''
      ? getPaidPlan(params.planId)
      : null;

  if (params.planId !== undefined && params.planId !== null && params.planId !== '' && !planById) {
    return null;
  }

  let candidate: PaidPlan | null = null;
  if (rawFamily === 'test-pass') {
    candidate = getTestPassPlanByAmountPaise(amountPaise, currency);
  } else if (rawFamily === 'exam-planner') {
    candidate = getPlannerPlanByAmountPaise(amountPaise, currency);
  } else if (rawFamily === 'pyq-bundle') {
    candidate = getPyqBundlePlanByAmountPaise(amountPaise, currency);
  } else if (rawFamily === 'handwritten-notes') {
    candidate = getNotesPlanByAmountPaise(amountPaise, currency);
  } else if (rawFamily) {
    return null;
  } else if (planById) {
    if (planById.amountPaise === amountPaise) {
      candidate = planById;
    } else if (
      planById.productFamily === 'test-pass' &&
      TEST_PASS_OFFER_AMOUNT_PAISE[planById.planId as TestPassPlanId] === amountPaise
    ) {
      // Offer order, planId hint ke saath: teaching 9900 / all-govt 19900 hi
      // chalega, ulta combo (teaching 19900, all-govt 9900) reject.
      candidate = withAmountPaise(planById, amountPaise);
    } else {
      candidate = null;
    }
  } else if (amountPaise === 14900 && params.strictAmbiguous14900) {
    return null;
  } else {
    candidate = getPaidPlanByAmountPaise(amountPaise, currency);
  }

  if (!candidate) return null;
  if (planById && planById.planId !== candidate.planId) return null;
  if (rawFamily && rawFamily !== candidate.productFamily) return null;
  return candidate;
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
  plan: PaidPlan;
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
  existingExpiresAt?: string;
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
      const existingGrantedAt =
        typeof existingEnt.data.grantedAt === 'string'
          ? existingEnt.data.grantedAt
          : input.nowIso;
      const existingExpiresAt =
        typeof existingEnt.data.expiresAt === 'string' && existingEnt.data.expiresAt
          ? existingEnt.data.expiresAt
          : input.plan.durationMonths
            ? addCalendarMonthsUtc(existingGrantedAt, input.plan.durationMonths)
            : undefined;
      return {
        recorded: true,
        alreadyRecorded: true,
        existingPaymentId: prevPaymentId || input.paymentId,
        existingPlanId:
          typeof existingEnt.data.planId === 'string'
            ? existingEnt.data.planId
            : input.plan.planId,
        existingGrantedAt,
        ...(existingExpiresAt ? { existingExpiresAt } : {}),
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

    const isTestPass = input.plan.productFamily === 'test-pass';
    const computedExpiresAt =
      isTestPass && input.plan.durationMonths
        ? addCalendarMonthsUtc(input.nowIso, input.plan.durationMonths)
        : undefined;
    const deliveryStatus = isTestPass ? 'active' : 'pending_assets';

    const entitlementFields = toFirestoreFields({
      id: input.orderId,
      orderId: input.orderId,
      paymentId: input.paymentId,
      productFamily: input.plan.productFamily,
      planId: input.plan.planId,
      planName: input.plan.name,
      amountPaise: input.plan.amountPaise,
      currency: input.plan.currency,
      assetKeys: input.plan.assetKeys,
      userId: resolvedUserId || null,
      buyerEmail: resolvedEmail || null,
      buyerPhone: resolvedPhone || null,
      verifiedSource: input.source,
      deliveryStatus,
      status: 'active',
      grantedAt: input.nowIso,
      ...(computedExpiresAt ? { durationMonths: input.plan.durationMonths, expiresAt: computedExpiresAt } : {}),
      updatedAt: input.nowIso,
    });

    const orderFields = toFirestoreFields({
      id: input.orderId,
      orderId: input.orderId,
      paymentId: input.paymentId,
      productFamily: input.plan.productFamily,
      planId: input.plan.planId,
      planName: input.plan.name,
      amountPaise: input.plan.amountPaise,
      currency: input.plan.currency,
      userId: resolvedUserId || null,
      buyerEmail: resolvedEmail || null,
      buyerPhone: resolvedPhone || null,
      status: 'paid',
      verifiedSource: input.source,
      deliveryStatus,
      createdAt,
      paidAt: input.nowIso,
      ...(computedExpiresAt ? { durationMonths: input.plan.durationMonths, expiresAt: computedExpiresAt } : {}),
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
        ...(computedExpiresAt ? { existingExpiresAt: computedExpiresAt } : {}),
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
