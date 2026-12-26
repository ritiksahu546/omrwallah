/**
 * Automated Phase 3 Verification Suite (OMRWallah V23 — CBT Platform & Central Question Bank)
 *
 * Tests all core Phase 3 requirements programmatically in an isolated environment
 * (zero production Firebase calls, zero GA4 network hits):
 *  P3-01: Demo SSC-style 24Q bilingual CBT paper & seed Question Bank integrity
 *  P3-02: Central Question Bank CRUD, search/filters, and safe-edit isolation (editing/deleting bank Q never mutates published CBT paper)
 *  P3-03: Bulk Import valid CSV -> mandatory preview -> commit strictly as draft -> rollback last batch removes imported drafts
 *  P3-04: Bulk Import invalid CSV + duplicates -> exact rowNumber error report, partial import (valid rows only), zero invalid rows saved
 *  P3-05: Excel (.xlsx), JSON, and Structured Plain Text import + downloadable templates for both Questions & Answer Keys
 *  P3-06: Building a CBT paper from Question Bank + manual entry + validation blocking empty/invalid papers + immutable v1 -> safe edit -> v2 -> unpublish -> archive
 *  P3-07: CBT Examination state machine: 5-state palette transitions, bilingual coverage, refresh/resume wall-clock deadlineAt preservation, completed-attempt guard
 *  P3-08: Unified Scoring Engine reuse via evaluateCBTAttempt (partial submit +2/-0.5, zero-answer safety, multiple_correct exact-set scoring, section/subject breakdown, Dashboard TestResult bridge, real %PDF- Result Scorecard via jsPDF)
 *  P3-09: Privacy-safe cbt_viewed, cbt_started, cbt_completed analytics (dev-host blocked, prod-host whitelisted params, permanent attempt_id dedupe, zero PII)
 *  P3-10: Dynamic SEO (LearningResource JSON-LD, BreadcrumbList, noindex on empty CBT exam hubs & attempt/practice routes) + SSR rendering of CBTLibraryPage and CBTPaperDetailPage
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
    pathname: '/cbt',
    search: '',
    hash: '',
  },
  navigator: { userAgent: 'node-verify-phase3', onLine: true },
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
  const {
    DEMO_SSC_CBT_PAPER_ID,
    DEMO_SSC_CBT_PAPER_RECORD,
    DEMO_SSC_CBT_PAPER_SLUG,
    DEMO_SSC_QUESTION_BANK_SEED,
  } = await import('../src/data/demoCbtPaper');

  const { listExams, getAdminDashboardStats } = await import('../src/services/adminDataService');

  const {
    listQuestions,
    saveQuestion,
    deleteQuestion,
    commitQuestionImportBatch,
    rollbackLastQuestionImportBatch,
    listImportBatches,
  } = await import('../src/services/questionBankService');

  const {
    snapshotQuestionForCBTPaper,
    listPublishedCBTPapers,
    getPublishedCBTPaperBySlug,
    saveCBTPaperDraft,
    publishCBTPaper,
    unpublishCBTPaper,
    archiveCBTPaper,
    validateCBTPaperBeforePublish,
    saveActiveCBTSession,
    loadActiveCBTSession,
    saveUnifiedCBTResult,
    listUnifiedCBTResults,
  } = await import('../src/services/cbtDataService');

  const {
    generateTemplateContent,
    previewQuestionsImport,
    previewAnswerKeyImport,
  } = await import('../src/utils/bulkImportEngine');

  const { evaluateCBTAttempt, unifiedResultToTestResult } = await import(
    '../src/utils/unifiedScoringEngine'
  );
  const { generateUnifiedResultPdf } = await import('../src/utils/resultPdfExporter');
  const { trackEvent, resetAnalyticsTrackerState } = await import('../src/utils/analytics');
  const { getRouteSEO } = await import('../src/utils/seoConfig');
  const { buildStructuredDataJson } = await import('../src/utils/seo');
  const { computeCBTPaletteStatus, summarizeCBTPalette } = await import(
    '../src/pages/cbt/CBTExamWorkspace'
  );
  const { CBTLibraryPage } = await import('../src/pages/cbt/CBTLibraryPage');
  const { CBTPaperDetailPage } = await import('../src/pages/cbt/CBTPaperDetailPage');

  const exams = listExams();
  const sscExam = exams.find((e) => e.slug === 'ssc-cgl') || exams[0];

  // P3-01: Demo SSC-style 24Q bilingual CBT paper & seed Question Bank integrity
  await runCheck(
    'P3-01',
    'Demo SSC-style 24Q bilingual CBT paper & seed Question Bank integrity',
    () => {
      assert(DEMO_SSC_QUESTION_BANK_SEED.length === 24, 'Expected 24 seeded demo questions');
      assert(DEMO_SSC_CBT_PAPER_RECORD.questions.length === 24, 'Expected 24 CBT paper questions');
      assert(DEMO_SSC_CBT_PAPER_RECORD.sections.length === 4, 'Expected 4 SSC sections');
      assert(DEMO_SSC_CBT_PAPER_RECORD.isDemonstration === true, 'Demo flag must be true');
      assert(
        DEMO_SSC_CBT_PAPER_RECORD.officialSourceUrl === 'https://ssc.gov.in/',
        'Expected official SSC reference URL'
      );
      assert(
        DEMO_SSC_CBT_PAPER_RECORD.title.includes('Demonstration') ||
          DEMO_SSC_CBT_PAPER_RECORD.sourceAttribution.includes('Not an Official PYQ'),
        'Demo notice must be present'
      );
      const allBilingual = DEMO_SSC_CBT_PAPER_RECORD.questions.every(
        (q) =>
          q.questionEn.trim().length > 0 &&
          q.questionHi.trim().length > 0 &&
          q.options.length >= 4 &&
          q.options.every((o) => o.textEn.trim().length > 0 && o.textHi.trim().length > 0)
      );
      assert(allBilingual, 'All 24 demo questions and options must be bilingual EN+HI');

      const stats = getAdminDashboardStats();
      assert(stats.questionBankCount === 24, `Expected 24 in stats, got ${stats.questionBankCount}`);
      assert(stats.cbtPapers === 1, `Expected 1 CBT paper in stats, got ${stats.cbtPapers}`);
    }
  );

  // P3-02: Central Question Bank CRUD, filters & safe-edit snapshot isolation
  await runCheck(
    'P3-02',
    'Central Question Bank CRUD, search/filters & safe-edit snapshot isolation',
    () => {
      const initialPublishedDemo = getPublishedCBTPaperBySlug('ssc-cgl', DEMO_SSC_CBT_PAPER_SLUG);
      assert(initialPublishedDemo !== null, 'Demo SSC CBT paper must resolve publicly');
      const originalQ1Text = initialPublishedDemo.questions[0].questionEn;

      // Edit bank question #1 and then delete it from Central Question Bank
      const bankQ1 = listQuestions().find((q) => q.id === 'qb-demo-ssc-01');
      assert(bankQ1 !== undefined, 'Expected seeded bank question qb-demo-ssc-01');

      saveQuestion(
        {
          ...bankQ1,
          questionEn: 'MUTATED BANK QUESTION TEXT SHOULD NOT AFFECT PUBLISHED CBT PAPER',
        },
        TEST_ACTOR
      );

      // Verify filters work
      const filteredQuant = listQuestions({
        examId: sscExam.id,
        subject: 'Quantitative Aptitude',
        language: 'Bilingual',
        status: 'published',
      });
      assert(filteredQuant.length === 6, `Expected 6 Quant questions, got ${filteredQuant.length}`);

      // Delete bank question #1
      const deleted = deleteQuestion('qb-demo-ssc-01', TEST_ACTOR);
      assert(deleted, 'Expected deleteQuestion to succeed');

      // Published CBT paper snapshot MUST remain 100% untouched!
      const afterPublishedDemo = getPublishedCBTPaperBySlug('ssc-cgl', DEMO_SSC_CBT_PAPER_SLUG);
      assert(afterPublishedDemo !== null, 'Published demo paper must still exist');
      assert(
        afterPublishedDemo.questions[0].questionEn === originalQ1Text,
        'Editing/deleting bank question MUST NOT mutate published CBT paper snapshot'
      );

      // Restore original bank Q1 for clean subsequent checks
      saveQuestion(bankQ1, TEST_ACTOR);
    }
  );

  // P3-03: Bulk Import valid CSV -> preview -> commit strictly as draft -> rollback last batch
  await runCheck(
    'P3-03',
    'Bulk Import valid CSV -> preview -> commit as draft -> rollback last batch',
    () => {
      const countBefore = listQuestions().length;
      const csvValid = [
        'exam,subject,topic,chapter,questionEn,questionHi,questionType,optionAEn,optionAHi,optionBEn,optionBHi,optionCEn,optionCHi,optionDEn,optionDHi,correctAnswers,explanationEn,explanationHi,difficulty,marks,negativeMarks,tags,sourceReference',
        'SSC CGL,Quantitative Aptitude,Averages,Arithmetic,What is the average of 10 20 and 30?,10 20 और 30 का औसत क्या है?,single_correct,15,15,20,20,25,25,30,30,B,Sum=60 / 3 = 20.,योग=60 / 3 = 20।,Easy,2,-0.5,"SSC,Average",Phase3Test',
        'SSC CGL,General Awareness,Geography,India,Which river is known as the Ganga of the South?,दक्षिण की गंगा किस नदी को कहा जाता है?,single_correct,Godavari,गोदावरी,Narmada,नर्मदा,Tapi,तापी,Mahanadi,महानदी,A,Godavari is called Dakshin Ganga.,गोदावरी को दक्षिण गंगा कहा जाता है।,Easy,2,-0.5,"SSC,Rivers",Phase3Test',
      ].join('\n');

      const preview = previewQuestionsImport({
        format: 'csv',
        rawText: csvValid,
        exams,
        defaultExam: sscExam,
        existingQuestions: listQuestions(),
      });

      assert(preview.totalRows === 2, `Expected 2 total rows, got ${preview.totalRows}`);
      assert(preview.validRows.length === 2, `Expected 2 valid rows, got ${preview.validRows.length}`);
      assert(preview.invalidRows.length === 0, 'Expected 0 invalid rows');
      assert(preview.duplicateRows.length === 0, 'Expected 0 duplicates');

      const { batch, inserted } = commitQuestionImportBatch({
        questions: preview.validRows.map((r) => r.data!),
        format: 'csv',
        fileName: 'valid-test.csv',
        totalRows: preview.totalRows,
        skippedCount: 0,
        actor: TEST_ACTOR,
      });

      assert(inserted.length === 2, 'Expected 2 inserted questions');
      assert(
        inserted.every((q) => q.status === 'draft'),
        'All bulk-imported questions MUST strictly land as draft'
      );
      assert(listQuestions().length === countBefore + 2, 'Question Bank count should increase by 2');

      // Rollback last batch
      const rb = rollbackLastQuestionImportBatch(TEST_ACTOR, batch.id);
      assert(rb.ok && rb.removedCount === 2, `Expected rollback of 2 drafts, got ${rb.removedCount}`);
      assert(listQuestions().length === countBefore, 'Question Bank count must return to baseline after rollback');
      const batchRecord = listImportBatches().find((b) => b.id === batch.id);
      assert(batchRecord?.rolledBack === true, 'Batch record should be marked rolledBack');
    }
  );

  // P3-04: Bulk Import invalid CSV + duplicates -> rowNumber error report & partial import safety
  await runCheck(
    'P3-04',
    'Bulk Import invalid CSV + duplicates -> exact rowNumber error report & partial import safety',
    () => {
      const countBefore = listQuestions().length;
      const mixedCsv = [
        'exam,subject,questionEn,optionAEn,optionBEn,optionCEn,optionDEn,correctAnswers,marks,negativeMarks',
        'SSC CGL,Reasoning,Unique valid reasoning item 991?,Opt1,Opt2,Opt3,Opt4,C,2,-0.5',
        'SSC CGL,Reasoning,Unique valid reasoning item 991?,Opt1,Opt2,Opt3,Opt4,C,2,-0.5', // Row 3: duplicate within batch
        'SSC CGL,,Missing subject and bad answer?,Opt1,Opt2,,,Z,2,-0.5', // Row 4: invalid (missing subject + invalid correctAnswers Z)
        'SSC CGL,Quant,,Opt1,Opt2,Opt3,Opt4,A,2,-0.5', // Row 5: invalid (empty question text)
      ].join('\n');

      const preview = previewQuestionsImport({
        format: 'csv',
        rawText: mixedCsv,
        exams,
        defaultExam: sscExam,
        existingQuestions: listQuestions(),
      });

      assert(preview.totalRows === 4, `Expected 4 rows, got ${preview.totalRows}`);
      assert(preview.validRows.length === 1, `Expected 1 valid row, got ${preview.validRows.length}`);
      assert(preview.duplicateRows.length === 1, `Expected 1 duplicate row, got ${preview.duplicateRows.length}`);
      assert(preview.invalidRows.length === 2, `Expected 2 invalid rows, got ${preview.invalidRows.length}`);
      assert(
        preview.errors.some((e) => e.rowNumber === 4) && preview.errors.some((e) => e.rowNumber === 5),
        'Error report must include exact rowNumbers 4 and 5'
      );

      // Partial import valid rows only -> never saves invalid or duplicate rows
      const { batch, inserted } = commitQuestionImportBatch({
        questions: preview.validRows.map((r) => r.data!),
        format: 'csv',
        fileName: 'mixed-test.csv',
        totalRows: preview.totalRows,
        skippedCount: preview.invalidRows.length + preview.duplicateRows.length,
        actor: TEST_ACTOR,
      });
      assert(inserted.length === 1 && listQuestions().length === countBefore + 1, 'Only 1 valid row must be saved');

      // Clean up via rollback
      rollbackLastQuestionImportBatch(TEST_ACTOR, batch.id);
      assert(listQuestions().length === countBefore, 'Clean rollback after partial import');
    }
  );

  // P3-05: Excel (.xlsx), JSON, and Structured Plain Text import & downloadable templates for Questions & Answer Keys
  await runCheck(
    'P3-05',
    'Excel (.xlsx), JSON & Plain Text import + downloadable templates for Questions & Answer Keys',
    () => {
      // Test Question templates across all 4 formats
      for (const fmt of ['xlsx', 'csv', 'json', 'txt'] as const) {
        const tpl = generateTemplateContent('questions', fmt);
        assert(tpl.fileName.endsWith(`.${fmt}`), `Template filename must end with .${fmt}`);
        const preview = previewQuestionsImport({
          format: fmt,
          rawText: typeof tpl.content === 'string' ? tpl.content : undefined,
          xlsxBuffer: tpl.content instanceof Uint8Array ? tpl.content : undefined,
          exams,
          defaultExam: sscExam,
          existingQuestions: [],
        });
        assert(
          preview.validRows.length === 2 && preview.invalidRows.length === 0,
          `Question template (${fmt}) must parse with 2 valid rows, got ${preview.validRows.length} valid / ${preview.invalidRows.length} invalid`
        );
      }

      // Test Answer Key templates across all 4 formats
      for (const fmt of ['xlsx', 'csv', 'json', 'txt'] as const) {
        const tpl = generateTemplateContent('answer_key', fmt);
        assert(tpl.fileName.endsWith(`.${fmt}`), `Answer key template must end with .${fmt}`);
        const preview = previewAnswerKeyImport({
          format: fmt,
          rawText: typeof tpl.content === 'string' ? tpl.content : undefined,
          xlsxBuffer: tpl.content instanceof Uint8Array ? tpl.content : undefined,
          maxQuestions: 50,
          validOptions: ['A', 'B', 'C', 'D'],
        });
        assert(
          preview.validRows.length >= 3 && preview.invalidRows.length === 0,
          `Answer key template (${fmt}) must parse cleanly, got ${preview.validRows.length} valid / ${preview.invalidRows.length} invalid`
        );
      }
    }
  );

  // P3-06: Building CBT paper from Question Bank + manual entry + validation + immutable v1 -> edit -> v2 -> unpublish -> archive
  await runCheck(
    'P3-06',
    'CBT paper creation, validation blocking, immutable v1->v2 publishing, unpublish & archive',
    () => {
      // Empty paper must be blocked from publish
      const emptyDraft = saveCBTPaperDraft(
        {
          title: 'Empty Invalid CBT Draft',
          hindiTitle: '',
          englishTitle: 'Empty Invalid CBT Draft',
          categoryId: sscExam.categoryId,
          examId: sscExam.id,
          examSlug: sscExam.slug,
          examName: sscExam.name,
          paperType: 'mock',
          isDemonstration: false,
          year: 2026,
          examDate: '',
          shift: 'Shift 1',
          paperCode: 'CBT-EMPTY',
          language: 'Bilingual',
          examMode: 'cbt',
          totalQuestions: 0,
          totalMarks: 0,
          durationMinutes: 30,
          marksPerCorrect: 2,
          negativeMarks: -0.5,
          droppedPolicy: 'bonus_all',
          sections: [],
          instructions: ['Test'],
          officialSourceUrl: '',
          sourceAttribution: '',
          questions: [],
          slug: 'empty-invalid-cbt-draft',
          seoTitle: '',
          metaDescription: '',
          tags: [],
          featuredImage: '/og-image.png',
          canonicalPath: `/cbt/${sscExam.slug}/empty-invalid-cbt-draft`,
        },
        TEST_ACTOR
      );

      const badPub = publishCBTPaper(emptyDraft.id, TEST_ACTOR);
      assert(!badPub.ok && badPub.validation.errors.length > 0, 'Empty CBT paper must be blocked');
      assert(
        !listPublishedCBTPapers().some((p) => p.id === emptyDraft.id),
        'Draft CBT paper must never appear in public library'
      );

      // Build valid CBT paper: Q1 from Question Bank snapshot + Q2 manual entry
      const bankSample = listQuestions()[0];
      const q1 = snapshotQuestionForCBTPaper(bankSample, 1, 'sec-a', { marks: 2, negativeMarks: -0.5 });
      const q2 = {
        questionNo: 2,
        sectionId: 'sec-a',
        subject: 'Quant',
        topic: 'Multi-Choice',
        chapter: 'Algebra',
        questionEn: 'Select all prime numbers below 5:',
        questionHi: '5 से कम सभी अभाज्य संख्याएँ चुनें:',
        questionType: 'multiple_correct' as const,
        options: [
          { label: 'A', textEn: '2', textHi: '2' },
          { label: 'B', textEn: '3', textHi: '3' },
          { label: 'C', textEn: '4', textHi: '4' },
          { label: 'D', textEn: '1', textHi: '1' },
        ],
        correctAnswers: ['A', 'B'],
        isDropped: false,
        explanationEn: '2 and 3 are prime numbers.',
        explanationHi: '2 और 3 अभाज्य संख्याएँ हैं।',
        difficulty: 'Easy' as const,
        marks: 4,
        negativeMarks: -1,
      };

      const validDraft = saveCBTPaperDraft(
        {
          ...emptyDraft,
          title: 'Phase 3 Custom CBT v1',
          englishTitle: 'Phase 3 Custom CBT v1',
          slug: 'phase3-custom-cbt-test',
          canonicalPath: `/cbt/${sscExam.slug}/phase3-custom-cbt-test`,
          totalQuestions: 2,
          totalMarks: 6,
          sections: [
            {
              id: 'sec-a',
              name: 'Combined Section',
              subject: 'Mixed',
              startQ: 1,
              endQ: 2,
              marksPerCorrect: 2,
              negativeMarks: -0.5,
            },
          ],
          questions: [q1, q2],
        },
        TEST_ACTOR
      );

      const v1Check = validateCBTPaperBeforePublish(validDraft);
      assert(v1Check.valid, `Expected valid CBT draft, got errors: ${v1Check.errors.join('; ')}`);

      const pubV1 = publishCBTPaper(validDraft.id, TEST_ACTOR);
      assert(pubV1.ok && pubV1.paper?.currentVersion === 1, 'Expected v1 publish');

      // Mutate working draft title WITHOUT republishing -> public MUST still see v1!
      saveCBTPaperDraft({ ...pubV1.paper!, title: 'Phase 3 Custom CBT UNPUBLISHED EDIT' }, TEST_ACTOR);
      const liveWhileEditing = getPublishedCBTPaperBySlug(sscExam.slug, 'phase3-custom-cbt-test');
      assert(
        liveWhileEditing?.title === 'Phase 3 Custom CBT v1',
        `Public CBT must serve frozen v1 title, got "${liveWhileEditing?.title}"`
      );

      // Publish v2
      const pubV2 = publishCBTPaper(validDraft.id, TEST_ACTOR);
      assert(pubV2.ok && pubV2.paper?.currentVersion === 2, 'Expected v2 publish');
      const liveV2 = getPublishedCBTPaperBySlug(sscExam.slug, 'phase3-custom-cbt-test');
      assert(liveV2?.title === 'Phase 3 Custom CBT UNPUBLISHED EDIT', 'Public should now serve v2');

      // Unpublish & Archive
      unpublishCBTPaper(validDraft.id, TEST_ACTOR);
      assert(
        getPublishedCBTPaperBySlug(sscExam.slug, 'phase3-custom-cbt-test') === null,
        'Unpublished CBT must disappear from public library'
      );
      const archived = archiveCBTPaper(validDraft.id, TEST_ACTOR);
      assert(archived?.status === 'archived' && archived.versions.length === 2, 'Archived CBT must retain immutable versions');
    }
  );

  // P3-07: CBT 5-state palette transitions + wall-clock deadlineAt refresh/resume persistence
  await runCheck(
    'P3-07',
    'CBT 5-state palette transitions & refresh/resume wall-clock deadlineAt persistence',
    () => {
      // Test all 5 states simultaneously on a 5-question sample
      const answers = { 3: 'B', 5: 'A' };
      const visited = [2, 3, 4, 5];
      const marked = [4, 5];

      assert(
        computeCBTPaletteStatus({ questionNo: 1, answers, visitedQuestions: visited, markedForReview: marked }) ===
          'not_visited',
        'Q1 must be not_visited'
      );
      assert(
        computeCBTPaletteStatus({ questionNo: 2, answers, visitedQuestions: visited, markedForReview: marked }) ===
          'not_answered',
        'Q2 must be not_answered'
      );
      assert(
        computeCBTPaletteStatus({ questionNo: 3, answers, visitedQuestions: visited, markedForReview: marked }) ===
          'answered',
        'Q3 must be answered'
      );
      assert(
        computeCBTPaletteStatus({ questionNo: 4, answers, visitedQuestions: visited, markedForReview: marked }) ===
          'marked_for_review',
        'Q4 must be marked_for_review'
      );
      assert(
        computeCBTPaletteStatus({ questionNo: 5, answers, visitedQuestions: visited, markedForReview: marked }) ===
          'answered_and_marked',
        'Q5 must be answered_and_marked'
      );

      const summary = summarizeCBTPalette(5, answers, visited, marked);
      assert(
        summary.not_visited === 1 &&
          summary.not_answered === 1 &&
          summary.answered === 1 &&
          summary.marked_for_review === 1 &&
          summary.answered_and_marked === 1,
        'Summary counts must equal 1 for each of the 5 palette states'
      );

      // Persist active CBT session and verify reload preserves original deadlineAt
      const deadlineAt = Date.now() + 18 * 60 * 1000;
      saveActiveCBTSession({
        attemptId: 'cbt_resume_test_01',
        paperId: DEMO_SSC_CBT_PAPER_ID,
        paperVersion: 1,
        status: 'in_progress',
        startedAt: Date.now() - 120000,
        deadlineAt,
        durationSeconds: 1200,
        answers: { 1: 'B', 2: 'C' },
        visitedQuestions: [1, 2, 3],
        markedForReview: [2],
        currentQuestion: 3,
        language: 'Hindi',
        updatedAt: Date.now(),
      });

      const reloaded = loadActiveCBTSession(DEMO_SSC_CBT_PAPER_ID);
      assert(reloaded !== null, 'Saved CBT session must reload after refresh');
      assert(reloaded.deadlineAt === deadlineAt, 'Original wall-clock deadlineAt must be preserved');
      assert(reloaded.language === 'Hindi', 'Language preference must persist across refresh');
    }
  );

  // P3-08: Unified Scoring Engine reuse via evaluateCBTAttempt + Dashboard bridge + real Result PDF
  await runCheck(
    'P3-08',
    'Unified Scoring Engine reuse (partial, zero-answer, multiple_correct), Dashboard bridge & Result PDF',
    async () => {
      // Partial submit on 24Q SSC demo (+2 / -0.5): 2 correct (Q1, Q2), 1 wrong (Q3), 21 unattempted
      const q1Key = DEMO_SSC_CBT_PAPER_RECORD.questions[0].correctAnswers[0];
      const q2Key = DEMO_SSC_CBT_PAPER_RECORD.questions[1].correctAnswers[0];
      const q3Wrong = DEMO_SSC_CBT_PAPER_RECORD.questions[2].correctAnswers[0] === 'A' ? 'B' : 'A';

      const partialRes = evaluateCBTAttempt({
        attemptId: 'cbt_score_test_01',
        paper: DEMO_SSC_CBT_PAPER_RECORD,
        answers: { 1: q1Key, 2: q2Key, 3: q3Wrong },
        timeTakenSeconds: 185,
        submissionReason: 'manual',
      });

      // 2 * 2 - 0.5 = 3.5 / 48
      assert(partialRes.correct === 2, `Expected 2 correct, got ${partialRes.correct}`);
      assert(partialRes.incorrect === 1, `Expected 1 incorrect, got ${partialRes.incorrect}`);
      assert(partialRes.unattempted === 21, `Expected 21 unattempted, got ${partialRes.unattempted}`);
      assert(partialRes.finalScore === 3.5, `Expected 3.5 marks, got ${partialRes.finalScore}`);
      assert(partialRes.maximumMarks === 48, `Expected 48 max marks, got ${partialRes.maximumMarks}`);
      assert(partialRes.sectionPerformance.length === 4, 'Expected 4 section performance rows');
      assert(partialRes.questionReviews[0].questionText === DEMO_SSC_CBT_PAPER_RECORD.questions[0].questionEn, 'Question review must retain CBT question stem');

      // Zero-answer submission safety (no NaN / division by zero)
      const zeroRes = evaluateCBTAttempt({
        attemptId: 'cbt_zero_test_01',
        paper: DEMO_SSC_CBT_PAPER_RECORD,
        answers: {},
        timeTakenSeconds: 15,
        submissionReason: 'manual',
      });
      assert(
        zeroRes.finalScore === 0 && zeroRes.accuracy === 0 && !Number.isNaN(zeroRes.percentage),
        'Zero-answer submission must produce clean 0 score & 0% accuracy without NaN'
      );

      // Multiple-correct exact-set scoring test
      const multiPaper = {
        ...DEMO_SSC_CBT_PAPER_RECORD,
        totalQuestions: 2,
        totalMarks: 8,
        sections: [
          { id: 'ms', name: 'Multi', subject: 'Math', startQ: 1, endQ: 2, marksPerCorrect: 4, negativeMarks: -1 },
        ],
        questions: [
          {
            ...DEMO_SSC_CBT_PAPER_RECORD.questions[0],
            questionNo: 1,
            questionType: 'multiple_correct' as const,
            correctAnswers: ['A', 'C'],
            marks: 4,
            negativeMarks: -1,
          },
          {
            ...DEMO_SSC_CBT_PAPER_RECORD.questions[1],
            questionNo: 2,
            questionType: 'multiple_correct' as const,
            correctAnswers: ['B', 'D'],
            marks: 4,
            negativeMarks: -1,
          },
        ],
      };
      const multiRes = evaluateCBTAttempt({
        attemptId: 'cbt_multi_test_01',
        paper: multiPaper,
        answers: { 1: 'C,A', 2: 'B' }, // Q1 exact set (+4), Q2 partial mismatch (-1) => +3
        timeTakenSeconds: 40,
      });
      assert(multiRes.correct === 1 && multiRes.incorrect === 1 && multiRes.finalScore === 3, `Expected multiple_correct score 3, got ${multiRes.finalScore}`);

      // Save result -> clears active session & bridges cleanly to TestResult
      saveUnifiedCBTResult(partialRes);
      assert(
        loadActiveCBTSession(DEMO_SSC_CBT_PAPER_ID) === null,
        'Active CBT session must be cleared once attempt is submitted'
      );
      assert(
        listUnifiedCBTResults().some((r) => r.attemptId === 'cbt_score_test_01'),
        'Unified CBT result must be persisted'
      );
      const bridged = unifiedResultToTestResult(partialRes);
      assert(bridged.score === 3.5 && bridged.maxScore === 48, 'Dashboard TestResult bridge mismatch');

      // Real %PDF- Result Scorecard via jsPDF
      const { bytes: pdfBytes } = await generateUnifiedResultPdf(partialRes);
      const header = Buffer.from(pdfBytes.slice(0, 5)).toString('ascii');
      assert(header === '%PDF-' && pdfBytes.byteLength > 1500, `Expected real PDF binary, got header="${header}" bytes=${pdfBytes.byteLength}`);
    }
  );

  // P3-09: Privacy-safe CBT analytics (dev-host blocked, prod-host whitelisted, permanent dedupe, zero PII)
  await runCheck(
    'P3-09',
    'Privacy-safe cbt_viewed, cbt_started, cbt_completed analytics (host-gated & deduplicated)',
    () => {
      resetAnalyticsTrackerState();
      mockGtagCalls.length = 0;

      // 1. Non-production host MUST emit zero events
      mockHostname = 'localhost';
      trackEvent('cbt_viewed', { exam_slug: 'ssc-cgl', paper_id: DEMO_SSC_CBT_PAPER_ID });
      trackEvent('cbt_started', { exam_slug: 'ssc-cgl', paper_id: DEMO_SSC_CBT_PAPER_ID });
      trackEvent('cbt_completed', {
        attempt_id: 'cbt_dedupe_99',
        exam_slug: 'ssc-cgl',
        paper_id: DEMO_SSC_CBT_PAPER_ID,
        score_pct: 75,
      });
      const getCallCount = (): number => mockGtagCalls.length;
      assert(getCallCount() === 0, `Expected 0 GA4 calls on localhost, got ${getCallCount()}`);

      // 2. Production host emits whitelisted non-PII params & permanently dedupes cbt_completed
      mockHostname = 'omrwallah.in';
      trackEvent('cbt_viewed', { exam_slug: 'ssc-cgl', paper_id: DEMO_SSC_CBT_PAPER_ID, is_demo: 'true' });
      trackEvent('cbt_started', { exam_slug: 'ssc-cgl', paper_id: DEMO_SSC_CBT_PAPER_ID, resumed: 'false' });
      trackEvent('cbt_completed', {
        attempt_id: 'cbt_dedupe_99',
        exam_slug: 'ssc-cgl',
        paper_id: DEMO_SSC_CBT_PAPER_ID,
        score_pct: 75,
        reason: 'manual',
      });
      // Fire duplicate completion with same attempt_id -> MUST be blocked permanently
      trackEvent('cbt_completed', {
        attempt_id: 'cbt_dedupe_99',
        exam_slug: 'ssc-cgl',
        paper_id: DEMO_SSC_CBT_PAPER_ID,
        score_pct: 75,
        reason: 'manual',
      });

      assert(getCallCount() === 3, `Expected 3 GA4 calls (viewed, started, single completed), got ${getCallCount()}`);
      const completedCall = mockGtagCalls.find((c) => c.event === 'cbt_completed');
      assert(completedCall !== undefined, 'Expected cbt_completed event');
      assert(!('attempt_id' in completedCall.params), 'attempt_id MUST NEVER be sent to GA4');
      assert(completedCall.params.exam_slug === 'ssc-cgl', 'Expected whitelisted exam_slug');

      mockHostname = 'localhost';
    }
  );

  // P3-10: Dynamic SEO (LearningResource, BreadcrumbList, noindex) + SSR rendering of CBT pages
  await runCheck(
    'P3-10',
    'Dynamic CBT SEO (LearningResource, noindex on empty hubs/attempts) & SSR rendering',
    () => {
      const libSeo = getRouteSEO('cbt');
      assert(libSeo.canonicalPath === '/cbt' && !libSeo.noindex, '/cbt must be indexable');

      const sscHubSeo = getRouteSEO('cbt/ssc-cgl');
      assert(sscHubSeo.canonicalPath === '/cbt/ssc-cgl' && !sscHubSeo.noindex, '/cbt/ssc-cgl must be indexable (1 published demo)');

      const emptyHubSeo = getRouteSEO('cbt/ibps-po');
      assert(emptyHubSeo.noindex === true, 'Empty CBT exam hub /cbt/ibps-po MUST be noindex');

      const paperSeo = getRouteSEO(`cbt/ssc-cgl/${DEMO_SSC_CBT_PAPER_SLUG}`);
      assert(!paperSeo.noindex && paperSeo.learningResource?.isAccessibleForFree === true, 'Published CBT detail page must have LearningResource schema');
      const jsonLd = buildStructuredDataJson(paperSeo, `https://omrwallah.in/cbt/ssc-cgl/${DEMO_SSC_CBT_PAPER_SLUG}`);
      assert(jsonLd.includes('LearningResource') && jsonLd.includes('BreadcrumbList'), 'JSON-LD must contain LearningResource and BreadcrumbList');

      const attemptSeo = getRouteSEO(`cbt/ssc-cgl/${DEMO_SSC_CBT_PAPER_SLUG}/attempt`);
      const practiceAliasSeo = getRouteSEO(`cbt/ssc-cgl/${DEMO_SSC_CBT_PAPER_SLUG}/practice`);
      assert(attemptSeo.noindex === true && practiceAliasSeo.noindex === true, 'Attempt & practice routes must be noindex');

      // SSR render public CBT Library & Paper Detail
      const libHtml = renderToString(React.createElement(CBTLibraryPage, { onNavigate: () => {} }));
      assert(
        libHtml.includes('Online CBT Practice') &&
          (libHtml.includes('FREE DEMO') || libHtml.includes('1 Free Demo Per Exam')),
        'SSR CBTLibraryPage must render main heading and honest FREE DEMO badge'
      );

      const detailHtml = renderToString(
        React.createElement(CBTPaperDetailPage, {
          examSlug: 'ssc-cgl',
          paperSlug: DEMO_SSC_CBT_PAPER_SLUG,
          onNavigate: () => {},
        })
      );
      assert(
        detailHtml.includes('Start Free Demo CBT') && detailHtml.includes('Demonstration / Sample'),
        'SSR CBTPaperDetailPage must render CTA and Demonstration label'
      );
    }
  );

  // Print formatted report
  const passedCount = outcomes.filter((o) => o.passed).length;
  console.log('\n============================================================');
  console.log(`OMRWallah V23 — Phase 3 Automated Verification (${passedCount}/${outcomes.length} PASSED)`);
  console.log('============================================================');
  for (const o of outcomes) {
    console.log(`[${o.passed ? 'PASS' : 'FAIL'}] ${o.id}: ${o.name}${o.passed ? '' : ` -> ${o.detail}`}`);
  }
  console.log('============================================================\n');

  if (passedCount !== outcomes.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Phase 3 verification crashed:', err);
  process.exit(1);
});
