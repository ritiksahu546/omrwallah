/**
 * One-time backfill helper (DRY-RUN by default!) to prepare Firestore for the tightened
 * Test Pass `firestore.rules`:
 *  1. Reads all `papers` via Admin/service-account REST credentials.
 *  2. Computes deterministic 1-free-demo-paper-per-exam-and-mode via `selectFreeDemoPaperIds`.
 *  3. Writes slim `publicPaperMeta/{paperId}` projection (zero questions/answerKey/versions/PDF URLs).
 *  4. Patches `isFreeDemo: true | false` onto `papers/{paperId}` so demo papers remain directly readable
 *     while non-demo papers stay strictly locked.
 *
 * Usage (owner only, AFTER deploying updated app code & BEFORE deploying firestore.rules):
 *   DRY RUN:  npx tsx scripts/backfillPublicPaperMeta.ts
 *   EXECUTE:  npx tsx scripts/backfillPublicPaperMeta.ts --apply
 */
import {
  firestoreRequest,
  fromFirestoreDoc,
  getServerAccessToken,
  getServerProjectConfig,
  toFirestoreValue,
} from '../api/_lib/firebaseServerAuth.js';
import { selectFreeDemoPaperIds } from '../api/_lib/testPass.js';
import { toPublicPaperMetaProjection } from '../src/utils/testPassAccess';

function encodeFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    fields[key] = toFirestoreValue(val);
  }
  return fields;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const config = getServerProjectConfig();
  const accessToken = await getServerAccessToken();
  if (!config || !accessToken) {
    console.error('[backfillPublicPaperMeta] Missing Firebase server config or service account token. Aborting.');
    process.exit(1);
  }

  console.log(`[backfillPublicPaperMeta] Mode: ${apply ? 'APPLY (WRITING TO FIRESTORE)' : 'DRY RUN (no writes)'}`);

  const listRes = await firestoreRequest(config, accessToken, 'documents/papers?pageSize=300', { method: 'GET' });
  if (!listRes.ok) {
    console.error(`[backfillPublicPaperMeta] Failed to list papers: HTTP ${listRes.status}`);
    process.exit(1);
  }

  const rawJson = (await listRes.json()) as { documents?: Array<{ name: string; fields?: Record<string, any> }> };
  const docs = (rawJson.documents || []).map((d) => fromFirestoreDoc(d)).filter(Boolean) as Array<Record<string, any>>;
  const demoIds = selectFreeDemoPaperIds(docs);

  console.log(`[backfillPublicPaperMeta] Found ${docs.length} paper(s); selected ${demoIds.size} free demo paper(s).`);

  for (const paper of docs) {
    const id = String(paper.id || '').trim();
    if (!id) continue;
    const isFreeDemo = paper.status === 'published' && demoIds.has(id);
    const meta = toPublicPaperMetaProjection(paper, isFreeDemo);

    // Double-check no sensitive fields leaked into projection
    for (const forbidden of ['questions', 'answerKey', 'versions', 'pdfUrl', 'externalPdfUrl', 'privatePdfUrl', 'privatePdfPathname']) {
      if (forbidden in meta) {
        throw new Error(`Refusing to write forbidden field "${forbidden}" in publicPaperMeta/${id}`);
      }
    }

    if (!apply) {
      console.log(`  [DRY RUN] ${id} (${paper.examSlug || paper.examId || 'unknown'}) -> isFreeDemo=${isFreeDemo}`);
      continue;
    }

    const metaRes = await firestoreRequest(config, accessToken, `documents/publicPaperMeta/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ fields: encodeFields(meta) }),
    });
    if (!metaRes.ok) {
      console.error(`  [ERROR] publicPaperMeta/${id}: HTTP ${metaRes.status}`);
      continue;
    }

    const flagRes = await firestoreRequest(
      config,
      accessToken,
      `documents/papers/${encodeURIComponent(id)}?updateMask.fieldPaths=isFreeDemo`,
      {
        method: 'PATCH',
        body: JSON.stringify({ fields: { isFreeDemo: toFirestoreValue(isFreeDemo) } }),
      }
    );
    if (!flagRes.ok) {
      console.error(`  [ERROR] papers/${id} isFreeDemo patch: HTTP ${flagRes.status}`);
      continue;
    }

    console.log(`  [OK] ${id} -> publicPaperMeta synced, isFreeDemo=${isFreeDemo}`);
  }

  console.log('[backfillPublicPaperMeta] Done.');
}

main().catch((err) => {
  console.error('[backfillPublicPaperMeta] Fatal:', err);
  process.exit(1);
});
