import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { toFirestoreFields } from '../api/_lib/firebaseServerAuth';
import {
  PLANNER_PRIVATE_ASSETS,
} from '../api/_lib/plannerDelivery';
import {
  createPlannerDownloadLinksHandler,
  VercelLikeResponse,
} from '../api/planner/download-links';
import {
  createPlannerDownloadHandler,
  VercelLikeStreamResponse,
} from '../api/planner/download';
import { ExamPlannerPage } from '../src/pages/ExamPlannerPage';
import {
  clearPlannerOrderRef,
  loadPlannerOrderRef,
  savePlannerOrderRef,
} from '../src/services/examPlannerPaymentService';

const KEY_ID = 'rzp_test_RecoveryUnit01';
const KEY_SECRET = 'recovery_test_secret_not_real';
const BLOB_TOKEN = 'vercel_blob_rw_RECOVERY_TEST_ONLY';
const PROJECT_CONFIG = {
  projectId: 'test-project',
  projectNumber: '123456',
  firestoreDatabaseId: 'test-db',
  storageBucket: 'test.appspot.com',
};
const PDF_BYTES = new TextEncoder().encode('%PDF-1.4\nrecovery fixture\n%%EOF\n');

interface MockResponse {
  statusCode: number;
  body: any;
  headers: Record<string, string>;
  bytes: Buffer;
  res: VercelLikeResponse & VercelLikeStreamResponse;
}

function createResponse(): MockResponse {
  const result: MockResponse = {
    statusCode: 200,
    body: null,
    headers: {},
    bytes: Buffer.alloc(0),
    res: null as any,
  };
  result.res = {
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    setHeader(name: string, value: string) {
      result.headers[name.toLowerCase()] = value;
    },
    json(body: unknown) {
      result.body = body;
    },
    write(chunk: Buffer | Uint8Array) {
      result.bytes = Buffer.concat([result.bytes, Buffer.from(chunk)]);
      return true;
    },
    end(chunk?: Buffer | Uint8Array) {
      if (chunk) result.bytes = Buffer.concat([result.bytes, Buffer.from(chunk)]);
      return this;
    },
  };
  return result;
}

interface Scenario {
  orderId: string;
  paymentId: string;
  amount: number;
  paymentOrderId?: string;
  paymentStatus?: string;
  paymentCurrency?: string;
  orderCurrency?: string;
  paymentNotes?: Record<string, string>;
  orderNotes?: Record<string, string>;
  records?: Record<string, Record<string, unknown>>;
}

function makeFetch(scenario: Scenario): typeof fetch {
  return async (input, init) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    if (url.includes('api.razorpay.com/v1/payments/')) {
      assert.equal(method, 'GET');
      assert.match(String((init?.headers as Record<string, string>).Authorization), /^Basic /);
      return new Response(
        JSON.stringify({
          id: scenario.paymentId,
          order_id: scenario.paymentOrderId ?? scenario.orderId,
          amount: scenario.amount,
          currency: scenario.paymentCurrency ?? 'INR',
          status: scenario.paymentStatus ?? 'captured',
          notes: scenario.paymentNotes ?? {},
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('api.razorpay.com/v1/orders/')) {
      assert.equal(method, 'GET');
      return new Response(
        JSON.stringify({
          id: scenario.orderId,
          amount: scenario.amount,
          currency: scenario.orderCurrency ?? 'INR',
          notes: scenario.orderNotes ?? {},
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    const docMatch = url.match(/\/documents\/(plannerEntitlements|plannerOrders)\/([^?]+)/);
    if (docMatch && method === 'GET') {
      const key = `${docMatch[1]}/${decodeURIComponent(docMatch[2])}`;
      const record = scenario.records?.[key];
      if (!record) return new Response('{}', { status: 404 });
      return new Response(JSON.stringify({ fields: toFirestoreFields(record) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected mock request: ${method} ${url}`);
  };
}

function handlers(scenario: Scenario, opts: { firestoreToken?: string | null; blobAvailable?: boolean } = {}) {
  const fetchFn = makeFetch(scenario);
  const common = {
    getConfig: () => PROJECT_CONFIG,
    getRazorpayConfig: () => ({ configured: true, keyId: KEY_ID, keySecret: KEY_SECRET }),
    getAccessToken: async () => opts.firestoreToken ?? null,
    getBlobToken: () => BLOB_TOKEN,
    fetchFn,
    ipRateLimitPerMin: 100,
  };
  let headCalls = 0;
  let streamCalls = 0;
  const links = createPlannerDownloadLinksHandler({
    ...common,
    headBlob: async (pathname, options) => {
      assert.equal(options.token, BLOB_TOKEN);
      assert.ok(pathname.startsWith('paid-products/exam-planner/'));
      headCalls += 1;
      return opts.blobAvailable === false ? null : { size: PDF_BYTES.length };
    },
  });
  const download = createPlannerDownloadHandler({
    ...common,
    getPrivateBlob: async (pathname, options) => {
      assert.equal(options.access, 'private');
      assert.equal(options.token, BLOB_TOKEN);
      assert.ok(pathname.startsWith('paid-products/exam-planner/'));
      streamCalls += 1;
      return opts.blobAvailable === false
        ? null
        : {
            statusCode: 200,
            stream: new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(PDF_BYTES);
                controller.close();
              },
            }),
            blob: { size: PDF_BYTES.length, contentType: 'application/pdf' },
          };
    },
  });
  return { links, download, getHeadCalls: () => headCalls, getStreamCalls: () => streamCalls };
}

let checks = 0;
async function check(label: string, run: () => Promise<void> | void) {
  await run();
  checks += 1;
  console.log(`PASS [${checks}] ${label}`);
}

async function requestLinks(
  handler: ReturnType<typeof createPlannerDownloadLinksHandler>,
  scenario: Scenario,
  ip: string,
  body: Record<string, unknown> = {}
) {
  const response = createResponse();
  await handler(
    {
      method: 'POST',
      headers: { 'x-forwarded-for': ip },
      body: { orderId: scenario.orderId, paymentId: scenario.paymentId, ...body },
    },
    response.res
  );
  return response;
}

async function requestDownload(
  handler: ReturnType<typeof createPlannerDownloadHandler>,
  scenario: Scenario,
  productKey: string,
  ip: string
) {
  const response = createResponse();
  await handler(
    {
      method: 'POST',
      headers: { 'x-forwarded-for': ip },
      body: { orderId: scenario.orderId, paymentId: scenario.paymentId, productKey },
    },
    response.res
  );
  return response;
}

async function run() {
  const basic: Scenario = {
    orderId: 'order_BasicRecover001',
    paymentId: 'pay_BasicRecover001',
    amount: 7900,
  };
  const complete: Scenario = {
    orderId: 'order_CompleteRecover1',
    paymentId: 'pay_CompleteRecover1',
    amount: 14900,
  };

  await check('Basic ₹79 recovery describes and streams only the Basic private PDF', async () => {
    const mock = handlers(basic);
    const links = await requestLinks(mock.links, basic, '192.0.2.1');
    assert.equal(links.statusCode, 200);
    assert.deepEqual(links.body.downloads.map((item: any) => item.productKey), ['basic']);
    assert.equal(JSON.stringify(links.body).includes('paid-products/'), false);
    const streamed = await requestDownload(mock.download, basic, 'basic', '192.0.2.2');
    assert.equal(streamed.statusCode, 200);
    assert.equal(streamed.headers['content-type'], 'application/pdf');
    assert.deepEqual(streamed.bytes, Buffer.from(PDF_BYTES));
    assert.equal(mock.getHeadCalls(), 1);
    assert.equal(mock.getStreamCalls(), 1);
  });

  await check('Complete ₹149 recovery describes and streams Complete plus CDP files', async () => {
    const mock = handlers(complete);
    const links = await requestLinks(mock.links, complete, '192.0.2.3');
    assert.equal(links.statusCode, 200);
    assert.deepEqual(links.body.downloads.map((item: any) => item.productKey), ['complete', 'cdp']);
    for (const productKey of ['complete', 'cdp']) {
      const streamed = await requestDownload(mock.download, complete, productKey, `192.0.2.${productKey === 'cdp' ? 5 : 4}`);
      assert.equal(streamed.statusCode, 200);
      assert.deepEqual(streamed.bytes, Buffer.from(PDF_BYTES));
    }
    assert.equal(mock.getStreamCalls(), 2);
  });

  await check('Basic and Complete plans cannot download each other’s assets', async () => {
    const basicMock = handlers(basic);
    const deniedComplete = await requestDownload(basicMock.download, basic, 'complete', '192.0.2.6');
    assert.equal(deniedComplete.statusCode, 403);
    assert.equal(deniedComplete.body.code, 'PRODUCT_ACCESS_DENIED');
    assert.equal(basicMock.getStreamCalls(), 0);

    const completeMock = handlers(complete);
    const deniedBasic = await requestDownload(completeMock.download, complete, 'basic', '192.0.2.7');
    assert.equal(deniedBasic.statusCode, 403);
    assert.equal(deniedBasic.body.code, 'PRODUCT_ACCESS_DENIED');
    assert.equal(completeMock.getStreamCalls(), 0);
  });

  await check('Mismatched payment order ID and every non-captured payment status are rejected', async () => {
    const mismatch = handlers({ ...basic, paymentOrderId: 'order_OtherRecover01' });
    const mismatchResponse = await requestLinks(mismatch.links, basic, '192.0.2.8');
    assert.equal(mismatchResponse.statusCode, 403);
    assert.equal(mismatchResponse.body.code, 'PAYMENT_ORDER_MISMATCH');

    for (const status of ['created', 'authorized', 'failed', 'refunded']) {
      const mock = handlers({ ...basic, paymentStatus: status });
      const response = await requestLinks(mock.links, basic, `192.0.2.${10 + status.length}`);
      assert.equal(response.statusCode, 403, `${status} should not be accepted`);
      assert.equal(mock.getHeadCalls(), 0);
    }
  });

  await check('Non-Planner amounts, wrong notes, and non-INR currencies are rejected', async () => {
    for (const amount of [100, 9900]) {
      const scenario = { ...basic, amount };
      const response = await requestLinks(handlers(scenario).links, scenario, `192.0.2.${20 + amount / 100}`);
      assert.equal(response.statusCode, 403);
      assert.equal(response.body.code, 'NOT_EXAM_PLANNER_ORDER');
    }
    for (const overrides of [
      { orderNotes: { product: 'pyq-bundle' } },
      { paymentNotes: { planId: 'complete' } },
      { orderCurrency: 'USD' },
      { paymentCurrency: 'USD' },
    ]) {
      const scenario = { ...basic, ...overrides } as Scenario;
      const response = await requestLinks(
        handlers(scenario).links,
        scenario,
        `192.0.2.${30 + Object.keys(overrides)[0].length}`
      );
      assert.equal(response.statusCode, 403);
      assert.equal(response.body.code, 'NOT_EXAM_PLANNER_ORDER');
    }
  });

  await check('Firestore refunded, revoked, and mismatched records fail closed', async () => {
    const validRecords: Scenario = {
      ...basic,
      records: {
        [`plannerEntitlements/${basic.orderId}`]: {
          orderId: basic.orderId,
          paymentId: basic.paymentId,
          amountPaise: 7900,
          currency: 'INR',
          planId: 'basic',
          status: 'active',
        },
        [`plannerOrders/${basic.orderId}`]: {
          orderId: basic.orderId,
          paymentId: basic.paymentId,
          amountPaise: 7900,
          currency: 'INR',
          planId: 'basic',
          status: 'paid',
        },
      },
    };
    const valid = await requestLinks(
      handlers(validRecords, { firestoreToken: 'mock-firestore-token' }).links,
      validRecords,
      '192.0.2.39'
    );
    assert.equal(valid.statusCode, 200);

    const missingRecords: Scenario = { ...basic };
    const recoveredWithoutRecords = await requestLinks(
      handlers(missingRecords, { firestoreToken: 'mock-firestore-token' }).links,
      missingRecords,
      '192.0.2.38'
    );
    assert.equal(recoveredWithoutRecords.statusCode, 200);
    assert.deepEqual(
      recoveredWithoutRecords.body.downloads.map((item: any) => item.productKey),
      ['basic']
    );

    for (const [collection, status] of [
      ['plannerEntitlements', 'refunded'],
      ['plannerOrders', 'revoked'],
    ]) {
      const scenario: Scenario = {
        ...basic,
        records: {
          [`plannerEntitlements/${basic.orderId}`]: {
            orderId: basic.orderId,
            paymentId: basic.paymentId,
            amountPaise: 7900,
            currency: 'INR',
            planId: 'basic',
            status: collection === 'plannerEntitlements' ? status : 'active',
          },
          [`plannerOrders/${basic.orderId}`]: {
            orderId: basic.orderId,
            paymentId: basic.paymentId,
            amountPaise: 7900,
            currency: 'INR',
            planId: 'basic',
            status: collection === 'plannerOrders' ? status : 'paid',
          },
        },
      };
      const response = await requestLinks(
        handlers(scenario, { firestoreToken: 'mock-firestore-token' }).links,
        scenario,
        `192.0.2.${40 + status.length}`
      );
      assert.equal(response.statusCode, 403);
      assert.equal(response.body.code, 'RECOVERY_RECORD_MISMATCH');
    }

    const mismatchRecord: Scenario = {
      ...basic,
      records: {
        [`plannerEntitlements/${basic.orderId}`]: {
          orderId: basic.orderId,
          paymentId: 'pay_OtherRecover001',
          amountPaise: 7900,
          currency: 'INR',
          planId: 'basic',
          status: 'active',
        },
      },
    };
    const mismatch = await requestLinks(
      handlers(mismatchRecord, { firestoreToken: 'mock-firestore-token' }).links,
      mismatchRecord,
      '192.0.2.45'
    );
    assert.equal(mismatch.statusCode, 403);
    assert.equal(mismatch.body.code, 'RECOVERY_RECORD_MISMATCH');
  });

  await check('Missing private assets return verified IDs with pending-assets status, never fake URLs', async () => {
    const mock = handlers(basic, { blobAvailable: false });
    const response = await requestLinks(mock.links, basic, '192.0.2.46');
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.deliveryStatus, 'pending_assets');
    assert.equal(response.body.orderId, basic.orderId);
    assert.equal(response.body.paymentId, basic.paymentId);
    assert.equal(JSON.stringify(response.body).includes('paid-products/'), false);
  });

  await check('Recovery requests are limited to 15 per IP per minute', async () => {
    const mock = handlers(basic);
    let lastResponse: MockResponse | null = null;
    for (let index = 0; index < 16; index += 1) {
      lastResponse = await requestLinks(mock.links, basic, '192.0.2.47');
    }
    assert.equal(lastResponse?.statusCode, 429);
    assert.equal(lastResponse?.headers['retry-after'], '60');
  });

  await check('Only non-secret order references are persisted and cleared', () => {
    const memory = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => memory.set(key, value),
        removeItem: (key: string) => memory.delete(key),
      },
    });
    savePlannerOrderRef({ orderId: basic.orderId, planId: 'basic', paymentId: basic.paymentId });
    const raw = [...memory.values()].join('\n');
    assert.deepEqual(Object.keys(JSON.parse(raw)).sort(), ['orderId', 'paymentId', 'planId']);
    for (const secretMarker of [
      'razorpay_signature',
      'keySecret',
      KEY_SECRET,
      'token',
      BLOB_TOKEN,
      'paid-products/',
    ]) {
      assert.equal(raw.includes(secretMarker), false, `storage must not contain ${secretMarker}`);
    }
    assert.deepEqual(loadPlannerOrderRef(), {
      orderId: basic.orderId,
      planId: 'basic',
      paymentId: basic.paymentId,
    });
    clearPlannerOrderRef();
    assert.equal(memory.size, 0);
  });

  await check('Prerendered Exam Planner page includes recovery title and both prices without private leaks', () => {
    const html = renderToString(React.createElement(ExamPlannerPage, { onNavigate: () => undefined }));
    assert.ok(html.includes('Pehle kharid chuke hain? Dobara download karein'));
    assert.ok(html.includes('₹79'));
    assert.ok(html.includes('₹149'));
    for (const leak of [
      'paid-products/',
      'razorpay_signature',
      KEY_SECRET,
      BLOB_TOKEN,
      'BLOB_READ_WRITE_TOKEN',
    ]) {
      assert.equal(html.includes(leak), false, `prerender must not expose ${leak}`);
    }
    assert.equal(PLANNER_PRIVATE_ASSETS.basic.pathname.includes('paid-products/'), true);
  });

  console.log(`\n${checks} planner recovery checks passed.`);
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
