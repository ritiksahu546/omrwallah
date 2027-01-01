/**
 * Sentry OMRWALLAH-8 jaanch: purane browser (global Iterator nahi) par
 * pdfjs legacy build load ho, modern par modern hi rahe, aur koi component
 * seedha modern pdfjs import karke crash wala rasta dobara na khole.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { needsLegacyPdfJs } from '../src/utils/pdfJsLoader';

assert.equal(needsLegacyPdfJs({}), true, 'Iterator nahi = legacy');
assert.equal(needsLegacyPdfJs({ Iterator: undefined }), true, 'Iterator undefined = legacy');
assert.equal(needsLegacyPdfJs({ Iterator: function () {} }), false, 'Iterator hai = modern');
console.log('ok - Iterator feature-detect sahi');

const loader = readFileSync('src/utils/pdfJsLoader.ts', 'utf8');
assert.ok(loader.includes("pdfjs-dist/legacy/build/pdf.mjs"), 'legacy main build');
assert.ok(
  loader.includes('pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
  'legacy worker build'
);
assert.ok(loader.includes("import('pdfjs-dist')"), 'modern build modern browser ke liye');
console.log('ok - loader me legacy + modern dono raste');

for (const file of [
  'src/components/pyq/LazyPdfViewer.tsx',
  'src/utils/pdfBrowserOps.ts',
]) {
  const src = readFileSync(file, 'utf8');
  assert.ok(!src.includes("import('pdfjs-dist')"), `${file} seedha modern pdfjs nahi`);
  assert.ok(src.includes('loadPdfJs'), `${file} shared loader use karta hai`);
}
console.log('ok - dono jagah shared loader, seedha modern import nahi');
console.log('verifyPdfJsLegacy PASS');
