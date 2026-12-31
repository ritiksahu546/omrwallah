import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  NOTES_PLAN,
  PLANNER_PLANS,
  resolvePaidPlanForOrder,
  getPlannerPlan,
  getPlannerPlanByAmountPaise,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../api/_lib/razorpay';
import { createRazorpayOrderHandler } from '../api/payments/create-order';
import { createVerifyRazorpayPaymentHandler } from '../api/payments/verify';
import { createRazorpayWebhookHandler } from '../api/payments/webhook';
import { toFirestoreFields } from '../api/_lib/firebaseServerAuth';
import { ExamPlannerPage } from '../src/pages/ExamPlannerPage';

interface MockRes {
  getStatus: () => number;
  getJson: () => any;
  getHeaders: () => Record<string, string>;
  res: {
    status: (code: number) => any;
    setHeader: (name: string, value: string) => void;
    json: (body: unknown) => void;
  };
}

function createMockResponse(): MockRes {
  let statusCode = 200;
  let jsonBody: any = null;
  const headers: Record<string, string> = {};
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    json(body: unknown) {
      jsonBody = body;
    },
  };
  return {
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getHeaders: () => headers,
    res,
  };
}

function signPayment(orderId: string, paymentId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

function signWebhook(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

/**
 * Minimal in-memory Firestore REST mock supporting documents GET/POST and
 * transactional beginTransaction / GET?transaction= / commit / rollback.
 */
function createMockFirestoreAndRazorpayFetch(options: {
  razorpayOrderResponses?: Record<string, { amount: number; currency: string; notes?: Record<string, string> }>;
  onCreateOrderBody?: (body: any) => void;
  createOrderId?: string;
}) {
  const docs = new Map<string, { fields: Record<string, any>; updateTime: string }>();
  let txCounter = 0;
  let entWriteCount = 0;

  const fetchFn: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();

    // Razorpay create order
    if (url === 'https://api.razorpay.com/v1/orders' && method === 'POST') {
      const body = JSON.parse(String(init?.body || '{}'));
      options.onCreateOrderBody?.(body);
      const id = options.createOrderId || 'order_TestOrder123456';
      return new Response(
        JSON.stringify({ id, amount: body.amount, currency: body.currency, status: 'created' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Razorpay fetch order
    if (url.startsWith('https://api.razorpay.com/v1/orders/') && method === 'GET') {
      const orderId = decodeURIComponent(url.split('/').pop() || '');
      const found = options.razorpayOrderResponses?.[orderId];
      if (!found) {
        return new Response(JSON.stringify({ error: { description: 'Order not found' } }), { status: 404 });
      }
      return new Response(
        JSON.stringify({ id: orderId, amount: found.amount, currency: found.currency, notes: found.notes || {} }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Razorpay fetch payment (verify endpoint captured check)
    if (url.startsWith('https://api.razorpay.com/v1/payments/') && method === 'GET') {
      const paymentId = decodeURIComponent(url.split('/').pop() || '');
      const entries = Object.entries(options.razorpayOrderResponses || {});
      if (entries.length === 0) {
        return new Response(JSON.stringify({ error: { description: 'Payment not found' } }), { status: 404 });
      }
      const [orderId, found] = entries[0];
      return new Response(
        JSON.stringify({
          id: paymentId,
          order_id: orderId,
          amount: found.amount,
          currency: found.currency,
          status: 'captured',
          amount_refunded: 0,
          notes: found.notes || {},
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Firestore beginTransaction
    if (url.endsWith('/documents:beginTransaction') && method === 'POST') {
      txCounter += 1;
      return new Response(JSON.stringify({ transaction: `tx_${txCounter}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Firestore rollback
    if (url.endsWith('/documents:rollback') && method === 'POST') {
      return new Response(JSON.stringify({}), { status: 200 });
    }

    // Firestore commit
    if (url.endsWith('/documents:commit') && method === 'POST') {
      const payload = JSON.parse(String(init?.body || '{}'));
      const writes = Array.isArray(payload.writes) ? payload.writes : [];
      for (const w of writes) {
        const name: string = w?.update?.name || '';
        const rel = name.split('/documents/')[1] || '';
        if (w?.currentDocument?.exists === false && docs.has(rel)) {
          return new Response(JSON.stringify({ error: { status: 'ALREADY_EXISTS' } }), { status: 409 });
        }
        docs.set(rel, {
          fields: w.update.fields,
          updateTime: new Date().toISOString(),
        });
        if (rel.startsWith('plannerEntitlements/')) {
          entWriteCount += 1;
        }
      }
      return new Response(JSON.stringify({ writeResults: writes.map(() => ({})) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Firestore POST create document
    const createMatch = url.match(/\/documents\/([^?]+)\?documentId=([^&]+)/);
    if (createMatch && method === 'POST') {
      const col = decodeURIComponent(createMatch[1]);
      const docId = decodeURIComponent(createMatch[2]);
      const rel = `${col}/${docId}`;
      const body = JSON.parse(String(init?.body || '{}'));
      docs.set(rel, { fields: body.fields || {}, updateTime: new Date().toISOString() });
      return new Response(JSON.stringify({ name: `projects/test/databases/db/documents/${rel}`, fields: body.fields }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Firestore GET document (optional ?transaction=)
    const getMatch = url.match(/\/documents\/([^?]+)/);
    if (getMatch && method === 'GET') {
      const rel = decodeURIComponent(getMatch[1]);
      const found = docs.get(rel);
      if (!found) {
        return new Response(JSON.stringify({ error: { status: 'NOT_FOUND' } }), { status: 404 });
      }
      return new Response(
        JSON.stringify({
          name: `projects/test/databases/db/documents/${rel}`,
          fields: found.fields,
          updateTime: found.updateTime,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    throw new Error(`Unexpected fetch in mock: ${method} ${url}`);
  };

  return {
    fetchFn,
    docs,
    getEntWriteCount: () => entWriteCount,
  };
}

const TEST_KEY_ID = 'rzp_test_FakeUnitId001';
const TEST_KEY_SECRET = 'unit_test_secret_not_real_123456';
const TEST_WEBHOOK_SECRET = 'unit_test_webhook_secret_not_real';
const PROJECT_CFG = {
  projectId: 'omrwallah',
  projectNumber: '442690858936',
  firestoreDatabaseId: 'test-db',
  storageBucket: 'test.appspot.com',
};

async function run() {
  let passed = 0;
  const check = async (label: string, fn: () => Promise<void> | void) => {
    await fn();
    passed += 1;
    console.log(`PASS [${passed}] ${label}`);
  };

  // 1. Server amount mapping
  await check('Server amount mapping: basic=7900 paise, complete=14900 paise (INR)', () => {
    assert.equal(PLANNER_PLANS.basic.amountPaise, 7900);
    assert.equal(PLANNER_PLANS.complete.amountPaise, 14900);
    assert.equal(PLANNER_PLANS.basic.currency, 'INR');
    assert.equal(PLANNER_PLANS.complete.currency, 'INR');
    assert.equal(getPlannerPlan('basic')?.amountPaise, 7900);
    assert.equal(getPlannerPlan('complete')?.amountPaise, 14900);
    assert.equal(getPlannerPlan('pro'), null);
    assert.equal(getPlannerPlan(''), null);
    assert.equal(getPlannerPlanByAmountPaise(7900, 'INR')?.planId, 'basic');
    assert.equal(getPlannerPlanByAmountPaise(14900, 'INR')?.planId, 'complete');
    assert.equal(getPlannerPlanByAmountPaise(100, 'INR'), null);
    assert.equal(getPlannerPlanByAmountPaise(7900, 'USD'), null);
  });

  // 1b. Notes plan: 14900, family hint se hi pehchana jaye (149 collision)
  await check('Notes plan 14900, hint bina planner complete hi, hint se notes', () => {
    assert.equal(NOTES_PLAN.amountPaise, 14900);
    assert.equal(
      resolvePaidPlanForOrder({ amountPaise: 14900, currency: 'INR', productFamily: 'handwritten-notes', planId: 'ctet-paper-1-notes' })?.planId,
      'ctet-paper-1-notes'
    );
    assert.equal(
      resolvePaidPlanForOrder({ amountPaise: 14900, currency: 'INR', strictAmbiguous14900: true }),
      null
    );
    assert.equal(
      resolvePaidPlanForOrder({ amountPaise: 14900, currency: 'INR', productFamily: 'exam-planner', planId: 'ctet-paper-1-notes' }),
      null
    );
  });

  // 2. Client amount tampering ignored on create-order
  await check('create-order ignores client amount/currency/userId tampering and returns 100/14900', async () => {
    const capturedBodies: any[] = [];
    const mock = createMockFirestoreAndRazorpayFetch({
      createOrderId: 'order_TamperCheck001',
      onCreateOrderBody: (b) => capturedBodies.push(b),
    });
    const handler = createRazorpayOrderHandler({
      getConfig: () => PROJECT_CFG,
      getRazorpayConfig: () => ({ configured: true, keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET }),
      getAccessToken: async () => 'mock-access-token',
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 100,
    });

    const r1 = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.1' },
        body: { planId: 'basic', amount: 7900, amountPaise: 1, currency: 'USD', userId: 'spoofed-uid' },
      },
      r1.res
    );
    assert.equal(r1.getStatus(), 200);
    assert.equal(r1.getJson().amount, 7900);
    assert.equal(r1.getJson().currency, 'INR');
    assert.equal(r1.getJson().keyId, TEST_KEY_ID);
    assert.equal('keySecret' in r1.getJson(), false);
    assert.equal(capturedBodies[0].amount, 7900);
    assert.equal(capturedBodies[0].currency, 'INR');
    assert.equal(capturedBodies[0].notes.userId, undefined);

    const r2 = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.1' },
        body: { planId: 'complete', amount: 50 },
      },
      r2.res
    );
    assert.equal(r2.getStatus(), 200);
    assert.equal(r2.getJson().amount, 14900);
    assert.equal(capturedBodies[1].amount, 14900);

    const rBad = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.1' },
        body: { planId: 'free-hack' },
      },
      rBad.res
    );
    assert.equal(rBad.getStatus(), 400);
  });

  // 3. Missing env vars fail gracefully without leaking secrets/names
  await check('Missing Razorpay env vars return HTTP 503 graceful non-sensitive error', async () => {
    const createHandler = createRazorpayOrderHandler({
      getConfig: () => PROJECT_CFG,
      getRazorpayConfig: () => ({ configured: false, missing: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'] }),
      ipRateLimitPerMin: 100,
    });
    const rCreate = createMockResponse();
    await createHandler(
      { method: 'POST', headers: { 'x-forwarded-for': '10.0.0.2' }, body: { planId: 'basic' } },
      rCreate.res
    );
    assert.equal(rCreate.getStatus(), 503);
    assert.equal(rCreate.getJson().code, 'PAYMENTS_NOT_CONFIGURED');
    assert.equal(JSON.stringify(rCreate.getJson()).includes('RAZORPAY_KEY_SECRET'), false);

    const verifyHandler = createVerifyRazorpayPaymentHandler({
      getConfig: () => PROJECT_CFG,
      getRazorpayConfig: () => ({ configured: false, missing: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'] }),
      ipRateLimitPerMin: 100,
    });
    const rVerify = createMockResponse();
    await verifyHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.2' },
        body: {
          razorpay_order_id: 'order_MissingEnv001',
          razorpay_payment_id: 'pay_MissingEnv001',
          razorpay_signature: 'a'.repeat(64),
        },
      },
      rVerify.res
    );
    assert.equal(rVerify.getStatus(), 503);
    assert.equal(rVerify.getJson().code, 'PAYMENTS_NOT_CONFIGURED');

    const hookHandler = createRazorpayWebhookHandler({
      getConfig: () => PROJECT_CFG,
      getWebhookSecret: () => null,
    });
    const rHook = createMockResponse();
    await hookHandler({ method: 'POST', headers: {}, body: '{}' }, rHook.res);
    assert.equal(rHook.getStatus(), 503);
    assert.equal(rHook.getJson().code, 'WEBHOOK_NOT_CONFIGURED');
  });

  // 4. Signature verification (valid vs invalid + tampering)
  await check('HMAC-SHA256 timing-safe signature verification rejects tampered signatures/IDs', () => {
    const orderId = 'order_SigTest001234';
    const paymentId = 'pay_SigTest001234';
    const validSig = signPayment(orderId, paymentId, TEST_KEY_SECRET);
    assert.equal(
      verifyRazorpayPaymentSignature({ orderId, paymentId, signature: validSig, keySecret: TEST_KEY_SECRET }),
      true
    );
    // Flip 1 hex char
    const badSig = (validSig[0] === 'a' ? 'b' : 'a') + validSig.slice(1);
    assert.equal(
      verifyRazorpayPaymentSignature({ orderId, paymentId, signature: badSig, keySecret: TEST_KEY_SECRET }),
      false
    );
    assert.equal(
      verifyRazorpayPaymentSignature({ orderId: 'order_Different999', paymentId, signature: validSig, keySecret: TEST_KEY_SECRET }),
      false
    );
    assert.equal(
      verifyRazorpayPaymentSignature({ orderId, paymentId: 'pay_Different999', signature: validSig, keySecret: TEST_KEY_SECRET }),
      false
    );
    const raw = '{"event":"payment.captured"}';
    const hookSig = signWebhook(raw, TEST_WEBHOOK_SECRET);
    assert.equal(verifyRazorpayWebhookSignature({ rawBody: raw, signature: hookSig, webhookSecret: TEST_WEBHOOK_SECRET }), true);
    assert.equal(verifyRazorpayWebhookSignature({ rawBody: raw + ' ', signature: hookSig, webhookSecret: TEST_WEBHOOK_SECRET }), false);
  });

  // 5. Verify endpoint: invalid sig rejected, valid sig records entitlement idempotently, plan mismatch rejected, ownership enforced
  await check('verify endpoint enforces signature, plan match, ownership, and duplicate idempotency', async () => {
    const orderId = 'order_VerifyFlow001';
    const paymentId = 'pay_VerifyFlow001';
    const mock = createMockFirestoreAndRazorpayFetch({
      razorpayOrderResponses: {
        [orderId]: { amount: 7900, currency: 'INR', notes: { userId: 'uid-alice', planId: 'basic' } },
      },
    });
    // Pre-seed pending order owned by uid-alice
    mock.docs.set(`plannerOrders/${orderId}`, {
      fields: toFirestoreFields({
        id: orderId,
        orderId,
        planId: 'basic',
        planName: PLANNER_PLANS.basic.name,
        amountPaise: 7900,
        currency: 'INR',
        userId: 'uid-alice',
        status: 'created',
        createdAt: '2026-12-25T00:00:00.000Z',
      }),
      updateTime: '2026-12-25T00:00:00.000Z',
    });

    const handler = createVerifyRazorpayPaymentHandler({
      getConfig: () => PROJECT_CFG,
      getRazorpayConfig: () => ({ configured: true, keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET }),
      getAccessToken: async () => 'mock-access-token',
      verifyIdToken: async (tok) => ({
        uid: tok === 'bob-token' ? 'uid-bob' : 'uid-alice',
        email: tok === 'bob-token' ? 'bob@example.com' : 'alice@example.com',
        emailVerified: true,
        authTime: 1,
        iat: 1,
        exp: 9999999999,
        aud: 'omrwallah',
        iss: 'https://securetoken.google.com/omrwallah',
        sub: tok === 'bob-token' ? 'uid-bob' : 'uid-alice',
      }),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 100,
    });

    // Invalid signature -> 400, zero entitlement writes
    const rBadSig = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3' },
        body: { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: '0'.repeat(64) },
      },
      rBadSig.res
    );
    assert.equal(rBadSig.getStatus(), 400);
    assert.equal(rBadSig.getJson().code, 'INVALID_PAYMENT_SIGNATURE');
    assert.equal(mock.getEntWriteCount(), 0);

    const validSig = signPayment(orderId, paymentId, TEST_KEY_SECRET);

    // Wrong account claiming Alice's order -> 403
    const rWrongUser = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3', authorization: 'Bearer bob-token' },
        body: { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: validSig },
      },
      rWrongUser.res
    );
    assert.equal(rWrongUser.getStatus(), 403);
    assert.equal(mock.getEntWriteCount(), 0);

    // Paid basic (100), client claims complete -> 400 PLAN_MISMATCH
    const rMismatch = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3', authorization: 'Bearer alice-token' },
        body: {
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
          planId: 'complete',
        },
      },
      rMismatch.res
    );
    assert.equal(rMismatch.getStatus(), 400);
    assert.equal(rMismatch.getJson().code, 'PLAN_MISMATCH');
    assert.equal(mock.getEntWriteCount(), 0);

    // Valid first verification -> 200, recorded once, honest deliveryStatus
    const rOk1 = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3', authorization: 'Bearer alice-token' },
        body: {
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
          planId: 'basic',
        },
      },
      rOk1.res
    );
    assert.equal(rOk1.getStatus(), 200);
    assert.equal(rOk1.getJson().verified, true);
    assert.equal(rOk1.getJson().alreadyRecorded, false);
    assert.equal(rOk1.getJson().entitlementRecorded, true);
    assert.equal(rOk1.getJson().deliveryStatus, 'pending_assets');
    assert.equal(mock.getEntWriteCount(), 1);

    // Duplicate verification -> 200, alreadyRecorded: true, STILL only 1 entitlement write
    const rOk2 = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3', authorization: 'Bearer alice-token' },
        body: {
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
          planId: 'basic',
        },
      },
      rOk2.res
    );
    assert.equal(rOk2.getStatus(), 200);
    assert.equal(rOk2.getJson().alreadyRecorded, true);
    assert.equal(mock.getEntWriteCount(), 1);

    // Different paymentId for same orderId -> 409
    const otherPaymentId = 'pay_OtherAttempt999';
    const rConflict = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3', authorization: 'Bearer alice-token' },
        body: {
          razorpay_order_id: orderId,
          razorpay_payment_id: otherPaymentId,
          razorpay_signature: signPayment(orderId, otherPaymentId, TEST_KEY_SECRET),
        },
      },
      rConflict.res
    );
    assert.equal(rConflict.getStatus(), 409);

    // Webhook arriving after checkout verify -> 200 idempotent, still 1 entitlement write!
    const hookHandler = createRazorpayWebhookHandler({
      getConfig: () => PROJECT_CFG,
      getWebhookSecret: () => TEST_WEBHOOK_SECRET,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: mock.fetchFn,
    });
    const hookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: paymentId, order_id: orderId, amount: 7900, currency: 'INR', email: 'alice@example.com' },
        },
      },
    });
    const rHookBad = createMockResponse();
    await hookHandler(
      { method: 'POST', headers: { 'x-razorpay-signature': 'f'.repeat(64) }, body: hookBody },
      rHookBad.res
    );
    assert.equal(rHookBad.getStatus(), 401);

    const rHookOk = createMockResponse();
    await hookHandler(
      { method: 'POST', headers: { 'x-razorpay-signature': signWebhook(hookBody, TEST_WEBHOOK_SECRET) }, body: hookBody },
      rHookOk.res
    );
    assert.equal(rHookOk.getStatus(), 200);
    assert.equal(rHookOk.getJson().alreadyRecorded, true);
    assert.equal(mock.getEntWriteCount(), 1);
  });

  // 6. ExamPlannerPage SSR renders enabled buy buttons and updated copy
  await check('ExamPlannerPage SSR renders both enabled buy buttons without disabled "Jald Aa Raha Hai" copy', () => {
    const html = renderToString(React.createElement(ExamPlannerPage, { onNavigate: () => {} }));
    assert.ok(html.includes('Basic ₹79 Kharidein'), 'Missing Basic buy button label');
    assert.ok(html.includes('Complete Bundle ₹149 Kharidein'), 'Missing Complete Bundle buy button label');
    assert.ok(!/payment abhi live nahi hai/i.test(html), 'Found stale payment-not-live copy');
    assert.ok(!/buy buttons abhi disabled/i.test(html), 'Found stale disabled-buttons FAQ copy');
    assert.ok(!/>Jald Aa Raha Hai</i.test(html), 'Found stale Jald Aa Raha Hai button label');
    assert.ok(html.includes('/refund'), 'Missing /refund link on ExamPlannerPage');
    assert.ok(html.includes('omrwallah@gmail.com'), 'Missing support email');
  });

  console.log(`\nALL ${passed}/6 RAZORPAY EXAM PLANNER PAYMENT TESTS PASSED.`);
}

run().catch((err) => {
  console.error('RAZORPAY TEST FAILED:', err);
  process.exit(1);
});
