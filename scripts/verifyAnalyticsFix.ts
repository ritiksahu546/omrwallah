/**
 * 31 Dec 2026 analytics report fix ki jaanch:
 * 1) app_error 14 events/9 users — stale chunk named-export TypeError aur
 *    third-party script error GA4 app_error me nahi jayenge.
 * 2) Banner 625 view/24 user — har banner per mount ek hi view,
 *    screen se bahar autoplay/view nahi.
 * 3) Purchase tracking — GA4 items array ke saath, server verify ke baad.
 * 4) Free PDF guide pages par Test Pass CTA, download bar price offer-aware.
 */
import { readFileSync } from 'node:fs';

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`ok - ${msg}`);
}

const main = readFileSync('src/main.tsx', 'utf8');
assert(main.includes("reading '[A-Za-z]+Page'"), 'stale chunk Page TypeError app_error se bahar');
assert(main.includes('omrwallah\\.in') && main.includes('localhost'), 'third-party script error app_error se bahar');
assert(main.includes('isChunkLoadError(message)'), 'chunk error filter barkarar');
assert(main.includes('isServiceWorkerRegistrationError(message)'), 'SW error filter barkarar');

const banner = readFileSync('src/components/home/MobileHeroCarousel.tsx', 'utf8');
assert(banner.includes('viewedRef.current.has(currentId)'), 'banner view per mount ek baar');
assert(!banner.includes('viewedAutoplayRef'), 'purana autoplay-only dedupe hata');
assert(banner.includes('rect.bottom > 0 && rect.top < window.innerHeight'), 'screen se bahar banner view/autoplay nahi');
assert(banner.includes('[currentId, index, isVisible]'), 'banners reload par view dobara nahi');

const analytics = readFileSync('src/utils/analytics.ts', 'utf8');
assert(analytics.includes('ecommerceParams.items'), 'purchase/begin_checkout me GA4 items array');
assert(analytics.includes("eventName === 'purchase'"), 'items sirf ecommerce events par');
assert(analytics.includes('hashTransactionId(params.transaction_id)'), 'transaction_id hashed hi jata hai');

for (const page of ['src/pages/TestPassPage.tsx', 'src/pages/ExamPlannerPage.tsx']) {
  const src = readFileSync(page, 'utf8');
  const verifyAt = src.indexOf('if (!verifyRes.ok)');
  const purchaseAt = src.indexOf('trackPurchaseEvent({');
  assert(verifyAt > -1 && purchaseAt > verifyAt, `${page}: purchase event server verify ke baad`);
  assert(src.includes('verifyRes.amount ? verifyRes.amount / 100'), `${page}: purchase value server amount se`);
}

for (const [page, source] of [
  ['src/pages/exams/MppscOMRGuidePage.tsx', 'mppsc_guide'],
  ['src/pages/exams/MptetVarg2OMRGuidePage.tsx', 'mptet_varg2_guide'],
  ['src/pages/exams/UpscOMRGuidePage.tsx', 'upsc_guide'],
  ['src/pages/seo/HindiCtetOMRPage.tsx', 'hindi_ctet_guide'],
] as const) {
  const src = readFileSync(page, 'utf8');
  assert(src.includes('TestPassContextualCta') && src.includes(`source="${source}"`), `${page}: Test Pass CTA (${source})`);
}

const bar = readFileSync('src/components/common/PostDownloadPracticeBar.tsx', 'utf8');
assert(bar.includes("testPassPriceLabel('teaching')"), 'download bar price offer-aware');
assert(!bar.includes('Test Pass ₹149 se'), 'download bar me hardcoded 149 nahi');

console.log('verifyAnalyticsFix: sab pass');
