/**
 * Automated Phase 4 Verification Suite (OMRWallah V23 — Mock Tests)
 *
 * Tests all core Phase 4 requirements programmatically in an isolated environment
 * (zero production Firebase calls, zero GA4 network hits):
 *  P4-01: Demo Full-Length Mock (24Q bilingual SSC) & Admin Dashboard real mock count
 *  P4-02: Creating Subject-Wise, Chapter-Wise, Topic-Wise mocks from published Question Bank + Reusing published CBT paper
 *  P4-03: Strict Pre-Publish Validation — blocks small question pool AND blocks Draft/Archived questions (never silently included)
 *  P4-04: Immutable v1 -> working draft isolation -> v2 + Scheduled Publish Window (upcoming/live/expired) + Unpublish + Archive
 *  P4-05: Public Mock Library filters (Exam, Subject, Mock Type, Search) & isolation of Drafts/Archived/Custom tests
 *  P4-06: Daily Practice generation (clearly dated, Demonstration/Sample labeled, deterministic per day, rotates across dates)
 *  P4-07: Private Custom Test generation (Exam/Subject/Topic + Difficulty Mix, published-only pool, small-pool error, Guest vs UID privacy isolation)
 *  P4-08: End-to-end Demo Full-Length Mock execution -> evaluateCBTAttempt (+2/-0.5) -> Dashboard TestResult bridge -> real %PDF- Result Scorecard
 *  P4-09: Privacy-safe mock_viewed, mock_started, mock_completed, custom_test_created analytics (dev-host blocked, prod-host whitelisted, attempt_id dedupe, zero PII)
 *  P4-10: Dynamic SEO (LearningResource JSON-LD, BreadcrumbList, noindex on empty exam hubs, /daily, /custom, /attempt) + SSR rendering of MockTestsLibraryPage & MockTestDetailPage
 */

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
    pathname: '/mock-tests',
    search: '',
    hash: '',
  },
  navigator: { userAgent: 'node-verify-phase4', onLine: true },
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
  querySelector: () => null,
  getElementById: () => null,
  createElement: () => ({ setAttribute() {}, textContent: '' }),
};

interface TestOutcome {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

const outcomes: TestOutcome[] = [];

async function runCheck(id: string, name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    outcomes.push({ id, name, passed: true, detail: 'PASS' });
  } catch (err: any) {
    outcomes.push({ id, name, passed: false, detail: err?.message || String(err) });
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const TEST_ACTOR = { uid: '7R4RBioZdZSWKR1XlBep6LKQQlv2', email: 'gig.ritik546@gmail.com' };

async function main() {
  const { DEMO_FULL_LENGTH_MOCK_ID, DEMO_FULL_LENGTH_MOCK_SLUG } = await import(
    '../src/data/demoMockTest'
  );
  const { DEMO_SSC_CBT_PAPER_ID } = await import('../src/data/demoCbtPaper');
  const { getAdminDashboardStats } = await import('../src/services/adminDataService');
  const { saveQuestion, deleteQuestion } = await import('../src/services/questionBankService');
  const { snapshotQuestionForCBTPaper } = await import('../src/services/cbtDataService');

  const {
    listAllMockTests,
    listPublishedMockTests,
    getPublishedMockTestBySlug,
    buildMockQuestionsFromFilter,
    buildMockQuestionsFromPaper,
    saveMockTestDraft,
    publishMockTest,
    unpublishMockTest,
    archiveMockTest,
    deleteDraftMockTest,
    validateMockTestBeforePublish,
    getDailyPracticeMock,
    generateCustomMockTest,
    listPrivateCustomTests,
    getPrivateCustomTestById,
    deletePrivateCustomTest,
    mockTestToCBTPaper,
    customTestToCBTPaper,
    getMockScheduleBadge,
  } = await import('../src/services/mockTestService');

  const { evaluateCBTAttempt, unifiedResultToTestResult } = await import(
    '../src/utils/unifiedScoringEngine'
  );
  const { generateUnifiedResultPdf } = await import('../src/utils/resultPdfExporter');
  const { trackEvent } = await import('../src/utils/analytics');
  const { getRouteSEO } = await import('../src/utils/seoConfig');
  const { buildStructuredDataJson, PUBLIC_SITEMAP_ROUTES } = await import('../src/utils/seo');
  const { MockTestsLibraryPage } = await import('../src/pages/mock/MockTestsLibraryPage');
  const { MockTestDetailPage } = await import('../src/pages/mock/MockTestDetailPage');

  // ---------------------------------------------------------------------------
  // P4-01: Demo Full-Length Mock & Real Admin Dashboard Stats
  // ---------------------------------------------------------------------------
  await runCheck(
    'P4-01',
    'Seeded Demonstration Full-Length Mock (24Q bilingual) & real admin stats',
    () => {
      const published = listPublishedMockTests();
      const demo = published.find((m) => m.id === DEMO_FULL_LENGTH_MOCK_ID);
      assert(demo, 'Seeded Demo Full-Length Mock missing from published mocks');
      assert(demo.slug === DEMO_FULL_LENGTH_MOCK_SLUG, 'Unexpected demo mock slug');
      assert(demo.mockType === 'full_length', 'Demo mock must have mockType = full_length');
      assert(demo.isDemonstration === true, 'Demo mock must have isDemonstration = true');
      assert(
        demo.title.toLowerCase().includes('demonstration'),
        'Demo mock title must clearly state Demonstration'
      );
      assert(demo.questions.length === 24, `Expected 24 questions, got ${demo.questions.length}`);
      assert(demo.sections.length === 4, `Expected 4 sections, got ${demo.sections.length}`);
      assert(demo.totalMarks === 48, `Expected 48 marks, got ${demo.totalMarks}`);

      const stats = getAdminDashboardStats();
      assert(stats.mockTests >= 1, `Expected stats.mockTests >= 1, got ${stats.mockTests}`);
    }
  );

  // ---------------------------------------------------------------------------
  // P4-02: Create Subject-Wise, Chapter-Wise, Topic-Wise Mocks & Reuse CBT Paper
  // ---------------------------------------------------------------------------
  let subjectMockId = '';
  await runCheck(
    'P4-02',
    'Create Subject-Wise, Chapter-Wise, Topic-Wise mocks + Reuse Published CBT Paper',
    () => {
      // 1. Subject-Wise Mock (Quantitative Aptitude — 6 questions in seeded bank)
      const quantBuilt = buildMockQuestionsFromFilter({
        filter: { examId: 'exam-ssc-cgl', subjects: ['Quantitative Aptitude'] },
        count: 6,
        marksPerCorrect: 2,
        negativeMarks: -0.5,
      });
      assert(
        quantBuilt.questions.length === 6,
        `Expected 6 Quantitative Aptitude questions, got ${quantBuilt.questions.length}`
      );
      const quantDraft = saveMockTestDraft(
        {
          title: 'SSC CGL Quantitative Aptitude Subject-Wise Mock (6Q)',
          hindiTitle: 'एसएससी सीजीएल मात्रात्मक अभिरुचि विषयवार मॉक',
          englishTitle: 'SSC CGL Quantitative Aptitude Subject-Wise Mock (6Q)',
          mockType: 'subject_wise',
          categoryId: 'cat-ssc',
          examId: 'exam-ssc-cgl',
          examSlug: 'ssc-cgl',
          examName: 'SSC CGL',
          subjects: ['Quantitative Aptitude'],
          chapters: [],
          topics: [],
          sourceMode: 'question_bank_filter',
          questionCount: 6,
          totalMarks: 12,
          durationMinutes: 10,
          marksPerCorrect: 2,
          negativeMarks: -0.5,
          droppedPolicy: 'bonus_all',
          language: 'Bilingual',
          examMode: 'cbt',
          sections: quantBuilt.sections,
          instructions: ['Subject-wise drill for Quantitative Aptitude.'],
          visibilityMode: 'always',
          isDemonstration: true,
          officialSourceUrl: 'https://ssc.gov.in/',
          sourceAttribution: 'Demonstration / Sample — Subject-wise mock.',
          questions: quantBuilt.questions,
          slug: 'ssc-cgl-quant-subject-wise-6q',
          seoTitle: 'SSC CGL Quant Subject-Wise Mock | OMRWallah',
          metaDescription: 'Free SSC CGL Quantitative Aptitude subject-wise mock test.',
          tags: ['SSC CGL', 'Quantitative Aptitude', 'Subject-Wise'],
          canonicalPath: '/mock-tests/ssc-cgl/ssc-cgl-quant-subject-wise-6q',
        },
        TEST_ACTOR
      );
      const pubQuant = publishMockTest(quantDraft.id, TEST_ACTOR);
      assert(
        pubQuant.ok && pubQuant.mock?.status === 'published',
        `Subject-wise mock publish failed: ${pubQuant.validation.errors.join('; ')}`
      );
      subjectMockId = quantDraft.id;

      // 2. Chapter-Wise & Topic-Wise Mock from published bank
      const sampleTopic = quantBuilt.questions[0].topic;
      const sampleChapter = quantBuilt.questions[0].chapter;
      const topicBuilt = buildMockQuestionsFromFilter({
        filter: { examId: 'exam-ssc-cgl', chapters: [sampleChapter], topics: [sampleTopic] },
        count: 1,
        marksPerCorrect: 2,
        negativeMarks: -0.5,
      });
      assert(topicBuilt.questions.length === 1, 'Expected 1 matching topic question');

      // 3. Reuse Published CBT Paper
      const reused = buildMockQuestionsFromPaper(DEMO_SSC_CBT_PAPER_ID);
      assert(reused.ok && reused.questions.length === 24, 'CBT paper reuse must return 24 questions');
      assert(reused.sections.length === 4, 'CBT paper reuse must preserve 4 sections');
    }
  );

  // ---------------------------------------------------------------------------
  // P4-03: Strict Pre-Publish Validation (Small Pool + Draft/Archived Blocked)
  // ---------------------------------------------------------------------------
  await runCheck(
    'P4-03',
    'Validation blocks small published pool AND Draft/Archived questions (never silently included)',
    () => {
      // Case A: Small pool — configured for 50 questions, only 6 attached
      const quantBuilt = buildMockQuestionsFromFilter({
        filter: { examId: 'exam-ssc-cgl', subjects: ['Quantitative Aptitude'] },
        count: 50,
        marksPerCorrect: 2,
        negativeMarks: -0.5,
      });
      assert(
        quantBuilt.questions.length === 6,
        'Filter should only return 6 available published quant questions'
      );

      const smallPoolDraft = saveMockTestDraft(
        {
          title: 'Oversized Mock (50Q Requested)',
          hindiTitle: '',
          englishTitle: 'Oversized Mock',
          mockType: 'subject_wise',
          categoryId: 'cat-ssc',
          examId: 'exam-ssc-cgl',
          examSlug: 'ssc-cgl',
          examName: 'SSC CGL',
          subjects: ['Quantitative Aptitude'],
          chapters: [],
          topics: [],
          sourceMode: 'question_bank_filter',
          questionCount: 50,
          totalMarks: 100,
          durationMinutes: 45,
          marksPerCorrect: 2,
          negativeMarks: -0.5,
          droppedPolicy: 'bonus_all',
          language: 'Bilingual',
          examMode: 'cbt',
          sections: quantBuilt.sections,
          instructions: ['Test'],
          visibilityMode: 'always',
          isDemonstration: true,
          officialSourceUrl: '',
          sourceAttribution: 'Demonstration / Sample',
          questions: quantBuilt.questions,
          slug: 'oversized-mock-50q',
          seoTitle: 'Oversized Mock',
          metaDescription: 'Test',
          tags: [],
          canonicalPath: '/mock-tests/ssc-cgl/oversized-mock-50q',
        },
        TEST_ACTOR
      );

      const smallPoolPub = publishMockTest(smallPoolDraft.id, TEST_ACTOR);
      assert(!smallPoolPub.ok, 'Publish MUST fail when attached/pool count < questionCount');
      assert(
        smallPoolPub.validation.errors.some((e) =>
          e.toLowerCase().includes('insufficient published question pool')
        ),
        `Expected insufficient pool error, got: ${smallPoolPub.validation.errors.join('; ')}`
      );
      deleteDraftMockTest(smallPoolDraft.id, TEST_ACTOR);

      // Case B: Draft & Archived Question Bank items MUST be blocked
      const draftQ = saveQuestion(
        {
          categoryId: 'cat-ssc',
          examId: 'exam-ssc-cgl',
          examName: 'SSC CGL',
          subject: 'General Awareness',
          chapter: 'Draft Chapter',
          topic: 'Draft Topic',
          questionType: 'single_correct',
          questionEn: 'Draft question that must never be published in a mock?',
          questionHi: '',
          options: [
            { label: 'A', textEn: 'Option A', textHi: '' },
            { label: 'B', textEn: 'Option B', textHi: '' },
            { label: 'C', textEn: 'Option C', textHi: '' },
            { label: 'D', textEn: 'Option D', textHi: '' },
          ],
          correctAnswers: ['A'],
          explanationEn: 'Draft explanation',
          explanationHi: '',
          difficulty: 'Easy',
          marks: 2,
          negativeMarks: -0.5,
          tags: ['test'],
          sourceReference: 'Test',
          status: 'draft',
          isDemonstration: true,
        },
        TEST_ACTOR
      );

      const archivedQ = saveQuestion(
        {
          categoryId: 'cat-ssc',
          examId: 'exam-ssc-cgl',
          examName: 'SSC CGL',
          subject: 'General Awareness',
          chapter: 'Archived Chapter',
          topic: 'Archived Topic',
          questionType: 'single_correct',
          questionEn: 'Archived question that must never be published in a mock?',
          questionHi: '',
          options: [
            { label: 'A', textEn: 'Option A', textHi: '' },
            { label: 'B', textEn: 'Option B', textHi: '' },
            { label: 'C', textEn: 'Option C', textHi: '' },
            { label: 'D', textEn: 'Option D', textHi: '' },
          ],
          correctAnswers: ['B'],
          explanationEn: 'Archived explanation',
          explanationHi: '',
          difficulty: 'Medium',
          marks: 2,
          negativeMarks: -0.5,
          tags: ['test'],
          sourceReference: 'Test',
          status: 'archived',
          isDemonstration: true,
        },
        TEST_ACTOR
      );

      // Confirm buildMockQuestionsFromFilter NEVER pulls draft/archived questions
      const filterResult = buildMockQuestionsFromFilter({
        filter: { examId: 'exam-ssc-cgl', subjects: ['General Awareness'] },
        count: 100,
        marksPerCorrect: 2,
        negativeMarks: -0.5,
      });
      assert(
        !filterResult.questions.some(
          (q) => q.sourceQuestionId === draftQ.id || q.sourceQuestionId === archivedQ.id
        ),
        'buildMockQuestionsFromFilter must NEVER include Draft or Archived questions'
      );

      // Even if a draft/archived snapshot is explicitly attached, validateMockTestBeforePublish MUST block
      const contaminatedDraft = saveMockTestDraft(
        {
          title: 'Contaminated Mock with Draft & Archived Qs',
          hindiTitle: '',
          englishTitle: 'Contaminated Mock',
          mockType: 'topic_wise',
          categoryId: 'cat-ssc',
          examId: 'exam-ssc-cgl',
          examSlug: 'ssc-cgl',
          examName: 'SSC CGL',
          subjects: ['General Awareness'],
          chapters: [],
          topics: [],
          sourceMode: 'question_bank_manual',
          questionCount: 2,
          totalMarks: 4,
          durationMinutes: 5,
          marksPerCorrect: 2,
          negativeMarks: -0.5,
          droppedPolicy: 'bonus_all',
          language: 'English',
          examMode: 'cbt',
          sections: [
            {
              id: 'sec-1',
              name: 'General Awareness',
              subject: 'General Awareness',
              startQ: 1,
              endQ: 2,
              marksPerCorrect: 2,
              negativeMarks: -0.5,
            },
          ],
          instructions: ['Test'],
          visibilityMode: 'always',
          isDemonstration: true,
          officialSourceUrl: '',
          sourceAttribution: 'Demonstration / Sample',
          questions: [
            snapshotQuestionForCBTPaper(draftQ, 1, 'sec-1'),
            snapshotQuestionForCBTPaper(archivedQ, 2, 'sec-1'),
          ],
          slug: 'contaminated-mock',
          seoTitle: 'Contaminated Mock',
          metaDescription: 'Test',
          tags: [],
          canonicalPath: '/mock-tests/ssc-cgl/contaminated-mock',
        },
        TEST_ACTOR
      );

      const val = validateMockTestBeforePublish(contaminatedDraft);
      assert(!val.valid, 'Validation MUST fail when Draft/Archived questions are referenced');
      assert(
        val.nonPublishedQuestionIds.includes(draftQ.id) &&
          val.nonPublishedQuestionIds.includes(archivedQ.id),
        'Both Draft and Archived question IDs must be flagged in nonPublishedQuestionIds'
      );
      const blockedPub = publishMockTest(contaminatedDraft.id, TEST_ACTOR);
      assert(!blockedPub.ok, 'publishMockTest must refuse to publish Draft/Archived questions');

      // Cleanup
      deleteDraftMockTest(contaminatedDraft.id, TEST_ACTOR);
      deleteQuestion(draftQ.id, TEST_ACTOR);
      deleteQuestion(archivedQ.id, TEST_ACTOR);
    }
  );

  // ---------------------------------------------------------------------------
  // P4-04: Immutable v1/v2, Scheduled Publish Window, Unpublish & Archive
  // ---------------------------------------------------------------------------
  await runCheck(
    'P4-04',
    'Immutable v1 -> safe edit -> v2, Scheduled Publish Window (upcoming/live/expired), Unpublish & Archive',
    () => {
      const existing = listAllMockTests().find((m) => m.id === subjectMockId)!;
      assert(existing.currentVersion === 1, 'Subject mock should start at v1');

      // Working draft edit must NOT change live published v1 title until re-published
      saveMockTestDraft(
        {
          ...existing,
          title: 'SSC CGL Quant v2 Working Title (Unpublished Edit)',
          visibilityMode: 'scheduled',
          publishWindowStart: '2026-01-01T00:00:00.000Z',
          publishWindowEnd: '2026-12-31T23:59:59.000Z',
        },
        TEST_ACTOR
      );
      const liveStillV1 = getPublishedMockTestBySlug('ssc-cgl', existing.slug);
      assert(
        liveStillV1?.title === 'SSC CGL Quantitative Aptitude Subject-Wise Mock (6Q)',
        'Live v1 title must remain immutable while working draft is edited'
      );

      // Publish v2 with scheduled window
      const pubV2 = publishMockTest(subjectMockId, TEST_ACTOR);
      assert(pubV2.ok && pubV2.mock?.currentVersion === 2, 'Expected immutable v2');

      // Check schedule visibility: before window (2025), inside window (2026-06-15), after window (2027)
      const beforeMs = Date.parse('2025-12-01T00:00:00.000Z');
      const insideMs = Date.parse('2026-06-15T12:00:00.000Z');
      const afterMs = Date.parse('2027-02-01T00:00:00.000Z');

      assert(
        getPublishedMockTestBySlug('ssc-cgl', existing.slug, beforeMs) === null,
        'Upcoming scheduled mock must NOT be publicly visible before start time'
      );
      assert(
        getMockScheduleBadge(pubV2.mock!, beforeMs) === 'upcoming',
        'Schedule badge before start should be upcoming'
      );
      assert(
        getPublishedMockTestBySlug('ssc-cgl', existing.slug, insideMs) !== null,
        'Active scheduled mock MUST be publicly visible inside window'
      );
      assert(
        getMockScheduleBadge(pubV2.mock!, insideMs) === 'live_window',
        'Schedule badge inside window should be live_window'
      );
      assert(
        getPublishedMockTestBySlug('ssc-cgl', existing.slug, afterMs) === null,
        'Expired scheduled mock must NOT be publicly visible after end time'
      );
      assert(
        getMockScheduleBadge(pubV2.mock!, afterMs) === 'expired',
        'Schedule badge after end should be expired'
      );

      // Unpublish hides publicly
      unpublishMockTest(subjectMockId, TEST_ACTOR);
      assert(
        getPublishedMockTestBySlug('ssc-cgl', existing.slug, insideMs) === null,
        'Unpublished mock must be hidden from public library'
      );

      // Hard-delete blocked on versioned mock
      const delRes = deleteDraftMockTest(subjectMockId, TEST_ACTOR);
      assert(!delRes.ok, 'Versioned mock must NOT be hard-deleted');

      // Archive preserves snapshots & stays hidden publicly
      const archived = archiveMockTest(subjectMockId, TEST_ACTOR);
      assert(archived?.status === 'archived' && archived.versions.length === 2, 'Archive must preserve v1/v2');
      assert(
        getPublishedMockTestBySlug('ssc-cgl', existing.slug, insideMs) === null,
        'Archived mock must be hidden publicly'
      );
    }
  );

  // ---------------------------------------------------------------------------
  // P4-05: Public Mock Library Filters & Isolation
  // ---------------------------------------------------------------------------
  await runCheck(
    'P4-05',
    'Public Mock Library filters (Exam, Subject, Mock Type, Search) & isolation of Drafts/Archived',
    () => {
      const byExam = listPublishedMockTests({ examSlug: 'ssc-cgl' });
      assert(byExam.length >= 1, 'Expected at least 1 published SSC CGL mock');
      assert(
        byExam.every((m) => m.status === 'published' && m.examSlug === 'ssc-cgl'),
        'Exam filter must return only published SSC CGL mocks'
      );

      const byType = listPublishedMockTests({ mockType: 'full_length' });
      assert(byType.some((m) => m.id === DEMO_FULL_LENGTH_MOCK_ID), 'Full-length filter missed demo mock');

      const bySubject = listPublishedMockTests({ subject: 'Quantitative Aptitude' });
      assert(bySubject.length >= 1, 'Subject filter failed to match Quantitative Aptitude');

      const bySearch = listPublishedMockTests({ search: 'Full-Length Mock' });
      assert(bySearch.length >= 1, 'Search filter failed to match demo full-length mock');

      const emptyExam = listPublishedMockTests({ examSlug: 'upsc-cse' });
      assert(emptyExam.length === 0, 'Empty exam should return 0 published mocks');
    }
  );

  // ---------------------------------------------------------------------------
  // P4-06: Daily Practice Generation & Multi-Day Rotation
  // ---------------------------------------------------------------------------
  await runCheck(
    'P4-06',
    'Daily Practice Test — clearly dated, Demonstration/Sample labeled, deterministic per day & rotates across days',
    () => {
      const day1 = new Date(2026, 11, 7, 10, 0, 0); // 07 Dec 2026
      const day2 = new Date(2026, 11, 8, 10, 0, 0); // 08 Dec 2026

      const daily1A = getDailyPracticeMock(day1);
      const daily1B = getDailyPracticeMock(day1);
      const daily2 = getDailyPracticeMock(day2);

      assert(daily1A && daily1B && daily2, 'Daily practice must generate cleanly from published Question Bank');
      assert(
        daily1A.mock.title.includes('Daily Practice — 07 Dec 2026'),
        `Daily title must be clearly dated, got: ${daily1A.mock.title}`
      );
      assert(
        daily1A.mock.isDemonstration && daily1A.mock.title.includes('Demonstration / Sample'),
        'Daily Practice using demo questions must carry Demonstration / Sample label'
      );
      assert(
        daily1A.mock.questions.length === 8,
        `Expected 8 questions in Daily Practice, got ${daily1A.mock.questions.length}`
      );

      const ids1A = daily1A.mock.questions.map((q) => q.sourceQuestionId).join(',');
      const ids1B = daily1B.mock.questions.map((q) => q.sourceQuestionId).join(',');
      const ids2 = daily2.mock.questions.map((q) => q.sourceQuestionId).join(',');

      assert(ids1A === ids1B, 'Daily Practice must be deterministic within the same calendar day');
      assert(ids1A !== ids2, 'Daily Practice must rotate question selection across different dates');
    }
  );

  // ---------------------------------------------------------------------------
  // P4-07: Private Student Custom Test Generation & Privacy Isolation
  // ---------------------------------------------------------------------------
  await runCheck(
    'P4-07',
    'Custom Test generation (Exam/Subject/Difficulty Mix), small-pool guard & strict Guest/UID privacy isolation',
    () => {
      // Oversized request returns clear error
      const tooLarge = generateCustomMockTest({
        ownerScope: 'guest',
        examId: 'exam-ssc-cgl',
        subjects: ['Quantitative Aptitude'],
        topics: [],
        difficultyMix: { Easy: 50, Medium: 30, Hard: 20 },
        questionCount: 25,
        durationMinutes: 30,
      });
      assert(!tooLarge.ok && tooLarge.availableCount === 6, 'Oversized custom test should fail with availableCount=6');

      // Valid Guest Custom Test
      const guestGen = generateCustomMockTest({
        ownerScope: 'guest',
        title: 'Guest Mixed Custom Drill',
        examId: 'exam-ssc-cgl',
        subjects: ['Quantitative Aptitude', 'English Comprehension'],
        topics: [],
        difficultyMix: { Easy: 50, Medium: 25, Hard: 25 },
        questionCount: 8,
        durationMinutes: 12,
      });
      assert(guestGen.ok && guestGen.customTest, `Guest custom test failed: ${guestGen.error}`);
      assert(guestGen.customTest.questionCount === 8, 'Expected 8 questions in guest custom test');
      assert(guestGen.customTest.isDemonstration === true, 'Demo-sourced custom test must be marked Demonstration');

      // Valid Signed-In UID Custom Test
      const uidGen = generateCustomMockTest({
        ownerScope: 'uid_student_alpha',
        title: 'Student Alpha Private Custom Test',
        examId: 'exam-ssc-cgl',
        subjects: ['General Awareness'],
        topics: [],
        difficultyMix: { Easy: 34, Medium: 33, Hard: 33 },
        questionCount: 4,
        durationMinutes: 8,
      });
      assert(uidGen.ok && uidGen.customTest, `UID custom test failed: ${uidGen.error}`);

      // Strict Privacy Isolation: Guest cannot see Student Alpha's custom test and vice-versa
      assert(
        getPrivateCustomTestById(uidGen.customTest.id, 'guest') === null,
        'Guest scope must NOT read a signed-in user private custom test'
      );
      assert(
        getPrivateCustomTestById(guestGen.customTest.id, 'uid_student_alpha') === null,
        'Signed-in user must NOT read guest custom test'
      );
      assert(
        listPrivateCustomTests('uid_student_alpha').length === 1,
        'Student Alpha should see exactly 1 private custom test'
      );

      // Custom Tests NEVER appear in public Mock Library
      const allPublicIds = new Set(listPublishedMockTests().map((m) => m.id));
      assert(
        !allPublicIds.has(guestGen.customTest.id) && !allPublicIds.has(uidGen.customTest.id),
        'Private Custom Tests must NEVER appear in public Mock Library'
      );

      // Adapter to CBT Paper works cleanly
      const adaptedCustom = customTestToCBTPaper(guestGen.customTest);
      assert(adaptedCustom.questions.length === 8, 'customTestToCBTPaper must preserve all 8 questions');

      // Cleanup
      assert(deletePrivateCustomTest(guestGen.customTest.id, 'guest'), 'Guest custom test delete failed');
      assert(deletePrivateCustomTest(uidGen.customTest.id, 'uid_student_alpha'), 'UID custom test delete failed');
    }
  );

  // ---------------------------------------------------------------------------
  // P4-08: End-to-End Demo Full-Length Mock Execution, Scoring & PDF Export
  // ---------------------------------------------------------------------------
  await runCheck(
    'P4-08',
    'End-to-end Demo Full-Length Mock -> Unified Scoring Engine (+2/-0.5) -> Dashboard Bridge -> Real PDF Scorecard',
    async () => {
      const demo = getPublishedMockTestBySlug('ssc-cgl', DEMO_FULL_LENGTH_MOCK_SLUG)!;
      assert(demo, 'Demo full-length mock not found');
      const cbtPaper = mockTestToCBTPaper(demo);

      // Simulate student answering first 10 correctly, next 4 wrongly, leaving 10 unattempted
      const answers: Record<number, string> = {};
      cbtPaper.questions.forEach((q, idx) => {
        if (idx < 10) {
          answers[q.questionNo] = q.correctAnswers.join(',');
        } else if (idx < 14) {
          const wrongOpt = q.options.find((o) => !q.correctAnswers.includes(o.label))!.label;
          answers[q.questionNo] = wrongOpt;
        }
      });

      const evaluated = evaluateCBTAttempt({
        paper: cbtPaper,
        answers,
        timeTakenSeconds: 540,
        attemptId: 'att_mock_demo_001',
      });

      // 10 * (+2) + 4 * (-0.5) = 20 - 2 = 18.0
      assert(evaluated.correct === 10, `Expected 10 correct, got ${evaluated.correct}`);
      assert(evaluated.incorrect === 4, `Expected 4 incorrect, got ${evaluated.incorrect}`);
      assert(evaluated.unattempted === 10, `Expected 10 unattempted, got ${evaluated.unattempted}`);
      assert(evaluated.finalScore === 18, `Expected finalScore 18, got ${evaluated.finalScore}`);
      assert(evaluated.maximumMarks === 48, `Expected maximumMarks 48, got ${evaluated.maximumMarks}`);
      assert(evaluated.sectionPerformance.length === 4, 'Expected 4 section breakdowns');

      // Zero-answer safety check
      const zeroEval = evaluateCBTAttempt({
        paper: cbtPaper,
        answers: {},
        timeTakenSeconds: 30,
        attemptId: 'att_mock_zero_001',
      });
      assert(
        zeroEval.finalScore === 0 && zeroEval.accuracy === 0,
        'Zero-answer attempt must yield 0 score & 0 accuracy'
      );

      // Dashboard TestResult bridge
      const dashboardRec = unifiedResultToTestResult(evaluated);
      assert(
        dashboardRec.score === 18 && dashboardRec.maxScore === 48,
        'Dashboard TestResult bridge score mismatch'
      );

      // Generate real PDF via jsPDF
      const { bytes, fileName } = await generateUnifiedResultPdf(evaluated);
      const header = Buffer.from(bytes.slice(0, 5)).toString('ascii');
      assert(header === '%PDF-', `Expected valid %PDF- header, got "${header}"`);
      assert(bytes.byteLength > 2000, `Unexpected tiny PDF size: ${bytes.byteLength}`);
      assert(fileName.endsWith('.pdf'), `Expected .pdf filename, got "${fileName}"`);
    }
  );

  // ---------------------------------------------------------------------------
  // P4-09: Privacy-Safe Phase 4 Analytics (Host-Gated, Whitelisted, Deduped)
  // ---------------------------------------------------------------------------
  await runCheck(
    'P4-09',
    'Privacy-safe mock_viewed, mock_started, mock_completed, custom_test_created analytics (dev-blocked, prod-emitted, deduped)',
    () => {
      mockGtagCalls.length = 0;

      // 1. Blocked on localhost (dev host)
      mockHostname = 'localhost';
      trackEvent('mock_viewed', { exam_slug: 'ssc-cgl', mock_type: 'full_length' });
      trackEvent('mock_started', { exam_slug: 'ssc-cgl', mock_type: 'full_length' });
      trackEvent('custom_test_created', { exam_slug: 'ssc-cgl', mock_type: 'custom', subject_count: 2 });
      trackEvent('mock_completed', { exam_slug: 'ssc-cgl', mock_type: 'full_length', attempt_id: 'att_p4_dev' });
      assert(mockGtagCalls.length === 0, `Dev host must emit 0 GA4 events, emitted ${mockGtagCalls.length}`);

      // 2. Emitted cleanly on production host with PII stripped & attempt_id deduped
      mockHostname = 'omrwallah.in';
      const unsafePayload = {
        exam_slug: 'ssc-cgl',
        mock_type: 'full_length',
        email: 'leak@example.com', // MUST be stripped by whitelist at runtime
      } as unknown as Record<string, string | number | boolean>;
      trackEvent('mock_viewed', unsafePayload);
      trackEvent('mock_started', {
        exam_slug: 'ssc-cgl',
        mock_type: 'full_length',
        question_count: 24,
      });
      trackEvent('custom_test_created', {
        exam_slug: 'ssc-cgl',
        mock_type: 'custom',
        subject_count: 2,
        difficulty_mix: '34/33/33',
      });
      trackEvent('mock_completed', {
        exam_slug: 'ssc-cgl',
        mock_type: 'full_length',
        attempt_id: 'att_p4_prod_1',
        accuracy_pct: 71,
      });
      // Duplicate completion with same attempt_id MUST be ignored
      trackEvent('mock_completed', {
        exam_slug: 'ssc-cgl',
        mock_type: 'full_length',
        attempt_id: 'att_p4_prod_1',
        accuracy_pct: 71,
      });

      const emittedCount: number = mockGtagCalls.length;
      assert(emittedCount === 4, `Expected exactly 4 prod events (with 1 deduped), got ${emittedCount}`);
      assert(
        !('email' in mockGtagCalls[0].params),
        'Non-whitelisted PII parameter (email) must be stripped'
      );
      assert(
        mockGtagCalls[2].event === 'custom_test_created' &&
          mockGtagCalls[2].params.difficulty_mix === '34/33/33',
        'custom_test_created must preserve whitelisted difficulty_mix'
      );

      mockHostname = 'localhost';
    }
  );

  // ---------------------------------------------------------------------------
  // P4-10: Dynamic Phase 4 SEO, Sitemap & SSR Rendering
  // ---------------------------------------------------------------------------
  await runCheck(
    'P4-10',
    'Dynamic Mock Tests SEO (LearningResource JSON-LD, BreadcrumbList, noindex guards) + SSR rendering',
    () => {
      // Static sitemap entries present
      assert(
        PUBLIC_SITEMAP_ROUTES.some((r) => r.path === '/mock-tests'),
        '/mock-tests missing from PUBLIC_SITEMAP_ROUTES'
      );
      assert(
        PUBLIC_SITEMAP_ROUTES.some((r) => r.path === `/mock-tests/ssc-cgl/${DEMO_FULL_LENGTH_MOCK_SLUG}`),
        'Demo mock detail route missing from PUBLIC_SITEMAP_ROUTES'
      );

      // Library SEO
      const libSeo = getRouteSEO('mock-tests');
      assert(!libSeo.noindex && libSeo.canonicalPath === '/mock-tests', 'Library SEO should be indexable');

      // Populated exam hub vs empty exam hub
      const sscHubSeo = getRouteSEO('mock-tests/ssc-cgl');
      assert(!sscHubSeo.noindex, 'Populated SSC CGL mock hub should be indexable');
      const emptyHubSeo = getRouteSEO('mock-tests/upsc-cse');
      assert(emptyHubSeo.noindex === true, 'Empty exam mock hub MUST be noindex');

      // Daily, Custom & Attempt routes MUST be noindex
      assert(getRouteSEO('mock-tests/daily').noindex === true, '/mock-tests/daily MUST be noindex');
      assert(getRouteSEO('mock-tests/custom').noindex === true, '/mock-tests/custom MUST be noindex');
      assert(
        getRouteSEO(`mock-tests/ssc-cgl/${DEMO_FULL_LENGTH_MOCK_SLUG}/attempt`).noindex === true,
        'Mock attempt route MUST be noindex'
      );

      // Detail SEO + LearningResource & BreadcrumbList JSON-LD
      const detailSeo = getRouteSEO(`mock-tests/ssc-cgl/${DEMO_FULL_LENGTH_MOCK_SLUG}`);
      assert(!detailSeo.noindex && detailSeo.learningResource, 'Detail page must emit LearningResource');
      const jsonLd = buildStructuredDataJson(
        detailSeo,
        `https://omrwallah.in/mock-tests/ssc-cgl/${DEMO_FULL_LENGTH_MOCK_SLUG}`
      );
      assert(jsonLd.includes('"LearningResource"'), 'JSON-LD missing LearningResource');
      assert(jsonLd.includes('"BreadcrumbList"'), 'JSON-LD missing BreadcrumbList');

      // SSR Rendering Check
      const libHtml = renderToString(
        React.createElement(MockTestsLibraryPage, { onNavigate: () => {} })
      );
      assert(
        libHtml.includes('Free Online Mock Tests') && libHtml.includes('Daily Practice'),
        'MockTestsLibraryPage SSR output missing expected headings'
      );

      const detailHtml = renderToString(
        React.createElement(MockTestDetailPage, {
          examSlug: 'ssc-cgl',
          mockSlug: DEMO_FULL_LENGTH_MOCK_SLUG,
          onNavigate: () => {},
        })
      );
      assert(
        detailHtml.includes('Start Free Mock Test') && detailHtml.includes('Demonstration / Sample'),
        'MockTestDetailPage SSR output missing expected CTA or Demonstration notice'
      );
    }
  );

  // Summary output
  console.log('\n=== OMRWallah V23 — Phase 4 Automated Verification ===');
  let passedCount = 0;
  for (const o of outcomes) {
    const badge = o.passed ? 'PASS' : 'FAIL';
    if (o.passed) passedCount++;
    console.log(`[${badge}] ${o.id}: ${o.name}${o.passed ? '' : ` -> ${o.detail}`}`);
  }
  console.log(`\nPhase 4 Summary: ${passedCount}/${outcomes.length} checks passed.\n`);
  if (passedCount !== outcomes.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Phase 4 verification crashed:', err);
  process.exit(1);
});
