/**
 * Verification: hub card order (demo pehle, deterministic), OMR->CBT
 * sibling match (pakka match hi, galat paper kabhi nahi), aur
 * contentType derivation ki PostgREST pagination (1000-row cap ke paar
 * ke papers bhi 'full' banein — CTET Feb 2026 P1 key-only label bug).
 *
 * Run: npx tsx scripts/verifyPaperHubSibling.ts
 */
import { sortPapersForHub } from '../src/utils/paperHubOrder';
import { findSiblingCbtPaper } from '../src/utils/siblingPaper';
import { fetchQuestionTextPaperIds } from '../api/_lib/supabaseServer';
import { getConfiguredExamHubRoutes } from '../src/utils/seo';
import { getRouteSEO } from '../src/utils/seoConfig';
import { sanitizePublicPaperTitle } from '../src/utils/publicTitle';
import { selectFreeDemoPaperIds } from '../api/_lib/testPass';
import {
  resolvePaperAccessBadge,
  selectFreeDemoPaperIdsClient,
} from '../src/utils/testPassAccess';

let passed = 0;
let failed = 0;
function assert(condition: boolean, label: string, detail?: string): void {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

// --- Hub order ---
const hubPapers = [
  { id: 'old', slug: 'a-2023', title: 'A 2023', year: 2023, createdAt: '2026-01-01' },
  { id: 'demo', slug: 'a-2025', title: 'A 2025', year: 2025, isFreeDemo: true },
  { id: 'new', slug: 'a-2026', title: 'A 2026', year: 2026, createdAt: '2026-06-01' },
  { id: 'mid', slug: 'a-2024', title: 'A 2024', year: 2024 },
];
const sorted1 = sortPapersForHub(hubPapers).map((p) => p.id);
const sorted2 = sortPapersForHub([...hubPapers].reverse()).map((p) => p.id);
assert(sorted1[0] === 'demo', 'demo pehla card', sorted1.join(','));
assert(
  JSON.stringify(sorted1) === JSON.stringify(['demo', 'new', 'mid', 'old']),
  'demo ke baad latest year pehle',
  sorted1.join(',')
);
assert(
  JSON.stringify(sorted1) === JSON.stringify(sorted2),
  'input order badle to bhi output wahi (deterministic)'
);
const demoByIds = sortPapersForHub(
  hubPapers.map((p) => ({ ...p, isFreeDemo: false })),
  new Set(['mid'])
).map((p) => p.id);
assert(demoByIds[0] === 'mid', 'demoIds set se bhi demo pehle', demoByIds.join(','));

// --- Sibling match ---
const cbt = [
  { id: 'c1', slug: 'mptet-varg-2-science-12-may-shift-1-cbt', examSlug: 'mptet-varg-2', year: 2023 },
  { id: 'c2', slug: 'ctet-february-2026-paper-1', examSlug: 'ctet', year: 2026 },
  { id: 'c3', slug: 'ctet-february-2026-paper-2-mathematics-science', examSlug: 'ctet', year: 2026 },
  { id: 'c4', slug: 'ctet-february-2026-paper-2-social-science', examSlug: 'ctet', year: 2026 },
  { id: 'c5', slug: 'clat-ug-2027-set-b-cbt', examSlug: 'law-entrance', year: 2027 },
];
assert(
  findSiblingCbtPaper(
    { id: 'o1', slug: 'mptet-varg-2-science-12-may-shift-1-omr', examSlug: 'mptet-varg-2', year: 2023 },
    cbt
  )?.id === 'c1',
  'exact slug-base sibling'
);
assert(
  findSiblingCbtPaper(
    { id: 'o2', slug: 'ctet-paper-1-february-2026-set-s', examSlug: 'ctet', year: 2026 },
    cbt
  )?.id === 'c2',
  'token-order + set clause wala sibling (CTET Feb 2026 P1)'
);
assert(
  findSiblingCbtPaper(
    { id: 'o3', slug: 'ctet-paper-2-february-2026-set-w-social-science', examSlug: 'ctet', year: 2026 },
    cbt
  )?.id === 'c4',
  'subject alag wala candidate match nahi (SS vs MS)'
);
assert(
  findSiblingCbtPaper(
    { id: 'o4', slug: 'clat-ug-2027-set-a-omr', examSlug: 'law-entrance', year: 2027 },
    cbt
  ) === null,
  'alag set letter = reject (question order alag)'
);
assert(
  findSiblingCbtPaper(
    { id: 'o5', slug: 'ctet-paper-1-july-2024-set-a', examSlug: 'ctet', year: 2024 },
    cbt
  ) === null,
  'sibling na ho to null (honest note)'
);
assert(
  findSiblingCbtPaper(
    { id: 'o6', slug: 'ctet-february-2026-paper-1', examSlug: 'ctet', year: 2026 },
    [...cbt, { id: 'c6', slug: 'ctet-paper-1-february-2026-cbt', examSlug: 'ctet', year: 2026 }]
  ) === null,
  'do candidate = ambiguity, null'
);


// --- Zero-paper hub routes (homepage link 404 bug) ---
const hubRoutes = getConfiguredExamHubRoutes([
  { slug: 'banking', status: 'published' },
  { slug: 'rrb-ntpc', status: 'published' },
  { slug: 'banking', status: 'published' },
  { slug: 'draft-exam', status: 'draft' },
  { slug: 'Bad Slug!', status: 'published' },
]).map((r) => r.path);
assert(
  JSON.stringify(hubRoutes) ===
    JSON.stringify([
      '/pyq/banking', '/cbt/banking', '/mock-tests/banking',
      '/pyq/rrb-ntpc', '/cbt/rrb-ntpc', '/mock-tests/rrb-ntpc',
    ]),
  'har configured exam ke teeno hub, dedupe, draft/invalid bahar',
  hubRoutes.join(',')
);

// --- Sample demo exclusion ---
const demoCandidates = [
  { id: 'sample', examSlug: 'ctet', examMode: 'omr', slug: 'ctet-paper-1-demonstration-sample-30q', title: 'CTET Paper 1 Style Demonstration Sample Paper', year: 2026, isFreeDemo: true, status: 'published' },
  { id: 'real-old', examSlug: 'ctet', examMode: 'omr', slug: 'ctet-2024', title: 'CTET 2024', year: 2024, status: 'published' },
  { id: 'real-new', examSlug: 'ctet', examMode: 'omr', slug: 'ctet-2026', title: 'CTET Feb 2026', year: 2026, status: 'published' },
  { id: 'ssc-sample', examSlug: 'ssc-cgl', examMode: 'cbt', slug: 'ssc-cgl-demonstration-sample-cbt-24q', title: 'SSC Sample', year: 2026, isFreeDemo: true, status: 'published' },
];
const serverDemo = selectFreeDemoPaperIds(demoCandidates as never);
const clientDemo = selectFreeDemoPaperIdsClient(demoCandidates as never);
assert(serverDemo.has('real-new') && !serverDemo.has('sample'), 'asal paper hai to sample demo nahi, latest asal demo');
assert(serverDemo.has('ssc-sample'), 'sirf sample hai to wahi demo (SSC CGL)');
assert(
  JSON.stringify([...serverDemo].sort()) === JSON.stringify([...clientDemo].sort()),
  'server/client demo selector parity'
);
// Cached baked flag sample par atka ho to bhi badge/order sample ko demo na mane
const bakedSample = {
  id: 'sample', examSlug: 'ctet', examMode: 'omr',
  slug: 'ctet-paper-1-demonstration-sample-30q',
  title: 'CTET Paper 1 Style Demonstration Sample Paper',
  year: 2026, isFreeDemo: true, locked: false, status: 'published',
};
const bakedBadge = resolvePaperAccessBadge(bakedSample, clientDemo);
assert(!bakedBadge.isFreeDemo, 'baked flag ke bawjud sample badge FREE DEMO nahi', bakedBadge.badgeLabel);
const bakedOrder = sortPapersForHub(
  [bakedSample, { id: 'real-new', slug: 'ctet-2026', title: 'CTET Feb 2026', year: 2026 }],
  clientDemo
).map((p) => p.id);
assert(bakedOrder[0] === 'real-new', 'baked flag ke bawjud sample pehla card nahi', bakedOrder.join(','));

// --- Public title sanitizer + dohra naam ---
assert(
  sanitizePublicPaperTitle('UPPSC PCS Prelims 2025 — GS Paper-1 (CIZU-1-23 key booklet 2471441) (OMR)') ===
    'UPPSC PCS Prelims 2025 — GS Paper-1 (OMR)',
  'internal key booklet note title se hata'
);
assert(
  sanitizePublicPaperTitle('CTET Paper 2 (Set W) — Social Science') ===
    'CTET Paper 2 (Set W) — Social Science',
  'asal bracket note bana raha'
);
assert(
  !getRouteSEO('pyq/ctet').description.includes('(CTET)'),
  'hub description me dohra naam nahi',
  getRouteSEO('pyq/ctet').description
);

// --- contentType pagination ---
async function main(): Promise<void> {
  // 2500 text rows: pehle 1000 paper-a, agle 1000 paper-b, bache 500 paper-c.
  // Purana code sirf pehla page leta tha -> sirf paper-a 'full' banta tha.
  const allRows = [
    ...Array.from({ length: 1000 }, () => ({ paper_id: 'paper-a' })),
    ...Array.from({ length: 1000 }, () => ({ paper_id: 'paper-b' })),
    ...Array.from({ length: 500 }, () => ({ paper_id: 'paper-c' })),
  ];
  const seenOffsets: number[] = [];
  const fakeFetch = (async (url: string) => {
    const parsed = new URL(url);
    const offset = Number(parsed.searchParams.get('offset') || 0);
    const limit = Number(parsed.searchParams.get('limit') || 1000);
    seenOffsets.push(offset);
    return {
      ok: true,
      status: 200,
      json: async () => allRows.slice(offset, offset + Math.min(limit, 1000)),
    };
  }) as unknown as typeof fetch;
  const ids = await fetchQuestionTextPaperIds(
    { url: 'https://example.supabase.co', serviceRoleKey: 'test-key' },
    [{ id: 'paper-a', updated_at: '2026-12-30T00:00:00Z' }],
    fakeFetch
  );
  assert(
    Array.isArray(ids) && ids.length === 3 && ids.includes('paper-c'),
    '1000-row cap ke paar ke paper bhi full (pagination)',
    JSON.stringify(ids)
  );
  assert(
    JSON.stringify(seenOffsets) === JSON.stringify([0, 1000, 2000]),
    'offset pages 0/1000/2000',
    seenOffsets.join(',')
  );

  console.log(`\nverifyPaperHubSibling: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

void main();
