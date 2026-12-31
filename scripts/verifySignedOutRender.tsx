import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  setCachedCategories,
  setCachedExams,
  setCachedPYQPapers,
  setCachedCBTPapers,
  setCachedMockTests,
  setCachedQuestions,
  normalizeExamRecord,
  normalizeCategoryRecord,
  normalizeMockTestRecord,
  normalizePYQPaperRecord,
  normalizeCBTPaperRecord,
} from '../src/services/cmsFirestoreService';
import { HomePage } from '../src/pages/HomePage';
import { MockTestsLibraryPage } from '../src/pages/mock/MockTestsLibraryPage';
import { PYQLibraryPage } from '../src/pages/pyq/PYQLibraryPage';
import { CBTLibraryPage } from '../src/pages/cbt/CBTLibraryPage';
import { MockTestDetailPage } from '../src/pages/mock/MockTestDetailPage';
import { PYQPaperDetailPage } from '../src/pages/pyq/PYQPaperDetailPage';
import { CBTPaperDetailPage } from '../src/pages/cbt/CBTPaperDetailPage';
import { getRouteSEO } from '../src/utils/seoConfig';
import { createPublicCatalogHandler, resetPublicCatalogServerCacheForTests } from '../api/public/catalog';

const noop = () => {};

function captureConsoleErrors<T>(fn: () => T): { result: T; errors: string[] } {
  const errors: string[] = [];
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    const msg = args.map((a) => (a instanceof Error ? a.stack || a.message : String(a))).join(' ');
    errors.push(msg);
  };
  try {
    const result = fn();
    return { result, errors };
  } finally {
    console.error = origError;
  }
}

async function run() {
  let passed = 0;

  // Test 1: Live slim /api/public/catalog shape (missing supportedModes, shortName, subjects, questions, sections)
  {
    setCachedCategories([
      { id: 'teaching', name: 'Teaching', slug: 'teaching', status: 'published' } as any,
      { id: 'ssc', name: 'SSC', slug: 'ssc', status: 'published' } as any,
    ]);
    setCachedExams([
      {
        id: 'ctet-live',
        slug: 'ctet',
        name: 'CTET',
        englishName: 'Central Teacher Eligibility Test',
        hindiName: 'सीटेट',
        categoryId: 'teaching',
        defaultDurationMinutes: 150,
        status: 'published',
        // Intentionally omitting supportedModes, shortName, subjects, displayOrder, defaultMarkingCorrect, defaultMarkingWrong
      } as any,
      {
        id: 'custom-exam-no-seed',
        slug: 'custom-state-psc',
        name: 'State PSC',
        categoryId: 'ssc',
        status: 'published',
        // No seed match, completely missing supportedModes, subjects, shortName, hindiName, displayOrder
      } as any,
    ]);
    setCachedPYQPapers([
      {
        id: 'pyq-slim-1',
        slug: 'ctet-slim-paper',
        examId: 'ctet-live',
        examSlug: 'ctet',
        examName: 'CTET',
        categoryId: 'teaching',
        paperType: 'pyq',
        examMode: 'omr',
        title: 'CTET Slim Live Paper',
        year: 2024,
        totalQuestions: 150,
        totalMarks: 150,
        durationMinutes: 150,
        marksPerCorrect: 1,
        negativeMarks: 0,
        status: 'published',
        publishedVersionNumber: 1,
        __catalogSummary: true,
        // Intentionally missing sections, instructions, tags, optionLabels
      } as any,
    ]);
    setCachedCBTPapers([
      {
        id: 'cbt-slim-1',
        slug: 'ssc-slim-cbt',
        examId: 'custom-exam-no-seed',
        examSlug: 'custom-state-psc',
        examName: 'State PSC',
        categoryId: 'ssc',
        paperType: 'mock',
        examMode: 'cbt',
        title: 'State PSC Slim CBT',
        year: 2025,
        totalQuestions: 100,
        totalMarks: 200,
        durationMinutes: 60,
        marksPerCorrect: 2,
        negativeMarks: -0.5,
        status: 'published',
        publishedVersionNumber: 1,
        __catalogSummary: true,
        // Intentionally missing sections, instructions, questions, tags
      } as any,
    ]);
    setCachedMockTests([
      {
        id: 'mock-slim-1',
        slug: 'slim-mock-test',
        examId: 'ctet-live',
        examSlug: 'ctet',
        examName: 'CTET',
        categoryId: 'teaching',
        mockType: 'full_length',
        title: 'Slim Live Mock Test',
        questionCount: 50,
        totalMarks: 100,
        durationMinutes: 60,
        marksPerCorrect: 2,
        negativeMarks: -0.5,
        status: 'published',
        publishedVersionNumber: 1,
        __catalogSummary: true,
        // Intentionally missing questions, subjects, chapters, topics, sections, instructions, tags, versions
      } as any,
    ]);
    setCachedQuestions([]);

    const { result: homeHtml, errors: homeErrs } = captureConsoleErrors(() =>
      renderToString(
        React.createElement(HomePage, {
          onNavigate: noop,
          onSelectTemplate: noop,
          onOpenAuth: noop,
        })
      )
    );
    assert.ok(homeHtml.length > 5000, `HomePage slim render too short (${homeHtml.length})`);
    assert.ok(homeHtml.includes('Practice Your Exam Papers'), 'HomePage hero headline missing');
    assert.ok(homeHtml.includes('Popular exams'), 'Desktop redesign popular exams missing on HomePage');
    assert.ok(homeHtml.includes('Handwritten Notes'), 'Desktop redesign notes card missing on HomePage');
    assert.equal(homeErrs.length, 0, `HomePage slim console errors: ${homeErrs.join('\n')}`);
    passed++;
    console.log(`PASS [1] HomePage renders with live slim catalog (${homeHtml.length} bytes, 0 console errors)`);

    const { result: mockHtml, errors: mockErrs } = captureConsoleErrors(() =>
      renderToString(React.createElement(MockTestsLibraryPage, { onNavigate: noop }))
    );
    assert.ok(mockHtml.length > 2000, `MockTestsLibraryPage slim render too short (${mockHtml.length})`);
    assert.ok(mockHtml.includes('Slim Live Mock Test'), 'Slim mock title missing');
    assert.ok(mockHtml.includes('>50<'), 'Slim mock questionCount (50) missing');
    assert.equal(mockErrs.length, 0, `MockTestsLibraryPage slim console errors: ${mockErrs.join('\n')}`);
    passed++;
    console.log(`PASS [2] MockTestsLibraryPage renders with slim mocks (${mockHtml.length} bytes, 0 console errors)`);

    const pyqHtml = renderToString(React.createElement(PYQLibraryPage, { examSlug: 'custom-state-psc', onNavigate: noop }));
    assert.ok(pyqHtml.includes('State PSC Previous Year Papers'), 'PYQLibraryPage exam hub failed');
    const cbtHtml = renderToString(React.createElement(CBTLibraryPage, { onNavigate: noop }));
    assert.ok(cbtHtml.includes('State PSC Slim CBT'), 'CBTLibraryPage slim paper missing');
    const mockDetailHtml = renderToString(
      React.createElement(MockTestDetailPage, { examSlug: 'ctet', mockSlug: 'slim-mock-test', onNavigate: noop })
    );
    assert.ok(mockDetailHtml.includes('Slim Live Mock Test'), 'MockTestDetailPage slim render failed');
    const pyqDetailHtml = renderToString(
      React.createElement(PYQPaperDetailPage, { examSlug: 'ctet', paperSlug: 'ctet-slim-paper', onNavigate: noop })
    );
    assert.ok(pyqDetailHtml.includes('CTET Slim Live Paper'), 'PYQPaperDetailPage slim render failed');
    const cbtDetailHtml = renderToString(
      React.createElement(CBTPaperDetailPage, { examSlug: 'custom-state-psc', paperSlug: 'ssc-slim-cbt', onNavigate: noop })
    );
    assert.ok(cbtDetailHtml.includes('State PSC Slim CBT'), 'CBTPaperDetailPage slim render failed');
    const mockSeo = getRouteSEO('mock-tests/ctet/slim-mock-test');
    assert.equal(mockSeo.learningResource?.numberOfQuestions, 50, 'SEO JSON-LD should use questionCount=50 on slim mock');
    passed++;
    console.log('PASS [3] PYQ/CBT/Mock library + detail pages + SEO JSON-LD render cleanly with slim records');
  }

  // Test 2: Completely empty catalog (API failure / quota exhausted / zero data)
  {
    setCachedCategories([]);
    setCachedExams([]);
    setCachedPYQPapers([]);
    setCachedCBTPapers([]);
    setCachedMockTests([]);
    setCachedQuestions([]);

    const { result: homeEmptyHtml, errors: homeEmptyErrs } = captureConsoleErrors(() =>
      renderToString(
        React.createElement(HomePage, {
          onNavigate: noop,
          onSelectTemplate: noop,
          onOpenAuth: noop,
        })
      )
    );
    assert.ok(homeEmptyHtml.length > 5000, 'HomePage empty state should still render full shell');
    assert.ok(homeEmptyHtml.includes('Practice Your Exam Papers'), 'HomePage hero missing when catalog empty');
    assert.equal(homeEmptyErrs.length, 0, `HomePage empty console errors: ${homeEmptyErrs.join('\n')}`);
    passed++;
    console.log(`PASS [4] HomePage renders gracefully with empty catalog (${homeEmptyHtml.length} bytes)`);

    const { result: mockEmptyHtml, errors: mockEmptyErrs } = captureConsoleErrors(() =>
      renderToString(React.createElement(MockTestsLibraryPage, { onNavigate: noop }))
    );
    assert.ok(mockEmptyHtml.includes('No Matching Published Mock Tests'), 'MockTestsLibraryPage graceful empty state missing');
    assert.equal(mockEmptyErrs.length, 0, `MockTestsLibraryPage empty console errors: ${mockEmptyErrs.join('\n')}`);
    passed++;
    console.log(`PASS [5] MockTestsLibraryPage renders graceful empty fallback (${mockEmptyHtml.length} bytes)`);
  }

  // Test 3: Malformed / null / undefined fields in normalizers
  {
    assert.equal(normalizeCategoryRecord(null), null);
    assert.equal(normalizeExamRecord(undefined), null);
    assert.equal(normalizeMockTestRecord({} as any), null);
    assert.equal(normalizePYQPaperRecord(null), null);
    assert.equal(normalizeCBTPaperRecord(undefined), null);

    const normExam = normalizeExamRecord({
      id: 'bad-exam',
      slug: 'bad-exam',
      supportedModes: null as any,
      subjects: undefined as any,
      displayOrder: NaN,
      name: null as any,
    });
    assert.ok(normExam && Array.isArray(normExam.supportedModes) && Array.isArray(normExam.subjects));
    assert.equal(normExam.displayOrder, 999);

    const normMock = normalizeMockTestRecord({
      id: 'bad-mock',
      slug: 'bad-mock',
      subjects: 'not-an-array' as any,
      questions: null as any,
      sections: null as any,
      instructions: null as any,
      tags: null as any,
      title: null as any,
    });
    assert.ok(normMock && Array.isArray(normMock.questions) && Array.isArray(normMock.subjects));
    assert.equal(normMock.title, '');

    // Ensure malformed inputs in setCached* never crash UI
    setCachedExams([null as any, undefined as any, normExam]);
    setCachedMockTests([null as any, normMock]);
    const homeMalformed = renderToString(
      React.createElement(HomePage, {
        onNavigate: noop,
        onSelectTemplate: noop,
        onOpenAuth: noop,
      })
    );
    const mockMalformed = renderToString(React.createElement(MockTestsLibraryPage, { onNavigate: noop }));
    assert.ok(homeMalformed.includes('Practice Your Exam Papers'));
    assert.ok(mockMalformed.includes('Mock Tests'));
    passed++;
    console.log('PASS [6] Normalizers & UI survive null/undefined/malformed records');
  }

  // Test 4: Server API /api/public/catalog requests supportedModes, shortName, subjects, displayOrder and returns safe arrays
  {
    resetPublicCatalogServerCacheForTests();
    const capturedQueries: Array<{ collection: string; fields: string[] }> = [];
    const mockFetch: typeof fetch = async (url, init) => {
      const urlStr = String(url);
      if (urlStr.includes('/documents/settings/platform')) {
        return new Response(JSON.stringify({ fields: { catalogVersion: { integerValue: '1' } } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const col = body?.structuredQuery?.from?.[0]?.collectionId || '';
      const fields = (body?.structuredQuery?.select?.fields || []).map((f: any) => f.fieldPath);
      capturedQueries.push({ collection: col, fields });
      if (col === 'exams') {
        return new Response(
          JSON.stringify([
            {
              document: {
                name: 'projects/omrwallah/databases/db/documents/exams/ctet',
                fields: {
                  id: { stringValue: 'ctet' },
                  slug: { stringValue: 'ctet' },
                  name: { stringValue: 'CTET' },
                  status: { stringValue: 'published' },
                  supportedModes: {
                    arrayValue: {
                      values: [{ stringValue: 'pyq' }, { stringValue: 'omr' }],
                    },
                  },
                },
              },
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (col === 'mockTests') {
        return new Response(
          JSON.stringify([
            {
              document: {
                name: 'projects/omrwallah/databases/db/documents/mockTests/m1',
                fields: {
                  id: { stringValue: 'm1' },
                  slug: { stringValue: 'm1' },
                  examSlug: { stringValue: 'ctet' },
                  status: { stringValue: 'published' },
                  publishedVersionNumber: { integerValue: '1' },
                  questionCount: { integerValue: '25' },
                },
              },
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const handler = createPublicCatalogHandler({ fetchFn: mockFetch });
    let statusCode = 0;
    let payload: any = null;
    await handler(
      { method: 'GET', query: { resource: 'catalog' }, headers: {} },
      {
        status(code) {
          statusCode = code;
          return this;
        },
        setHeader() {},
        json(body) {
          payload = body;
        },
      }
    );

    assert.equal(statusCode, 200);
    const examQuery = capturedQueries.find((q) => q.collection === 'exams');
    assert.ok(examQuery, 'exams query missing');
    for (const reqField of ['supportedModes', 'shortName', 'subjects', 'displayOrder', 'defaultMarkingCorrect', 'defaultMarkingWrong']) {
      assert.ok(examQuery.fields.includes(reqField), `exams selectFields missing ${reqField}`);
    }
    const catQuery = capturedQueries.find((q) => q.collection === 'categories');
    assert.ok(catQuery && catQuery.fields.includes('hindiName') && catQuery.fields.includes('displayOrder'), 'categories selectFields missing hindiName/displayOrder');

    const slimMock = payload?.mockTests?.[0];
    assert.ok(slimMock, 'slim mock missing from catalog payload');
    assert.equal('questions' in slimMock, false, 'slim mock must omit heavy questions array over the wire');
    assert.equal('versions' in slimMock, false, 'slim mock must omit heavy versions array over the wire');
    assert.ok(Array.isArray(slimMock.sections), 'slim mock must include sections: []');
    assert.ok(Array.isArray(slimMock.subjects), 'slim mock must include subjects: []');
    assert.equal(slimMock.questionCount, 25);
    const normalizedWireMock = normalizeMockTestRecord(slimMock);
    assert.ok(normalizedWireMock && Array.isArray(normalizedWireMock.questions) && Array.isArray(normalizedWireMock.versions));
    passed++;
    console.log('PASS [7] /api/public/catalog selects required fields, strips heavy arrays, and normalizes safely');
  }

  console.log(`\nALL ${passed}/7 SIGNED-OUT RENDER & BOUNDARY TESTS PASSED.`);
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
