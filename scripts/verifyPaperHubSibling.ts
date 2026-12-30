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
