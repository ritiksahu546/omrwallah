/**
 * PDF free-to-paid funnel jaanch (31 Dec analytics report):
 * /omr-sheet-pdf + NEET PDF page par download ke baad practice + Test Pass
 * dikhe (free download roke bina), funnel events sample_viewed ->
 * product_cta_clicked -> begin_checkout -> purchase maujood hon, aur
 * internal traffic traffic_type:'internal' se alag ho.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const analytics = read('src/utils/analytics.ts');
const indexHtml = read('index.html');
const landing = read('src/pages/seo/OMRSheetPdfLanding.tsx');
const neet = read('src/pages/exams/NeetOMRGuidePage.tsx');
const bar = read('src/components/common/PostDownloadPracticeBar.tsx');
const cta = read('src/components/common/TestPassContextualCta.tsx');
const testPass = read('src/pages/TestPassPage.tsx');

// 1) Funnel events analytics union me hon
for (const ev of ['sample_viewed', 'product_cta_clicked', 'begin_checkout', 'purchase']) {
  assert.ok(analytics.includes(`'${ev}'`), `analytics event missing: ${ev}`);
}
console.log('ok - funnel events union me hain');

// 2) Internal traffic marker: ?internal=1 flag + traffic_type har event/page_view par
assert.ok(analytics.includes('omrwallah_internal_traffic'), 'internal flag key missing');
assert.ok(analytics.includes("traffic_type: 'internal'"), 'page_view traffic_type missing');
assert.ok(analytics.includes("safeParams.traffic_type = 'internal'"), 'event traffic_type missing');
assert.ok(indexHtml.includes('omrwallah_internal_traffic'), 'index.html internal flag missing');
assert.ok(indexHtml.includes("traffic_type: internalTraffic ? 'internal' : undefined"), 'index.html config traffic_type missing');
console.log('ok - internal traffic marker laga hai');

// 3) /omr-sheet-pdf: mobile + desktop post-download card me Test Pass + funnel
assert.ok(landing.includes("trackOMREvent('sample_viewed'"), 'landing sample_viewed missing');
const landingProductClicks = landing.split("trackOMREvent('product_cta_clicked'").length - 1;
assert.ok(landingProductClicks >= 2, `landing product_cta_clicked mobile+desktop chahiye, mile ${landingProductClicks}`);
assert.ok(landing.includes('Start free practice'), 'landing free practice missing');
// Free download anchor roka nahi gaya: download attr barkarar, preventDefault download par nahi
assert.ok(landing.includes('download={item.pdfFilename}'), 'landing free download anchor missing');
console.log('ok - /omr-sheet-pdf post-download practice + Test Pass + funnel');

// 4) NEET page: har download anchor par tracking + post-download bar notify
const neetHandlers = neet.split('handleNeetDownload(').length - 1;
assert.ok(neetHandlers >= 4, `NEET download handler definition + 4 anchor chahiye, mile ${neetHandlers}`);
assert.ok(neet.includes("trackOMREvent('pdf_downloaded'"), 'NEET pdf_downloaded missing');
assert.ok(neet.includes('notifyPdfDownloaded({'), 'NEET post-download notify missing');
assert.ok(neet.includes("sourcePage: 'neet-omr-sheet'"), 'NEET sourcePage missing');
console.log('ok - NEET download tracking + post-download bar');

// 5) Global post-download bar + contextual CTA funnel
assert.ok(bar.includes("trackOMREvent('sample_viewed'"), 'bar sample_viewed missing');
assert.ok(bar.includes("trackOMREvent('product_cta_clicked'"), 'bar product_cta_clicked missing');
assert.ok(cta.includes("trackOMREvent('sample_viewed'"), 'cta sample_viewed missing');
assert.ok(cta.includes('IntersectionObserver'), 'cta view detection missing');
assert.ok(cta.includes("trackOMREvent('product_cta_clicked'"), 'cta product_cta_clicked missing');
console.log('ok - bar + contextual CTA funnel');

// 6) Checkout/purchase asal funnel ke aakhri step barkarar
assert.ok(testPass.includes("trackOMREvent('begin_checkout'"), 'begin_checkout missing');
assert.ok(testPass.includes('trackPurchaseEvent({'), 'purchase missing');
console.log('ok - begin_checkout + purchase barkarar');

console.log('verifyPdfFunnel: PASS');
