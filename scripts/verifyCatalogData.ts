/**
 * Offline integrity checks for src/data/publishedCmsRoutes.json.
 * No network, no env/secrets: reads only files inside this repo.
 * Run: tsx scripts/verifyCatalogData.ts   (exit 1 on any failure)
 *
 * Identity note: a paper can exist as BOTH a PYQ route and a CBT route
 * (e.g. /pyq/mp-police/<slug> and /cbt/mp-police/<slug>), so the bare slug
 * legitimately repeats across `kind`. Uniqueness is therefore enforced on
 * kind+slug and on the full routeKey/path, which is the real route identity.
 * Likewise one free demo per exam is allowed per kind (PYQ demo + CBT demo).
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = path.join(rootDir, 'src', 'data', 'publishedCmsRoutes.json');

interface CatalogRoute {
  kind?: string;
  examSlug?: string;
  slug?: string;
  path?: string;
  routeKey?: string;
  isFreeDemo?: boolean;
}

let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (ok) {
    console.log(`PASS  ${label}${detail ? ` (${detail})` : ''}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${label}${detail ? ` (${detail})` : ''}`);
  }
}

if (!existsSync(dataPath)) {
  console.log(`FAIL  src/data/publishedCmsRoutes.json exists (${dataPath} missing)`);
  process.exit(1);
}

const raw = readFileSync(dataPath, 'utf-8');
let routes: CatalogRoute[] = [];
try {
  const parsed = JSON.parse(raw) as { routes?: CatalogRoute[] };
  routes = Array.isArray(parsed.routes) ? parsed.routes : [];
} catch (error) {
  console.log(`FAIL  publishedCmsRoutes.json parses as JSON (${String(error)})`);
  process.exit(1);
}

check('routes present', routes.length > 0, `${routes.length} routes`);

function duplicatesOf(values: string[]): string[] {
  const seen = new Set<string>();
  const dupes: string[] = [];
  for (const value of values) {
    if (seen.has(value)) dupes.push(value);
    seen.add(value);
  }
  return dupes;
}

const kindSlugDupes = duplicatesOf(routes.map((r) => `${r.kind ?? ''}/${r.slug ?? ''}`));
check(
  'slug unique within kind',
  kindSlugDupes.length === 0,
  kindSlugDupes.slice(0, 5).join(', ') || 'none',
);

const pathDupes = duplicatesOf(routes.map((r) => r.path ?? ''));
const routeKeyDupes = duplicatesOf(routes.map((r) => r.routeKey ?? ''));
check('path unique', pathDupes.length === 0, pathDupes.slice(0, 5).join(', ') || 'none');
check(
  'routeKey unique',
  routeKeyDupes.length === 0,
  routeKeyDupes.slice(0, 5).join(', ') || 'none',
);

const bareSlugDupes = duplicatesOf(routes.map((r) => r.slug ?? ''));
console.log(
  `INFO  bare slug repeats across kind (PYQ+CBT same paper): ${bareSlugDupes.length}` +
    (bareSlugDupes.length ? ` (${bareSlugDupes.slice(0, 5).join(', ')})` : ''),
);

const missingExamSlug = routes.filter((r) => !String(r.examSlug ?? '').trim());
check(
  'every route has examSlug',
  missingExamSlug.length === 0,
  missingExamSlug.length ? `${missingExamSlug.length} missing` : `${routes.length}/${routes.length}`,
);

const missingIdentity = routes.filter(
  (r) => !String(r.kind ?? '').trim() || !String(r.slug ?? '').trim() || !String(r.path ?? '').trim(),
);
check(
  'every route has kind, slug and path',
  missingIdentity.length === 0,
  missingIdentity.length ? `${missingIdentity.length} incomplete` : `${routes.length}/${routes.length}`,
);

const demoByExamKind = new Map<string, number>();
const demoByExam = new Map<string, number>();
for (const route of routes) {
  if (route.isFreeDemo !== true) continue;
  const examKind = `${route.examSlug ?? ''}/${route.kind ?? ''}`;
  demoByExamKind.set(examKind, (demoByExamKind.get(examKind) ?? 0) + 1);
  const exam = route.examSlug ?? '';
  demoByExam.set(exam, (demoByExam.get(exam) ?? 0) + 1);
}
const demoViolations = [...demoByExamKind.entries()].filter(([, count]) => count > 1);
check(
  'free demo max 1 per exam per kind',
  demoViolations.length === 0,
  demoViolations.map(([key, count]) => `${key}=${count}`).join(', ') ||
    `${[...demoByExamKind.values()].reduce((sum, n) => sum + n, 0)} demos`,
);
console.log(
  `INFO  demos per exam (PYQ+CBT counted together): ${
    [...demoByExam.entries()].map(([exam, count]) => `${exam}=${count}`).join(', ') || 'none'
  }`,
);

// Mojibake: UTF-8 punctuation mis-decoded as Windows-1252 ("a-circumflex + euro" prefix),
// plus the Unicode replacement character. Both must be absent.
const mojibakeCount = raw.split('\u00e2\u20ac').length - 1;
check('mojibake pattern = 0', mojibakeCount === 0, `${mojibakeCount} found`);
const replacementCount = raw.split('\ufffd').length - 1;
check('replacement character U+FFFD = 0', replacementCount === 0, `${replacementCount} found`);

if (failures > 0) {
  console.log(`\nverifyCatalogData: ${failures} check(s) FAILED`);
  process.exit(1);
}
console.log(`\nverifyCatalogData: ALL CHECKS PASS (${routes.length} routes)`);
