/**
 * Play closed-test tester access jaanch:
 * - sirf allowlist wale server-verified login email ko All Govt Pass +
 *   CTET Notes entitlement mile, bina fake payment/order ke
 * - non-tester aur signed-out ko kuch extra na mile
 * - Android app context me checkout order bane hi nahi, website par
 *   checkout path pehle jaisa rahe
 * Tester email file me plain text nahi hai (tukdo me joda gaya hai,
 * sirf test ke liye; asal allowlist server par hash me hai).
 */
import assert from 'node:assert/strict';
import {
  PLAY_TESTER_COUNT,
  hashTesterEmail,
  isPlayTesterEmail,
  normalizeTesterEmail,
} from '../api/_lib/testerAccess';
import { authorizeTestPassRequest } from '../api/_lib/testPass';
import { ensurePlayTesterEntitlement } from '../api/_lib/supabaseServer';
import {
  authorizePlannerDownloadRequest,
  normalizeRequestedProductKeys,
  resolveEntitledAssetsSelection,
} from '../api/_lib/plannerDelivery';
import {
  createRazorpayOrderHandler,
  isAndroidAppCheckoutRequest,
} from '../api/payments/create-order';
import { isAndroidAppReferrer } from '../src/utils/appContext';

const TESTER_EMAIL = ['ritiksahu', '546', '@gmail', '.com'].join('');
const OTHER_EMAIL = ['koi', '.aur', '@gmail', '.com'].join('');
const projectConfig = {
  projectId: 'test-project',
  projectNumber: '123',
  firestoreDatabaseId: '(default)',
  storageBucket: 'test-bucket',
};
const noFetch = (async () => {
  throw new Error('network call nahi honi chahiye thi');
}) as unknown as typeof fetch;

// 1) Allowlist: 22 tester, normalize + hash, non-tester bahar
assert.equal(PLAY_TESTER_COUNT, 22, '22 tester allowlist me hain');
assert.equal(normalizeTesterEmail('  Foo@Gmail.COM '), 'foo@gmail.com');
assert.equal(hashTesterEmail(' Foo@Gmail.com '), hashTesterEmail('foo@gmail.com'));
assert.equal(isPlayTesterEmail(TESTER_EMAIL), true, 'tester email allow');
assert.equal(isPlayTesterEmail(` ${TESTER_EMAIL.toUpperCase()} `), true, 'case/space normalize');
assert.equal(isPlayTesterEmail(OTHER_EMAIL), false, 'non-tester deny');
assert.equal(isPlayTesterEmail(''), false);
assert.equal(isPlayTesterEmail(null), false);
assert.equal(isPlayTesterEmail(undefined), false);
console.log('ok - allowlist hash/normalize, non-tester bahar');

// 2) App referrer pehchan
assert.equal(isAndroidAppReferrer('android-app://in.omrwallah.app'), true);
assert.equal(isAndroidAppReferrer('android-app://in.omrwallah.app/'), true);
assert.equal(isAndroidAppReferrer('https://omrwallah.in/'), false);
assert.equal(isAndroidAppReferrer('android-app://com.example.app'), false);
assert.equal(isAndroidAppReferrer(''), false);
assert.equal(isAndroidAppReferrer(undefined), false);
console.log('ok - TWA referrer pehchan, website referrer app nahi');

// 3) Tester ko All Govt Pass + DB entitlement ensure (RPC gate regression:
//    sirf API-layer active se paper lock rehta tha, 1 Jan 2027 bug)
{
  let ensureCalls: Array<{ userId: string; email: string | null }> = [];
  const result = await authorizeTestPassRequest({
    headers: { authorization: 'Bearer test-token' },
    body: {},
    projectConfig,
    getAccessToken: async () => null,
    fetchFn: noFetch as never,
    backendMode: 'supabase',
    verifySupabaseToken: async () => ({ id: 'tester-uid', email: TESTER_EMAIL }),
    fetchSupabaseEntitlements: async () => {
      throw new Error('tester ke liye entitlement lookup nahi hona chahiye');
    },
    ensureTesterEntitlement: async (p) => {
      ensureCalls.push({ userId: p.userId, email: p.email });
      return { ok: true, granted: true };
    },
  });
  assert.equal(result.ok, true, 'tester test-pass authorize');
  if (result.ok) {
    assert.equal(result.entitlement.planId, 'all-govt');
    assert.equal(result.entitlement.orderId, '', 'fake order nahi bana');
    assert.equal(result.entitlement.paymentId, '', 'fake payment nahi bana');
    assert.ok(Date.parse(result.entitlement.expiresAt) > Date.now(), 'expiry aage hai');
  }
  assert.deepEqual(
    ensureCalls,
    [{ userId: 'tester-uid', email: TESTER_EMAIL }],
    'tester DB entitlement ensure ek baar, sahi uid/email se',
  );
  console.log('ok - tester ko All Govt Pass + DB grant ensure, fake order/payment nahi');
}

// 3b) ensurePlayTesterEntitlement: manual grant insert, idempotent, non-tester no-op
{
  const fakeConfig = { url: 'https://example.supabase.co', serviceRoleKey: 'test-service-key' };
  const testerUuid = '11111111-2222-3333-4444-555555555555';
  const nowMs = Date.parse('2027-01-01T00:00:00.000Z');

  // Pehli baar: koi row nahi -> all_govt manual grant insert (order_id null)
  const calls: Array<{ url: string; method: string; body: any }> = [];
  const fakeFetch = (async (url: string, init: any) => {
    calls.push({ url: String(url), method: init?.method || 'GET', body: init?.body ? JSON.parse(init.body) : null });
    if ((init?.method || 'GET') === 'GET') {
      return { ok: true, status: 200, json: async () => [] };
    }
    return { ok: true, status: 201, json: async () => null };
  }) as unknown as typeof fetch;
  const granted = await ensurePlayTesterEntitlement({
    userId: testerUuid,
    email: TESTER_EMAIL,
    fetchFn: fakeFetch,
    nowMs,
    config: fakeConfig,
  });
  assert.deepEqual(granted, { ok: true, granted: true });
  assert.equal(calls.length, 2, 'pehle check, fir insert');
  assert.match(calls[0].url, /entitlements\?user_id=eq\./);
  assert.equal(calls[1].method, 'POST');
  assert.equal(calls[1].body.user_id, testerUuid);
  assert.equal(calls[1].body.pass_type, 'all_govt', 'RPC gate all_govt row dekhta hai');
  assert.equal(calls[1].body.order_id, null, 'manual grant, fake order nahi');
  assert.ok(Date.parse(calls[1].body.expires_at) > nowMs, 'expiry aage');

  // Dobara: active row hai -> insert nahi (idempotent)
  let postCount = 0;
  const existingFetch = (async (_url: string, init: any) => {
    if ((init?.method || 'GET') === 'POST') postCount += 1;
    return {
      ok: true,
      status: 200,
      json: async () => [
        { id: 'row-1', starts_at: '2027-01-01T00:00:00.000Z', expires_at: '2027-07-01T00:00:00.000Z' },
      ],
    };
  }) as unknown as typeof fetch;
  const again = await ensurePlayTesterEntitlement({
    userId: testerUuid,
    email: TESTER_EMAIL,
    fetchFn: existingFetch,
    nowMs,
    config: fakeConfig,
  });
  assert.deepEqual(again, { ok: true, granted: false });
  assert.equal(postCount, 0, 'active row par dobara insert nahi');

  // Non-tester: fetch hi nahi hona chahiye
  const denied = await ensurePlayTesterEntitlement({
    userId: testerUuid,
    email: OTHER_EMAIL,
    fetchFn: noFetch,
    nowMs,
    config: fakeConfig,
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, 'not_tester');
  console.log('ok - DB grant insert/idempotent, non-tester no-op');
}

// 3c) DB grant fail ho to jhootha ACTIVE nahi, fail-closed 503
{
  const result = await authorizeTestPassRequest({
    headers: { authorization: 'Bearer test-token' },
    body: {},
    projectConfig,
    getAccessToken: async () => null,
    fetchFn: noFetch as never,
    backendMode: 'supabase',
    verifySupabaseToken: async () => ({ id: 'tester-uid', email: TESTER_EMAIL }),
    ensureTesterEntitlement: async () => ({ ok: false, reason: 'entitlement_insert_500' }),
  });
  assert.equal(result.ok, false, 'grant fail par active nahi');
  if (!result.ok) assert.equal(result.status, 503);
  console.log('ok - grant fail par fail-closed 503');
}

// 4) Non-tester signed-in: pass nahi milega
{
  const result = await authorizeTestPassRequest({
    headers: { authorization: 'Bearer test-token' },
    body: {},
    projectConfig,
    getAccessToken: async () => null,
    fetchFn: noFetch as never,
    backendMode: 'supabase',
    verifySupabaseToken: async () => ({ id: 'other-uid', email: OTHER_EMAIL }),
    fetchSupabaseEntitlements: async () => ({ ok: true, rows: [] }),
  });
  assert.equal(result.ok, false, 'non-tester ko pass nahi');
  if (!result.ok) assert.equal(result.code, 'TEST_PASS_REQUIRED');
  console.log('ok - non-tester signed-in deny');
}

// 5) Tester ko CTET Notes entitlement; non-tester/signed-out deny
{
  const tester = await authorizePlannerDownloadRequest({
    headers: { authorization: 'Bearer test-token' },
    body: {},
    projectConfig,
    getAccessToken: async () => null,
    fetchFn: noFetch as never,
    backendMode: 'supabase',
    verifySupabaseToken: async () => ({ id: 'tester-uid', email: TESTER_EMAIL }),
  });
  assert.equal(tester.ok, true, 'tester notes authorize');
  if (tester.ok) {
    assert.equal(tester.entitlement.planId, 'ctet-paper-1-notes');
    assert.equal(tester.entitlement.orderId, '');
    assert.equal(tester.entitlement.paymentId, '');
  }

  const other = await authorizePlannerDownloadRequest({
    headers: { authorization: 'Bearer test-token' },
    body: {},
    projectConfig,
    getAccessToken: async () => null,
    fetchFn: noFetch as never,
    backendMode: 'supabase',
    verifySupabaseToken: async () => ({ id: 'other-uid', email: OTHER_EMAIL }),
  });
  assert.equal(other.ok, false, 'non-tester notes deny');
  if (!other.ok) assert.equal(other.status, 403);

  const signedOut = await authorizePlannerDownloadRequest({
    headers: {},
    body: {},
    projectConfig,
    getAccessToken: async () => null,
    fetchFn: noFetch as never,
    backendMode: 'supabase',
    verifySupabaseToken: async () => null,
  });
  assert.equal(signedOut.ok, false, 'signed-out notes deny');
  if (!signedOut.ok) assert.equal(signedOut.status, 401);
  console.log('ok - tester notes allow, non-tester/signed-out deny');
}

// 6) Notes productKey download par valid hai, galat plan ko notes nahi
assert.deepEqual(normalizeRequestedProductKeys('ctet-paper-1-notes-hindi'), [
  'ctet-paper-1-notes-hindi',
]);
assert.equal(
  resolveEntitledAssetsSelection('ctet-paper-1-notes', 'ctet-paper-1-notes-english').allowed,
  true,
);
assert.equal(resolveEntitledAssetsSelection('basic', 'ctet-paper-1-notes-hindi').allowed, false);
assert.equal(resolveEntitledAssetsSelection('ctet-paper-1-notes', 'basic').allowed, false);
console.log('ok - notes productKey valid, plan-boundary surakshit');

// 7) App checkout block (server), website checkout path unchanged
assert.equal(isAndroidAppCheckoutRequest({ 'x-omr-app': 'android-twa' }), true);
assert.equal(isAndroidAppCheckoutRequest({}), false);
assert.equal(isAndroidAppCheckoutRequest(undefined), false);

function mockRes() {
  const out: { statusCode: number; body: unknown } = { statusCode: 0, body: null };
  const res = {
    status(code: number) {
      out.statusCode = code;
      return res;
    },
    setHeader() {},
    json(body: unknown) {
      out.body = body;
    },
  };
  return { res, out };
}

{
  let fetchCalled = false;
  const handler = createRazorpayOrderHandler({
    fetchFn: (async () => {
      fetchCalled = true;
      throw new Error('Razorpay call nahi honi chahiye');
    }) as never,
    getRazorpayConfig: () => ({ configured: true, keyId: 'rzp_test_x', keySecret: 'x' }),
  });
  const { res, out } = mockRes();
  await handler(
    {
      method: 'POST',
      headers: { 'x-omr-app': 'android-twa', 'x-forwarded-for': '1.2.3.4' },
      body: { planId: 'all-govt' },
    },
    res as never,
  );
  assert.equal(out.statusCode, 403, 'app me order block');
  assert.equal((out.body as { code?: string }).code, 'APP_CHECKOUT_UNAVAILABLE');
  assert.equal(fetchCalled, false, 'Razorpay tak baat gayi hi nahi');
  console.log('ok - app me checkout order block, Razorpay call nahi');
}

{
  // Website (bina app header): wahi purana path — valid plan aage badhta hai
  // (yahan Razorpay config band rakha hai taaki asal order na bane).
  const handler = createRazorpayOrderHandler({
    fetchFn: noFetch as never,
    getRazorpayConfig: () => ({ configured: false, missing: ['RAZORPAY_KEY_ID'] }),
  });
  const { res, out } = mockRes();
  await handler(
    {
      method: 'POST',
      headers: { 'x-forwarded-for': '5.6.7.8' },
      body: { planId: 'all-govt' },
    },
    res as never,
  );
  assert.equal(out.statusCode, 503, 'website path app-block se nahi ruka');
  assert.equal((out.body as { code?: string }).code, 'PAYMENTS_NOT_CONFIGURED');
  console.log('ok - website checkout path unchanged (app block sirf app par)');
}

console.log('verifyTesterAccess: sab pass');
