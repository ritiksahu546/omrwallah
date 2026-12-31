import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  fromFirestoreDoc,
  toFirestoreFields,
  type ServerProjectConfig,
} from '../api/_lib/firebaseServerAuth';
import {
  PUBLIC_CATALOG_SNAPSHOT_SCHEMA_VERSION,
  readPublicCatalogSnapshot,
  sanitizePublicCatalogPayload,
} from '../api/_lib/publicCatalogSnapshot';
import {
  TEST_PASS_OFFER_END_MS,
  TEST_PASS_OFFER_START_MS,
  addCalendarMonthsUtc,
  getPaidPlanForOrderCreation,
  getTestPassPlanByAmountPaise,
  isTestPassOfferActive,
  resolvePaidPlanForOrder,
} from '../api/_lib/razorpay';
import {
  getTestPassPrice,
  isTestPassOfferActive as isClientOfferActive,
} from '../src/lib/testPassOffer';
import { DEFAULT_HERO_BANNERS, activeHeroBanners } from '../src/data/heroBanners';
import {
  applyTestPassAccessFlagsToSlimPaper,
  doesPlanCoverPaper,
  getRequiredPassPlanForPaper,
  isTeachingPaper,
  isTestPassActiveAt,
  selectFreeDemoPaperIds,
} from '../api/_lib/testPass';
import { createRazorpayOrderHandler } from '../api/payments/create-order';
import { createVerifyRazorpayPaymentHandler } from '../api/payments/verify';
import { createRazorpayWebhookHandler } from '../api/payments/webhook';
import {
  createPublicCatalogHandler,
  resetPublicCatalogServerCacheForTests,
} from '../api/public/catalog';
import { createTestPassPaperPdfHandler } from '../api/_lib/testPassPaperPdf';
import { createTestPassPaperHandler } from '../api/_lib/testPassPaper';
import { createTestPassStatusHandler } from '../api/_lib/testPassStatus';
import { TEST_PASS_FAQS, TestPassPage } from '../src/pages/TestPassPage';
import { PYQLibraryPage } from '../src/pages/pyq/PYQLibraryPage';
import { CBTLibraryPage } from '../src/pages/cbt/CBTLibraryPage';
import { PYQPaperDetailPage } from '../src/pages/pyq/PYQPaperDetailPage';
import { CBTPaperDetailPage } from '../src/pages/cbt/CBTPaperDetailPage';
import { PYQPracticeWorkspace } from '../src/pages/pyq/PYQPracticeWorkspace';
import { CBTExamWorkspace } from '../src/pages/cbt/CBTExamWorkspace';
import { ExamPlannerPage } from '../src/pages/ExamPlannerPage';
import { HomePage } from '../src/pages/HomePage';
import { fetchAuthorizedTestPassPaper } from '../src/services/testPassService';
import {
  setCachedCBTPapers,
  setCachedPYQPapers,
} from '../src/services/cmsFirestoreService';
import {
  TEACHING_CATEGORY_IDS,
  NON_TEACHING_CATEGORY_IDS,
  TEACHING_EXAM_SLUGS,
} from '../api/_lib/testPass';
import {
  TEST_PASS_NON_TEACHING_CATEGORY_IDS,
  TEST_PASS_TEACHING_CATEGORY_IDS,
  TEST_PASS_TEACHING_EXAM_SLUGS,
  getRequiredPassPlanClient,
  isPaperDetailUnlocked,
  isTeachingPaperClient,
  resolvePaperAccessBadge,
  selectFreeDemoPaperIdsClient,
  stripNonDemoPaperPayload,
  toPublicPaperMetaProjection,
} from '../src/utils/testPassAccess';

const TEST_PROJECT: ServerProjectConfig = {
  projectId: 'omrwallah-test',
  projectNumber: '1234567890',
  firestoreDatabaseId: '(default)',
  storageBucket: 'omrwallah-test.appspot.com',
};
const TEST_RZP = {
  configured: true as const,
  keyId: 'rzp_test_tp_key',
  keySecret: 'rzp_test_tp_secret',
};
const TEST_WEBHOOK_SECRET = 'whsec_test_pass_123';
const TEST_BLOB_TOKEN = 'vercel_blob_rw_test_pass_token';
const SAMPLE_PDF_BYTES = Buffer.from('%PDF-1.4\n% OMRWallah test pass pdf\n%%EOF\n', 'utf8');
const EXTERNAL_PDF_BYTES = Buffer.from('%PDF-1.4\n% OMRWallah external https pdf\n%%EOF\n', 'utf8');

function signPayment(orderId: string, paymentId: string): string {
  return crypto
    .createHmac('sha256', TEST_RZP.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

function signWebhook(rawBody: string, secret = TEST_WEBHOOK_SECRET): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

function createMockResponse() {
  let statusCode = 200;
  let jsonBody: any = null;
  let ended = false;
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
      ended = true;
    },
    send(body: string) {
      chunks.push(Buffer.from(body, 'utf8'));
      ended = true;
    },
    write(chunk: Buffer | Uint8Array) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    },
    end(chunk?: Buffer | Uint8Array) {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      ended = true;
    },
  };
  return {
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getHeaders: () => headers,
    getRawBytes: () => Buffer.concat(chunks),
    ended: () => ended,
    res,
  };
}

function makePdfReadableStream(bytes: Buffer): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(bytes));
      controller.close();
    },
  });
}

function toFsDoc(pathSuffix: string, data: Record<string, any>) {
  return {
    name: `projects/${TEST_PROJECT.projectId}/databases/(default)/documents/${pathSuffix}`,
    fields: toFirestoreFields(data),
    createTime: '2026-01-01T00:00:00.000Z',
    updateTime: '2026-01-01T00:00:00.000Z',
  };
}

function parseFirestorePath(url: string): string {
  const marker = '/documents/';
  const idx = url.indexOf(marker);
  if (idx < 0) return '';
  return url.slice(idx + marker.length).split('?')[0];
}

function createInMemoryBackend(options?: {
  initialDocs?: Record<string, Record<string, any>>;
  rzpOrders?: Record<string, Record<string, any>>;
  rzpPayments?: Record<string, Record<string, any>>;
  externalPdfUrls?: Record<string, Buffer>;
}) {
  const docs = new Map<string, Record<string, any>>();
  for (const [k, v] of Object.entries(options?.initialDocs || {})) {
    docs.set(k, { ...v });
  }
  const rzpOrders = new Map<string, Record<string, any>>(
    Object.entries(options?.rzpOrders || {})
  );
  const rzpPayments = new Map<string, Record<string, any>>(
    Object.entries(options?.rzpPayments || {})
  );
  let createdOrderSeq = 0;

  const fetchFn: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = String(init?.method || 'GET').toUpperCase();

    // External HTTPS PDF fixture
    if (options?.externalPdfUrls && options.externalPdfUrls[url]) {
      return new Response(new Uint8Array(options.externalPdfUrls[url]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      });
    }

    // Razorpay create order
    if (url === 'https://api.razorpay.com/v1/orders' && method === 'POST') {
      const body = JSON.parse(String(init?.body || '{}'));
      createdOrderSeq += 1;
      const id = `order_TpMock${String(createdOrderSeq).padStart(8, '0')}`;
      const created = {
        id,
        entity: 'order',
        amount: body.amount,
        currency: body.currency,
        receipt: body.receipt,
        notes: body.notes || {},
        status: 'created',
      };
      rzpOrders.set(id, created);
      return new Response(JSON.stringify(created), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Razorpay fetch order
    if (url.startsWith('https://api.razorpay.com/v1/orders/') && method === 'GET') {
      const id = decodeURIComponent(url.split('/').pop() || '');
      const rec = rzpOrders.get(id);
      if (!rec) return new Response(JSON.stringify({ error: { description: 'Not found' } }), { status: 404 });
      return new Response(JSON.stringify(rec), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Razorpay fetch payment
    if (url.startsWith('https://api.razorpay.com/v1/payments/') && method === 'GET') {
      const id = decodeURIComponent(url.split('/').pop() || '');
      const rec = rzpPayments.get(id);
      if (!rec) return new Response(JSON.stringify({ error: { description: 'Not found' } }), { status: 404 });
      return new Response(JSON.stringify(rec), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Firestore runQuery
    if (url.includes(':runQuery') && method === 'POST') {
      const reqBody = JSON.parse(String(init?.body || '{}'));
      const sq = reqBody.structuredQuery || {};
      const collectionId = sq.from?.[0]?.collectionId;
      const where = sq.where;
      const results: any[] = [];
      const matchesFilter = (doc: Record<string, any>, filter: any): boolean => {
        if (!filter) return true;
        if (filter.compositeFilter) {
          const filters = filter.compositeFilter.filters || [];
          return filters.every((f: any) => matchesFilter(doc, f));
        }
        if (filter.fieldFilter) {
          const field = filter.fieldFilter.field?.fieldPath;
          const valObj = filter.fieldFilter.value || {};
          const expected =
            valObj.stringValue ??
            valObj.integerValue ??
            valObj.booleanValue ??
            valObj.doubleValue;
          return doc[field] === expected;
        }
        return true;
      };

      for (const [docPath, data] of docs.entries()) {
        const parts = docPath.split('/');
        if (parts.length !== 2 || parts[0] !== collectionId) continue;
        if (matchesFilter(data, where)) {
          results.push({ document: toFsDoc(docPath, data) });
        }
      }
      return new Response(JSON.stringify(results), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Firestore REST transaction begin/rollback
    if (url.includes(':beginTransaction') && method === 'POST') {
      return new Response(JSON.stringify({ transaction: 'tx_mock_1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes(':rollback') && method === 'POST') {
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Firestore REST atomic commit
    if (url.includes(':commit') && method === 'POST') {
      const body = JSON.parse(String(init?.body || '{}'));
      const writes: any[] = Array.isArray(body.writes) ? body.writes : [];
      for (const w of writes) {
        if (!w?.update?.name) continue;
        const relPath = parseFirestorePath(String(w.update.name));
        const exists = docs.has(relPath);
        if (w.currentDocument?.exists === false && exists) {
          return new Response(
            JSON.stringify({ error: { status: 'ALREADY_EXISTS', code: 409 } }),
            { status: 409, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (w.currentDocument?.exists === true && !exists) {
          return new Response(
            JSON.stringify({ error: { status: 'FAILED_PRECONDITION', code: 400 } }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }
      }
      const writeResults: any[] = [];
      for (const w of writes) {
        if (w?.update?.name) {
          const relPath = parseFirestorePath(String(w.update.name));
          const decoded = fromFirestoreDoc({ fields: w.update.fields || {} }) || {};
          const prev = docs.get(relPath) || {};
          const maskFields: string[] | undefined = w.updateMask?.fieldPaths;
          if (Array.isArray(maskFields) && maskFields.length > 0) {
            const next = { ...prev };
            for (const f of maskFields) {
              if (Object.prototype.hasOwnProperty.call(decoded, f)) {
                next[f] = decoded[f];
              }
            }
            docs.set(relPath, next);
          } else {
            docs.set(relPath, { ...prev, ...decoded });
          }
          writeResults.push({ updateTime: '2026-01-01T00:00:00.000Z' });
        }
      }
      return new Response(JSON.stringify({ writeResults, commitTime: '2026-01-01T00:00:00.000Z' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Firestore REST document operations
    if (url.includes('firestore.googleapis.com')) {
      const docPath = parseFirestorePath(url);
      if (method === 'GET') {
        const existing = docs.get(docPath);
        if (!existing) {
          return new Response(JSON.stringify({ error: { code: 404, message: 'NOT_FOUND' } }), { status: 404 });
        }
        return new Response(JSON.stringify(toFsDoc(docPath, existing)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (method === 'PATCH') {
        const parsed = JSON.parse(String(init?.body || '{}'));
        const decoded = fromFirestoreDoc({ fields: parsed.fields || {} }) || {};
        const prev = docs.get(docPath) || {};
        const merged = { ...prev, ...decoded };
        docs.set(docPath, merged);
        return new Response(JSON.stringify(toFsDoc(docPath, merged)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (method === 'POST') {
        const parsed = JSON.parse(String(init?.body || '{}'));
        const decoded = fromFirestoreDoc({ fields: parsed.fields || {} }) || {};
        const qsIdx = url.indexOf('?');
        const qs = qsIdx >= 0 ? new URLSearchParams(url.slice(qsIdx + 1)) : null;
        const explicitId = qs?.get('documentId');
        const docId = explicitId || decoded.id || `doc_${docs.size + 1}`;
        const fullPath = docPath.includes('/') ? docPath : `${docPath}/${docId}`;
        if (url.includes('exists=false') && docs.has(fullPath)) {
          return new Response(JSON.stringify({ error: { status: 'ALREADY_EXISTS' } }), { status: 409 });
        }
        docs.set(fullPath, decoded);
        return new Response(JSON.stringify(toFsDoc(fullPath, decoded)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    throw new Error(`Unexpected mock fetch URL: ${method} ${url}`);
  };

  return { docs, rzpOrders, rzpPayments, fetchFn };
}

async function runTests() {
  let passed = 0;
  async function test(name: string, fn: () => Promise<void> | void) {
    await fn();
    passed += 1;
    console.log(`PASS ${passed}: ${name}`);
  }

  // (a) Server-side pricing
  await test('(a) server-side pricing: teaching=14900, all-govt=29900, client tampering ignored, invalid plan rejected', async () => {
    const backend = createInMemoryBackend();
    const createOrder = createRazorpayOrderHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => Date.parse('2026-08-01T10:00:00.000Z'),
    });

    // Teaching Pass with tampered client amount/currency
    const r1 = createMockResponse();
    await createOrder(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '1.1.1.1' },
        body: { planId: 'teaching', amount: 100, currency: 'USD', userId: 'attacker' },
      },
      r1.res
    );
    assert.equal(r1.getStatus(), 200);
    assert.equal(r1.getJson().amount, 14900);
    assert.equal(r1.getJson().currency, 'INR');
    assert.equal(r1.getJson().durationMonths, 6);
    const createdTeachingOrder = backend.rzpOrders.get(r1.getJson().orderId)!;
    assert.equal(createdTeachingOrder.amount, 14900);
    assert.equal(createdTeachingOrder.notes.product, 'test-pass');
    assert.equal(createdTeachingOrder.notes.planId, 'teaching');
    assert.ok(!createdTeachingOrder.notes.userId, 'client-supplied userId must be ignored');

    // All Govt Exam Pass
    const r2 = createMockResponse();
    await createOrder(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '1.1.1.2' },
        body: { planId: 'all-govt', amount: 1 },
      },
      r2.res
    );
    assert.equal(r2.getStatus(), 200);
    assert.equal(r2.getJson().amount, 29900);
    assert.equal(r2.getJson().durationMonths, 6);
    assert.equal(backend.rzpOrders.get(r2.getJson().orderId)!.notes.product, 'test-pass');

    // Invalid plan rejected
    const r3 = createMockResponse();
    await createOrder(
      { method: 'POST', headers: { 'x-forwarded-for': '1.1.1.3' }, body: { planId: 'vip-free' } },
      r3.res
    );
    assert.equal(r3.getStatus(), 400);
  });

  // (a2) New Year Offer 1-3 Jan 2027 IST: create price, resolver, baad me verify
  await test('(a2) New Year Offer window, create-order price, resolver collision, post-window verify', async () => {
    // Window boundaries (IST): 1 Jan 00:00 se 4 Jan 00:00 tak
    assert.equal(isTestPassOfferActive(TEST_PASS_OFFER_START_MS - 1), false);
    assert.equal(isTestPassOfferActive(TEST_PASS_OFFER_START_MS), true);
    assert.equal(isTestPassOfferActive(TEST_PASS_OFFER_END_MS - 1), true);
    assert.equal(isTestPassOfferActive(TEST_PASS_OFFER_END_MS), false);
    assert.equal(isClientOfferActive(TEST_PASS_OFFER_START_MS), true);
    assert.equal(isClientOfferActive(TEST_PASS_OFFER_END_MS), false);
    assert.equal(getTestPassPrice('teaching', TEST_PASS_OFFER_START_MS).priceRupees, 99);
    assert.equal(getTestPassPrice('all-govt', TEST_PASS_OFFER_START_MS).priceRupees, 199);
    assert.equal(getTestPassPrice('teaching', TEST_PASS_OFFER_END_MS).priceRupees, 149);

    const inOffer = Date.parse('2027-01-02T10:00:00+05:30');
    const beforeOffer = Date.parse('2026-12-31T23:59:00+05:30');
    const afterOffer = Date.parse('2027-01-04T00:00:00+05:30');
    assert.equal(getPaidPlanForOrderCreation('teaching', inOffer)?.amountPaise, 9900);
    assert.equal(getPaidPlanForOrderCreation('all-govt', inOffer)?.amountPaise, 19900);
    assert.equal(getPaidPlanForOrderCreation('teaching', beforeOffer)?.amountPaise, 14900);
    assert.equal(getPaidPlanForOrderCreation('all-govt', afterOffer)?.amountPaise, 29900);
    // Planner par offer ka asar nahi
    assert.equal(getPaidPlanForOrderCreation('complete', inOffer)?.amountPaise, 14900);
    assert.equal(getPaidPlanForOrderCreation('basic', inOffer)?.amountPaise, 7900);

    // Create-order handler: server date se offer amount, client amount ignore
    const backend = createInMemoryBackend();
    const createInOffer = createRazorpayOrderHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => inOffer,
    });
    const ro1 = createMockResponse();
    await createInOffer(
      { method: 'POST', headers: { 'x-forwarded-for': '3.3.3.1' }, body: { planId: 'teaching', amount: 14900 } },
      ro1.res
    );
    assert.equal(ro1.getStatus(), 200);
    assert.equal(ro1.getJson().amount, 9900);
    const ro2 = createMockResponse();
    await createInOffer(
      { method: 'POST', headers: { 'x-forwarded-for': '3.3.3.2' }, body: { planId: 'all-govt' } },
      ro2.res
    );
    assert.equal(ro2.getJson().amount, 19900);

    const createAfter = createRazorpayOrderHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => afterOffer,
    });
    const ro3 = createMockResponse();
    await createAfter(
      { method: 'POST', headers: { 'x-forwarded-for': '3.3.3.3' }, body: { planId: 'teaching' } },
      ro3.res
    );
    assert.equal(ro3.getJson().amount, 14900);

    // Resolver: offer amount sirf test-pass hint ke saath, amountPaise asal amount
    const offerTeaching = resolvePaidPlanForOrder({ amountPaise: 9900, currency: 'INR', productFamily: 'test-pass' });
    assert.equal(offerTeaching?.planId, 'teaching');
    assert.equal(offerTeaching?.amountPaise, 9900);
    const offerAllGovt = resolvePaidPlanForOrder({ amountPaise: 19900, currency: 'INR', planId: 'all-govt' });
    assert.equal(offerAllGovt?.planId, 'all-govt');
    assert.equal(offerAllGovt?.amountPaise, 19900);
    assert.equal(
      resolvePaidPlanForOrder({ amountPaise: 9900, currency: 'INR', planId: 'teaching' })?.planId,
      'teaching'
    );
    // Galat combo reject
    assert.equal(resolvePaidPlanForOrder({ amountPaise: 19900, currency: 'INR', planId: 'teaching' }), null);
    assert.equal(resolvePaidPlanForOrder({ amountPaise: 9900, currency: 'INR', planId: 'all-govt' }), null);
    assert.equal(
      resolvePaidPlanForOrder({ amountPaise: 9900, currency: 'INR', productFamily: 'exam-planner' }),
      null
    );
    // Collision: bina hint ke 9900 = PYQ Bundle hi, 19900 kuch nahi, strict 14900 reject
    assert.equal(resolvePaidPlanForOrder({ amountPaise: 9900, currency: 'INR' })?.planId, 'pyq-bundle');
    assert.equal(
      resolvePaidPlanForOrder({ amountPaise: 9900, currency: 'INR', strictAmbiguous14900: true })?.planId,
      'pyq-bundle'
    );
    assert.equal(resolvePaidPlanForOrder({ amountPaise: 19900, currency: 'INR' }), null);
    assert.equal(
      resolvePaidPlanForOrder({ amountPaise: 14900, currency: 'INR', strictAmbiguous14900: true }),
      null
    );
    assert.equal(getTestPassPlanByAmountPaise(9900, 'INR')?.planId, 'teaching');
    assert.equal(getTestPassPlanByAmountPaise(19900, 'INR')?.amountPaise, 19900);

    // Offer window me bana order window ke BAAD bhi verify ho (resume/recovery)
    const offerOrderId = 'order_OfferTeach99';
    const offerPayId = 'pay_OfferTeach99';
    const verifyBackend = createInMemoryBackend({
      initialDocs: {
        [`plannerOrders/${offerOrderId}`]: {
          orderId: offerOrderId,
          planId: 'teaching',
          productFamily: 'test-pass',
          amountPaise: 9900,
          currency: 'INR',
          status: 'created',
        },
      },
      rzpOrders: {
        [offerOrderId]: {
          id: offerOrderId,
          amount: 9900,
          currency: 'INR',
          notes: { product: 'test-pass', planId: 'teaching' },
        },
      },
      rzpPayments: {
        [offerPayId]: { id: offerPayId, order_id: offerOrderId, amount: 9900, currency: 'INR', status: 'captured' },
      },
    });
    const verifyAfter = createVerifyRazorpayPaymentHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: verifyBackend.fetchFn,
      nowMs: () => Date.parse('2027-01-10T10:00:00+05:30'),
      getBlobToken: () => null,
    });
    const rv = createMockResponse();
    await verifyAfter(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '3.3.3.4' },
        body: {
          razorpay_order_id: offerOrderId,
          razorpay_payment_id: offerPayId,
          razorpay_signature: signPayment(offerOrderId, offerPayId),
          planId: 'teaching',
        },
      },
      rv.res
    );
    assert.equal(rv.getStatus(), 200);
    assert.equal(rv.getJson().planId, 'teaching');
    assert.equal(rv.getJson().amount, 9900);

    // Banner: notes hamesha pehli; window me offer dusri + kul 8,
    // bahar offer gayab + 7; DB purane banner de tab bhi yahi kram
    const inWindow = activeHeroBanners(DEFAULT_HERO_BANNERS, new Date(inOffer));
    assert.equal(inWindow.length, 8);
    assert.equal(inWindow[0].id, 'handwritten-notes');
    assert.equal(inWindow[1].id, 'new-year-offer');
    const outWindow = activeHeroBanners(DEFAULT_HERO_BANNERS, new Date(afterOffer));
    assert.equal(outWindow.length, 7);
    assert.equal(outWindow[0].id, 'handwritten-notes');
    assert.ok(!outWindow.some((b) => b.id === 'new-year-offer'));
    const dbOld = activeHeroBanners(
      [{ ...DEFAULT_HERO_BANNERS[2], id: 'local-pdf', sortOrder: 1 }],
      new Date(inOffer)
    );
    assert.equal(dbOld[0].id, 'handwritten-notes');
    assert.equal(dbOld[1].id, 'new-year-offer');
    assert.equal(dbOld.length, 3);
  });

  // (b) ₹149 collision disambiguation
  await test('(b) ₹149 collision disambiguation in resolver, verify, and webhook', async () => {
    assert.equal(
      resolvePaidPlanForOrder({ amountPaise: 14900, currency: 'INR', productFamily: 'exam-planner' })?.planId,
      'complete'
    );
    assert.equal(
      resolvePaidPlanForOrder({ amountPaise: 14900, currency: 'INR', productFamily: 'test-pass' })?.planId,
      'teaching'
    );
    assert.equal(
      resolvePaidPlanForOrder({
        amountPaise: 14900,
        currency: 'INR',
        strictAmbiguous14900: true,
      }),
      null
    );

    const plannerOrderId = 'order_Planner14901';
    const plannerPayId = 'pay_Planner14901';
    const tpOrderId = 'order_TeachPass149';
    const tpPayId = 'pay_TeachPass149';
    const ambigOrderId = 'order_Ambiguous149';
    const ambigPayId = 'pay_Ambiguous149';
    const nowIso = '2026-08-01T10:00:00.000Z';

    const backend = createInMemoryBackend({
      initialDocs: {
        [`plannerOrders/${plannerOrderId}`]: {
          orderId: plannerOrderId,
          planId: 'complete',
          productFamily: 'exam-planner',
          amountPaise: 14900,
          currency: 'INR',
          status: 'created',
        },
        [`plannerOrders/${tpOrderId}`]: {
          orderId: tpOrderId,
          planId: 'teaching',
          productFamily: 'test-pass',
          amountPaise: 14900,
          currency: 'INR',
          status: 'created',
        },
      },
      rzpOrders: {
        [plannerOrderId]: {
          id: plannerOrderId,
          amount: 14900,
          currency: 'INR',
          notes: { product: 'exam-planner', planId: 'complete' },
        },
        [tpOrderId]: {
          id: tpOrderId,
          amount: 14900,
          currency: 'INR',
          notes: { product: 'test-pass', planId: 'teaching' },
        },
      },
      rzpPayments: {
        [plannerPayId]: { id: plannerPayId, order_id: plannerOrderId, amount: 14900, currency: 'INR', status: 'captured' },
        [tpPayId]: { id: tpPayId, order_id: tpOrderId, amount: 14900, currency: 'INR', status: 'captured' },
      },
    });

    const verify = createVerifyRazorpayPaymentHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => Date.parse(nowIso),
      getBlobToken: () => null,
    });

    // Verify planner complete ₹149 -> productFamily exam-planner, no expiresAt
    const vp = createMockResponse();
    await verify(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '2.2.2.1' },
        body: {
          razorpay_order_id: plannerOrderId,
          razorpay_payment_id: plannerPayId,
          razorpay_signature: signPayment(plannerOrderId, plannerPayId),
        },
      },
      vp.res
    );
    assert.equal(vp.getStatus(), 200);
    assert.equal(vp.getJson().planId, 'complete');
    assert.equal(backend.docs.get(`plannerEntitlements/${plannerOrderId}`)!.productFamily, 'exam-planner');
    assert.equal(backend.docs.get(`plannerEntitlements/${plannerOrderId}`)!.expiresAt, undefined);

    // Verify teaching pass ₹149 -> productFamily test-pass, expiresAt = +6 months
    const vt = createMockResponse();
    await verify(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '2.2.2.2' },
        body: {
          razorpay_order_id: tpOrderId,
          razorpay_payment_id: tpPayId,
          razorpay_signature: signPayment(tpOrderId, tpPayId),
        },
      },
      vt.res
    );
    assert.equal(vt.getStatus(), 200);
    assert.equal(vt.getJson().planId, 'teaching');
    assert.equal(vt.getJson().durationMonths, 6);
    assert.equal(vt.getJson().expiresAt, addCalendarMonthsUtc(nowIso, 6));
    assert.equal(backend.docs.get(`plannerEntitlements/${tpOrderId}`)!.productFamily, 'test-pass');

    // Ambiguous ₹149 webhook (missing product/planId notes) ignored safely
    const webhook = createRazorpayWebhookHandler({
      getConfig: () => TEST_PROJECT,
      getWebhookSecret: () => TEST_WEBHOOK_SECRET,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => Date.parse(nowIso),
    });
    const ambigPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: ambigPayId,
            order_id: ambigOrderId,
            amount: 14900,
            currency: 'INR',
            status: 'captured',
            notes: {},
          },
        },
      },
    });
    const rw = createMockResponse();
    await webhook(
      {
        method: 'POST',
        headers: { 'x-razorpay-signature': signWebhook(ambigPayload) },
        body: ambigPayload,
      },
      rw.res
    );
    assert.equal(rw.getStatus(), 200);
    assert.equal(rw.getJson().ignored, true);
    assert.equal(backend.docs.has(`plannerEntitlements/${ambigOrderId}`), false);
  });

  // (c) Teaching vs All Govt isolation
  await test('(c) teaching vs all-govt exam classification & isolation', async () => {
    const teachingSamples = [
      { categoryId: 'cat-teaching', examSlug: 'ctet' },
      { categoryId: 'cat-teaching', examSlug: 'uptet' },
      { categoryId: 'cat-teaching', examSlug: 'reet' },
      { categoryId: '', examSlug: 'mptet' },
      { categoryId: '', examSlug: 'bpsc-tre' },
    ];
    for (const s of teachingSamples) {
      assert.equal(isTeachingPaper(s), true, `expected teaching for ${s.examSlug}`);
      assert.equal(getRequiredPassPlanForPaper(s), 'teaching');
      assert.equal(doesPlanCoverPaper('teaching', s), true);
      assert.equal(doesPlanCoverPaper('all-govt', s), true);
    }

    const nonTeachingSamples = [
      { categoryId: 'cat-ssc', examSlug: 'ssc-cgl' },
      { categoryId: 'cat-railway', examSlug: 'rrb-ntpc' },
      { categoryId: 'cat-state-government', examSlug: 'mp-police' },
      { categoryId: 'cat-state-government', examSlug: 'mppsc' },
      { categoryId: 'cat-state-government', examSlug: 'upsc' },
      { categoryId: 'cat-medical-engineering', examSlug: 'neet' },
      { categoryId: 'cat-medical-engineering', examSlug: 'jee-main' },
      { categoryId: 'cat-other', examSlug: 'banking' },
    ];
    for (const s of nonTeachingSamples) {
      assert.equal(isTeachingPaper(s), false, `expected non-teaching for ${s.examSlug}`);
      assert.equal(getRequiredPassPlanForPaper(s), 'all-govt');
      assert.equal(doesPlanCoverPaper('teaching', s), false);
      assert.equal(doesPlanCoverPaper('all-govt', s), true);
    }
  });

  // (d) Deterministic 1-free-demo-paper-per-exam-and-mode rule
  await test('(d) deterministic 1 free demo paper per exam and mode', () => {
    const listA = [
      { id: 'ctet-omr-2', examSlug: 'ctet', examMode: 'omr', year: 2024, createdAt: '2025-02-01T00:00:00Z' },
      { id: 'ctet-omr-demo', examSlug: 'ctet', examMode: 'omr', year: 2025, createdAt: '2025-03-01T00:00:00Z', isDemonstration: true },
      { id: 'ctet-cbt-demo', examSlug: 'ctet', mode: 'cbt', year: 2024, createdAt: '2025-01-01T00:00:00Z' },
      { id: 'ctet-cbt-2', examSlug: 'ctet', examMode: 'cbt', year: 2025, createdAt: '2025-02-01T00:00:00Z' },
      { id: 'mp-police-cbt-demo', examSlug: 'mp-police', examMode: 'cbt', mode: 'cbt', isDemonstration: true },
      { id: 'mp-police-cbt-2', examSlug: 'mp-police', examMode: 'cbt', mode: 'cbt' },
      { id: 'mp-police-omr-demo', examSlug: 'mp-police', examMode: 'omr', isDemonstration: true },
      { id: 'mp-police-omr-2', examSlug: 'mp-police', examMode: 'omr' },
      { id: 'single-omr', examSlug: 'single-mode-exam', examMode: 'omr' },
      { id: 'ssc-omr-2', examSlug: 'ssc-cgl', examMode: 'omr', year: 2024, createdAt: '2025-02-01T00:00:00Z' },
      { id: 'ssc-omr-1', examSlug: 'ssc-cgl', examMode: 'omr', year: 2024, createdAt: '2025-02-01T00:00:00Z' },
      { id: 'legacy-mode-missing', examSlug: 'legacy-exam' },
      { id: 'legacy-mode-conflict', examSlug: 'legacy-exam', examMode: 'omr', mode: 'cbt' },
      { id: 'unpublished-cbt', examSlug: 'unpublished-exam', examMode: 'cbt', status: 'draft' },
    ];
    const demoA = selectFreeDemoPaperIds(listA);
    const demoB = selectFreeDemoPaperIds([...listA].reverse());
    assert.deepEqual([...demoA].sort(), [...demoB].sort(), 'must be order-independent');
    // Sample/demonstration asal paper ke hote hue demo nahi banta;
    // bina flagged ke latest asal paper demo hai.
    assert.deepEqual([...demoA].sort(), [
      'ctet-cbt-2',
      'ctet-omr-2',
      'mp-police-cbt-2',
      'mp-police-omr-2',
      'single-omr',
      'ssc-omr-1',
    ]);
    assert.equal(demoA.has('ctet-omr-demo'), false, 'sample OMR demo nahi jab asal paper hai');
    assert.equal(demoA.has('ctet-cbt-2'), true, 'latest asal CBT paper demo');
    assert.equal(demoA.has('ctet-cbt-demo'), false, 'purana CBT paper locked');
    assert.equal(demoA.has('ctet-omr-2'), true, 'asal OMR paper demo');
    assert.equal(demoA.has('mp-police-cbt-demo'), false);
    assert.equal(demoA.has('mp-police-omr-demo'), false);
    assert.equal(demoA.has('mp-police-cbt-2'), true);
    assert.equal(demoA.has('mp-police-omr-2'), true);
    assert.equal(demoA.has('single-omr'), true, 'single-mode exam receives only its available mode');
    assert.equal(demoA.has('legacy-mode-missing'), false);
    assert.equal(demoA.has('legacy-mode-conflict'), false);
    assert.equal(demoA.has('unpublished-cbt'), false);
    assert.equal(selectFreeDemoPaperIds([]).size, 0, '0-paper exam has no demo');

    const flaggedLocked = applyTestPassAccessFlagsToSlimPaper(
      {
        id: 's2',
        examSlug: 'ssc-cgl',
        categoryId: 'cat-ssc',
        pdfUrl: '/secret.pdf',
        externalPdfUrl: 'https://example.com/secret.pdf',
        pdfFileName: 'secret.pdf',
        pdfSizeBytes: 12345,
        allowPdfDownload: true,
      },
      false
    );
    assert.equal(flaggedLocked.isFreeDemo, false);
    assert.equal(flaggedLocked.locked, true);
    assert.equal(flaggedLocked.requiredPassPlan, 'all-govt');
    assert.equal(flaggedLocked.pdfUrl, undefined);
    assert.equal(flaggedLocked.externalPdfUrl, undefined);
    assert.equal(flaggedLocked.pdfFileName, undefined);
    assert.equal(flaggedLocked.pdfSizeBytes, undefined);
    assert.equal(flaggedLocked.allowPdfDownload, false);
  });

  await test('(d2) old public catalog snapshot schema is rejected', async () => {
    const oldSnapshot = {
      schemaVersion: 1,
      snapshotAt: '2026-01-01T00:00:00.000Z',
      contentHash: 'old-demo-selection',
      catalogVersion: 1,
      payload: {},
    };
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify(oldSnapshot)));
        controller.close();
      },
    });
    const snapshot = await readPublicCatalogSnapshot({
      blobToken: 'test-snapshot-token',
      getFn: async () => ({ statusCode: 200, stream }),
      logger: { warn: () => {} },
    });
    assert.equal(PUBLIC_CATALOG_SNAPSHOT_SCHEMA_VERSION, 2);
    assert.equal(snapshot, null);
  });

  // (e), (f), (g), (h) Full integration: catalog, snapshot, paper, pdf, expiry, guest recovery, privacy
  await test('(e)(f)(g)(h) demo open, locked redacted, PDF streaming, Teaching vs All Govt 403, expiry boundary, guest recovery', async () => {
    const grantedAt = '2026-08-31T12:00:00.000Z';
    const expiresAt = addCalendarMonthsUtc(grantedAt, 6);
    assert.equal(expiresAt, '2027-02-28T12:00:00.000Z', 'Aug 31 + 6 months clamps to Feb 28 non-leap');
    assert.equal(addCalendarMonthsUtc('2027-08-31T12:00:00.000Z', 6), '2028-02-29T12:00:00.000Z', 'leap year clamps to Feb 29');
    const expiresMs = Date.parse(expiresAt);
    assert.equal(isTestPassActiveAt(expiresAt, expiresMs - 1), true);
    assert.equal(isTestPassActiveAt(expiresAt, expiresMs), false);

    const teachingOrderId = 'order_TpTeach100001';
    const teachingPayId = 'pay_TpTeach100001';
    const allGovtOrderId = 'order_TpAllGv100001';
    const allGovtPayId = 'pay_TpAllGv100001';
    const plannerOrderId = 'order_EpWrong100001';
    const plannerPayId = 'pay_EpWrong100001';
    const ownedOrderId = 'order_TpOwned100001';
    const ownedPayId = 'pay_TpOwned100001';
    const refundedOrderId = 'order_TpRefund10001';
    const refundedPayId = 'pay_TpRefund10001';

    const ctetDemoDoc = {
      id: 'ctet-demo-1',
      status: 'published',
      publishedVersionNumber: 1,
      examMode: 'omr',
      examId: 'exam-ctet',
      examSlug: 'ctet',
      categoryId: 'cat-teaching',
      slug: 'ctet-free-demo-paper',
      title: 'CTET Demo Paper',
      year: 2024,
      createdAt: '2025-01-01T00:00:00.000Z',
      isFreeDemo: true,
      allowPdfDownload: true,
      pdfSourceType: 'external',
      externalPdfUrl: 'https://cdn.example.org/ctet-demo.pdf',
      questions: [{ id: 'q1', text: 'Demo Q1' }],
      answerKey: { '1': 'A' },
    };
    const ctetPaidDoc = {
      id: 'ctet-paid-2',
      status: 'published',
      publishedVersionNumber: 1,
      examMode: 'omr',
      examId: 'exam-ctet',
      examSlug: 'ctet',
      categoryId: 'cat-teaching',
      slug: 'ctet-paid-paper',
      title: 'CTET Paid Paper',
      year: 2025,
      createdAt: '2025-02-01T00:00:00.000Z',
      isDemonstration: false,
      allowPdfDownload: true,
      pdfSourceType: 'private_blob',
      privatePdfPathname: 'private-papers/ctet-paid-2.pdf',
      pdfUrl: 'https://secret.blob.vercel-storage.com/ctet-paid-2.pdf',
      questions: [{ id: 'q1', text: 'Secret CTET Q1' }],
      answerKey: { '1': 'B' },
      versions: [{ version: 1, answerKey: { '1': 'B' } }],
    };
    const ctetCbtDemoDoc = {
      id: 'ctet-cbt-demo',
      status: 'published',
      publishedVersionNumber: 1,
      examMode: 'cbt',
      examId: 'exam-ctet',
      examSlug: 'ctet',
      categoryId: 'cat-teaching',
      slug: 'ctet-cbt-free-demo-paper',
      title: 'CTET Demo CBT',
      year: 2024,
      createdAt: '2025-01-01T00:00:00.000Z',
      isFreeDemo: true,
      questions: [{ id: 'q1', text: 'CTET CBT Demo Q1' }],
    };
    const ctetCbtPaidDoc = {
      id: 'ctet-cbt-paid-2',
      status: 'published',
      publishedVersionNumber: 1,
      examMode: 'cbt',
      examId: 'exam-ctet',
      examSlug: 'ctet',
      categoryId: 'cat-teaching',
      slug: 'ctet-cbt-paid-paper',
      title: 'CTET Paid CBT',
      year: 2025,
      createdAt: '2025-02-01T00:00:00.000Z',
      questions: [{ id: 'q1', text: 'CTET CBT Q1' }],
    };
    const sscDemoDoc = {
      id: 'ssc-demo-1',
      status: 'published',
      publishedVersionNumber: 1,
      examMode: 'cbt',
      examId: 'exam-ssc-cgl',
      examSlug: 'ssc-cgl',
      categoryId: 'cat-ssc',
      slug: 'ssc-free-demo-paper',
      title: 'SSC CGL Demo CBT',
      year: 2024,
      createdAt: '2025-01-01T00:00:00.000Z',
      isFreeDemo: true,
      questions: [{ id: 'q1', text: 'SSC Demo Q1' }],
    };
    const sscPaidDoc = {
      id: 'ssc-paid-2',
      status: 'published',
      publishedVersionNumber: 1,
      examMode: 'cbt',
      examId: 'exam-ssc-cgl',
      examSlug: 'ssc-cgl',
      categoryId: 'cat-ssc',
      slug: 'ssc-paid-paper',
      title: 'SSC CGL Paid CBT',
      year: 2025,
      createdAt: '2025-02-01T00:00:00.000Z',
      isDemonstration: false,
      allowPdfDownload: true,
      pdfSourceType: 'external',
      externalPdfUrl: 'https://cdn.example.org/ssc-paid.pdf',
      questions: [{ id: 'q1', text: 'Secret SSC Q1' }],
      answerKey: { '1': 'C' },
    };

    // Snapshot sanitization strips paid PDF URLs and marks locked
    const sanitized = sanitizePublicCatalogPayload({
      categories: [],
      exams: [],
      pyqPapers: [ctetDemoDoc, ctetPaidDoc],
      cbtPapers: [ctetCbtDemoDoc, ctetCbtPaidDoc, sscDemoDoc, sscPaidDoc],
      mockTests: [],
      settings: {},
    });
    const snapCtetDemo = sanitized.pyqPapers.find((p) => p.id === 'ctet-demo-1')!;
    const snapCtetPaid = sanitized.pyqPapers.find((p) => p.id === 'ctet-paid-2')!;
    const snapCtetCbtDemo = sanitized.cbtPapers.find((p) => p.id === 'ctet-cbt-demo')!;
    const snapCtetCbtPaid = sanitized.cbtPapers.find((p) => p.id === 'ctet-cbt-paid-2')!;
    assert.equal(snapCtetDemo.isFreeDemo, true);
    assert.equal(snapCtetDemo.locked, false);
    assert.equal(snapCtetDemo.externalPdfUrl, 'https://cdn.example.org/ctet-demo.pdf');
    assert.equal(snapCtetPaid.isFreeDemo, false);
    assert.equal(snapCtetPaid.locked, true);
    assert.equal(snapCtetPaid.pdfUrl, undefined);
    assert.equal(snapCtetPaid.externalPdfUrl, undefined);
    assert.equal(snapCtetCbtDemo.isFreeDemo, true, 'CTET snapshot has a separate CBT demo');
    assert.equal(snapCtetCbtDemo.examMode, 'cbt');
    assert.equal(snapCtetCbtDemo.mode, 'cbt');
    assert.equal(snapCtetCbtPaid.isFreeDemo, false, 'second CTET CBT paper remains locked');

    const backend = createInMemoryBackend({
      initialDocs: {
        [`papers/ctet-demo-1`]: ctetDemoDoc,
        [`papers/ctet-paid-2`]: ctetPaidDoc,
        [`papers/ctet-cbt-demo`]: ctetCbtDemoDoc,
        [`papers/ctet-cbt-paid-2`]: ctetCbtPaidDoc,
        [`papers/ssc-demo-1`]: sscDemoDoc,
        [`papers/ssc-paid-2`]: sscPaidDoc,
        [`plannerOrders/${teachingOrderId}`]: {
          orderId: teachingOrderId,
          planId: 'teaching',
          productFamily: 'test-pass',
          amountPaise: 14900,
          currency: 'INR',
          status: 'paid',
          paymentId: teachingPayId,
          userId: null,
        },
        [`plannerEntitlements/${teachingOrderId}`]: {
          orderId: teachingOrderId,
          paymentId: teachingPayId,
          planId: 'teaching',
          planName: 'Teaching Pass',
          productFamily: 'test-pass',
          durationMonths: 6,
          grantedAt,
          expiresAt,
          deliveryStatus: 'active',
          userId: null,
        },
        [`plannerOrders/${allGovtOrderId}`]: {
          orderId: allGovtOrderId,
          planId: 'all-govt',
          productFamily: 'test-pass',
          amountPaise: 29900,
          currency: 'INR',
          status: 'paid',
          paymentId: allGovtPayId,
          userId: null,
        },
        [`plannerEntitlements/${allGovtOrderId}`]: {
          orderId: allGovtOrderId,
          paymentId: allGovtPayId,
          planId: 'all-govt',
          planName: 'All Govt Exam Pass',
          productFamily: 'test-pass',
          durationMonths: 6,
          grantedAt,
          expiresAt,
          deliveryStatus: 'active',
          userId: null,
        },
        [`plannerOrders/${ownedOrderId}`]: {
          orderId: ownedOrderId,
          planId: 'all-govt',
          productFamily: 'test-pass',
          amountPaise: 29900,
          currency: 'INR',
          status: 'paid',
          paymentId: ownedPayId,
          userId: 'user-owner-1',
        },
        [`plannerEntitlements/${ownedOrderId}`]: {
          orderId: ownedOrderId,
          paymentId: ownedPayId,
          planId: 'all-govt',
          planName: 'All Govt Exam Pass',
          productFamily: 'test-pass',
          durationMonths: 6,
          grantedAt,
          expiresAt,
          deliveryStatus: 'active',
          userId: 'user-owner-1',
        },
      },
      rzpOrders: {
        [teachingOrderId]: { id: teachingOrderId, amount: 14900, currency: 'INR', notes: { product: 'test-pass', planId: 'teaching' } },
        [allGovtOrderId]: { id: allGovtOrderId, amount: 29900, currency: 'INR', notes: { product: 'test-pass', planId: 'all-govt' } },
        [plannerOrderId]: { id: plannerOrderId, amount: 14900, currency: 'INR', notes: { product: 'exam-planner', planId: 'complete' } },
        [ownedOrderId]: { id: ownedOrderId, amount: 29900, currency: 'INR', notes: { product: 'test-pass', planId: 'all-govt', userId: 'user-owner-1' } },
        [refundedOrderId]: { id: refundedOrderId, amount: 14900, currency: 'INR', notes: { product: 'test-pass', planId: 'teaching' } },
      },
      rzpPayments: {
        [teachingPayId]: { id: teachingPayId, order_id: teachingOrderId, amount: 14900, currency: 'INR', status: 'captured' },
        [allGovtPayId]: { id: allGovtPayId, order_id: allGovtOrderId, amount: 29900, currency: 'INR', status: 'captured' },
        [plannerPayId]: { id: plannerPayId, order_id: plannerOrderId, amount: 14900, currency: 'INR', status: 'captured' },
        [ownedPayId]: { id: ownedPayId, order_id: ownedOrderId, amount: 29900, currency: 'INR', status: 'captured' },
        [refundedPayId]: { id: refundedPayId, order_id: refundedOrderId, amount: 14900, currency: 'INR', status: 'refunded' },
      },
      externalPdfUrls: {
        'https://cdn.example.org/ctet-demo.pdf': SAMPLE_PDF_BYTES,
        'https://cdn.example.org/ssc-paid.pdf': EXTERNAL_PDF_BYTES,
      },
    });

    // Public catalog endpoint: demo returns 200, paid returns 403 redacted
    resetPublicCatalogServerCacheForTests();
    const publicCatalogHandler = createPublicCatalogHandler({
      fetchFn: backend.fetchFn,
      config: TEST_PROJECT,
    });
    const catDemo = createMockResponse();
    await publicCatalogHandler(
      { method: 'GET', query: { resource: 'paper', kind: 'pyq', examSlug: 'ctet', slug: 'ctet-free-demo-paper' } },
      catDemo.res
    );
    assert.equal(catDemo.getStatus(), 200);
    assert.equal(catDemo.getJson().paper.isFreeDemo, true);

    const catCbtDemo = createMockResponse();
    await publicCatalogHandler(
      { method: 'GET', query: { resource: 'paper', kind: 'cbt', examSlug: 'ctet', slug: 'ctet-cbt-free-demo-paper' } },
      catCbtDemo.res
    );
    assert.equal(catCbtDemo.getStatus(), 200);
    assert.equal(catCbtDemo.getJson().paper.isFreeDemo, true);
    assert.equal(catCbtDemo.getJson().paper.examMode, 'cbt');

    const catCbtLocked = createMockResponse();
    await publicCatalogHandler(
      { method: 'GET', query: { resource: 'paper', kind: 'cbt', examSlug: 'ctet', slug: 'ctet-cbt-paid-paper' } },
      catCbtLocked.res
    );
    assert.equal(catCbtLocked.getStatus(), 403);

    const catLocked = createMockResponse();
    await publicCatalogHandler(
      { method: 'GET', query: { resource: 'paper', kind: 'pyq', examSlug: 'ctet', slug: 'ctet-paid-paper' } },
      catLocked.res
    );
    assert.equal(catLocked.getStatus(), 403);
    assert.equal(catLocked.getJson().locked, true);
    assert.equal(catLocked.getJson().code, 'TEST_PASS_REQUIRED');
    assert.equal(catLocked.getJson().paper.questions, undefined);
    assert.equal(catLocked.getJson().paper.answerKey, undefined);
    assert.equal(catLocked.getJson().paper.versions, undefined);
    assert.equal(catLocked.getJson().paper.pdfUrl, undefined);
    assert.equal(catLocked.getJson().paper.externalPdfUrl, undefined);

    const loadPaperFromBackend = async ({ kind, examSlug, slug }: { kind: 'pyq' | 'cbt'; examSlug: string; slug: string }) => {
      const allTestPapers = [ctetDemoDoc, ctetPaidDoc, ctetCbtDemoDoc, ctetCbtPaidDoc, sscDemoDoc, sscPaidDoc];
      const target = allTestPapers.find(
        (d) => d.examSlug === examSlug && d.slug === slug && (kind === 'cbt' ? d.examMode === 'cbt' : d.examMode !== 'cbt')
      );
      if (!target) return { paper: null, isFreeDemo: false, requiredPassPlan: null };
      const demoIds = selectFreeDemoPaperIds(allTestPapers);
      return {
        paper: target,
        isFreeDemo: demoIds.has(target.id),
        requiredPassPlan: getRequiredPassPlanForPaper(target),
      };
    };

    let activeNowMs = expiresMs - 1;
    const paperHandler = createTestPassPaperHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => activeNowMs,
      loadPaper: loadPaperFromBackend,
    });
    const pdfHandler = createTestPassPaperPdfHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      getBlobToken: () => TEST_BLOB_TOKEN,
      getPrivateBlob: async (pathname) => {
        if (pathname === 'private-papers/ctet-paid-2.pdf') {
          return {
            statusCode: 200,
            stream: makePdfReadableStream(SAMPLE_PDF_BYTES),
            blob: { contentType: 'application/pdf', size: SAMPLE_PDF_BYTES.length },
          };
        }
        return null;
      },
      fetchFn: backend.fetchFn,
      nowMs: () => activeNowMs,
      loadPaper: loadPaperFromBackend,
    });
    const statusHandler = createTestPassStatusHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => activeNowMs,
    });

    // Demo paper open without auth (both paper JSON and PDF stream)
    const pd = createMockResponse();
    await paperHandler(
      { method: 'POST', headers: { 'x-forwarded-for': '3.3.3.1' }, body: { kind: 'pyq', examSlug: 'ctet', slug: 'ctet-free-demo-paper' } },
      pd.res
    );
    assert.equal(pd.getStatus(), 200);
    assert.equal(pd.getJson().isFreeDemo, true);

    const pdd = createMockResponse();
    await pdfHandler(
      { method: 'POST', headers: { 'x-forwarded-for': '3.3.3.1' }, body: { kind: 'pyq', examSlug: 'ctet', slug: 'ctet-free-demo-paper' } },
      pdd.res
    );
    assert.equal(pdd.getStatus(), 200);
    assert.deepEqual(pdd.getRawBytes(), SAMPLE_PDF_BYTES);

    // GET rejected with 405 on paper-pdf
    const gPdf = createMockResponse();
    await pdfHandler({ method: 'GET', headers: {}, body: {} }, gPdf.res);
    assert.equal(gPdf.getStatus(), 405);

    // Teaching Pass unlocks CTET paid paper at expiresMs - 1 and strips raw URLs
    const tpOk = createMockResponse();
    await paperHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '3.3.3.2' },
        body: { kind: 'pyq', examSlug: 'ctet', slug: 'ctet-paid-paper', orderId: teachingOrderId, paymentId: teachingPayId },
      },
      tpOk.res
    );
    assert.equal(tpOk.getStatus(), 200);
    assert.equal(tpOk.getJson().hasAuthorizedPdf, true);
    assert.equal(tpOk.getJson().paper.pdfUrl, undefined);
    assert.equal(tpOk.getJson().paper.privatePdfPathname, undefined);

    // Private Blob PDF streams with private, no-store
    const tpPdf = createMockResponse();
    await pdfHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '3.3.3.2' },
        body: { kind: 'pyq', examSlug: 'ctet', slug: 'ctet-paid-paper', orderId: teachingOrderId, paymentId: teachingPayId },
      },
      tpPdf.res
    );
    assert.equal(tpPdf.getStatus(), 200);
    assert.equal(tpPdf.getHeaders()['content-type'], 'application/pdf');
    assert.match(tpPdf.getHeaders()['cache-control'], /private,\s*no-store/i);
    assert.deepEqual(tpPdf.getRawBytes(), SAMPLE_PDF_BYTES);

    // Teaching Pass BLOCKED on SSC paid paper (403 PLAN_DOES_NOT_COVER_EXAM)
    const tpBlock = createMockResponse();
    await paperHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '3.3.3.3' },
        body: { kind: 'cbt', examSlug: 'ssc-cgl', slug: 'ssc-paid-paper', orderId: teachingOrderId, paymentId: teachingPayId },
      },
      tpBlock.res
    );
    assert.equal(tpBlock.getStatus(), 403);
    assert.equal(tpBlock.getJson().code, 'PLAN_DOES_NOT_COVER_EXAM');

    // All Govt Pass UNLOCKS SSC paid paper + external HTTPS PDF streaming
    const agOk = createMockResponse();
    await paperHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '3.3.3.4' },
        body: { kind: 'cbt', examSlug: 'ssc-cgl', slug: 'ssc-paid-paper', orderId: allGovtOrderId, paymentId: allGovtPayId },
      },
      agOk.res
    );
    assert.equal(agOk.getStatus(), 200);
    assert.equal(agOk.getJson().hasAuthorizedPdf, true);

    const agPdf = createMockResponse();
    await pdfHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '3.3.3.4' },
        body: { kind: 'cbt', examSlug: 'ssc-cgl', slug: 'ssc-paid-paper', orderId: allGovtOrderId, paymentId: allGovtPayId },
      },
      agPdf.res
    );
    assert.equal(agPdf.getStatus(), 200);
    assert.deepEqual(agPdf.getRawBytes(), EXTERNAL_PDF_BYTES);

    // Wrong product (₹149 Exam Planner order), mismatched pair, refunded, and wrong userId rejected with 403
    for (const bad of [
      { orderId: plannerOrderId, paymentId: plannerPayId },
      { orderId: teachingOrderId, paymentId: allGovtPayId },
      { orderId: refundedOrderId, paymentId: refundedPayId },
      { orderId: ownedOrderId, paymentId: ownedPayId },
    ]) {
      const br = createMockResponse();
      await statusHandler(
        { method: 'POST', headers: { 'x-forwarded-for': '3.3.3.5' }, body: bad },
        br.res
      );
      assert.equal(br.getStatus(), 403, `expected 403 for ${JSON.stringify(bad)}`);
    }

    // Expired pass boundary: nowMs === expiresMs MUST be locked!
    activeNowMs = expiresMs;
    const expPaper = createMockResponse();
    await paperHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '3.3.3.6' },
        body: { kind: 'pyq', examSlug: 'ctet', slug: 'ctet-paid-paper', orderId: teachingOrderId, paymentId: teachingPayId },
      },
      expPaper.res
    );
    assert.equal(expPaper.getStatus(), 403);
    assert.equal(expPaper.getJson().code, 'TEST_PASS_EXPIRED');

    const expPdf = createMockResponse();
    await pdfHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '3.3.3.6' },
        body: { kind: 'pyq', examSlug: 'ctet', slug: 'ctet-paid-paper', orderId: teachingOrderId, paymentId: teachingPayId },
      },
      expPdf.res
    );
    assert.equal(expPdf.getStatus(), 403);

    const expStatus = createMockResponse();
    await statusHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '3.3.3.6' },
        body: { orderId: teachingOrderId, paymentId: teachingPayId },
      },
      expStatus.res
    );
    assert.equal(expStatus.getStatus(), 200);
    assert.equal(expStatus.getJson().hasActivePass, false);
    assert.equal(expStatus.getJson().expired, true);
  });

  // (i) Idempotent verify & webhook
  await test('(i) idempotent verify + webhook does not double-extend expiresAt', async () => {
    const orderId = 'order_TpIdem100001';
    const paymentId = 'pay_TpIdem100001';
    const t0 = '2026-09-01T00:00:00.000Z';
    const tLater = '2026-10-15T00:00:00.000Z';
    const expectedExpiry = addCalendarMonthsUtc(t0, 6);

    const backend = createInMemoryBackend({
      initialDocs: {
        [`plannerOrders/${orderId}`]: {
          orderId,
          planId: 'all-govt',
          productFamily: 'test-pass',
          amountPaise: 29900,
          currency: 'INR',
          status: 'created',
        },
      },
      rzpOrders: {
        [orderId]: { id: orderId, amount: 29900, currency: 'INR', notes: { product: 'test-pass', planId: 'all-govt' } },
      },
      rzpPayments: {
        [paymentId]: { id: paymentId, order_id: orderId, amount: 29900, currency: 'INR', status: 'captured' },
      },
    });

    const verify1 = createVerifyRazorpayPaymentHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => Date.parse(t0),
    });
    const r1 = createMockResponse();
    await verify1(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '4.4.4.1' },
        body: { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signPayment(orderId, paymentId) },
      },
      r1.res
    );
    assert.equal(r1.getStatus(), 200);
    assert.equal(r1.getJson().expiresAt, expectedExpiry);

    // Second verify later does NOT extend expiresAt
    const verify2 = createVerifyRazorpayPaymentHandler({
      getConfig: () => TEST_PROJECT,
      getRazorpayConfig: () => TEST_RZP,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => Date.parse(tLater),
    });
    const r2 = createMockResponse();
    await verify2(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '4.4.4.2' },
        body: { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signPayment(orderId, paymentId) },
      },
      r2.res
    );
    assert.equal(r2.getStatus(), 200);
    assert.equal(backend.docs.get(`plannerEntitlements/${orderId}`)!.expiresAt, expectedExpiry);

    // Webhook replay later does NOT extend expiresAt
    const webhook = createRazorpayWebhookHandler({
      getConfig: () => TEST_PROJECT,
      getWebhookSecret: () => TEST_WEBHOOK_SECRET,
      getAccessToken: async () => 'mock-access-token',
      fetchFn: backend.fetchFn,
      nowMs: () => Date.parse(tLater),
    });
    const payload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            order_id: orderId,
            amount: 29900,
            currency: 'INR',
            status: 'captured',
            notes: { product: 'test-pass', planId: 'all-govt' },
          },
        },
      },
    });
    const rw = createMockResponse();
    await webhook(
      { method: 'POST', headers: { 'x-razorpay-signature': signWebhook(payload) }, body: payload },
      rw.res
    );
    assert.equal(rw.getStatus(), 200);
    assert.equal(backend.docs.get(`plannerEntitlements/${orderId}`)!.expiresAt, expectedExpiry);
  });

  // (j) SSR render check of TestPassPage
  await test('(j) SSR render of TestPassPage has honest pricing, recovery form, and no fake hype', () => {
    const html = renderToString(React.createElement(TestPassPage, { onNavigate: () => {} }));
    assert.match(html, /₹149/);
    assert.match(html, /₹299/);
    assert.match(html, /6\s*months/i);
    assert.match(html, /Teaching Pass/);
    assert.match(html, /All Govt Exam Pass/);
    assert.match(html, /Recover Pass/i);
    assert.doesNotMatch(html, /line-through/i, 'must not show fake strikethrough discounts');
    assert.doesNotMatch(html, /100%\s*selection|guaranteed\s*rank|only\s*\d+\s*seats/i, 'must not show fake guarantees/urgency');
    assert.ok(TEST_PASS_FAQS.length >= 6);
  });

  // (k) Shared client helper parity with server api/_lib/testPass.ts
  await test('(k) client testPassAccess helper matches api/_lib/testPass.ts rules verbatim', () => {
    assert.deepEqual(
      [...TEST_PASS_TEACHING_CATEGORY_IDS].sort(),
      [...TEACHING_CATEGORY_IDS].sort()
    );
    assert.deepEqual(
      [...TEST_PASS_NON_TEACHING_CATEGORY_IDS].sort(),
      [...NON_TEACHING_CATEGORY_IDS].sort()
    );
    assert.deepEqual(
      [...TEST_PASS_TEACHING_EXAM_SLUGS].sort(),
      [...TEACHING_EXAM_SLUGS].sort()
    );
    assert.equal(TEST_PASS_TEACHING_EXAM_SLUGS.has('mp-tet'), true);

    const samples = [
      { categoryId: 'cat-teaching', examSlug: 'ctet' },
      { categoryId: '', examSlug: 'mp-tet' },
      { categoryId: '', examSlug: 'mptet-varg-2' },
      { categoryId: 'cat-other', examSlug: 'banking' },
      { categoryId: 'cat-state-government', examSlug: 'mp-police' },
      { categoryId: 'cat-ssc', examSlug: 'ssc-cgl' },
      { categoryId: 'cat-unknown-future', examSlug: 'mystery-exam' },
    ];
    for (const s of samples) {
      assert.equal(isTeachingPaperClient(s), isTeachingPaper(s), `parity mismatch for ${s.examSlug}`);
      assert.equal(getRequiredPassPlanClient(s), getRequiredPassPlanForPaper(s));
    }

    const candidates = [
      { id: 'ctet-omr-demo', examSlug: 'ctet', examMode: 'omr', isDemonstration: true },
      { id: 'ctet-omr-2', examSlug: 'ctet', examMode: 'omr' },
      { id: 'ctet-cbt-demo', examSlug: 'ctet', mode: 'cbt' },
      { id: 'mp-police-omr-demo', examSlug: 'mp-police', examMode: 'omr' },
      { id: 'mp-police-cbt-demo', examSlug: 'mp-police', mode: 'cbt' },
      { id: 'unknown-mode', examSlug: 'legacy-exam' },
      { id: 'conflicting-mode', examSlug: 'legacy-exam', examMode: 'omr', mode: 'cbt' },
    ];
    assert.deepEqual(
      [...selectFreeDemoPaperIdsClient(candidates)].sort(),
      [...selectFreeDemoPaperIds(candidates)].sort()
    );
    assert.deepEqual([...selectFreeDemoPaperIdsClient(candidates)].sort(), [
      'ctet-cbt-demo',
      'ctet-omr-2',
      'mp-police-cbt-demo',
      'mp-police-omr-demo',
    ]);
  });

  // (l) Guest listing labels SSR (FREE DEMO vs TEACHING PASS vs ALL GOVT PASS, no hardcoded FREE)
  await test('(l) guest PYQ & CBT listing SSR show FREE DEMO / TEACHING PASS / ALL GOVT PASS and Unlock CTA', () => {
    const baseCommon = {
      status: 'published' as const,
      year: 2024,
      language: 'Bilingual' as const,
      totalQuestions: 30,
      totalMarks: 30,
      durationMinutes: 30,
      marksPerCorrect: 1,
      negativeMarks: 0,
      optionsCount: 4 as const,
      optionLabels: ['A', 'B', 'C', 'D'],
      droppedPolicy: 'bonus_all' as const,
      sections: [],
      instructions: [],
      pdfSourceType: 'none' as const,
      pdfUrl: '',
      externalPdfUrl: '',
      officialSourceUrl: '',
      sourceAttribution: 'Test',
      allowPdfDownload: false,
      pdfFileName: '',
      pdfPageCount: 0,
      pdfSizeBytes: 0,
      answerKey: {},
      answerKeySourceUrl: '',
      answerKeyPaperCode: '',
      hindiTitle: '',
      englishTitle: '',
      examDate: '',
      shift: '',
      paperCode: '',
      seoTitle: '',
      metaDescription: '',
      tags: [],
      featuredImage: '',
      canonicalPath: '',
      currentVersion: 1,
      publishedVersionNumber: 1,
      __catalogSummary: true,
      versions: [],
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };

    const pyqDemo = {
      ...baseCommon,
      id: 'ctet-demo-ssr',
      title: 'CTET Demo Sample Paper',
      categoryId: 'cat-teaching',
      examId: 'exam-ctet',
      examSlug: 'ctet',
      examName: 'CTET',
      paperType: 'demonstration' as const,
      isDemonstration: true,
      examMode: 'omr' as const,
      slug: 'ctet-demo-ssr',
      isFreeDemo: true,
      locked: false,
    };
    const pyqLockedMissingFlags = {
      ...baseCommon,
      id: 'ctet-2019-ssr',
      title: 'CTET Dec 2019 Paper 2 Locked',
      categoryId: 'cat-teaching',
      examId: 'exam-ctet',
      examSlug: 'ctet',
      examName: 'CTET',
      paperType: 'pyq' as const,
      isDemonstration: false,
      examMode: 'omr' as const,
      slug: 'ctet-2019-ssr',
      createdAt: '2025-02-01T00:00:00.000Z',
      // Intentionally OMIT isFreeDemo and locked flags to simulate preview/fallback!
    };
    const pyqNonTeachingLocked = {
      ...baseCommon,
      id: 'ssc-2023-ssr',
      title: 'SSC CGL 2023 Tier 1 Locked',
      categoryId: 'cat-ssc',
      examId: 'exam-ssc-cgl',
      examSlug: 'ssc-cgl',
      examName: 'SSC CGL',
      paperType: 'pyq' as const,
      isDemonstration: false,
      examMode: 'omr' as const,
      slug: 'ssc-2023-ssr',
      isFreeDemo: false,
      locked: true,
      requiredPassPlan: 'all-govt',
      createdAt: '2025-02-01T00:00:00.000Z',
    };
    const cbtDemo = {
      ...baseCommon,
      id: 'ssc-cbt-demo-ssr',
      title: 'SSC Demo CBT Paper',
      categoryId: 'cat-ssc',
      examId: 'exam-ssc-cgl',
      examSlug: 'ssc-cgl',
      examName: 'SSC CGL',
      paperType: 'demonstration' as const,
      isDemonstration: true,
      examMode: 'cbt' as const,
      slug: 'ssc-cbt-demo-ssr',
      questions: [],
      isFreeDemo: true,
      locked: false,
    };
    const cbtLocked = {
      ...baseCommon,
      id: 'ssc-cbt-paid-ssr',
      title: 'SSC Paid CBT Paper',
      categoryId: 'cat-ssc',
      examId: 'exam-ssc-cgl',
      examSlug: 'ssc-cgl',
      examName: 'SSC CGL',
      paperType: 'pyq' as const,
      isDemonstration: false,
      examMode: 'cbt' as const,
      slug: 'ssc-cbt-paid-ssr',
      questions: [],
      // Intentionally omit flags to verify fail-closed label
      createdAt: '2025-03-01T00:00:00.000Z',
    };

    // Missing flags without demoIds MUST fail closed to locked pass label
    const missingBadge = resolvePaperAccessBadge(pyqLockedMissingFlags as any);
    assert.equal(missingBadge.locked, true);
    assert.equal(missingBadge.isFreeDemo, false);
    assert.equal(missingBadge.badgeLabel, 'TEACHING PASS');

    setCachedPYQPapers([pyqDemo as any, pyqLockedMissingFlags as any, pyqNonTeachingLocked as any]);
    setCachedCBTPapers([cbtDemo as any, cbtLocked as any]);

    const pyqHtml = renderToString(React.createElement(PYQLibraryPage, { onNavigate: () => {} }));
    assert.match(pyqHtml, /FREE DEMO/);
    assert.match(pyqHtml, /TEACHING PASS/);
    assert.match(pyqHtml, /ALL GOVT PASS/);
    assert.match(pyqHtml, /Unlock with Test Pass/);
    assert.doesNotMatch(pyqHtml, /Start Free Practice/);
    assert.doesNotMatch(pyqHtml, /100% Free Student Practice/);
    assert.doesNotMatch(pyqHtml, /Online PYQ Library free rahegi/);

    const cbtHtml = renderToString(React.createElement(CBTLibraryPage, { onNavigate: () => {} }));
    assert.match(cbtHtml, /FREE DEMO/);
    assert.match(cbtHtml, /ALL GOVT PASS/);
    assert.match(cbtHtml, /Unlock with Test Pass/);
    assert.doesNotMatch(cbtHtml, /100% FREE/);
    assert.doesNotMatch(cbtHtml, /All CBT tests are 100% free/);

    // (m) Fail-closed detail + workspace SSR when flags are missing / API unavailable
    assert.equal(isPaperDetailUnlocked({ id: 'x' }, false), false);
    assert.equal(isPaperDetailUnlocked({ id: 'x', locked: false }, false), false);
    assert.equal(isPaperDetailUnlocked({ id: 'x', isFreeDemo: true }, false), true);
    assert.equal(isPaperDetailUnlocked({ id: 'x', locked: true }, true), true);

    const pyqDetailLockedHtml = renderToString(
      React.createElement(PYQPaperDetailPage, {
        examSlug: 'ctet',
        paperSlug: 'ctet-2019-ssr',
        onNavigate: () => {},
      })
    );
    assert.doesNotMatch(pyqDetailLockedHtml, /TEST PASS UNLOCKED/);
    assert.match(pyqDetailLockedHtml, /TEACHING PASS/);
    assert.match(pyqDetailLockedHtml, /Unlock with Test Pass/);
    assert.doesNotMatch(pyqDetailLockedHtml, /Start OMR Practice/);

    const cbtDetailLockedHtml = renderToString(
      React.createElement(CBTPaperDetailPage, {
        examSlug: 'ssc-cgl',
        paperSlug: 'ssc-cbt-paid-ssr',
        onNavigate: () => {},
      })
    );
    assert.doesNotMatch(cbtDetailLockedHtml, /TEST PASS UNLOCKED/);
    assert.match(cbtDetailLockedHtml, /ALL GOVT PASS/);
    assert.match(cbtDetailLockedHtml, /Unlock with Test Pass/);
    assert.doesNotMatch(cbtDetailLockedHtml, /Start CBT Exam/);

    const pyqWsLockedHtml = renderToString(
      React.createElement(PYQPracticeWorkspace, {
        mode: 'published',
        examSlug: 'ctet',
        paperSlug: 'ctet-2019-ssr',
        onNavigate: () => {},
        onRecordTestResult: () => {},
        showToast: () => {},
      })
    );
    assert.match(pyqWsLockedHtml, /Test Pass Required/);
    assert.match(pyqWsLockedHtml, /Unlock with Test Pass/);
    assert.doesNotMatch(pyqWsLockedHtml, /Checking Test Pass Access/);
    assert.doesNotMatch(pyqWsLockedHtml, /Verifying your active Test Pass/);

    const cbtWsLockedHtml = renderToString(
      React.createElement(CBTExamWorkspace, {
        examSlug: 'ssc-cgl',
        paperSlug: 'ssc-cbt-paid-ssr',
        onNavigate: () => {},
      })
    );
    assert.match(cbtWsLockedHtml, /Test Pass Required/);
    assert.match(cbtWsLockedHtml, /Unlock with Test Pass/);
    assert.doesNotMatch(cbtWsLockedHtml, /Checking Test Pass Access/);
    assert.doesNotMatch(cbtWsLockedHtml, /Verifying your active Test Pass/);

    // Demo paper detail STILL opens free
    const pyqDemoDetailHtml = renderToString(
      React.createElement(PYQPaperDetailPage, {
        examSlug: 'ctet',
        paperSlug: 'ctet-demo-ssr',
        onNavigate: () => {},
      })
    );
    assert.match(pyqDemoDetailHtml, /FREE DEMO/);
    assert.match(pyqDemoDetailHtml, /Start Free Demo OMR/);
  });

  // (n) Direct-Firestore fallback stripping & publicPaperMeta projection safety
  await test('(n) stripNonDemoPaperPayload & toPublicPaperMetaProjection strip all sensitive fields', () => {
    const sensitiveDoc = {
      id: 'paid-doc-1',
      status: 'published',
      examSlug: 'ctet',
      examMode: 'omr',
      categoryId: 'cat-teaching',
      title: 'Paid Paper',
      totalQuestions: 150,
      questions: [{ id: 'q1', stem: 'Secret Question' }],
      answerKey: { '1': 'A' },
      versions: [{ versionNumber: 1, answerKey: { '1': 'A' } }],
      pdfUrl: 'https://secret.example/paper.pdf',
      externalPdfUrl: 'https://cdn.example/secret.pdf',
      privatePdfUrl: 'https://blob.private/secret.pdf',
      privatePdfPathname: 'private-papers/paid-doc-1.pdf',
      pdfFileName: 'secret.pdf',
      pdfSizeBytes: 500000,
      allowPdfDownload: true,
    };

    const stripped = stripNonDemoPaperPayload(sensitiveDoc, false);
    assert.equal(stripped.isFreeDemo, false);
    assert.equal(stripped.locked, true);
    assert.equal(stripped.__catalogSummary, true);
    assert.equal(stripped.requiredPassPlan, 'teaching');
    assert.equal(stripped.allowPdfDownload, false);
    for (const field of [
      'questions',
      'answerKey',
      'versions',
      'pdfUrl',
      'externalPdfUrl',
      'privatePdfUrl',
      'privatePdfPathname',
      'pdfFileName',
      'pdfSizeBytes',
    ]) {
      assert.equal(stripped[field], undefined, `expected ${field} to be stripped`);
    }

    const demoKept = stripNonDemoPaperPayload(sensitiveDoc, true);
    assert.equal(demoKept.isFreeDemo, true);
    assert.equal(demoKept.locked, false);
    assert.equal(Array.isArray(demoKept.questions), true);

    // publicPaperMeta projection NEVER contains payload fields even for demo
    const metaDemo = toPublicPaperMetaProjection(sensitiveDoc, true);
    const metaPaid = toPublicPaperMetaProjection(sensitiveDoc, false);
    for (const meta of [metaDemo, metaPaid]) {
      for (const forbidden of [
        'questions',
        'answerKey',
        'versions',
        'pdfUrl',
        'externalPdfUrl',
        'privatePdfUrl',
        'privatePdfPathname',
      ]) {
        assert.equal(forbidden in meta, false, `publicPaperMeta must not contain ${forbidden}`);
      }
    }
    assert.equal(metaDemo.isFreeDemo, true);
    assert.equal(metaPaid.isFreeDemo, false);
    assert.equal(metaPaid.locked, true);
    const legacyMeta = toPublicPaperMetaProjection(
      { ...sensitiveDoc, examMode: undefined, mode: undefined },
      true
    );
    assert.equal(legacyMeta.isFreeDemo, false, 'legacy paper without mode cannot be projected as free');
    assert.equal(legacyMeta.examMode, undefined);
    assert.equal(legacyMeta.mode, undefined);
  });

  await test('(o)(p) fail-closed pass verification, locked SSR, free CBT demo, and live planner sample', async () => {
    const originalFetch = globalThis.fetch;
    const request = {
      kind: 'pyq' as const,
      examSlug: 'ctet',
      slug: 'ctet-paid-timeout-test',
    };
    try {
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ ok: false, locked: true, error: 'Pass required' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      const lockedResponse = await fetchAuthorizedTestPassPaper(request);
      assert.equal(lockedResponse.ok, false);
      assert.equal(lockedResponse.locked, true);

      globalThis.fetch = async () =>
        new Response('<html>Not found</html>', {
          status: 404,
          headers: { 'Content-Type': 'text/html' },
        });
      const htmlResponse = await fetchAuthorizedTestPassPaper(request);
      assert.equal(htmlResponse.ok, false);
      assert.equal(htmlResponse.code, 'TEST_PASS_UNAVAILABLE');
      assert.equal(htmlResponse.locked, true);

      globalThis.fetch = async () => {
        throw new Error('offline');
      };
      const networkResponse = await fetchAuthorizedTestPassPaper(request);
      assert.equal(networkResponse.ok, false);
      assert.equal(networkResponse.code, 'NETWORK_ERROR');
      assert.equal(networkResponse.locked, true);

      let receivedAbortSignal = false;
      globalThis.fetch = async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          assert.ok(signal, 'verification request must pass an AbortSignal');
          receivedAbortSignal = true;
          signal.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true }
          );
        });
      const timeoutResponse = await fetchAuthorizedTestPassPaper(request, 25);
      assert.equal(receivedAbortSignal, true);
      assert.equal(timeoutResponse.ok, false);
      assert.equal(timeoutResponse.code, 'TIMEOUT');
      assert.equal(timeoutResponse.locked, true);
    } finally {
      globalThis.fetch = originalFetch;
    }

    const secretQuestion = 'SECRET_PAID_QUESTION_MUST_NOT_RENDER';
    const ssrBase = {
      status: 'published',
      year: 2024,
      language: 'Bilingual',
      totalQuestions: 30,
      totalMarks: 30,
      durationMinutes: 30,
      marksPerCorrect: 1,
      negativeMarks: 0,
      optionsCount: 4,
      optionLabels: ['A', 'B', 'C', 'D'],
      droppedPolicy: 'bonus_all',
      sections: [],
      instructions: [],
      pdfSourceType: 'none',
      pdfUrl: '',
      externalPdfUrl: '',
      officialSourceUrl: '',
      sourceAttribution: 'Test',
      allowPdfDownload: false,
      pdfFileName: '',
      pdfPageCount: 0,
      pdfSizeBytes: 0,
      answerKey: {},
      answerKeySourceUrl: '',
      answerKeyPaperCode: '',
      hindiTitle: '',
      englishTitle: '',
      examDate: '',
      shift: '',
      paperCode: '',
      seoTitle: '',
      metaDescription: '',
      tags: [],
      featuredImage: '',
      canonicalPath: '',
      currentVersion: 1,
      publishedVersionNumber: 1,
      __catalogSummary: true,
      versions: [],
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    };
    setCachedPYQPapers([
      {
        ...ssrBase,
        id: 'ssr-paid-secret-pyq',
        title: 'Paid Secret PYQ',
        examId: 'exam-ctet',
        examSlug: 'ctet',
        examName: 'CTET',
        categoryId: 'cat-teaching',
        slug: 'ctet-paid-secret-ssr',
        paperType: 'pyq',
        examMode: 'omr',
        year: 2025,
        createdAt: '2025-02-01T00:00:00.000Z',
        isDemonstration: false,
        isFreeDemo: false,
        locked: true,
        requiredPassPlan: 'teaching',
        questions: [{ id: 'secret-q1', text: secretQuestion }],
      } as any,
    ]);
    setCachedCBTPapers([
      {
        ...ssrBase,
        id: 'ssr-paid-secret-cbt',
        title: 'Paid Secret CBT',
        examId: 'exam-ssc-cgl',
        examSlug: 'ssc-cgl',
        examName: 'SSC CGL',
        categoryId: 'cat-ssc',
        slug: 'ssc-paid-secret-ssr',
        paperType: 'pyq',
        examMode: 'cbt',
        year: 2025,
        createdAt: '2025-02-01T00:00:00.000Z',
        isDemonstration: false,
        isFreeDemo: false,
        locked: true,
        requiredPassPlan: 'all-govt',
        questions: [{ id: 'secret-q1', text: secretQuestion }],
      } as any,
      {
        ...ssrBase,
        id: 'ssr-free-demo-cbt',
        title: 'Free CBT Demo',
        examId: 'exam-ctet',
        examSlug: 'ctet',
        examName: 'CTET',
        categoryId: 'cat-teaching',
        slug: 'ctet-free-demo-ssr',
        paperType: 'demonstration',
        examMode: 'cbt',
        year: 2024,
        createdAt: '2025-01-01T00:00:00.000Z',
        isDemonstration: true,
        isFreeDemo: true,
        locked: false,
        questions: [{ id: 'demo-q1', text: 'FREE_DEMO_QUESTION' }],
      } as any,
    ]);

    const pyqWorkspaceHtml = renderToString(
      React.createElement(PYQPracticeWorkspace, {
        mode: 'published',
        examSlug: 'ctet',
        paperSlug: 'ctet-paid-secret-ssr',
        onNavigate: () => {},
        onRecordTestResult: () => {},
        showToast: () => {},
      })
    );
    const cbtWorkspaceHtml = renderToString(
      React.createElement(CBTExamWorkspace, {
        examSlug: 'ssc-cgl',
        paperSlug: 'ssc-paid-secret-ssr',
        onNavigate: () => {},
      })
    );
    for (const html of [pyqWorkspaceHtml, cbtWorkspaceHtml]) {
      assert.match(html, /Test Pass Required/);
      assert.match(html, /Unlock with Test Pass/);
      assert.doesNotMatch(html, /Checking Test Pass Access/);
      assert.doesNotMatch(html, /Verifying your active Test Pass/);
      assert.doesNotMatch(html, new RegExp(secretQuestion));
    }

    const freeCbtDemoHtml = renderToString(
      React.createElement(CBTPaperDetailPage, {
        examSlug: 'ctet',
        paperSlug: 'ctet-free-demo-ssr',
        onNavigate: () => {},
      })
    );
    assert.match(freeCbtDemoHtml, /FREE DEMO/);
    assert.doesNotMatch(freeCbtDemoHtml, /Test Pass Required/);

    for (const file of [
      'src/pages/pyq/PYQPracticeWorkspace.tsx',
      'src/pages/cbt/CBTExamWorkspace.tsx',
      'src/pages/pyq/PYQPaperDetailPage.tsx',
      'src/pages/cbt/CBTPaperDetailPage.tsx',
    ]) {
      const source = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
      assert.match(source, /passAttemptKeyRef/);
      assert.doesNotMatch(
        source,
        /\[\s*passAttemptKey\s*,\s*setPassAttemptKey\s*\]\s*=\s*useState/
      );
      assert.doesNotMatch(
        source,
        /\},\s*\[[^\]]*\bpassAttemptKey\b[^\]]*\]\s*\);/s
      );
    }

    const samplePdfPath = path.resolve(
      process.cwd(),
      'public/free-kit/01-exam-planner-sample.pdf'
    );
    const samplePdf = fs.readFileSync(samplePdfPath);
    assert.equal(samplePdf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(samplePdf.byteLength > 100_000);

    const plannerHtml = renderToString(
      React.createElement(ExamPlannerPage, { onNavigate: () => {} })
    );
    assert.match(plannerHtml, /href="\/free-kit\/01-exam-planner-sample\.pdf"/);
    assert.match(plannerHtml, /download="01-exam-planner-sample\.pdf"/);
    assert.match(plannerHtml, /Free Sample Download Karo \(12 Page\)/);
    assert.doesNotMatch(plannerHtml, /Sample Jald Aa Raha Hai/);

    const homeHtml = renderToString(
      React.createElement(HomePage, {
        onNavigate: () => {},
        onSelectTemplate: () => {},
        onOpenAuth: () => {},
      })
    );
    assert.match(homeHtml, /Free 12-Page Sample Live/);
    assert.match(homeHtml, /View Details &amp; Free Sample/);
  });

  console.log(`\nALL ${passed} TEST PASS VERIFICATION CHECKS PASSED.`);
}

runTests().catch((err) => {
  console.error('TEST PASS VERIFICATION FAILED:', err);
  process.exit(1);
});
