import assert from 'node:assert/strict';
import {
  createPublicCatalogHandler,
  resetPublicCatalogServerCacheForTests,
  VercelLikeRequest,
  VercelLikeResponse,
} from '../api/public/catalog';

interface MockCall {
  url: string;
  method: string;
  body: any;
  headers: Record<string, string>;
}

function createMockResponse() {
  let statusCode = 200;
  const headers: Record<string, string> = {};
  let jsonBody: any = null;

  const res: VercelLikeResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
      return res;
    },
    json(body: any) {
      jsonBody = body;
      return res;
    },
    send(body?: any) {
      jsonBody = body;
      return res;
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getHeader: (name: string) => headers[name.toLowerCase()],
    getJson: () => jsonBody,
  };
}

function toFsValue(v: any): any {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
  if (typeof v === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, val] of Object.entries(v)) {
      if (val !== undefined) fields[k] = toFsValue(val);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

function toFsDoc(name: string, data: Record<string, any>) {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(data)) {
    fields[k] = toFsValue(v);
  }
  return { name, fields };
}

function makeFakeJwt(payload: Record<string, any>): string {
  const enc = (obj: Record<string, any>) =>
    Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${enc({ alg: 'RS256', kid: 'test-kid' })}.${enc(payload)}.sig`;
}

async function runTests() {
  let passed = 0;
  const check = async (name: string, fn: () => Promise<void>) => {
    resetPublicCatalogServerCacheForTests();
    await fn();
    passed++;
    console.log(`PASS ${passed}: ${name}`);
  };

  const baseConfig = {
    projectId: 'test-omrwallah',
    projectNumber: '123456789',
    firestoreDatabaseId: 'test-db',
    storageBucket: 'test-omrwallah.appspot.com',
  };

  const makeSampleDataset = (version = 100): {
    categories: Record<string, any>[];
    exams: Record<string, any>[];
    papers: Record<string, any>[];
    mockTests: Record<string, any>[];
    questions: Record<string, any>[];
    platformSettings: Record<string, any>;
  } => ({
    categories: [
      { id: 'cat-1', name: 'Teaching Exams', slug: 'teaching', status: 'published' },
    ],
    exams: [
      { id: 'exam-ctet', name: 'CTET', slug: 'ctet', categoryId: 'cat-1', status: 'published' },
    ],
    papers: [
      {
        id: 'paper-1',
        slug: 'ctet-2024-sample',
        examId: 'exam-ctet',
        examSlug: 'ctet',
        examName: 'CTET',
        categoryId: 'cat-1',
        paperType: 'pyq',
        examMode: 'omr',
        title: 'CTET 2024 Sample',
        totalQuestions: 30,
        totalMarks: 30,
        durationMinutes: 30,
        marksPerCorrect: 1,
        negativeMarks: 0,
        status: 'published',
        publishedVersionNumber: 1,
        currentVersion: 1,
        answerKey: { '1': { correct: ['A'] } },
        questions: [{ qNo: 1, text: 'Secret full array' }],
        versions: [{ versionNumber: 1, title: 'CTET 2024 Sample', answerKey: { '1': { correct: ['A'] } } }],
      },
      {
        id: 'paper-2',
        slug: 'ssc-cbt-sample',
        examId: 'exam-ssc',
        examSlug: 'ssc',
        examName: 'SSC',
        categoryId: 'cat-1',
        paperType: 'pyq',
        examMode: 'cbt',
        title: 'SSC CBT Sample',
        totalQuestions: 25,
        totalMarks: 50,
        durationMinutes: 25,
        marksPerCorrect: 2,
        negativeMarks: -0.5,
        status: 'published',
        publishedVersionNumber: 1,
        currentVersion: 1,
        questions: [{ qNo: 1, text: 'CBT Q1' }],
        versions: [{ versionNumber: 1, title: 'SSC CBT Sample' }],
      },
      {
        id: 'paper-private-org',
        slug: 'private-coaching-paper',
        examId: 'exam-ctet',
        examSlug: 'ctet',
        examName: 'CTET',
        organizationId: 'org-123',
        status: 'published',
        publishedVersionNumber: 1,
      },
    ],
    mockTests: [
      {
        id: 'mock-1',
        slug: 'ctet-mini-mock',
        examId: 'exam-ctet',
        examSlug: 'ctet',
        examName: 'CTET',
        mockType: 'mini',
        title: 'CTET Mini Mock',
        questionCount: 15,
        totalMarks: 15,
        durationMinutes: 15,
        marksPerCorrect: 1,
        negativeMarks: 0,
        status: 'published',
        publishedVersionNumber: 1,
        currentVersion: 1,
        questions: [{ id: 'q1', text: 'Mock Q1' }],
        versions: [{ versionNumber: 1, title: 'CTET Mini Mock' }],
      },
    ],
    questions: [
      { id: 'q-pub-1', text: 'Public Q1', status: 'published', competitiveLocked: false },
      { id: 'q-locked', text: 'Locked Q', status: 'published', competitiveLocked: true },
    ],
    platformSettings: {
      catalogVersion: version,
      catalogUpdatedAt: '2026-12-23T00:00:00.000Z',
    },
  });

  const makeMockFetch = (opts: {
    dataset?: ReturnType<typeof makeSampleDataset>;
    quotaMode?: boolean;
    onCall?: (c: MockCall) => void;
    adminRole?: string;
    adminActive?: boolean;
  }) => {
    const calls: MockCall[] = [];
    const ds = opts.dataset || makeSampleDataset();

    const fetchFn = async (url: string, init?: RequestInit): Promise<Response> => {
      const method = String(init?.method || 'GET').toUpperCase();
      const bodyText = typeof init?.body === 'string' ? init.body : '';
      const body = bodyText ? JSON.parse(bodyText) : null;
      const headers = (init?.headers as Record<string, string>) || {};
      const rec = { url, method, body, headers };
      calls.push(rec);
      opts.onCall?.(rec);

      if (opts.quotaMode) {
        return new Response(
          JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } }),
          { status: 429, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/documents/settings/platform')) {
        return new Response(
          JSON.stringify(toFsDoc('projects/test/documents/settings/platform', ds.platformSettings)),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/documents/admins/')) {
        if (!opts.adminRole) {
          return new Response('', { status: 404 });
        }
        return new Response(
          JSON.stringify(
            toFsDoc('projects/test/documents/admins/uid-admin', {
              role: opts.adminRole,
              active: opts.adminActive !== false,
            })
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('documents:runQuery')) {
        const sq = body?.structuredQuery || {};
        const col = sq.from?.[0]?.collectionId;
        const selectedFields: string[] | null = Array.isArray(sq.select?.fields)
          ? sq.select.fields.map((f: any) => f.fieldPath)
          : null;

        let docs: Record<string, any>[] = [];
        if (col === 'categories') docs = ds.categories;
        else if (col === 'exams') docs = ds.exams;
        else if (col === 'publicPaperMeta') docs = ds.papers;
        else if (col === 'mockTests') docs = ds.mockTests;
        else if (col === 'questions') docs = ds.questions;

        // Apply simple equality filters from structuredQuery.where
        const filters = sq.where?.compositeFilter?.filters || (sq.where?.fieldFilter ? [sq.where] : []);
        for (const f of filters) {
          const ff = f.fieldFilter;
          if (!ff) continue;
          const field = ff.field?.fieldPath;
          const val =
            ff.value?.stringValue !== undefined
              ? ff.value.stringValue
              : ff.value?.booleanValue;
          docs = docs.filter((d) => d[field] === val);
        }

        if (typeof sq.limit === 'number') {
          docs = docs.slice(0, sq.limit);
        }

        const resultRows = docs.map((d) => {
          let out = d;
          if (selectedFields) {
            const projected: Record<string, any> = {};
            for (const sf of selectedFields) {
              if (sf in d) projected[sf] = d[sf];
            }
            out = projected;
          }
          return {
            document: toFsDoc(`projects/test/documents/${col}/${d.id}`, out),
          };
        });

        return new Response(JSON.stringify(resultRows), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response('Not found', { status: 404 });
    };

    return { fetchFn, calls };
  };

  // 1. Cold fetch hits Firestore once, second hit returns cached: true with 0 extra reads, and strips heavy fields
  await check('Catalog cache hit serves from memory with 0 Firestore reads & strips heavy fields', async () => {
    const now = 1_700_000_000_000;
    const mock = makeMockFetch({});
    const handler = createPublicCatalogHandler({
      config: baseConfig,
      fetchFn: mock.fetchFn,
      nowFn: () => now,
      catalogTtlMs: 6 * 60 * 60 * 1000,
    });

    const res1 = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog' } }, res1.res);
    assert.equal(res1.getStatus(), 200);
    const json1 = res1.getJson();
    assert.equal(json1.ok, true);
    assert.equal(json1.cached, false);
    assert.equal(json1.pyqPapers.length, 1);
    assert.equal(json1.cbtPapers.length, 1);
    assert.equal(json1.mockTests.length, 1);

    // Ensure heavy arrays/keys are absent and organization-private papers never leak
    const pyq = json1.pyqPapers[0];
    assert.equal(pyq.__catalogSummary, true);
    assert.equal('questions' in pyq, false);
    assert.equal('versions' in pyq, false);
    assert.equal('answerKey' in pyq, false);
    assert.equal(
      json1.pyqPapers.some((p: any) => p.slug === 'private-coaching-paper'),
      false
    );

    // Ensure Firestore runQuery used select.fields projection
    const paperQuery = mock.calls.find((c) => c.body?.structuredQuery?.from?.[0]?.collectionId === 'publicPaperMeta');
    assert.ok(paperQuery?.body?.structuredQuery?.select?.fields?.length > 0);
    const projectedNames = paperQuery.body.structuredQuery.select.fields.map((f: any) => f.fieldPath);
    assert.equal(projectedNames.includes('questions'), false);
    assert.equal(projectedNames.includes('versions'), false);
    assert.equal(projectedNames.includes('answerKey'), false);

    const callsAfterCold = mock.calls.length;
    const res2 = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog' } }, res2.res);
    assert.equal(res2.getStatus(), 200);
    assert.equal(res2.getJson().cached, true);
    assert.equal(res2.getJson().stale, false);
    assert.equal(mock.calls.length, callsAfterCold); // Zero additional Firestore reads!
  });

  // 2. Pagination slices catalog arrays cleanly without re-querying Firestore
  await check('Catalog pagination slices results cleanly from cache', async () => {
    const ds = makeSampleDataset();
    ds.papers.push({
      ...ds.papers[0],
      id: 'paper-3',
      slug: 'ctet-2023-sample',
      title: 'CTET 2023 Sample',
    });
    const mock = makeMockFetch({ dataset: ds });
    const handler = createPublicCatalogHandler({
      config: baseConfig,
      fetchFn: mock.fetchFn,
      nowFn: () => 1_700_000_000_000,
    });

    const res = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog', limit: '1', offset: '1' } }, res.res);
    const json = res.getJson();
    assert.equal(res.getStatus(), 200);
    assert.equal(json.pyqPapers.length, 1);
    assert.equal(json.pyqPapers[0].slug, 'ctet-2023-sample');
    assert.equal(json.pagination.totalPyq, 2);
    assert.equal(json.pagination.limit, 1);
    assert.equal(json.pagination.offset, 1);
  });

  // 3. Stale-while-revalidate serves stale data immediately after TTL expires while refreshing in background
  await check('SWR serves stale cached catalog immediately and refreshes in background', async () => {
    let now = 1_700_000_000_000;
    const ds = makeSampleDataset(100);
    const mock = makeMockFetch({ dataset: ds });
    const handler = createPublicCatalogHandler({
      config: baseConfig,
      fetchFn: mock.fetchFn,
      nowFn: () => now,
      catalogTtlMs: 1_000,
      swrWindowMs: 10_000,
    });

    // Warm cache
    await handler({ method: 'GET', query: { resource: 'catalog' } }, createMockResponse().res);
    const warmCalls = mock.calls.length;

    // Update underlying dataset and advance past TTL but inside SWR window
    ds.platformSettings.catalogVersion = 200;
    ds.papers[0].title = 'CTET Updated Title';
    now += 2_000;

    const staleRes = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog' } }, staleRes.res);
    assert.equal(staleRes.getStatus(), 200);
    assert.equal(staleRes.getJson().stale, true);
    assert.equal(staleRes.getJson().cached, true);
    assert.equal(staleRes.getJson().pyqPapers[0].title, 'CTET 2024 Sample');

    // Allow microtasks for background refresh to complete
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(mock.calls.length > warmCalls);

    const freshRes = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog' } }, freshRes.res);
    assert.equal(freshRes.getJson().stale, false);
    assert.equal(freshRes.getJson().pyqPapers[0].title, 'CTET Updated Title');
  });

  // 4. Quota exhaustion serves stale cache (never empty!) and cold cache returns 503 quotaExceeded
  await check('Quota exhaustion falls back to stale cache and returns 503 on cold cache', async () => {
    let now = 1_700_000_000_000;
    let quotaMode = false;
    const ds = makeSampleDataset(100);
    const fetchFn = async (url: string, init?: RequestInit) =>
      makeMockFetch({ dataset: ds, quotaMode }).fetchFn(url, init);

    const handler = createPublicCatalogHandler({
      config: baseConfig,
      fetchFn,
      nowFn: () => now,
      catalogTtlMs: 1_000,
      swrWindowMs: 2_000,
    });

    // Cold cache with quota exhausted -> honest 503 quotaExceeded
    quotaMode = true;
    const coldRes = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog' } }, coldRes.res);
    assert.equal(coldRes.getStatus(), 503);
    assert.equal(coldRes.getJson().quotaExceeded, true);

    // Warm cache when healthy
    resetPublicCatalogServerCacheForTests();
    quotaMode = false;
    const warmRes = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog' } }, warmRes.res);
    assert.equal(warmRes.getStatus(), 200);
    assert.equal(warmRes.getJson().pyqPapers.length, 1);

    // Expire past swrWindow and simulate quota exhaustion -> still returns stale cached data!
    quotaMode = true;
    now += 5_000;
    const fallbackRes = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog' } }, fallbackRes.res);
    assert.equal(fallbackRes.getStatus(), 200);
    assert.equal(fallbackRes.getJson().quotaFallback, true);
    assert.equal(fallbackRes.getJson().stale, true);
    assert.equal(fallbackRes.getJson().pyqPapers.length, 1);
  });

  // 5. Version bump (?v=<newer>) immediately bypasses stale catalog cache
  await check('Explicit newer catalog version (?v=) bypasses cache immediately', async () => {
    const ds = makeSampleDataset(100);
    const mock = makeMockFetch({ dataset: ds });
    const handler = createPublicCatalogHandler({
      config: baseConfig,
      fetchFn: mock.fetchFn,
      nowFn: () => 1_700_000_000_000,
      catalogTtlMs: 6 * 60 * 60 * 1000,
    });

    const res1 = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog', v: '100' } }, res1.res);
    assert.equal(res1.getJson().pyqPapers[0].title, 'CTET 2024 Sample');

    // Admin publishes a new paper and bumps version to 101
    ds.platformSettings.catalogVersion = 101;
    ds.papers[0].title = 'CTET Newly Published Paper';

    const res2 = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'catalog', v: '101' } }, res2.res);
    assert.equal(res2.getStatus(), 200);
    assert.equal(res2.getJson().cached, false);
    assert.equal(res2.getJson().pyqPapers[0].title, 'CTET Newly Published Paper');
  });

  // 6. Single-paper detail endpoint caches individually, includes full questions/versions, and blocks org-private papers
  await check('Single-paper endpoint returns full doc, caches repeat hits, and blocks private org papers', async () => {
    const mock = makeMockFetch({});
    const handler = createPublicCatalogHandler({
      config: baseConfig,
      fetchFn: mock.fetchFn,
      nowFn: () => 1_700_000_000_000,
    });

    const res1 = createMockResponse();
    await handler(
      { method: 'GET', query: { resource: 'paper', kind: 'pyq', examSlug: 'ctet', slug: 'ctet-2024-sample' } },
      res1.res
    );
    assert.equal(res1.getStatus(), 200);
    assert.equal(res1.getJson().cached, false);
    assert.ok(Array.isArray(res1.getJson().paper.questions));
    assert.ok(Array.isArray(res1.getJson().paper.versions));

    const callsAfterFirst = mock.calls.length;
    const res2 = createMockResponse();
    await handler(
      { method: 'GET', query: { resource: 'paper', kind: 'pyq', examSlug: 'ctet', slug: 'ctet-2024-sample' } },
      res2.res
    );
    assert.equal(res2.getStatus(), 200);
    assert.equal(res2.getJson().cached, true);
    assert.equal(mock.calls.length, callsAfterFirst);

    // Organization-private paper must return 404
    const privateRes = createMockResponse();
    await handler(
      { method: 'GET', query: { resource: 'paper', kind: 'pyq', examSlug: 'ctet', slug: 'private-coaching-paper' } },
      privateRes.res
    );
    assert.equal(privateRes.getStatus(), 404);
    assert.equal(privateRes.getJson().ok, false);
  });

  // 7. Questions endpoint enforces competitiveLocked == false and status == 'published'
  await check('Questions endpoint strictly filters status==published & competitiveLocked==false', async () => {
    const mock = makeMockFetch({});
    const handler = createPublicCatalogHandler({
      config: baseConfig,
      fetchFn: mock.fetchFn,
      nowFn: () => 1_700_000_000_000,
    });

    const res = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'questions' } }, res.res);
    assert.equal(res.getStatus(), 200);
    assert.equal(res.getJson().questions.length, 1);
    assert.equal(res.getJson().questions[0].id, 'q-pub-1');
  });

  // 8. POST invalidation rejects missing/invalid bearer token with 401
  await check('POST invalidation rejects unauthenticated and malformed tokens', async () => {
    const mock = makeMockFetch({});
    const handler = createPublicCatalogHandler({
      config: baseConfig,
      fetchFn: mock.fetchFn,
      nowFn: () => 1_700_000_000_000,
    });

    const missingRes = createMockResponse();
    await handler({ method: 'POST', headers: {} }, missingRes.res);
    assert.equal(missingRes.getStatus(), 401);

    const fakeToken = makeFakeJwt({ sub: 'u1', aud: 'test-omrwallah', iss: 'https://securetoken.google.com/test-omrwallah' });
    const badRes = createMockResponse();
    await handler(
      { method: 'POST', headers: { authorization: `Bearer ${fakeToken}` } },
      badRes.res
    );
    assert.equal(badRes.getStatus(), 401);
  });

  // 9. Version endpoint caches settings/platform for 60s (1 doc read shared across users)
  await check('Version endpoint caches settings/platform read across visitors', async () => {
    const mock = makeMockFetch({});
    const handler = createPublicCatalogHandler({
      config: baseConfig,
      fetchFn: mock.fetchFn,
      nowFn: () => 1_700_000_000_000,
      versionTtlMs: 60_000,
    });

    const r1 = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'version' } }, r1.res);
    assert.equal(r1.getStatus(), 200);
    assert.equal(r1.getJson().catalogVersion, 100);
    assert.equal(r1.getJson().cached, false);
    const calls1 = mock.calls.length;

    const r2 = createMockResponse();
    await handler({ method: 'GET', query: { resource: 'version' } }, r2.res);
    assert.equal(r2.getStatus(), 200);
    assert.equal(r2.getJson().cached, true);
    assert.equal(mock.calls.length, calls1);
  });

  console.log(`\nALL ${passed} PUBLIC CATALOG CACHE TESTS PASSED!`);
}

runTests().catch((err) => {
  console.error('PUBLIC CATALOG CACHE TEST FAILED:', err);
  process.exit(1);
});
