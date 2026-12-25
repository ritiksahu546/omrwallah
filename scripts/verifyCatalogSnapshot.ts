import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  computePublicCatalogContentHash,
  PUBLIC_CATALOG_SNAPSHOT_PATHNAME,
  readPublicCatalogSnapshot,
  resetPublicCatalogSnapshotMemoForTests,
  sanitizePublicCatalogPayload,
  writePublicCatalogSnapshotIfNeeded,
  type PublicCatalogSnapshot,
  type PublicCatalogSnapshotDeps,
} from '../api/_lib/publicCatalogSnapshot.js';
import {
  createPublicCatalogHandler,
  resetPublicCatalogServerCacheForTests,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../api/public/catalog.js';
import { resetServerAuthCachesForTests } from '../api/_lib/firebaseServerAuth.js';
import { isAdminQuotaError } from '../src/services/adminDataService.js';

const TEST_NOW = Date.parse('2026-12-25T00:00:00.000Z');
const TEST_TOKEN = 'test-blob-token';
const CONFIG = {
  projectId: 'test-omrwallah',
  projectNumber: '123456789',
  firestoreDatabaseId: 'test-db',
  storageBucket: 'test-omrwallah.appspot.com',
};

function createResponse() {
  let statusCode = 200;
  const headers: Record<string, string> = {};
  let body: any;
  const res: VercelLikeResponse = {
    status(code) {
      statusCode = code;
      return res;
    },
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    json(value) {
      body = value;
    },
  };
  return {
    res,
    status: () => statusCode,
    header: (name: string) => headers[name.toLowerCase()],
    body: () => body,
  };
}

function firestoreValue(value: any): any {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value)
    ? { integerValue: String(value) }
    : { doubleValue: value };
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
  const fields: Record<string, any> = {};
  for (const [key, nested] of Object.entries(value)) fields[key] = firestoreValue(nested);
  return { mapValue: { fields } };
}

function firestoreDoc(name: string, data: Record<string, any>) {
  const fields: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) fields[key] = firestoreValue(value);
  return { name, fields };
}

function streamText(text: string): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
}

function makeSnapshotDeps(
  storage: { json: string | null },
  putState: { calls: number; fail?: boolean } = { calls: 0 },
  nowFn = () => TEST_NOW
): PublicCatalogSnapshotDeps {
  return {
    blobToken: TEST_TOKEN,
    nowFn,
    getFn: async (pathname, options) => {
      assert.equal(pathname, PUBLIC_CATALOG_SNAPSHOT_PATHNAME);
      assert.equal(options.access, 'private');
      assert.equal(options.token, TEST_TOKEN);
      return storage.json
        ? { statusCode: 200, stream: streamText(storage.json) }
        : null;
    },
    putFn: async (pathname, body, options) => {
      assert.equal(pathname, PUBLIC_CATALOG_SNAPSHOT_PATHNAME);
      assert.deepEqual(options, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
        token: TEST_TOKEN,
      });
      putState.calls++;
      if (putState.fail) throw new Error('Blob unavailable');
      storage.json = body;
    },
    logError: () => {},
  };
}

const realCatalogPayload = {
  ok: true,
  categories: [{ id: 'teaching', name: 'Teaching Exams', slug: 'teaching', status: 'published' }],
  exams: [{ id: 'ctet', name: 'CTET', slug: 'ctet', categoryId: 'teaching', status: 'published' }],
  pyqPapers: [
    {
      id: 'paper-a',
      slug: 'ctet-real-2024',
      examId: 'ctet',
      examSlug: 'ctet',
      examName: 'CTET',
      categoryId: 'teaching',
      title: 'CTET Official Paper 2024',
      totalQuestions: 30,
      durationMinutes: 30,
      marksPerCorrect: 1,
      negativeMarks: 0,
      language: 'Hindi',
      status: 'published',
      publishedVersionNumber: 1,
      currentVersion: 1,
      __catalogSummary: true,
    },
    {
      id: 'paper-b',
      slug: 'ctet-real-2023',
      examId: 'ctet',
      examSlug: 'ctet',
      categoryId: 'teaching',
      title: 'CTET Official Paper 2023',
      totalQuestions: 30,
      status: 'published',
      publishedVersionNumber: 1,
      currentVersion: 1,
      __catalogSummary: true,
    },
  ],
  cbtPapers: [],
  mockTests: [],
  settings: { siteTitle: 'OMRWallah', catalogVersion: 45, catalogUpdatedAt: '2026-12-24T00:00:00.000Z' },
  catalogVersion: 45,
  catalogUpdatedAt: '2026-12-24T00:00:00.000Z',
  generatedAt: '2026-12-25T00:00:00.000Z',
};

function makeFirestoreFetch(quota: boolean, settings = { catalogVersion: 45, catalogUpdatedAt: '2026-12-24T00:00:00.000Z' }) {
  const fetchFn = async (url: string, init?: RequestInit): Promise<Response> => {
    if (quota) {
      return new Response(JSON.stringify({
        error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' },
      }), { status: 429, headers: { 'content-type': 'application/json' } });
    }
    if (url.includes('/documents/settings/platform')) {
      return new Response(JSON.stringify(firestoreDoc('projects/test/documents/settings/platform', settings)));
    }
    if (url.includes('documents:runQuery')) {
      const body = JSON.parse(String(init?.body || '{}'));
      const collectionId = body.structuredQuery.from[0].collectionId;
      const documents: Record<string, any[]> = {
        categories: realCatalogPayload.categories,
        exams: realCatalogPayload.exams,
        papers: realCatalogPayload.pyqPapers,
        mockTests: [],
      };
      return new Response(JSON.stringify((documents[collectionId] || []).map((item) => ({
        document: firestoreDoc(`projects/test/documents/${collectionId}/${item.id}`, item),
      }))));
    }
    return new Response('Not found', { status: 404 });
  };
  return fetchFn;
}

async function runHandler(
  handler: (req: VercelLikeRequest, res: VercelLikeResponse) => Promise<unknown>,
  req: VercelLikeRequest
) {
  const response = createResponse();
  await handler(req, response.res);
  return response;
}

function signFirebaseToken(privateKey: string): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'RS256', kid: 'catalog-test-key' });
  const payload = encode({
    sub: 'quota-test-admin',
    aud: CONFIG.projectId,
    iss: `https://securetoken.google.com/${CONFIG.projectId}`,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
    auth_time: nowSeconds,
  });
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  return `${header}.${payload}.${signer.sign(privateKey).toString('base64url')}`;
}

async function main() {
  let passed = 0;
  const check = async (name: string, test: () => Promise<void> | void) => {
    resetPublicCatalogServerCacheForTests();
    resetPublicCatalogSnapshotMemoForTests();
    resetServerAuthCachesForTests();
    await test();
    passed++;
    console.log(`PASS ${passed}: ${name}`);
  };

  await check('Quota + cold memory cache serves the saved real catalog with stale headers and pagination', async () => {
    const storage = { json: null as string | null };
    const putState = { calls: 0 };
    const deps = makeSnapshotDeps(storage, putState);
    const write = await writePublicCatalogSnapshotIfNeeded(realCatalogPayload, deps);
    assert.equal(write.written, true);
    resetPublicCatalogSnapshotMemoForTests();
    const handler = createPublicCatalogHandler({
      config: CONFIG,
      fetchFn: makeFirestoreFetch(true),
      nowFn: () => TEST_NOW + 100,
      publicCatalogSnapshotDeps: deps,
    });
    const response = await runHandler(handler, {
      method: 'GET',
      query: { resource: 'catalog', limit: '1', offset: '1' },
    });
    assert.equal(response.status(), 200);
    assert.equal(response.body().pyqPapers[0].slug, 'ctet-real-2023');
    assert.equal(response.body().quotaFallback, true);
    assert.equal(response.body().stale, true);
    assert.equal(response.body().snapshotAt, new Date(TEST_NOW).toISOString());
    assert.equal(response.header('x-catalog-stale'), 'true');
    assert.equal(response.header('x-catalog-snapshot-at'), new Date(TEST_NOW).toISOString());
    assert.match(response.header('cache-control'), /s-maxage=120/);
    assert.notEqual(response.status(), 503);

    const version = await runHandler(handler, { method: 'GET', query: { resource: 'version' } });
    assert.equal(version.status(), 200);
    assert.equal(version.body().catalogVersion, 45);
    assert.equal(version.body().stale, true);
    assert.equal(version.body().quotaFallback, true);
    assert.equal(version.body().snapshotAt, new Date(TEST_NOW).toISOString());
    assert.equal('pyqPapers' in version.body(), false);
  });

  await check('Quota with no snapshot preserves the existing honest 503 response', async () => {
    const deps = makeSnapshotDeps({ json: null });
    const handler = createPublicCatalogHandler({
      config: CONFIG,
      fetchFn: makeFirestoreFetch(true),
      nowFn: () => TEST_NOW,
      publicCatalogSnapshotDeps: deps,
    });
    const response = await runHandler(handler, { method: 'GET', query: { resource: 'catalog' } });
    assert.equal(response.status(), 503);
    assert.equal(response.body().quotaExceeded, true);
  });

  await check('Fresh catalog fetch writes once; unchanged recent content is throttled', async () => {
    const storage = { json: null as string | null };
    const putState = { calls: 0 };
    const deps = makeSnapshotDeps(storage, putState);
    const handler = createPublicCatalogHandler({
      config: CONFIG,
      fetchFn: makeFirestoreFetch(false),
      nowFn: () => TEST_NOW,
      publicCatalogSnapshotDeps: deps,
    });
    const response = await runHandler(handler, { method: 'GET', query: { resource: 'catalog' } });
    assert.equal(response.status(), 200);
    assert.equal(putState.calls, 1);
    const repeat = await writePublicCatalogSnapshotIfNeeded(response.body(), deps);
    assert.deepEqual(repeat, { written: false, reason: 'unchanged_recent' });
    assert.equal(putState.calls, 1);
  });

  await check('Snapshot write failure never changes a successful catalog response', async () => {
    const putState = { calls: 0, fail: true };
    const errors: unknown[] = [];
    const deps = { ...makeSnapshotDeps({ json: null }, putState), logError: (error: unknown) => errors.push(error) };
    const handler = createPublicCatalogHandler({
      config: CONFIG,
      fetchFn: makeFirestoreFetch(false),
      nowFn: () => TEST_NOW,
      publicCatalogSnapshotDeps: deps,
    });
    const response = await runHandler(handler, { method: 'GET', query: { resource: 'catalog' } });
    assert.equal(response.status(), 200);
    assert.equal(response.body().pyqPapers[0].slug, 'ctet-real-2024');
    assert.equal(putState.calls, 1);
    assert.equal(errors.length, 1);
  });

  await check('Sanitizer excludes restricted records and fields; snapshot reads sanitize again', async () => {
    const unsafePayload = {
      ...realCatalogPayload,
      pyqPapers: [
        ...realCatalogPayload.pyqPapers,
        { id: 'paid', title: 'Paid', status: 'published', isPremium: true },
        { id: 'private', title: 'Private', status: 'published', organizationId: 'org-1' },
        { id: 'draft', title: 'Draft', status: 'draft' },
        {
          ...realCatalogPayload.pyqPapers[0],
          sections: [{ title: 'Reading', answerKey: 'nested leak', userId: 'nested-user' }],
          answerKey: { secretAnswer: 'A' },
          solution: 'private solution',
          questions: [{ correctAnswer: 'B' }],
          apiKey: 'secret-token',
          userId: 'private-user',
          email: 'private@example.com',
        },
      ],
      mockTests: [
        { id: 'paid-mock', status: 'published', price: 79 },
        { id: 'private-mock', status: 'published', visibilityMode: 'organization' },
      ],
      settings: { ...realCatalogPayload.settings, apiKey: 'secret' },
    };
    const sanitized = sanitizePublicCatalogPayload(unsafePayload);
    assert.equal(sanitized.pyqPapers?.length, 3);
    assert.equal(sanitized.pyqPapers?.some((paper: any) => paper.id === 'paid'), false);
    assert.equal(sanitized.pyqPapers?.some((paper: any) => paper.id === 'private'), false);
    assert.equal(sanitized.pyqPapers?.some((paper: any) => paper.id === 'draft'), false);
    assert.equal(sanitized.mockTests?.length, 0);
    const serialized = JSON.stringify(sanitized);
    for (const secret of ['answerKey', 'correctAnswer', 'solution', 'questions', 'apiKey', 'userId', 'email']) {
      assert.equal(serialized.includes(secret), false);
    }

    const injected = structuredClone(realCatalogPayload) as any;
    injected.pyqPapers[0].answerKey = { answer: 'A' };
    injected.pyqPapers[0].questions = [{ text: 'should be stripped' }];
    injected.settings.apiKey = 'injected';
    const envelope: PublicCatalogSnapshot = {
      version: 1,
      savedAt: new Date(TEST_NOW).toISOString(),
      contentHash: computePublicCatalogContentHash(injected),
      payload: injected,
    };
    const deps = makeSnapshotDeps({ json: JSON.stringify(envelope) });
    const read = await readPublicCatalogSnapshot(deps);
    assert.ok(read);
    const readText = JSON.stringify(read?.payload);
    assert.equal(readText.includes('answerKey'), false);
    assert.equal(readText.includes('questions'), false);
    assert.equal(readText.includes('apiKey'), false);
  });

  await check('Admin quota is classified fail-closed and server invalidation returns 503, not 403', async () => {
    const adminService = readFileSync(new URL('../src/services/adminDataService.ts', import.meta.url), 'utf8');
    const adminRouter = readFileSync(new URL('../src/pages/admin/AdminPortalRouter.tsx', import.meta.url), 'utf8');
    const adminLogin = readFileSync(new URL('../src/pages/admin/AdminLoginPage.tsx', import.meta.url), 'utf8');
    assert.equal(isAdminQuotaError({ code: 'firestore/resource-exhausted', message: 'Quota exceeded' }), true);
    assert.equal(isAdminQuotaError({ code: 'permission-denied', message: 'Missing admin role' }), false);
    assert.match(adminService, /if \(isAdminQuotaError\(error\)\)[\s\S]*?authorized: false,[\s\S]*?source: 'quota'/);
    assert.match(adminRouter, /result\.quotaExceeded[\s\S]*?daily database quota is exhausted/);
    assert.match(adminLogin, /Database Quota Exhausted/);

    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const token = signFirebaseToken(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
    const fetchFn = async (url: string): Promise<Response> => {
      if (url.includes('securetoken@system.gserviceaccount.com')) {
        return new Response(JSON.stringify({ 'catalog-test-key': publicPem }), {
          headers: { 'cache-control': 'public, max-age=60' },
        });
      }
      if (url.includes('/documents/admins/')) {
        return new Response(JSON.stringify({
          error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' },
        }), { status: 403 });
      }
      return new Response('Not found', { status: 404 });
    };
    const handler = createPublicCatalogHandler({
      config: CONFIG,
      fetchFn,
      nowFn: () => TEST_NOW,
    });
    const response = await runHandler(handler, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': 'catalog-snapshot-auth-test' },
    });
    assert.equal(response.status(), 503);
    assert.match(response.body().error, /quota is exhausted/i);
  });

  console.log(`\nALL ${passed}/6 CATALOG SNAPSHOT TESTS PASSED.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
