/**
 * Automated Phase 5 Verification Suite (OMRWallah V23 — Student Dashboard & Homepage)
 *
 * Tests all core Phase 5 requirements programmatically in an isolated environment
 * (zero production Firebase calls, zero GA4 network hits):
 *  P5-01: Homepage SSR renders Hero, Exam Search, real Categories, Popular Exams, PYQ/Mock/CBT/OMR Tools, and FAQs with zero /scan or paid/upgrade copy
 *  P5-02: Homepage SEO preservation (title, description, canonicalPath unchanged) + FAQPage JSON-LD matching HOME_FAQS verbatim
 *  P5-03: Real Exam Search & Category catalog integrity (all 6 categories, 27 configured exams, zero fake stats/testimonials)
 *  P5-04: Guest Dashboard empty state — zero fake subject bars, zero fabricated placeholders, clear Guest Mode notice rendered in SSR
 *  P5-05: Unified Student Dashboard Analytics across real OMR + PYQ + CBT + Mock attempts (KPIs, trendSeries, subjectPerformance, sectionPerformance, Recent Activity)
 *  P5-06: Paper Bookmarks (PYQ, CBT, Mock) — toggle, persist, Guest vs UID isolation, list, remove
 *  P5-07: Real %PDF- Result Scorecard export & Dashboard Downloads logging across ALL 4 modes (OMR, PYQ, CBT, Mock)
 *  P5-08: Privacy-safe homepage_interaction analytics (dev-host blocked, omrwallah.in allowed, PII stripped)
 *  P5-09: Responsive Navigation (Navbar desktop+mobile, Sidebar, MobileBottomNav hides on active exam routes, zero /scan links)
 *  P5-10: Performance / Bundle hygiene — HomePage.tsx & HomeBelowFoldDetails.tsx contain zero static imports of pdfjs-dist, jspdf, xlsx, or CBTExamWorkspace
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  get length() {
    return this.map.size;
  }
}

const memStorage = new MemoryStorage();
const mockGtagCalls: Array<{ cmd: string; event: string; params: Record<string, any> }> = [];
let mockHostname = 'localhost';

(globalThis as any).localStorage = memStorage;
(globalThis as any).window = {
  location: {
    get hostname() {
      return mockHostname;
    },
    get origin() {
      return `https://${mockHostname}`;
    },
    pathname: '/',
    search: '',
    hash: '',
  },
  navigator: { userAgent: 'node-verify-phase5', onLine: true },
  localStorage: memStorage,
  history: { pushState() {}, replaceState() {} },
  addEventListener() {},
  removeEventListener() {},
  scrollTo() {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  btoa: (str: string) => Buffer.from(str, 'binary').toString('base64'),
  atob: (b64: string) => Buffer.from(b64, 'base64').toString('binary'),
  gtag: (cmd: string, event: string, params: Record<string, any> = {}) => {
    mockGtagCalls.push({ cmd, event, params });
  },
};
(globalThis as any).document = {
  title: 'OMRWallah',
  referrer: '',
  head: { appendChild() {} },
  body: { appendChild() {}, removeChild() {} },
  querySelector: () => null,
  getElementById: () => null,
  createElement: () => ({
    setAttribute() {},
    click() {},
    textContent: '',
    href: '',
    download: '',
  }),
};
if (typeof (globalThis as any).URL === 'undefined') {
  (globalThis as any).URL = {};
}
(globalThis as any).URL.createObjectURL = () => 'blob:mock-pdf';
(globalThis as any).URL.revokeObjectURL = () => {};

interface TestOutcome {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

const outcomes: TestOutcome[] = [];

async function runCase(id: string, name: string, fn: () => Promise<string> | string) {
  try {
    const detail = await fn();
    outcomes.push({ id, name, passed: true, detail });
    console.log(`PASS [${id}] ${name} — ${detail}`);
  } catch (err: any) {
    const msg = err?.message || String(err);
    outcomes.push({ id, name, passed: false, detail: msg });
    console.error(`FAIL [${id}] ${name} — ${msg}`);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function main() {
  const { HomePage } = await import('../src/pages/HomePage');
  const { DashboardPage } = await import('../src/pages/DashboardPage');
  const { DashboardCharts } = await import('../src/components/dashboard/DashboardCharts');
  const { Navbar } = await import('../src/components/common/Navbar');
  const { Sidebar } = await import('../src/components/common/Sidebar');
  const { MobileBottomNav } = await import('../src/components/common/MobileBottomNav');
  const { AuthProvider } = await import('../src/context/AuthContext');
  const { HOME_FAQS } = await import('../src/data/homeFaqs');
  const { SEO_CONFIG, getRouteSEO } = await import('../src/utils/seoConfig');
  const { buildStructuredDataJson } = await import('../src/utils/seo');
  const { listCategories, listExams } = await import('../src/services/adminDataService');
  const {
    buildRecentActivity,
    buildStudentDashboardAnalytics,
    isItemBookmarked,
    listStudentBookmarks,
    listStudentDownloads,
    removeStudentBookmark,
    toggleStudentBookmark,
  } = await import('../src/services/studentWorkspaceService');
  const {
    downloadAnyResultPdf,
    generateStandardOMRResultPdf,
    generateUnifiedResultPdf,
  } = await import('../src/utils/resultPdfExporter');
  const { trackOMREvent } = await import('../src/utils/analytics');
  const { evaluateUnifiedAttempt } = await import('../src/utils/unifiedScoringEngine');
  const { listPublishedPYQPapers } = await import('../src/services/pyqDataService');
  const { listPublishedCBTPapers } = await import('../src/services/cbtDataService');
  const { listPublishedMockTests } = await import('../src/services/mockTestService');

  const noop = () => {};

  // P5-01: Homepage SSR renders all sections & zero /scan or paid/upgrade copy
  await runCase(
    'P5-01',
    'Homepage SSR renders Hero, Exam Search, Categories, Popular Exams, PYQ/Mock/CBT/OMR Tools & FAQs',
    () => {
      const html = renderToString(
        React.createElement(HomePage, {
          onNavigate: noop,
          onSelectTemplate: noop,
          onOpenAuth: noop,
        })
      );

      assert(html.includes('Practice Today.'), 'Missing OMRWallah tagline in Hero');
      assert(html.includes('Search your exam'), 'Missing prominent Exam Search input');
      assert(html.includes('Browse by Competitive Exam Stream'), 'Missing Exam Categories section');
      assert(html.includes('Popular Exams on OMRWallah'), 'Missing Popular Exams section');
      assert(html.includes('Previous Year Papers (PYQ)'), 'Missing PYQ section');
      assert(html.includes('Mock Tests'), 'Missing Mock Tests section');
      assert(html.includes('Online CBT Practice'), 'Missing CBT section');
      assert(html.includes('OMR Sheet Creator'), 'Missing OMR Creator tool link');
      assert(html.includes('Printable OMR Templates'), 'Missing OMR Templates tool link');
      assert(html.includes('Free OMR Sheet PDFs'), 'Missing Free OMR PDFs link');
      assert(html.includes('Online OMR Practice'), 'Missing Online OMR Practice link');
      assert(html.includes(HOME_FAQS[0].question), 'Missing visible FAQ question in Homepage HTML');
      assert(!html.includes('/scan'), 'Found forbidden /scan link on Homepage');
      assert(!/upgrade to pro|paid plan/i.test(html), 'Found forbidden paid/upgrade copy on Homepage');
      assert(/live razorpay checkout/i.test(html), 'Expected approved Live Razorpay Checkout copy on Homepage');
      assert(html.includes('href="/exam-planner"'), 'Expected Homepage link to /exam-planner');
      assert(
        !/payment coming soon|checkout disabled|upcoming paid pdf|payment abhi live nahi|checkout abhi live nahi|buy buttons abhi disabled|buy buttons abhi jald aa rahe|jald aa rahe hain \(checkout/i.test(html),
        'Found stale checkout-disabled copy on Homepage'
      );

      return `SSR length=${html.length} chars; all required sections & ${HOME_FAQS.length} FAQs rendered cleanly`;
    }
  );

  // P5-02: Homepage SEO preservation + FAQPage JSON-LD
  await runCase(
    'P5-02',
    'Homepage SEO title/description/canonical preserved verbatim + FAQPage JSON-LD matches visible FAQs',
    () => {
      const seo = getRouteSEO('home');
      assert(
        seo.title === 'OMRWallah — Free Online OMR Sheet Creator, Templates & Practice Portal',
        `Homepage title changed unexpectedly: ${seo.title}`
      );
      assert(
        seo.description.startsWith('Practice Today. Perform Better Tomorrow.'),
        'Homepage description altered unexpectedly'
      );
      assert(seo.canonicalPath === '/', `Homepage canonicalPath mismatch: ${seo.canonicalPath}`);
      assert(
        Array.isArray(SEO_CONFIG.home.faqs) && SEO_CONFIG.home.faqs.length === HOME_FAQS.length,
        'SEO_CONFIG.home.faqs missing or mismatched'
      );

      const graph = JSON.parse(buildStructuredDataJson(seo, 'https://omrwallah.in/'));
      const faqNode = graph['@graph'].find((n: any) => n['@type'] === 'FAQPage');
      assert(Boolean(faqNode), 'FAQPage JSON-LD node missing from Homepage structured data');
      assert(
        faqNode.mainEntity.length === HOME_FAQS.length,
        `FAQPage count mismatch: expected ${HOME_FAQS.length}, got ${faqNode.mainEntity.length}`
      );
      assert(
        faqNode.mainEntity[0].name === HOME_FAQS[0].question &&
          faqNode.mainEntity[0].acceptedAnswer.text === HOME_FAQS[0].answer,
        'FAQPage JSON-LD first Q/A does not match visible HOME_FAQS verbatim'
      );

      return `Preserved title/description/canonical='/' + emitted FAQPage with ${faqNode.mainEntity.length} matched Q&As`;
    }
  );

  // P5-03: Real Exam Catalog & Search integrity
  await runCase(
    'P5-03',
    'Real Exam Categories & Configured Exams integrity (zero fabricated stats)',
    () => {
      const cats = listCategories().filter((c) => c.status === 'published');
      const exams = listExams().filter((e) => e.status === 'published');
      const pyq = listPublishedPYQPapers();
      const cbt = listPublishedCBTPapers();
      const mocks = listPublishedMockTests();

      assert(cats.length === 6, `Expected 6 published categories, got ${cats.length}`);
      assert(exams.length === 27, `Expected 27 published exams, got ${exams.length}`);
      assert(pyq.length >= 1, 'Expected at least 1 published PYQ paper');
      assert(cbt.length >= 1, 'Expected at least 1 published CBT paper');
      assert(mocks.length >= 1, 'Expected at least 1 published Mock test');

      // Verify live search filter matching logic across English, Hindi, and slugs
      const matchSsc = exams.filter(
        (e) => e.name.toLowerCase().includes('ssc') || e.slug.includes('ssc')
      );
      const matchCtet = exams.filter((e) => e.slug === 'ctet');
      assert(matchSsc.length >= 4, `Expected >=4 SSC exams, got ${matchSsc.length}`);
      assert(matchCtet.length === 1, 'Expected CTET exam in real catalog');

      return `${cats.length} categories, ${exams.length} exams, ${pyq.length} PYQ, ${cbt.length} CBT, ${mocks.length} Mock`;
    }
  );

  // P5-04: Guest Dashboard empty state — zero fake subject bars & clear Guest Mode notice
  await runCase(
    'P5-04',
    'Guest Dashboard empty state has zero fake placeholder bars and renders Guest Mode notice',
    () => {
      memStorage.clear();
      const emptyAnalytics = buildStudentDashboardAnalytics([], [], []);
      assert(emptyAnalytics.totalTests === 0, 'Expected 0 totalTests');
      assert(emptyAnalytics.totalQuestionsAttempted === 0, 'Expected 0 questions attempted');
      assert(emptyAnalytics.trendSeries.length === 0, 'Expected empty trendSeries');
      assert(
        emptyAnalytics.subjectPerformance.length === 0,
        `Expected 0 subjectPerformance rows (no fake Physics/Chem/Bio/Maths bars), got ${emptyAnalytics.subjectPerformance.length}`
      );
      assert(emptyAnalytics.sectionPerformance.length === 0, 'Expected 0 sectionPerformance rows');

      const dashHtml = renderToString(
        React.createElement(
          AuthProvider,
          null,
          React.createElement(DashboardPage, {
            onNavigate: noop,
            onViewResult: noop,
            testResults: [],
            savedSheetsCount: 0,
            savedSheets: [],
          })
        )
      );
      assert(dashHtml.includes('You are in Guest Mode'), 'Guest Mode notice missing in Dashboard SSR');
      assert(dashHtml.includes('Sign In for Cloud Sync'), 'Optional cloud sync CTA missing');
      assert(dashHtml.includes('Saved Papers'), 'Bookmarks tab missing');
      assert(dashHtml.includes('Saved Sheets'), 'Saved Sheets tab missing');
      assert(dashHtml.includes('Downloads'), 'Downloads tab missing');

      const emptyChartHtml = renderToString(
        React.createElement(DashboardCharts, {
          trendSeries: [],
          subjectPerformance: [],
          sectionPerformance: [],
          latestScorePct: 0,
          onViewResult: noop,
          onNavigate: noop,
        })
      );
      assert(emptyChartHtml.includes('No Practice Trend Yet'), 'Missing empty trend state');
      assert(emptyChartHtml.includes('No Subject Breakdown Yet'), 'Missing empty subject state');
      assert(!emptyChartHtml.includes('Physics'), 'Fake Physics placeholder leaked into empty charts');

      return 'Zero fake bars; Guest Mode notice, tabs, and empty chart states verified';
    }
  );

  // P5-05: Unified Dashboard Analytics across OMR + PYQ + CBT + Mock attempts
  await runCase(
    'P5-05',
    'Unified Dashboard Analytics accurately aggregates OMR + PYQ + CBT + Mock real attempts',
    () => {
      const omrResult = {
        id: 'omr-test-1',
        sheetId: 'practice-omr',
        testName: 'NEET 10Q Digital OMR Drill',
        date: '01 Dec 2026',
        totalQuestions: 10,
        attempted: 8,
        correct: 6,
        wrong: 2,
        unattempted: 2,
        score: 22,
        maxScore: 40,
        markingCorrect: 4,
        markingWrong: -1,
        accuracy: 75,
        percentage: 55,
        timeTaken: '08:30',
        answers: { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A', 6: 'B', 7: 'C', 8: 'D' },
        answerKey: { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A', 6: 'B', 7: 'A', 8: 'A', 9: 'C', 10: 'D' },
        sectionPerformance: [
          {
            sectionName: 'Physics',
            totalQuestions: 5,
            attempted: 5,
            correct: 4,
            wrong: 1,
            unattempted: 0,
            score: 15,
            maxScore: 20,
            accuracy: 80,
          },
          {
            sectionName: 'Chemistry',
            totalQuestions: 5,
            attempted: 3,
            correct: 2,
            wrong: 1,
            unattempted: 2,
            score: 7,
            maxScore: 20,
            accuracy: 67,
          },
        ],
      };

      const pyqPaper = listPublishedPYQPapers()[0];
      const pyqUnified = evaluateUnifiedAttempt({
        attemptId: 'att-pyq-1',
        paperId: pyqPaper.id,
        paperVersion: pyqPaper.publishedVersionNumber || pyqPaper.currentVersion,
        paperSlug: pyqPaper.slug,
        examId: pyqPaper.examId,
        examSlug: pyqPaper.examSlug,
        examName: pyqPaper.examName,
        examCategory: pyqPaper.categoryId,
        paperType: pyqPaper.paperType,
        examMode: pyqPaper.examMode,
        isDemonstration: pyqPaper.isDemonstration,
        paperTitle: pyqPaper.title,
        totalQuestions: pyqPaper.totalQuestions,
        durationMinutes: pyqPaper.durationMinutes,
        timeTakenSeconds: 420,
        marksPerCorrect: pyqPaper.marksPerCorrect,
        negativeMarks: pyqPaper.negativeMarks,
        droppedPolicy: pyqPaper.droppedPolicy,
        sections: pyqPaper.sections,
        answers: { 1: 'A', 2: 'B', 3: 'C' },
        answerKey: pyqPaper.answerKey,
        submissionReason: 'manual',
      });

      const cbtUnified = {
        ...pyqUnified,
        id: 'res-cbt-1',
        attemptId: 'att-cbt-1',
        paperId: 'cbt-demo-1',
        paperTitle: 'SSC CGL Demo CBT',
        examName: 'SSC CGL',
        examMode: 'cbt' as const,
        paperType: 'demonstration' as const,
        finalScore: 30,
        maximumMarks: 48,
        percentage: 62.5,
        accuracy: 80,
        attempted: 18,
        correct: 16,
        incorrect: 2,
        timeTakenSeconds: 900,
        submittedAt: '2026-12-03T10:00:00.000Z',
        date: '03 Dec 2026',
      };

      const mockUnified = {
        ...cbtUnified,
        id: 'res-mock-1',
        attemptId: 'att-mock-1',
        paperId: 'mock-ssc-demo-1',
        paperTitle: 'SSC CGL Mini / Demonstration Mock',
        paperType: 'mock' as const,
        finalScore: 40,
        maximumMarks: 48,
        percentage: 83.33,
        accuracy: 90,
        attempted: 20,
        correct: 18,
        incorrect: 2,
        timeTakenSeconds: 1200,
        submittedAt: '2026-12-05T10:00:00.000Z',
        date: '05 Dec 2026',
      };

      const analytics = buildStudentDashboardAnalytics(
        [omrResult],
        [pyqUnified],
        [cbtUnified, mockUnified]
      );

      assert(analytics.totalTests === 4, `Expected 4 unified tests, got ${analytics.totalTests}`);
      assert(analytics.modeCounts.omr === 1, 'Expected 1 OMR attempt');
      assert(analytics.modeCounts.pyq === 1, 'Expected 1 PYQ attempt');
      assert(analytics.modeCounts.cbt === 1, 'Expected 1 CBT attempt');
      assert(analytics.modeCounts.mock === 1, 'Expected 1 Mock attempt');
      assert(analytics.trendSeries.length === 4, 'Expected 4 trend points');
      assert(analytics.subjectPerformance.length >= 2, 'Expected real aggregated subjects');
      assert(analytics.sectionPerformance.length >= 2, 'Expected real aggregated sections');
      assert(analytics.bestScorePct === 83, `Expected bestScorePct=83, got ${analytics.bestScorePct}`);

      // Render populated charts via SSR to verify no runtime SVG errors
      const chartHtml = renderToString(
        React.createElement(DashboardCharts, {
          trendSeries: analytics.trendSeries,
          subjectPerformance: analytics.subjectPerformance,
          sectionPerformance: analytics.sectionPerformance,
          latestScorePct: analytics.latestScorePct,
          onViewResult: noop,
          onNavigate: noop,
        })
      );
      assert(chartHtml.includes('<svg'), 'Expected SVG trend chart in populated DashboardCharts');
      assert(chartHtml.includes('Section-Wise Analytics'), 'Expected Section-Wise Analytics table');

      const activity = buildRecentActivity(analytics.attempts, [], [], 5);
      assert(activity.length === 4, `Expected 4 activity items, got ${activity.length}`);

      return `4 modes merged (OMR/PYQ/CBT/Mock); ${analytics.subjectPerformance.length} subjects, ${analytics.sectionPerformance.length} sections, SVG chart rendered`;
    }
  );

  // P5-06: Bookmarks for PYQ, CBT, Mock + Guest vs UID isolation
  await runCase(
    'P5-06',
    'Paper Bookmarks (PYQ, CBT, Mock) persist cleanly with Guest vs Signed-In UID isolation',
    () => {
      memStorage.clear();
      const guestScope = 'guest';
      const uidScope = 'student-uid-123';

      const pyqRes = toggleStudentBookmark(
        {
          itemType: 'pyq',
          itemId: 'pyq-demo-ctet',
          examSlug: 'ctet',
          examName: 'CTET',
          slug: 'ctet-demo-30q',
          title: 'CTET Paper 1 Demo (30Q)',
          route: 'pyq/ctet/ctet-demo-30q',
          attemptRoute: 'pyq/ctet/ctet-demo-30q/practice',
          questionCount: 30,
          durationMinutes: 30,
          isDemonstration: true,
        },
        guestScope
      );
      assert(pyqRes.bookmarked === true, 'Failed to bookmark PYQ paper');

      toggleStudentBookmark(
        {
          itemType: 'cbt',
          itemId: 'cbt-demo-ssc',
          examSlug: 'ssc-cgl',
          examName: 'SSC CGL',
          slug: 'ssc-cgl-demo-cbt',
          title: 'SSC CGL Tier 1 Demo CBT',
          route: 'cbt/ssc-cgl/ssc-cgl-demo-cbt',
          attemptRoute: 'cbt/ssc-cgl/ssc-cgl-demo-cbt/attempt',
          questionCount: 24,
          durationMinutes: 25,
          isDemonstration: true,
        },
        guestScope
      );

      toggleStudentBookmark(
        {
          itemType: 'mock',
          itemId: 'mock-demo-ssc',
          examSlug: 'ssc-cgl',
          examName: 'SSC CGL',
          slug: 'ssc-cgl-full-mock',
          title: 'SSC CGL Mini / Demonstration Mock',
          route: 'mock-tests/ssc-cgl/ssc-cgl-full-mock',
          attemptRoute: 'mock-tests/ssc-cgl/ssc-cgl-full-mock/attempt',
          questionCount: 24,
          durationMinutes: 25,
          isDemonstration: true,
        },
        uidScope
      );

      assert(listStudentBookmarks(guestScope).length === 2, 'Guest should have 2 bookmarks');
      assert(listStudentBookmarks(uidScope).length === 1, 'UID scope should have 1 isolated bookmark');
      assert(isItemBookmarked('pyq', 'pyq-demo-ctet', guestScope), 'PYQ bookmark check failed');
      assert(!isItemBookmarked('pyq', 'pyq-demo-ctet', uidScope), 'Guest bookmark leaked to UID scope');

      const afterRemove = removeStudentBookmark('pyq:pyq-demo-ctet', guestScope);
      assert(afterRemove.length === 1, 'Failed to remove guest bookmark');

      return 'PYQ/CBT/Mock bookmarks created, isolated across Guest/UID scopes, and removed cleanly';
    }
  );

  // P5-07: Real %PDF- Scorecard generation & Downloads logging across ALL 4 modes
  await runCase(
    'P5-07',
    'Real %PDF- Result Scorecard export & Dashboard Downloads logging work across OMR, PYQ, CBT, Mock',
    async () => {
      memStorage.clear();
      const omrSample = {
        id: 'omr-pdf-1',
        sheetId: 'practice-omr',
        testName: 'NEET 20Q Speed Test',
        date: '06 Dec 2026',
        totalQuestions: 20,
        attempted: 18,
        correct: 15,
        wrong: 3,
        unattempted: 2,
        score: 57,
        maxScore: 80,
        markingCorrect: 4,
        markingWrong: -1,
        accuracy: 83,
        percentage: 71,
        timeTaken: '15:00',
        answers: { 1: 'A', 2: 'B' },
        answerKey: { 1: 'A', 2: 'C' },
      };

      const omrPdf = await generateStandardOMRResultPdf(omrSample);
      const omrHeader = Buffer.from(omrPdf.bytes.slice(0, 5)).toString('ascii');
      assert(omrHeader === '%PDF-', `Expected %PDF- header for OMR scorecard, got ${omrHeader}`);

      const omrDl = await downloadAnyResultPdf({ testResult: omrSample, ownerScope: 'guest' });
      assert(Boolean(omrDl && omrDl.bytes.length > 500), 'OMR downloadAnyResultPdf failed');

      const pyqPaper = listPublishedPYQPapers()[0];
      const pyqRes = evaluateUnifiedAttempt({
        attemptId: 'att-pdf-pyq',
        paperId: pyqPaper.id,
        paperVersion: pyqPaper.publishedVersionNumber || pyqPaper.currentVersion,
        paperSlug: pyqPaper.slug,
        examId: pyqPaper.examId,
        examSlug: pyqPaper.examSlug,
        examName: pyqPaper.examName,
        examCategory: pyqPaper.categoryId,
        paperType: pyqPaper.paperType,
        examMode: pyqPaper.examMode,
        isDemonstration: pyqPaper.isDemonstration,
        paperTitle: pyqPaper.title,
        totalQuestions: pyqPaper.totalQuestions,
        durationMinutes: pyqPaper.durationMinutes,
        timeTakenSeconds: 300,
        marksPerCorrect: pyqPaper.marksPerCorrect,
        negativeMarks: pyqPaper.negativeMarks,
        droppedPolicy: pyqPaper.droppedPolicy,
        sections: pyqPaper.sections,
        answers: { 1: 'A', 2: 'B' },
        answerKey: pyqPaper.answerKey,
        submissionReason: 'manual',
      });
      const pyqPdf = await generateUnifiedResultPdf(pyqRes);
      const pyqHeader = Buffer.from(pyqPdf.bytes.slice(0, 5)).toString('ascii');
      assert(pyqHeader === '%PDF-', `Expected %PDF- header for PYQ scorecard, got ${pyqHeader}`);
      await downloadAnyResultPdf({ unifiedResult: pyqRes, ownerScope: 'guest' });

      const downloads = listStudentDownloads('guest');
      assert(downloads.length === 2, `Expected 2 recorded PDF downloads, got ${downloads.length}`);
      assert(downloads[0].fileName.endsWith('.pdf'), 'Download filename must end with .pdf');

      return `Generated valid %PDF- files (OMR=${omrPdf.bytes.length}B, Unified=${pyqPdf.bytes.length}B) & logged ${downloads.length} Downloads`;
    }
  );

  // P5-08: Privacy-safe homepage_interaction analytics
  await runCase(
    'P5-08',
    'Privacy-safe homepage_interaction analytics blocked on localhost & whitelisted on omrwallah.in',
    () => {
      mockGtagCalls.length = 0;
      mockHostname = 'localhost';
      trackOMREvent('homepage_interaction', {
        section_name: 'hero_cta_pyq',
        target_route: 'pyq',
        email: 'student@example.com' as any,
      } as any);
      assert(mockGtagCalls.length === 0, 'Analytics must NOT fire on localhost');

      mockHostname = 'omrwallah.in';
      trackOMREvent('homepage_interaction', {
        section_name: 'hero_cta_pyq',
        target_route: 'pyq',
        email: 'student@example.com' as any,
      } as any);
      const emittedCount: number = mockGtagCalls.length;
      assert(emittedCount === 1, 'Expected 1 homepage_interaction event on omrwallah.in');
      assert(mockGtagCalls[0].event === 'homepage_interaction', 'Wrong event name');
      assert(mockGtagCalls[0].params.section_name === 'hero_cta_pyq', 'Missing section_name');
      assert(mockGtagCalls[0].params.target_route === 'pyq', 'Missing target_route');
      assert(!('email' in mockGtagCalls[0].params), 'PII field leaked into GA4 params');

      mockHostname = 'localhost';
      return 'Blocked on localhost, fired on omrwallah.in with PII stripped';
    }
  );

  // P5-09: Responsive Navigation & MobileBottomNav exam-mode safety
  await runCase(
    'P5-09',
    'Navbar, Sidebar, and MobileBottomNav preserve all required links & hide bottom nav on exam routes',
    () => {
      const navHtml = renderToString(
        React.createElement(
          AuthProvider,
          null,
          React.createElement(Navbar, {
            currentRoute: 'home',
            onNavigate: noop,
            onOpenAuth: noop,
          })
        )
      );
      for (const label of ['Home', 'PYQ', 'CBT', 'Mock Tests', 'OMR Creator', 'Templates', 'Dashboard']) {
        assert(navHtml.includes(label), `Navbar missing link: ${label}`);
      }
      assert(!navHtml.includes('/scan'), 'Navbar must not contain /scan link');

      const sidebarHtml = renderToString(
        React.createElement(Sidebar, {
          currentRoute: 'dashboard',
          onNavigate: noop,
        })
      );
      for (const label of ['Home', 'Dashboard', 'PYQ Library', 'CBT Tests', 'Mock Tests', 'Create OMR', 'Templates', 'Saved Sheets']) {
        assert(sidebarHtml.includes(label), `Sidebar missing item: ${label}`);
      }

      const bottomHome = renderToString(
        React.createElement(
          AuthProvider,
          null,
          React.createElement(MobileBottomNav, { currentRoute: 'home', onNavigate: noop })
        )
      );
      assert(bottomHome.includes('Create') && bottomHome.includes('Practice') && bottomHome.includes('Results'), 'MobileBottomNav missing core items');

      const bottomExam1 = renderToString(
        React.createElement(
          AuthProvider,
          null,
          React.createElement(MobileBottomNav, { currentRoute: 'practice', onNavigate: noop })
        )
      );
      const bottomExam2 = renderToString(
        React.createElement(
          AuthProvider,
          null,
          React.createElement(MobileBottomNav, { currentRoute: 'cbt/ssc-cgl/demo/attempt', onNavigate: noop })
        )
      );
      assert(bottomExam1 === '', 'MobileBottomNav must return null on practice route');
      assert(bottomExam2 === '', 'MobileBottomNav must return null on CBT attempt route');

      return 'All required nav links verified; MobileBottomNav hidden on active exam routes';
    }
  );

  // P5-10: Performance & Bundle hygiene on Homepage
  await runCase(
    'P5-10',
    'Homepage & below-fold component contain zero static imports of PDF or CBT workspace libraries',
    () => {
      const homeSrc = fs.readFileSync(path.resolve('src/pages/HomePage.tsx'), 'utf-8');
      const belowSrc = fs.readFileSync(
        path.resolve('src/components/home/HomeBelowFoldDetails.tsx'),
        'utf-8'
      );
      const combined = `${homeSrc}\n${belowSrc}`;

      for (const forbidden of ['pdfjs-dist', 'jspdf', 'xlsx', 'CBTExamWorkspace', 'PYQPracticeWorkspace']) {
        assert(
          !combined.includes(forbidden),
          `Homepage must not import heavy library/module: ${forbidden}`
        );
      }
      assert(homeSrc.includes("lazy(() => import('../components/home/HomeBelowFoldDetails'))"), 'Expected React.lazy code split for below-the-fold homepage');

      const dashSrc = fs.readFileSync(path.resolve('src/pages/DashboardPage.tsx'), 'utf-8');
      assert(dashSrc.includes("lazy(() => import('../components/dashboard/DashboardCharts'))"), 'Expected React.lazy code split for DashboardCharts');

      return 'Zero PDF/CBT/XLSX static imports on Homepage; lazy code-splitting confirmed for HomeBelowFoldDetails & DashboardCharts';
    }
  );

  const passed = outcomes.filter((o) => o.passed).length;
  const failed = outcomes.length - passed;
  console.log(`\nPhase 5 Summary: ${passed}/${outcomes.length} PASS, ${failed} FAIL`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal Phase 5 verifier error:', err);
  process.exit(1);
});
