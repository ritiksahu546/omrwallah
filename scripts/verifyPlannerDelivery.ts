import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { toFirestoreFields } from '../api/_lib/firebaseServerAuth';
import {
  PLANNER_PRIVATE_ASSETS,
  checkPlannerAssetsAvailability,
  fetchPrivatePlannerBlobStream,
} from '../api/_lib/plannerDelivery';
import { PLANNER_PLANS } from '../api/_lib/razorpay';
import { createVerifyRazorpayPaymentHandler } from '../api/payments/verify';
import { createRazorpayWebhookHandler } from '../api/payments/webhook';
import { createPlannerDownloadHandler } from '../api/planner/download';
import { createPlannerDownloadLinksHandler } from '../api/planner/download-links';
import { EXAM_PLANNER_FAQS, ExamPlannerPage } from '../src/pages/ExamPlannerPage';
import { SEO_CONFIG } from '../src/utils/seoConfig';

interface MockRes {
  getStatus: () => number;
  getJson: () => any;
  getHeaders: () => Record<string, string>;
  getRawBytes: () => Buffer;
  ended: () => boolean;
  res: {
    status: (code: number) => any;
    setHeader: (name: string, value: string) => void;
    json: (body: unknown) => void;
    write: (chunk: Buffer | Uint8Array) => boolean;
    end: (chunk?: Buffer | Uint8Array) => void;
  };
}

function createMockResponse(): MockRes {
  let statusCode = 200;
  let jsonBody: any = null;
  let isEnded = false;
  const headers: Record<string, string> = {};
  const chunks: Buffer[] = [];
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
      isEnded = true;
    },
    write(chunk: Buffer | Uint8Array) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    },
    end(chunk?: Buffer | Uint8Array) {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      isEnded = true;
    },
  };
  return {
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getHeaders: () => headers,
    getRawBytes: () => Buffer.concat(chunks),
    ended: () => isEnded,
    res,
  };
}

function makePdfReadableStream(bytes: Buffer): ReadableStream<Uint8Array> {
  const half = Math.ceil(bytes.length / 2);
  const part1 = bytes.subarray(0, half);
  const part2 = bytes.subarray(half);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(part1));
      if (part2.length > 0) controller.enqueue(new Uint8Array(part2));
      controller.close();
    },
  });
}

function signPayment(orderId: string, paymentId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

function signWebhook(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

function createMockFirestoreFetch(initialDocs: Record<string, Record<string, any>>) {
  const docs = new Map<string, { fields: Record<string, any>; updateTime: string }>();
  for (const [rel, data] of Object.entries(initialDocs)) {
    docs.set(rel, {
      fields: toFirestoreFields(data),
      updateTime: '2026-12-25T00:00:00.000Z',
    });
  }
  let txCounter = 0;

  const fetchFn: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();

    if (url.startsWith('https://api.razorpay.com/v1/payments/') && method === 'GET') {
      const paymentId = decodeURIComponent(url.split('/').pop() || '');
      const orderEntry = [...docs.entries()].find(([rel]) => rel.startsWith('plannerOrders/'));
      if (!orderEntry) return new Response(JSON.stringify({ error: {} }), { status: 404 });
      const [rel, doc] = orderEntry;
      return new Response(
        JSON.stringify({
          id: paymentId,
          order_id: rel.split('/')[1],
          amount: Number(doc.fields?.amountPaise?.integerValue || doc.fields?.amountPaise?.doubleValue || 14900),
          currency: 'INR',
          status: 'captured',
          amount_refunded: 0,
          notes: {},
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.endsWith('/documents:beginTransaction') && method === 'POST') {
      txCounter += 1;
      return new Response(JSON.stringify({ transaction: `tx_${txCounter}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/documents:rollback') && method === 'POST') {
      return new Response(JSON.stringify({}), { status: 200 });
    }
    if (url.endsWith('/documents:commit') && method === 'POST') {
      const payload = JSON.parse(String(init?.body || '{}'));
      const writes = Array.isArray(payload.writes) ? payload.writes : [];
      for (const w of writes) {
        const name: string = w?.update?.name || '';
        const rel = name.split('/documents/')[1] || '';
        docs.set(rel, { fields: w.update.fields, updateTime: new Date().toISOString() });
      }
      return new Response(JSON.stringify({ writeResults: writes.map(() => ({})) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/documents:runQuery') && method === 'POST') {
      const payload = JSON.parse(String(init?.body || '{}'));
      const col = payload?.structuredQuery?.from?.[0]?.collectionId || '';
      const targetUid = payload?.structuredQuery?.where?.fieldFilter?.value?.stringValue || '';
      const matches: Array<{ document: any }> = [];
      for (const [rel, doc] of docs.entries()) {
        if (rel.startsWith(`${col}/`) && doc.fields?.userId?.stringValue === targetUid) {
          matches.push({
            document: {
              name: `projects/omrwallah/databases/test-db/documents/${rel}`,
              fields: doc.fields,
            },
          });
        }
      }
      return new Response(JSON.stringify(matches), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const getMatch = url.match(/\/documents\/([^?]+)/);
    if (getMatch && method === 'GET') {
      const rel = decodeURIComponent(getMatch[1]);
      const found = docs.get(rel);
      if (!found) {
        return new Response(JSON.stringify({ error: { status: 'NOT_FOUND' } }), { status: 404 });
      }
      return new Response(
        JSON.stringify({
          name: `projects/omrwallah/databases/test-db/documents/${rel}`,
          fields: found.fields,
          updateTime: found.updateTime,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected mock fetch: ${method} ${url}`);
  };

  return { fetchFn, docs };
}

function makeFakeTokenVerifier() {
  return async (tok: string) => {
    const uidMap: Record<string, string> = {
      'alice-token': 'uid-alice',
      'bob-token': 'uid-bob',
      'charlie-token': 'uid-charlie',
      'complete-token': 'uid-complete',
    };
    const uid = uidMap[tok];
    if (!uid) throw new Error('Invalid token');
    return {
      uid,
      email: `${uid}@example.com`,
      emailVerified: true,
      authTime: 1,
      iat: 1,
      exp: 9999999999,
      aud: 'omrwallah',
      iss: 'https://securetoken.google.com/omrwallah',
      sub: uid,
    };
  };
}

const TEST_KEY_ID = 'rzp_test_BlobUnit01';
const TEST_KEY_SECRET = 'blob_unit_test_secret_not_real';
const TEST_WEBHOOK_SECRET = 'blob_unit_webhook_secret_not_real';
const TEST_BLOB_TOKEN = 'vercel_blob_rw_FAKE_UNIT_TEST_TOKEN';
const PROJECT_CFG = {
  projectId: 'omrwallah',
  projectNumber: '442690858936',
  firestoreDatabaseId: 'test-db',
  storageBucket: 'unused-by-planner.appspot.com',
};
const MOCK_PDF_BYTES = Buffer.from('%PDF-1.4\n%fake-in-memory-unit-test-fixture\n%%EOF\n', 'utf8');

async function run() {
  let passed = 0;
  const check = async (label: string, fn: () => Promise<void> | void) => {
    await fn();
    passed += 1;
    console.log(`PASS [${passed}] ${label}`);
  };

  const seedDocs: Record<string, Record<string, any>> = {
    'plannerEntitlements/order_BasicAlice01': {
      id: 'order_BasicAlice01',
      orderId: 'order_BasicAlice01',
      paymentId: 'pay_BasicAlice01',
      planId: 'basic',
      planName: PLANNER_PLANS.basic.name,
      amountPaise: 7900,
      currency: 'INR',
      userId: 'uid-alice',
      status: 'active',
    },
    'plannerEntitlements/order_CompleteUser1': {
      id: 'order_CompleteUser1',
      orderId: 'order_CompleteUser1',
      paymentId: 'pay_CompleteUser1',
      planId: 'complete',
      planName: PLANNER_PLANS.complete.name,
      amountPaise: 14900,
      currency: 'INR',
      userId: 'uid-complete',
      status: 'active',
    },
    'plannerEntitlements/order_GuestBasic01': {
      id: 'order_GuestBasic01',
      orderId: 'order_GuestBasic01',
      paymentId: 'pay_GuestBasic01',
      planId: 'basic',
      planName: PLANNER_PLANS.basic.name,
      amountPaise: 7900,
      currency: 'INR',
      userId: null,
      status: 'active',
    },
    'plannerOrders/order_UnpaidOrder01': {
      id: 'order_UnpaidOrder01',
      orderId: 'order_UnpaidOrder01',
      paymentId: 'pay_UnpaidOrder01',
      planId: 'complete',
      planName: PLANNER_PLANS.complete.name,
      amountPaise: 14900,
      currency: 'INR',
      userId: 'uid-charlie',
      status: 'created',
    },
  };

  // 1. Basic entitlement -> ONLY basic item (no URL, pathname, or token)
  await check('Signed-in Basic entitlement returns ONLY basic item with zero blob URL/pathname/token', async () => {
    const mock = createMockFirestoreFetch(seedDocs);
    const checkedPaths: string[] = [];
    const handler = createPlannerDownloadLinksHandler({
      getConfig: () => PROJECT_CFG,
      getRazorpayConfig: () => ({ configured: true, keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET }),
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      headBlob: async (pathname, opts) => {
        assert.equal(opts.token, TEST_BLOB_TOKEN);
        checkedPaths.push(pathname);
        return { size: MOCK_PDF_BYTES.length, contentType: 'application/pdf', pathname };
      },
      verifyIdToken: makeFakeTokenVerifier(),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    const r = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.1', authorization: 'Bearer alice-token' },
        body: { orderId: 'order_BasicAlice01' },
      },
      r.res
    );
    assert.equal(r.getStatus(), 200);
    assert.equal(r.getHeaders()['cache-control'], 'no-store, max-age=0');
    const json = r.getJson();
    assert.equal(json.ok, true);
    assert.equal(json.deliveryStatus, 'delivered');
    assert.equal(json.downloads.length, 1);
    assert.equal(json.downloads[0].productKey, 'basic');
    assert.equal('url' in json.downloads[0], false);
    assert.equal('pathname' in json.downloads[0], false);
    assert.deepEqual(checkedPaths, [PLANNER_PRIVATE_ASSETS.basic.pathname]);
    const serialized = JSON.stringify(json);
    assert.equal(serialized.includes('paid-products/'), false);
    assert.equal(serialized.includes(TEST_BLOB_TOKEN), false);
    assert.equal(serialized.includes('vercel-storage'), false);
  });

  // 2. Complete entitlement -> Complete + CDP items (2 items)
  await check('Signed-in Complete entitlement returns Complete + CDP items (2 items)', async () => {
    const mock = createMockFirestoreFetch(seedDocs);
    const checkedPaths: string[] = [];
    const handler = createPlannerDownloadLinksHandler({
      getConfig: () => PROJECT_CFG,
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      headBlob: async (pathname) => {
        checkedPaths.push(pathname);
        return { size: MOCK_PDF_BYTES.length, contentType: 'application/pdf', pathname };
      },
      verifyIdToken: makeFakeTokenVerifier(),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    const r = createMockResponse();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.2', authorization: 'Bearer complete-token' },
        body: {},
      },
      r.res
    );
    assert.equal(r.getStatus(), 200);
    const json = r.getJson();
    assert.equal(json.downloads.length, 2);
    assert.deepEqual(
      json.downloads.map((d: any) => d.productKey),
      ['complete', 'cdp']
    );
    assert.deepEqual(checkedPaths, [
      PLANNER_PRIVATE_ASSETS.complete.pathname,
      PLANNER_PRIVATE_ASSETS.cdp.pathname,
    ]);
  });

  // 3. Basic requesting complete or cdp -> 403 on BOTH endpoints, Blob SDK NOT called
  await check('Basic buyer requesting complete or cdp is denied (403) and Blob SDK is NOT called', async () => {
    const mock = createMockFirestoreFetch(seedDocs);
    let sdkCalls = 0;

    const linksHandler = createPlannerDownloadLinksHandler({
      getConfig: () => PROJECT_CFG,
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      headBlob: async () => {
        sdkCalls += 1;
        return { size: 100 };
      },
      verifyIdToken: makeFakeTokenVerifier(),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    const streamHandler = createPlannerDownloadHandler({
      getConfig: () => PROJECT_CFG,
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      getPrivateBlob: async () => {
        sdkCalls += 1;
        return null;
      },
      verifyIdToken: makeFakeTokenVerifier(),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    for (const attempted of ['complete', 'cdp']) {
      const r1 = createMockResponse();
      await linksHandler(
        {
          method: 'POST',
          headers: { 'x-forwarded-for': '10.2.0.3', authorization: 'Bearer alice-token' },
          body: { orderId: 'order_BasicAlice01', productKey: attempted },
        },
        r1.res
      );
      assert.equal(r1.getStatus(), 403);
      assert.equal(r1.getJson().code, 'PRODUCT_ACCESS_DENIED');

      const r2 = createMockResponse();
      await streamHandler(
        {
          method: 'POST',
          headers: { 'x-forwarded-for': '10.2.0.3', authorization: 'Bearer alice-token' },
          body: { orderId: 'order_BasicAlice01', productKey: attempted },
        },
        r2.res
      );
      assert.equal(r2.getStatus(), 403);
      assert.equal(r2.getJson().code, 'PRODUCT_ACCESS_DENIED');
    }
    assert.equal(sdkCalls, 0);
  });

  // 4. Unpaid / missing / anonymous -> 401/403, Blob SDK NOT called
  await check('Unpaid, missing, or anonymous requests are blocked (401/403) and Blob SDK is NOT called', async () => {
    const mock = createMockFirestoreFetch(seedDocs);
    let sdkCalls = 0;
    const streamHandler = createPlannerDownloadHandler({
      getConfig: () => PROJECT_CFG,
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      getPrivateBlob: async () => {
        sdkCalls += 1;
        return null;
      },
      verifyIdToken: makeFakeTokenVerifier(),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    const rUnpaid = createMockResponse();
    await streamHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.4', authorization: 'Bearer charlie-token' },
        body: { orderId: 'order_UnpaidOrder01', productKey: 'complete' },
      },
      rUnpaid.res
    );
    assert.equal(rUnpaid.getStatus(), 403);

    const rAnon = createMockResponse();
    await streamHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.4' },
        body: { orderId: 'order_BasicAlice01', productKey: 'basic' },
      },
      rAnon.res
    );
    assert.equal(rAnon.getStatus(), 401);

    const rNone = createMockResponse();
    await streamHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.4', authorization: 'Bearer bob-token' },
        body: { productKey: 'basic' },
      },
      rNone.res
    );
    assert.equal(rNone.getStatus(), 403);
    assert.equal(sdkCalls, 0);
  });

  // 5. Wrong owner -> 403, Blob SDK NOT called
  await check('Wrong signed-in owner is rejected (403) and Blob SDK is NOT called', async () => {
    const mock = createMockFirestoreFetch(seedDocs);
    let sdkCalls = 0;
    const streamHandler = createPlannerDownloadHandler({
      getConfig: () => PROJECT_CFG,
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      getPrivateBlob: async () => {
        sdkCalls += 1;
        return null;
      },
      verifyIdToken: makeFakeTokenVerifier(),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    const r = createMockResponse();
    await streamHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.5', authorization: 'Bearer bob-token' },
        body: { orderId: 'order_BasicAlice01', productKey: 'basic' },
      },
      r.res
    );
    assert.equal(r.getStatus(), 403);
    assert.equal(r.getJson().code, 'ORDER_OWNERSHIP_MISMATCH');
    assert.equal(sdkCalls, 0);
  });

  // 6. Guest valid proof streams private PDF; tampered signature or mismatched paymentId -> 403
  await check('Guest valid HMAC proof streams private PDF; tampered/mismatched proof returns 403', async () => {
    const mock = createMockFirestoreFetch(seedDocs);
    let sdkCalls = 0;
    const capturedOpts: Array<{ pathname: string; access: string; token: string; useCache?: boolean }> = [];
    const streamHandler = createPlannerDownloadHandler({
      getConfig: () => PROJECT_CFG,
      getRazorpayConfig: () => ({ configured: true, keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET }),
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      getPrivateBlob: async (pathname, opts) => {
        sdkCalls += 1;
        capturedOpts.push({ pathname, access: opts.access, token: opts.token, useCache: opts.useCache });
        return {
          statusCode: 200,
          stream: makePdfReadableStream(MOCK_PDF_BYTES),
          blob: { size: MOCK_PDF_BYTES.length, contentType: 'application/pdf', pathname },
        };
      },
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    const orderId = 'order_GuestBasic01';
    const paymentId = 'pay_GuestBasic01';
    const validSig = signPayment(orderId, paymentId, TEST_KEY_SECRET);
    const badSig = (validSig[0] === 'a' ? 'b' : 'a') + validSig.slice(1);

    const rBad = createMockResponse();
    await streamHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.6' },
        body: {
          productKey: 'basic',
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: badSig,
        },
      },
      rBad.res
    );
    assert.equal(rBad.getStatus(), 403);
    assert.equal(sdkCalls, 0);

    const otherPay = 'pay_DifferentPay99';
    const rMismatch = createMockResponse();
    await streamHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.6' },
        body: {
          productKey: 'basic',
          razorpay_order_id: orderId,
          razorpay_payment_id: otherPay,
          razorpay_signature: signPayment(orderId, otherPay, TEST_KEY_SECRET),
        },
      },
      rMismatch.res
    );
    assert.equal(rMismatch.getStatus(), 403);
    assert.equal(sdkCalls, 0);

    const rOk = createMockResponse();
    await streamHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.6' },
        body: {
          productKey: 'basic',
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        },
      },
      rOk.res
    );
    assert.equal(rOk.getStatus(), 200);
    assert.equal(rOk.ended(), true);
    assert.equal(rOk.getHeaders()['content-type'], 'application/pdf');
    assert.equal(
      rOk.getHeaders()['content-disposition'],
      `attachment; filename="${PLANNER_PRIVATE_ASSETS.basic.fileName}"`
    );
    assert.equal(rOk.getHeaders()['content-length'], String(MOCK_PDF_BYTES.length));
    assert.equal(rOk.getHeaders()['cache-control'], 'private, no-store, max-age=0');
    assert.equal(rOk.getHeaders()['x-content-type-options'], 'nosniff');
    assert.deepEqual(rOk.getRawBytes(), MOCK_PDF_BYTES);
    assert.equal(sdkCalls, 1);
    assert.equal(capturedOpts[0].access, 'private');
    assert.equal(capturedOpts[0].pathname, PLANNER_PRIVATE_ASSETS.basic.pathname);
    assert.equal(capturedOpts[0].token, TEST_BLOB_TOKEN);
    assert.equal(capturedOpts[0].useCache, false);
  });

  // 7. Missing BLOB_READ_WRITE_TOKEN or missing/0-byte blob -> honest 503 pending_assets
  await check('Missing BLOB_READ_WRITE_TOKEN or missing/0-byte blob returns honest 503 pending_assets', async () => {
    const noTokenCheck = await checkPlannerAssetsAvailability({
      assets: [PLANNER_PRIVATE_ASSETS.basic],
      blobToken: null,
    });
    assert.equal(noTokenCheck.ok, false);
    assert.equal(noTokenCheck.deliveryStatus, 'pending_assets');

    const zeroByteCheck = await checkPlannerAssetsAvailability({
      assets: [PLANNER_PRIVATE_ASSETS.basic],
      blobToken: TEST_BLOB_TOKEN,
      headFn: async () => ({ size: 0 }),
    });
    assert.equal(zeroByteCheck.ok, false);
    assert.equal(zeroByteCheck.deliveryStatus, 'pending_assets');

    const noTokenStream = await fetchPrivatePlannerBlobStream({
      asset: PLANNER_PRIVATE_ASSETS.basic,
      blobToken: null,
    });
    assert.equal(noTokenStream.ok, false);
    assert.equal(noTokenStream.deliveryStatus, 'pending_assets');

    const mock = createMockFirestoreFetch(seedDocs);
    const streamMissing = createPlannerDownloadHandler({
      getConfig: () => PROJECT_CFG,
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      getPrivateBlob: async () => null,
      verifyIdToken: makeFakeTokenVerifier(),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    const r = createMockResponse();
    await streamMissing(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.7', authorization: 'Bearer alice-token' },
        body: { orderId: 'order_BasicAlice01', productKey: 'basic' },
      },
      r.res
    );
    assert.equal(r.getStatus(), 503);
    assert.equal(r.getJson().code, 'DELIVERY_NOT_READY');
    assert.equal(r.getJson().deliveryStatus, 'pending_assets');
    const str = JSON.stringify(r.getJson());
    assert.equal(str.includes('BLOB_READ_WRITE_TOKEN'), false);
    assert.equal(str.includes(TEST_BLOB_TOKEN), false);
    assert.equal(str.includes('paid-products/'), false);
  });

  // 8. Client tampering of path/pathname/url/bucket/storeId ignored; planId mismatch -> 403
  await check('Client tampering of path/pathname/url/bucket/storeId is ignored and planId mismatch returns 403', async () => {
    const mock = createMockFirestoreFetch(seedDocs);
    const seenPaths: string[] = [];
    const streamHandler = createPlannerDownloadHandler({
      getConfig: () => PROJECT_CFG,
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      getPrivateBlob: async (pathname, opts) => {
        assert.equal(opts.access, 'private');
        seenPaths.push(pathname);
        return {
          statusCode: 200,
          stream: makePdfReadableStream(MOCK_PDF_BYTES),
          blob: { size: MOCK_PDF_BYTES.length, contentType: 'application/pdf', pathname },
        };
      },
      verifyIdToken: makeFakeTokenVerifier(),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    const rTamper = createMockResponse();
    await streamHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.8', authorization: 'Bearer alice-token' },
        body: {
          orderId: 'order_BasicAlice01',
          productKey: 'basic',
          path: 'paid-products/exam-planner/complete.pdf',
          pathname: 'paid-products/exam-planner/cdp.pdf',
          url: 'https://evil.example.com/secret.pdf',
          bucket: 'evil-bucket',
          storeId: 'evil-store',
        },
      },
      rTamper.res
    );
    assert.equal(rTamper.getStatus(), 200);
    assert.deepEqual(seenPaths, [PLANNER_PRIVATE_ASSETS.basic.pathname]);

    const rMismatch = createMockResponse();
    await streamHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.8', authorization: 'Bearer alice-token' },
        body: {
          orderId: 'order_BasicAlice01',
          productKey: 'basic',
          planId: 'complete',
        },
      },
      rMismatch.res
    );
    assert.equal(rMismatch.getStatus(), 403);
    assert.equal(rMismatch.getJson().code, 'PLAN_ACCESS_DENIED');
  });

  // 9. GET rejected (405) on /api/planner/download so tokens/proofs never go in URLs
  await check('GET /api/planner/download is rejected (405) so proofs/tokens never enter URL query strings', async () => {
    const streamHandler = createPlannerDownloadHandler({
      getConfig: () => PROJECT_CFG,
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
    });
    const r = createMockResponse();
    await streamHandler({ method: 'GET', headers: {} }, r.res);
    assert.equal(r.getStatus(), 405);
    assert.equal(r.getHeaders().allow, 'POST');
  });

  // 10. verify.ts returns client-safe delivered items when blobs exist; webhook stays record-only
  await check('verify.ts returns delivered items (no URLs/tokens) when blobs exist; webhook stays record-only', async () => {
    const orderId = 'order_VerifyBlob01';
    const paymentId = 'pay_VerifyBlob01';
    const mock = createMockFirestoreFetch({
      [`plannerOrders/${orderId}`]: {
        id: orderId,
        orderId,
        planId: 'complete',
        planName: PLANNER_PLANS.complete.name,
        amountPaise: 14900,
        currency: 'INR',
        userId: 'uid-complete',
        status: 'created',
        createdAt: '2026-12-25T00:00:00.000Z',
      },
    });
    const verifyHandler = createVerifyRazorpayPaymentHandler({
      getConfig: () => PROJECT_CFG,
      getRazorpayConfig: () => ({ configured: true, keyId: TEST_KEY_ID, keySecret: TEST_KEY_SECRET }),
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      headBlob: async (pathname) => ({ size: MOCK_PDF_BYTES.length, contentType: 'application/pdf', pathname }),
      verifyIdToken: makeFakeTokenVerifier(),
      fetchFn: mock.fetchFn,
      ipRateLimitPerMin: 200,
    });

    const rVerify = createMockResponse();
    await verifyHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.2.0.10', authorization: 'Bearer complete-token' },
        body: {
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signPayment(orderId, paymentId, TEST_KEY_SECRET),
          planId: 'complete',
        },
      },
      rVerify.res
    );
    assert.equal(rVerify.getStatus(), 200);
    const json = rVerify.getJson();
    assert.equal(json.deliveryStatus, 'delivered');
    assert.equal(json.downloads.length, 2);
    assert.deepEqual(
      json.downloads.map((d: any) => d.productKey),
      ['complete', 'cdp']
    );
    assert.equal('url' in json.downloads[0], false);
    assert.equal(JSON.stringify(json).includes(TEST_BLOB_TOKEN), false);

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
          entity: { id: paymentId, order_id: orderId, amount: 14900, currency: 'INR' },
        },
      },
    });
    const rHook = createMockResponse();
    await hookHandler(
      {
        method: 'POST',
        headers: { 'x-razorpay-signature': signWebhook(hookBody, TEST_WEBHOOK_SECRET) },
        body: hookBody,
      },
      rHook.res
    );
    assert.equal(rHook.getStatus(), 200);
    assert.equal('downloads' in rHook.getJson(), false);
    assert.equal('url' in rHook.getJson(), false);
  });

  // 11. storage.rules keeps paid-products deny rule as defence-in-depth
  await check('storage.rules retains /paid-products/{allPaths=**} client deny rule (defence-in-depth)', () => {
    const rules = fs.readFileSync(path.resolve('storage.rules'), 'utf8');
    const blockMatch = rules.match(/match\s+\/paid-products\/\{allPaths=\*\*\}\s*\{([^}]*)\}/);
    assert.ok(blockMatch, 'Missing /paid-products/{allPaths=**} rule block in storage.rules');
    assert.ok(/allow\s+read,\s*write:\s*if\s+false;/.test(blockMatch[1]));
  });

  // 12. ExamPlannerPage SSR & FAQ sync with seoConfig.ts + zero Firebase Storage/Blob secret copy
  await check('ExamPlannerPage SSR syncs FAQ with seoConfig.ts and exposes zero tokens/private paths/blob URLs', () => {
    const html = renderToString(React.createElement(ExamPlannerPage, { onNavigate: () => {} }));
    assert.equal(html.includes('paid-products/'), false);
    assert.equal(html.includes('BLOB_READ_WRITE_TOKEN'), false);
    assert.equal(html.includes('FIREBASE_STORAGE_BUCKET'), false);
    assert.equal(html.includes('vercel-storage'), false);
    assert.equal(html.includes('X-Goog-Signature'), false);
    assert.ok(html.includes('har download server par verify hota hai'));
    const seoFaqs = SEO_CONFIG['exam-planner'].faqs || [];
    assert.equal(seoFaqs.length, EXAM_PLANNER_FAQS.length);
    for (let i = 0; i < EXAM_PLANNER_FAQS.length; i++) {
      assert.equal(EXAM_PLANNER_FAQS[i].question, seoFaqs[i].question);
      assert.equal(EXAM_PLANNER_FAQS[i].answer, seoFaqs[i].answer);
    }
  });

  // 13. Zero paid PDFs, Blob tokens, public Blob URLs, or planner Firebase Storage refs in public/, src/, sitemap, sw.js
  await check('Zero paid PDFs, BLOB_READ_WRITE_TOKEN, vercel-storage URLs, or private paths in public/, src/, sitemap, sw.js', () => {
    const walk = (dir: string, out: string[] = []): string[] => {
      if (!fs.existsSync(dir)) return out;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else out.push(full);
      }
      return out;
    };

    const publicFiles = walk('public');
    const forbiddenPublic = publicFiles.filter((f) =>
      /(exam-planner-basic|exam-planner-complete|cdp-one-liner|paid-products|47p|97p)/i.test(f)
    );
    assert.deepEqual(forbiddenPublic, [], `Forbidden paid file in public/: ${forbiddenPublic.join(', ')}`);

    const srcFiles = walk('src').filter((f) => /\.(ts|tsx|js|jsx|json|css)$/i.test(f));
    for (const f of srcFiles) {
      const raw = fs.readFileSync(f, 'utf8');
      const codeOnly = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
      assert.equal(
        /paid-products\/|BLOB_READ_WRITE_TOKEN|vercel_blob_rw_|vercel-storage\.com|X-Goog-Signature|FIREBASE_SERVICE_ACCOUNT_JSON|FIREBASE_STORAGE_BUCKET/i.test(
          codeOnly
        ),
        false,
        `Forbidden private delivery reference in client code: ${f}`
      );
    }

    if (fs.existsSync('public/sitemap.xml')) {
      const sitemap = fs.readFileSync('public/sitemap.xml', 'utf8');
      assert.equal(/paid-products|basic\.pdf|complete\.pdf|cdp\.pdf|vercel-storage/i.test(sitemap), false);
    }
    if (fs.existsSync('dist/sw.js')) {
      const sw = fs.readFileSync('dist/sw.js', 'utf8');
      assert.equal(/paid-products|exam-planner-basic|exam-planner-complete|cdp-one-liner|vercel-storage/i.test(sw), false);
    }
  });

  console.log(`\nALL ${passed}/13 VERCEL BLOB PRIVATE DELIVERY TESTS PASSED.`);
}

run().catch((err) => {
  console.error('PLANNER DELIVERY TEST FAILED:', err);
  process.exit(1);
});
