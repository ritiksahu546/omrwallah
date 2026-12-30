// Firebase -> Supabase bridge unit/mock test.
// Run: npx tsx scripts/verifyAuthBridge.ts
import assert from 'node:assert';
import { createAuthBridgeHandler } from '../api/_lib/authBridge.js';
import { resetServerAuthCachesForTests } from '../api/_lib/firebaseServerAuth.js';

function mockRes() {
  const state: { status: number; body: any; headers: Record<string, string> } = {
    status: 0,
    body: null,
    headers: {},
  };
  const res: any = {
    status(code: number) {
      state.status = code;
      return res;
    },
    setHeader(name: string, value: string) {
      state.headers[name] = value;
    },
    json(body: unknown) {
      state.body = body;
    },
  };
  return { res, state };
}

const config = { url: 'https://example.supabase.co', serviceRoleKey: 'test-service-key' };

function decoded(email: string, emailVerified: boolean) {
  return {
    uid: 'firebase-uid-1',
    email,
    emailVerified,
    authTime: 1,
    iat: 1,
    exp: 9999999999,
    aud: 'omrwallah',
    iss: 'https://securetoken.google.com/omrwallah',
    sub: 'firebase-uid-1',
  };
}

async function main() {
  resetServerAuthCachesForTests();

  // 1. Bina token -> 401
  {
    const handler = createAuthBridgeHandler({
      isBackendEnabled: () => true,
      getSupabaseConfig: () => config,
      getProjectId: () => 'omrwallah',
      verifyIdToken: async () => decoded('a@example.com', true),
      fetchFn: (async () => { throw new Error('should not fetch'); }) as any,
    });
    const { res, state } = mockRes();
    await handler({ method: 'POST', headers: {} }, res);
    assert.equal(state.status, 401, 'no token must be 401');
    console.log('PASS no-token 401');
  }

  // 2. Invalid token -> 401, Supabase call nahi
  {
    let fetched = false;
    const handler = createAuthBridgeHandler({
      isBackendEnabled: () => true,
      getSupabaseConfig: () => config,
      getProjectId: () => 'omrwallah',
      verifyIdToken: async () => { throw new Error('bad signature'); },
      fetchFn: (async () => { fetched = true; throw new Error('no'); }) as any,
    });
    const { res, state } = mockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer invalid' } }, res);
    assert.equal(state.status, 401, 'invalid token must be 401');
    assert.equal(fetched, false);
    console.log('PASS invalid-token 401');
  }

  // 3. Unverified email -> 403, Supabase call nahi
  {
    let fetched = false;
    const handler = createAuthBridgeHandler({
      isBackendEnabled: () => true,
      getSupabaseConfig: () => config,
      getProjectId: () => 'omrwallah',
      verifyIdToken: async () => decoded('unverified@example.com', false),
      fetchFn: (async () => { fetched = true; throw new Error('no'); }) as any,
    });
    const { res, state } = mockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer tok' } }, res);
    assert.equal(state.status, 403, 'unverified email must be 403');
    assert.equal(state.body.code, 'EMAIL_NOT_VERIFIED');
    assert.equal(fetched, false);
    console.log('PASS unverified-email 403');
  }

  // 4. Existing Supabase user (grant wala) -> sirf hashed token, create nahi
  {
    const calls: string[] = [];
    const fetchFn = (async (url: string, init: any) => {
      calls.push(`${init?.method || 'GET'} ${url}`);
      if (String(url).includes('/admin/users?')) {
        return new Response(JSON.stringify({ users: [{ id: 'sb-1', email: 'Owner@Example.com' }] }), { status: 200 });
      }
      if (String(url).includes('/admin/generate_link')) {
        const body = JSON.parse(init.body);
        assert.equal(body.type, 'magiclink');
        assert.equal(body.email, 'owner@example.com');
        return new Response(JSON.stringify({ hashed_token: 'hash-123', verification_type: 'magiclink' }), { status: 200 });
      }
      throw new Error(`unexpected ${url}`);
    }) as any;
    const handler = createAuthBridgeHandler({
      isBackendEnabled: () => true,
      getSupabaseConfig: () => config,
      getProjectId: () => 'omrwallah',
      verifyIdToken: async () => decoded('Owner@Example.com', true),
      fetchFn,
    });
    const { res, state } = mockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer tok' } }, res);
    assert.equal(state.status, 200);
    assert.equal(state.body.ok, true);
    assert.equal(state.body.tokenHash, 'hash-123');
    assert.equal(state.body.type, 'magiclink');
    assert.ok(!JSON.stringify(state.body).includes('test-service-key'), 'service key leak nahi');
    assert.ok(!calls.some((c) => c.startsWith('POST') && c.includes('/admin/users')), 'existing user par create nahi');
    console.log('PASS existing-user bridge 200');
  }

  // 5. User na mile -> email_confirm:true se create, fir generate_link
  {
    const calls: string[] = [];
    const fetchFn = (async (url: string, init: any) => {
      calls.push(`${init?.method || 'GET'} ${url}`);
      if (String(url).includes('/admin/users?')) {
        return new Response(JSON.stringify({ users: [] }), { status: 200 });
      }
      if (String(url).endsWith('/admin/users')) {
        const body = JSON.parse(init.body);
        assert.equal(body.email, 'new@example.com');
        assert.equal(body.email_confirm, true);
        return new Response(JSON.stringify({ id: 'sb-new', email: body.email }), { status: 201 });
      }
      if (String(url).includes('/admin/generate_link')) {
        return new Response(JSON.stringify({ hashed_token: 'hash-new' }), { status: 200 });
      }
      throw new Error(`unexpected ${url}`);
    }) as any;
    const handler = createAuthBridgeHandler({
      isBackendEnabled: () => true,
      getSupabaseConfig: () => config,
      getProjectId: () => 'omrwallah',
      verifyIdToken: async () => decoded('new@example.com', true),
      fetchFn,
    });
    const { res, state } = mockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer tok' } }, res);
    assert.equal(state.status, 200);
    assert.equal(state.body.tokenHash, 'hash-new');
    console.log('PASS create-user bridge 200');
  }

  // 6. GET -> 405
  {
    const handler = createAuthBridgeHandler({
      isBackendEnabled: () => true,
      getSupabaseConfig: () => config,
    });
    const { res, state } = mockRes();
    await handler({ method: 'GET', headers: {} }, res);
    assert.equal(state.status, 405);
    console.log('PASS GET 405');
  }

  console.log('verifyAuthBridge: ALL PASS');
}

main().catch((err) => {
  console.error('verifyAuthBridge FAIL', err);
  process.exit(1);
});
