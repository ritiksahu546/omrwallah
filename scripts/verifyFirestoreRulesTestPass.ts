/**
 * Static Firestore Rules Coverage Verifier for Test Pass Lock Hardening.
 * Note: Java runtime is absent in this environment so Firestore Emulator cannot launch locally.
 * This script parses `firestore.rules` directly, isolates every target `match` block, and
 * asserts both allow-expressions and forbidden legacy patterns across every collection/operation.
 *
 * Run: npx tsx scripts/verifyFirestoreRulesTestPass.ts
 */
import fs from 'node:fs';
import path from 'node:path';

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function extractMatchBlock(rulesSource: string, collectionMatch: string): string {
  const escaped = collectionMatch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startRegex = new RegExp(`match\\s+/${escaped}\\s*\\{`);
  const match = startRegex.exec(rulesSource);
  if (!match) return '';
  let depth = 0;
  const openBraceIndex = match.index + match[0].length - 1;
  for (let i = openBraceIndex; i < rulesSource.length; i++) {
    if (rulesSource[i] === '{') depth++;
    else if (rulesSource[i] === '}') {
      depth--;
      if (depth === 0) return rulesSource.slice(match.index, i + 1);
    }
  }
  return '';
}

function main() {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf-8');

  console.log('\n=== Static Firestore Rules Coverage Verification (Test Pass Lock) ===\n');

  // 1. Default deny catch-all preserved
  const catchAll = extractMatchBlock(rules, '{document=**}');
  check('Default deny catch-all exists and denies read/write', /allow\s+read,\s*write:\s*if\s+false\s*;/.test(catchAll));

  // 2. publicPaperMeta projection allows public read for published, super_admin write, forbids sensitive payload keys
  const publicMeta = extractMatchBlock(rules, 'publicPaperMeta/{paperId}');
  check('publicPaperMeta block exists', publicMeta.length > 0);
  check(
    'publicPaperMeta allows get, list for published non-org docs OR super_admin',
    /allow\s+get,\s*list:[\s\S]*resource\.data\.status\s*==\s*'published'[\s\S]*organizationId[\s\S]*isSuperAdmin\(\)/.test(publicMeta)
  );
  check(
    'publicPaperMeta writes restricted to isSuperAdmin()',
    /allow\s+create,\s*update:\s*if\s+isSuperAdmin\(\)/.test(publicMeta) &&
      /allow\s+delete:\s*if\s+isSuperAdmin\(\)/.test(publicMeta)
  );
  check(
    'publicPaperMeta write rule explicitly denies questions/answerKey/versions/pdfUrl/externalPdfUrl/privatePdfPathname',
    /!\('questions'\s+in\s+incoming\(\)\)/.test(publicMeta) &&
      /!\('answerKey'\s+in\s+incoming\(\)\)/.test(publicMeta) &&
      /!\('versions'\s+in\s+incoming\(\)\)/.test(publicMeta) &&
      /!\('pdfUrl'\s+in\s+incoming\(\)\)/.test(publicMeta) &&
      /!\('externalPdfUrl'\s+in\s+incoming\(\)\)/.test(publicMeta) &&
      /!\('privatePdfPathname'\s+in\s+incoming\(\)\)/.test(publicMeta)
  );

  // 3. papers/{paperId} denies non-demo guest/normal reads; allows explicit isFreeDemo == true and super_admin
  const papers = extractMatchBlock(rules, 'papers/{paperId}');
  check('papers block exists', papers.length > 0);
  check(
    'papers get, list requires explicit isFreeDemo == true (default false) OR isSuperAdmin()',
    /allow\s+get,\s*list:[\s\S]*resource\.data\.status\s*==\s*'published'[\s\S]*resource\.data\.get\('isFreeDemo',\s*false\)\s*==\s*true[\s\S]*isSuperAdmin\(\)/.test(papers)
  );
  check(
    'papers writes restricted to isSuperAdmin()',
    /allow\s+create,\s*update:\s*if\s+isSuperAdmin\(\)/.test(papers) &&
      /allow\s+delete:\s*if\s+isSuperAdmin\(\)/.test(papers)
  );

  // 4. paperVersions strictly super_admin for reads
  const paperVersions = extractMatchBlock(rules, 'paperVersions/{versionId}');
  check(
    'paperVersions get, list strictly isSuperAdmin() (no guest/normal read)',
    /allow\s+get,\s*list:\s*if\s+isSuperAdmin\(\)\s*;/.test(paperVersions) &&
      !/resource\.data\.status\s*==\s*'published'/.test(paperVersions)
  );

  // 5. paperQuestions strictly super_admin for reads
  const paperQuestions = extractMatchBlock(rules, 'paperQuestions/{mappingId}');
  check(
    'paperQuestions get, list strictly isSuperAdmin()',
    /allow\s+get,\s*list:\s*if\s+isSuperAdmin\(\)\s*;/.test(paperQuestions)
  );

  // 6. questions requires explicit isFreeDemo == true for non-admin reads
  const questions = extractMatchBlock(rules, 'questions/{questionId}');
  check(
    'questions get, list requires competitiveLocked == false AND isFreeDemo == true OR isSuperAdmin()',
    /allow\s+get,\s*list:[\s\S]*competitiveLocked[\s\S]*resource\.data\.get\('isFreeDemo',\s*false\)\s*==\s*true[\s\S]*isSuperAdmin\(\)/.test(questions)
  );

  // 7. questionVersions strictly super_admin for reads
  const questionVersions = extractMatchBlock(rules, 'questionVersions/{versionId}');
  check(
    'questionVersions get, list strictly isSuperAdmin()',
    /allow\s+get,\s*list:\s*if\s+isSuperAdmin\(\)\s*;/.test(questionVersions)
  );

  // 8. answerKeys strictly super_admin for get/list/write
  const answerKeys = extractMatchBlock(rules, 'answerKeys/{keyId}');
  check(
    'answerKeys get, list strictly isSuperAdmin() (no signed-in student bypass)',
    /allow\s+get,\s*list:\s*if\s+isSuperAdmin\(\)\s*;/.test(answerKeys) &&
      !/isAuthenticated\(\)/.test(answerKeys)
  );

  // 9. competitiveAnswerKeys strictly super_admin
  const compKeys = extractMatchBlock(rules, 'competitiveAnswerKeys/{keyId}');
  check(
    'competitiveAnswerKeys strictly isSuperAdmin()',
    /allow\s+read,\s*write:\s*if\s+isSuperAdmin\(\)\s*;/.test(compKeys)
  );

  // 10. Order & entitlement records remain server-written only
  const plannerOrders = extractMatchBlock(rules, 'plannerOrders/{orderId}');
  const plannerEnts = extractMatchBlock(rules, 'plannerEntitlements/{orderId}');
  check(
    'plannerOrders denies all client writes/deletes',
    /allow\s+create,\s*update,\s*delete:\s*if\s+false\s*;/.test(plannerOrders)
  );
  check(
    'plannerEntitlements denies all client writes/deletes',
    /allow\s+create,\s*update,\s*delete:\s*if\s+false\s*;/.test(plannerEnts)
  );

  // 11. Sanity: public catalog categories/exams remain readable for published docs
  const categories = extractMatchBlock(rules, 'categories/{categoryId}');
  const exams = extractMatchBlock(rules, 'exams/{examId}');
  check(
    'categories and exams remain readable for published docs',
    /resource\.data\.status\s*==\s*'published'/.test(categories) &&
      /resource\.data\.status\s*==\s*'published'/.test(exams)
  );

  // 12. Admin role check uses authoritative admins/{uid} doc (never email or client claim)
  const isSuperAdminFn = /function\s+isSuperAdmin\(\)\s*\{[\s\S]*?\}/.exec(rules)?.[0] || '';
  check(
    'isSuperAdmin verifies admins/{uid} role==super_admin and active==true (no hardcoded email)',
    isSuperAdminFn.includes("admins/$(request.auth.uid)") &&
      isSuperAdminFn.includes("role == 'super_admin'") &&
      isSuperAdminFn.includes('active == true') &&
      !isSuperAdminFn.includes('@')
  );

  // 13. Ensure no syntax imbalance in braces
  let depth = 0;
  for (const ch of rules) {
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
  }
  check('firestore.rules has balanced braces', depth === 0, `final depth=${depth}`);

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main();
