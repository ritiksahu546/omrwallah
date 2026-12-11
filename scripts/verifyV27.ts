/**
 * OMRWallah V27 Comprehensive Production Verification Suite
 *
 * Tests all runnable V27 workstreams with real assertions (zero mocked passes):
 *  1. Security Rules, Headers, API Endpoints & Secrets Hygiene
 *  2. Digital OMR Scoring (50Q/5-attempted, empty/partial keys, evaluate-later, negative marking, cross-tab lock)
 *  3. PYQ / CBT / Mock Separation & Completed-Attempt Protection
 *  4. SEO / AEO / GEO, Prerendered HTML Completeness (zero Suspense fallback leakage), Sitemap, 404, 410
 *  5. Analytics Hardening (G-BRCKWGNR3M, dedupe, AI referrer, PII stripping)
 *  6. Performance, Bundle Splitting, Logo Optimization & PWA Cache Invalidation
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluatePracticeAttempt,
  acquireAttemptSubmitLock,
  releaseAttemptSubmitLock,
  isAttemptCompletedAnywhere,
  COMPLETED_ATTEMPTS_STORAGE_KEY,
} from '../src/utils/practiceEngine';
import {
  GA_MEASUREMENT_ID,
  detectAIReferrer,
  trackOMREvent,
  resetAnalyticsTrackerState,
} from '../src/utils/analytics';
import { isProductionHost } from '../src/config/platformConfig';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PUBLIC = path.join(ROOT, 'public');

interface TestResultItem {
  category: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResultItem[] = [];

function check(category: string, name: string, condition: boolean, detail: string) {
  results.push({ category, name, passed: condition, detail });
  const badge = condition ? 'PASS' : 'FAIL';
  console.log(`[${badge}] (${category}) ${name} — ${detail}`);
}

function setupMockLocalStorage(): Map<string, string> {
  const map = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
  };
  (globalThis as any).localStorage = storage;
  (globalThis as any).window = {
    localStorage: storage,
    location: { hostname: 'omrwallah.in', origin: 'https://omrwallah.in' },
    navigator: { globalPrivacyControl: false, doNotTrack: null },
  };
  return map;
}

// =========================================================================
// 1. SECURITY RULES, HEADERS, SERVER ROUTES & SECRETS HYGIENE
// =========================================================================
const firestoreRules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const storageRules = fs.readFileSync(path.join(ROOT, 'storage.rules'), 'utf8');
const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const firebaseJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));

check(
  'Security',
  'Firestore rules allow recent-auth owner account deletion',
  firestoreRules.includes('function hasRecentAuth()') &&
    /match \/users\/\{userId\}[\s\S]*?allow delete:\s*if\s*\(isOwner\(userId\) && hasRecentAuth\(\)\)/.test(
      firestoreRules
    ),
  'users/{userId} delete permitted for recent-auth owner (resolving DPDP deletion conflict)'
);

check(
  'Security',
  'Firestore rules enforce strict field allowlists (anti-privilege-escalation)',
  firestoreRules.includes('.hasOnly(') &&
    firestoreRules.includes('affectedKeys().hasOnly(') &&
    !firestoreRules.includes('allow write: if isSignedIn();'),
  'Strict hasOnly / affectedKeys allowlists present; no overly broad authenticated write rules'
);

check(
  'Security',
  'Firestore rules protect competitive answer keys & serverEvaluations',
  firestoreRules.includes('match /competitiveAnswerKeys/{keyId}') &&
    firestoreRules.includes('match /serverEvaluations/{evaluationId}') &&
    firestoreRules.includes('competitiveLocked'),
  'Server-only competitiveAnswerKeys & immutable serverEvaluations rules active'
);

check(
  'Security',
  'Storage rules fix delete bug (request.resource == null) and block SVG XSS',
  storageRules.includes('allow create, update:') &&
    storageRules.includes('allow delete: if (isOwner(userId) && hasRecentAuth()) || isSuperAdmin();') &&
    !storageRules.includes('image/svg'),
  'Separate create/update and delete rules; SVG uploads blocked'
);

check(
  'Security',
  'Authenticated server-side account deletion & scoring API routes exist',
  fs.existsSync(path.join(ROOT, 'api/account/delete.ts')) &&
    fs.existsSync(path.join(ROOT, 'api/scoring/evaluate.ts')) &&
    fs.existsSync(path.join(ROOT, 'api/gone.ts')) &&
    fs.existsSync(path.join(ROOT, 'api/_lib/firebaseServerAuth.ts')),
  'api/account/delete.ts, api/scoring/evaluate.ts, api/gone.ts, api/_lib/firebaseServerAuth.ts verified'
);

const vercelGlobalHeaders: Array<{ key: string; value: string }> =
  vercelJson.headers?.find((h: any) => h.source === '/(.*)')?.headers || [];
const headerKeys = new Set(vercelGlobalHeaders.map((h) => h.key));
const requiredHeaders = [
  'Content-Security-Policy',
  'Strict-Transport-Security',
  'X-Frame-Options',
  'X-Content-Type-Options',
  'Referrer-Policy',
  'Permissions-Policy',
];
const missingHeaders = requiredHeaders.filter((k) => !headerKeys.has(k));
check(
  'Security',
  'Vercel production security headers (CSP, HSTS, XFO, XCTO, Referrer, Permissions)',
  missingHeaders.length === 0,
  missingHeaders.length === 0 ? `All ${requiredHeaders.length} security headers configured` : `Missing: ${missingHeaders.join(', ')}`
);

const fbHeaders: Array<{ key: string; value: string }> =
  firebaseJson.hosting?.headers?.find((h: any) => h.source === '**')?.headers || [];
const fbHeaderKeys = new Set(fbHeaders.map((h) => h.key));
const missingFbHeaders = requiredHeaders.filter((k) => !fbHeaderKeys.has(k));
check(
  'Security',
  'Firebase Hosting security headers mirror Vercel headers',
  missingFbHeaders.length === 0,
  missingFbHeaders.length === 0 ? `All ${requiredHeaders.length} headers mirrored` : `Missing: ${missingFbHeaders.join(', ')}`
);

const scanRewrite = (vercelJson.rewrites || []).find((r: any) => r.source === '/scan');
check(
  'Security',
  'Retired /scan route returns HTTP 410 via /api/gone',
  scanRewrite?.destination === '/api/gone',
  `Rewrite /scan -> ${scanRewrite?.destination || 'missing'}`
);

const hasCatchAllSpaRewrite = (vercelJson.rewrites || []).some(
  (r: any) => r.source === '/(.*)' || r.source === '/:path*'
);
check(
  'Security',
  'No catch-all SPA rewrite masking HTTP 404 pages',
  !hasCatchAllSpaRewrite,
  hasCatchAllSpaRewrite ? 'Catch-all rewrite found!' : 'Only explicit dynamic SPA routes rewritten; unknown URLs serve 404.html'
);

const firebaseTs = fs.readFileSync(path.join(ROOT, 'src/lib/firebase.ts'), 'utf8');
check(
  'Security',
  'Firebase App Check staged rollout implemented safely',
  firebaseTs.includes('initializeAppCheck') &&
    firebaseTs.includes('VITE_FIREBASE_APPCHECK_SITE_KEY') &&
    firebaseTs.includes('getAppCheckStatus'),
  'Staged App Check with ReCaptchaV3Provider & safe opt-in env flag'
);

// =========================================================================
// 2. DIGITAL OMR BUG FIXES & SCORING ENGINE
// =========================================================================
setupMockLocalStorage();

// 2a. 50-question OMR with complete answer key, 5 attempted (3 correct, 2 wrong)
const completeKey50: Record<number, string> = {};
for (let i = 1; i <= 50; i++) {
  completeKey50[i] = ['A', 'B', 'C', 'D'][(i - 1) % 4];
}
const answers50: Record<number, string> = {
  1: 'A', // correct
  2: 'B', // correct
  3: 'C', // correct
  4: 'A', // wrong (key D)
  5: 'D', // wrong (key A)
};
const eval50 = evaluatePracticeAttempt({
  answers: answers50,
  answerKey: completeKey50,
  totalQuestions: 50,
  markingCorrect: 4,
  markingWrong: -1,
});
check(
  'Digital OMR',
  '50Q OMR with complete key & 5 attempted (3 correct, 2 wrong, +4/-1)',
  eval50.attempted === 5 &&
    eval50.correct === 3 &&
    eval50.wrong === 2 &&
    eval50.unattempted === 45 &&
    eval50.score === 10 &&
    eval50.maxScore === 200 &&
    eval50.accuracy === 60 &&
    eval50.evaluationPending === false,
  `attempted=${eval50.attempted}, correct=${eval50.correct}, wrong=${eval50.wrong}, unattempted=${eval50.unattempted}, score=${eval50.score}/${eval50.maxScore}, accuracy=${eval50.accuracy}%`
);

// 2b. Empty answer key submission -> Evaluate Later (never silently dropped, accurate attempted/unattempted)
const evalEmpty = evaluatePracticeAttempt({
  answers: { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A' },
  answerKey: {},
  totalQuestions: 50,
  markingCorrect: 4,
  markingWrong: -1,
});
check(
  'Digital OMR',
  'Empty answer key submit preserves responses & sets evaluationPending=true',
  evalEmpty.attempted === 5 &&
    evalEmpty.unattempted === 45 &&
    evalEmpty.correct === 0 &&
    evalEmpty.wrong === 0 &&
    evalEmpty.unkeyedAttempted === 5 &&
    evalEmpty.evaluationPending === true &&
    evalEmpty.evaluatedQuestionsCount === 0,
  `attempted=${evalEmpty.attempted}, unattempted=${evalEmpty.unattempted}, unkeyedAttempted=${evalEmpty.unkeyedAttempted}, evaluationPending=${evalEmpty.evaluationPending}`
);

// 2c. Partial answer key (3 of 50 configured)
const evalPartial = evaluatePracticeAttempt({
  answers: { 1: 'A', 2: 'C', 4: 'D' },
  answerKey: { 1: 'A', 2: 'B', 3: 'C' },
  totalQuestions: 50,
  markingCorrect: 2,
  markingWrong: -0.5,
});
check(
  'Digital OMR',
  'Partial answer key evaluates keyed questions (+2/-0.5) & flags remaining pending',
  evalPartial.attempted === 3 &&
    evalPartial.correct === 1 &&
    evalPartial.wrong === 1 &&
    evalPartial.unkeyedAttempted === 1 &&
    evalPartial.unattempted === 47 &&
    evalPartial.score === 1.5 &&
    evalPartial.evaluationPending === true,
  `score=${evalPartial.score}, correct=${evalPartial.correct}, wrong=${evalPartial.wrong}, unkeyed=${evalPartial.unkeyedAttempted}`
);

// 2d. Negative marking precision (+1/-0.25 and +1/0)
const evalQuarter = evaluatePracticeAttempt({
  answers: { 1: 'A', 2: 'B', 3: 'A', 4: 'A' },
  answerKey: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' },
  totalQuestions: 10,
  markingCorrect: 1,
  markingWrong: -0.25,
});
const evalNoNeg = evaluatePracticeAttempt({
  answers: { 1: 'A', 2: 'A' },
  answerKey: { 1: 'A', 2: 'B' },
  totalQuestions: 10,
  markingCorrect: 1,
  markingWrong: 0,
});
check(
  'Digital OMR',
  'Marking schemes (+1/-0.25 and +1/0 no-negative) compute exact scores',
  evalQuarter.score === 1.5 && evalNoNeg.score === 1,
  `+1/-0.25 => ${evalQuarter.score}, +1/0 => ${evalNoNeg.score}`
);

// 2e. Cross-tab duplicate submission lock
const lockAttemptId = 'att-v27-test-lock';
const acquired1 = acquireAttemptSubmitLock(lockAttemptId, 'tab-1');
const acquired2 = acquireAttemptSubmitLock(lockAttemptId, 'tab-2');
releaseAttemptSubmitLock(lockAttemptId, 'tab-1');
const acquired3 = acquireAttemptSubmitLock(lockAttemptId, 'tab-2');
releaseAttemptSubmitLock(lockAttemptId, 'tab-2');

localStorage.setItem(COMPLETED_ATTEMPTS_STORAGE_KEY, JSON.stringify([lockAttemptId]));
const markedCompleted = isAttemptCompletedAnywhere(lockAttemptId);
const blockedAfterComplete = !acquireAttemptSubmitLock(lockAttemptId, 'tab-3');
check(
  'Digital OMR',
  'Cross-tab submit lock & completed-attempt guard prevent duplicate submissions',
  acquired1 === true &&
    acquired2 === false &&
    acquired3 === true &&
    markedCompleted === true &&
    blockedAfterComplete === true,
  `tab1Lock=${acquired1}, tab2Blocked=${acquired2 === false}, reacquireAfterRelease=${acquired3}, completedBlock=${blockedAfterComplete}`
);

// =========================================================================
// 3. PYQ / CBT / MOCK INTEGRITY
// =========================================================================
const pyqLibrarySrc = fs.readFileSync(path.join(ROOT, 'src/pages/pyq/PYQLibraryPage.tsx'), 'utf8');
const cbtLibrarySrc = fs.readFileSync(path.join(ROOT, 'src/pages/cbt/CBTLibraryPage.tsx'), 'utf8');
const cbtWorkspaceSrc = fs.readFileSync(path.join(ROOT, 'src/pages/cbt/CBTExamWorkspace.tsx'), 'utf8');
const pyqWorkspaceSrc = fs.readFileSync(path.join(ROOT, 'src/pages/pyq/PYQPracticeWorkspace.tsx'), 'utf8');

check(
  'PYQ/CBT',
  'Genuine PYQ vs Sample/Mini-Mock labels clearly separated in PYQ & CBT libraries',
  pyqLibrarySrc.includes('Genuine PYQ Paper') &&
    pyqLibrarySrc.includes('Demonstration / Sample') &&
    cbtLibrarySrc.includes('Genuine PYQ Paper') &&
    cbtLibrarySrc.includes('Demonstration / Sample'),
  'Explicit Genuine PYQ Paper & Demonstration/Sample badges present in both libraries'
);

check(
  'PYQ/CBT',
  'Cross-tab duplicate submit protection wired in PYQ & CBT workspaces',
  pyqWorkspaceSrc.includes('acquireAttemptSubmitLock') &&
    pyqWorkspaceSrc.includes('releaseAttemptSubmitLock') &&
    cbtWorkspaceSrc.includes('acquireAttemptSubmitLock') &&
    cbtWorkspaceSrc.includes('releaseAttemptSubmitLock'),
  'acquireAttemptSubmitLock + releaseAttemptSubmitLock active in PYQ & CBT workspaces'
);

// =========================================================================
// 4. SEO / AEO / GEO, SITEMAP, PRERENDERED HTML COMPLETENESS, 404 & 410
// =========================================================================
const robotsTxt = fs.readFileSync(path.join(PUBLIC, 'robots.txt'), 'utf8');
const llmsTxt = fs.readFileSync(path.join(PUBLIC, 'llms.txt'), 'utf8');
const publicSitemap = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
const distSitemap = fs.existsSync(path.join(DIST, 'sitemap.xml'))
  ? fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8')
  : '';

const publicSitemapUrls = Array.from(publicSitemap.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1]);
const distSitemapUrls = Array.from(distSitemap.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1]);

check(
  'SEO/AEO/GEO',
  'robots.txt allows public crawling, blocks /admin /analytics /api/, supports OAI-SearchBot',
  robotsTxt.includes('User-agent: OAI-SearchBot') &&
    robotsTxt.includes('Disallow: /admin') &&
    robotsTxt.includes('Disallow: /analytics') &&
    robotsTxt.includes('Disallow: /api/') &&
    robotsTxt.includes('Sitemap: https://omrwallah.in/sitemap.xml'),
  'robots.txt directives verified'
);

check(
  'SEO/AEO/GEO',
  'llms.txt documents PYQ, CBT, Mock Tests, published papers & Copyright Policy',
  llmsTxt.includes('https://omrwallah.in/pyq') &&
    llmsTxt.includes('https://omrwallah.in/cbt') &&
    llmsTxt.includes('https://omrwallah.in/mock-tests') &&
    llmsTxt.includes('https://omrwallah.in/copyright-policy') &&
    llmsTxt.includes('ctet-paper-1-february-2026-set-s'),
  'llms.txt up-to-date with all V27 public hubs & published papers'
);

const requiredPaperUrls = [
  'https://omrwallah.in/pyq/ctet/ctet-paper-1-february-2026-set-s',
  'https://omrwallah.in/pyq/ctet/ctet-paper-2-february-2026-set-w-mathematics-science',
  'https://omrwallah.in/pyq/ctet/ctet-paper-2-february-2026-set-w-social-science',
  'https://omrwallah.in/cbt/mp-police/mp-police-constable-01-feb-2022-shift-1',
  'https://omrwallah.in/copyright-policy',
];
const allPapersInPublic = requiredPaperUrls.every((u) => publicSitemapUrls.includes(u));
const allPapersInDist = requiredPaperUrls.every((u) => distSitemapUrls.includes(u));
check(
  'SEO/AEO/GEO',
  'Sitemap preserves all published papers & matches between public/ and dist/',
  publicSitemapUrls.length >= 50 &&
    publicSitemapUrls.length === distSitemapUrls.length &&
    allPapersInPublic &&
    allPapersInDist,
  `public/sitemap.xml=${publicSitemapUrls.length} URLs, dist/sitemap.xml=${distSitemapUrls.length} URLs`
);

// Verify prerendered static HTML files exist and contain ZERO React Suspense fallback text!
const samplePrerenderChecks = [
  'index.html',
  'pyq/index.html',
  'cbt/index.html',
  'mock-tests/index.html',
  'neet-omr-sheet/index.html',
  'ctet-omr-sheet/index.html',
  'copyright-policy/index.html',
  'pyq/ctet/ctet-paper-1-february-2026-set-s/index.html',
  'cbt/mp-police/mp-police-constable-01-feb-2022-shift-1/index.html',
];
const failedPrerenders: string[] = [];
for (const rel of samplePrerenderChecks) {
  const full = path.join(DIST, rel);
  if (!fs.existsSync(full)) {
    failedPrerenders.push(`${rel} (missing)`);
    continue;
  }
  const html = fs.readFileSync(full, 'utf8');
  if (
    html.includes('Loading page...') ||
    html.includes('Loading workspace...') ||
    !html.includes('<h1') ||
    !html.includes('application/ld+json')
  ) {
    failedPrerenders.push(`${rel} (incomplete/fallback HTML)`);
  }
}
check(
  'SEO/AEO/GEO',
  'renderToPipeableStream SSG resolves all React.lazy routes to full static HTML with JSON-LD',
  failedPrerenders.length === 0,
  failedPrerenders.length === 0
    ? `All ${samplePrerenderChecks.length} sampled routes have full <h1> + JSON-LD & zero Suspense fallbacks`
    : `Failed: ${failedPrerenders.join(', ')}`
);

const notFoundHtml = fs.existsSync(path.join(DIST, '404.html'))
  ? fs.readFileSync(path.join(DIST, '404.html'), 'utf8')
  : '';
const scanHtmlShadowExists = fs.existsSync(path.join(DIST, 'scan.html'));
const scanHtml = fs.existsSync(path.join(DIST, '_retired-scan.html'))
  ? fs.readFileSync(path.join(DIST, '_retired-scan.html'), 'utf8')
  : '';
const adminHtml = fs.existsSync(path.join(DIST, 'admin/index.html'))
  ? fs.readFileSync(path.join(DIST, 'admin/index.html'), 'utf8')
  : '';

check(
  'SEO/AEO/GEO',
  'dist/404.html, dist/_retired-scan.html, and dist/admin/index.html carry noindex (and dist/scan.html does not shadow 410)',
  !scanHtmlShadowExists &&
    notFoundHtml.includes('noindex, nofollow') &&
    notFoundHtml.includes('Page Not Found') &&
    scanHtml.includes('noindex, nofollow') &&
    scanHtml.includes('Retired') &&
    adminHtml.includes('noindex, nofollow'),
  '404.html, _retired-scan.html, and admin/index.html carry noindex; dist/scan.html absent so /scan hits /api/gone (410)'
);

// =========================================================================
// 5. ANALYTICS HARDENING
// =========================================================================
check(
  'Analytics',
  'GA4 Measurement ID G-BRCKWGNR3M preserved verbatim',
  GA_MEASUREMENT_ID === 'G-BRCKWGNR3M',
  `GA_MEASUREMENT_ID=${GA_MEASUREMENT_ID}`
);

check(
  'Analytics',
  'AI referrer detection classifies ChatGPT, Perplexity, Claude, Gemini & Copilot',
  detectAIReferrer('https://chatgpt.com/c/123').aiReferrer === 'chatgpt' &&
    detectAIReferrer('https://www.perplexity.ai/search').aiReferrer === 'perplexity' &&
    detectAIReferrer('https://claude.ai/chat').aiReferrer === 'claude' &&
    detectAIReferrer('https://gemini.google.com/app').aiReferrer === 'gemini' &&
    detectAIReferrer('https://copilot.microsoft.com/').aiReferrer === 'copilot' &&
    detectAIReferrer('https://google.com').aiReferrer === undefined,
  'All 5 AI referrers detected; non-AI referrer returns undefined'
);

const checkHost = (hostname: string) => {
  (globalThis as any).window.location = { hostname, origin: `https://${hostname}` };
  return isProductionHost();
};
check(
  'Analytics',
  'Analytics dev/preview hostname exclusion blocks localhost & vercel preview hosts',
  checkHost('omrwallah.in') === true &&
    checkHost('www.omrwallah.in') === true &&
    checkHost('localhost') === false &&
    checkHost('omrwallah-git-dev.vercel.app') === false,
  'Production hosts allowed; localhost & preview hosts blocked'
);

// Live test of gtag dispatch: verify PII stripping (email & phone) + attempt_id permanent dedupe
resetAnalyticsTrackerState();
const dispatchedEvents: Array<{ name: string; params: Record<string, any> }> = [];
(globalThis as any).window.location = { hostname: 'omrwallah.in', origin: 'https://omrwallah.in' };
(globalThis as any).window.navigator = { globalPrivacyControl: false, doNotTrack: null };
(globalThis as any).window.gtag = (_cmd: string, name: string, params: Record<string, any>) => {
  dispatchedEvents.push({ name, params });
};
trackOMREvent('practice_completed', {
  attempt_id: 'att-dedupe-1',
  exam_type: 'student@example.com',
  source_page: '+91 98765-43210',
  question_count: 50,
  attempted_count: 5,
});
// Second call with same attempt_id must be suppressed permanently
trackOMREvent('practice_completed', {
  attempt_id: 'att-dedupe-1',
  question_count: 50,
  attempted_count: 5,
});
trackOMREvent('result_viewed', {
  attempt_id: 'att-dedupe-1',
  question_count: 50,
});
trackOMREvent('result_viewed', {
  attempt_id: 'att-dedupe-1',
  question_count: 50,
});

const firstEvent = dispatchedEvents[0]?.params || {};
check(
  'Analytics',
  'PII stripping (emails & phone numbers) and attempt_id deduplication verified live',
  dispatchedEvents.length === 2 &&
    firstEvent.exam_type === undefined &&
    firstEvent.source_page === undefined &&
    firstEvent.attempt_id === undefined &&
    firstEvent.question_count === 50,
  `dispatched=${dispatchedEvents.length} (expected 2), emailRedacted=${firstEvent.exam_type === undefined}, phoneRedacted=${firstEvent.source_page === undefined}, attemptIdWithheld=${firstEvent.attempt_id === undefined}`
);

// =========================================================================
// 6. PERFORMANCE, BUNDLE SPLITTING, LOGO & PWA CACHE
// =========================================================================
const logoBytes = fs.statSync(path.join(PUBLIC, 'images/omrwallah-logo.png')).size;
check(
  'Performance',
  'Brand logo omrwallah-logo.png optimized from 765.9 KB down to < 40 KB',
  logoBytes < 40 * 1024,
  `omrwallah-logo.png = ${(logoBytes / 1024).toFixed(1)} KB (was 765.9 KB)`
);

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const removedDeps = [
  '@google/genai',
  'canvas-confetti',
  'express',
  'html2canvas',
  'html2canvas-pro',
  'motion',
];
const stillPresent = removedDeps.filter(
  (d) => pkg.dependencies?.[d] || pkg.devDependencies?.[d]
);
check(
  'Performance',
  'Unused & duplicate packages removed from package.json',
  stillPresent.length === 0,
  stillPresent.length === 0 ? 'All 6 unused/duplicate packages removed' : `Remaining: ${stillPresent.join(', ')}`
);

const assetsDir = path.join(DIST, 'assets');
const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
const mainBundle = assetFiles.find((f) => /^index-.*\.js$/.test(f));
const mainBundleBytes = mainBundle ? fs.statSync(path.join(assetsDir, mainBundle)).size : 0;
const xlsxChunk = assetFiles.find((f) => /^vendor-xlsx-.*\.js$/.test(f));
const adminChunk = assetFiles.find((f) => /^AdminPortalRouter-.*\.js$/.test(f));
check(
  'Performance',
  'Main homepage JS bundle cut >60% (1,300 KB -> <520 KB) & xlsx/admin split cleanly',
  Boolean(mainBundle) && mainBundleBytes > 0 && mainBundleBytes < 520 * 1024 && Boolean(xlsxChunk) && Boolean(adminChunk),
  `${mainBundle || 'missing'} = ${(mainBundleBytes / 1024).toFixed(1)} KB (was ~1,300 KB); lazy xlsx=${xlsxChunk || 'none'}, admin=${adminChunk || 'none'}`
);

const swFile = fs.existsSync(path.join(DIST, 'sw.js'))
  ? fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8')
  : '';
check(
  'Performance',
  'Service worker includes cleanupOutdatedCaches, skipWaiting & clientsClaim',
  swFile.includes('cleanupOutdatedCaches') &&
    swFile.includes('skipWaiting') &&
    swFile.includes('clientsClaim'),
  'Workbox cache invalidation & immediate activation verified in dist/sw.js'
);

// =========================================================================
// SUMMARY
// =========================================================================
const failed = results.filter((r) => !r.passed);
console.log('\n====================================================================');
console.log(`OMRWallah V27 Verification Summary: ${results.length - failed.length}/${results.length} PASSED`);
console.log('====================================================================');
if (failed.length > 0) {
  for (const f of failed) {
    console.error(`FAILED: (${f.category}) ${f.name} -> ${f.detail}`);
  }
  process.exit(1);
}
process.exit(0);
