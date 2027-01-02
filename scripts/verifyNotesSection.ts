// Handwritten Notes sirf homepage banner slider ki pehli slide hai.
// Neeche wala notes section hata diya gaya hai — wapas aaye to fail.
// Notes live hain: slide/CTA seedha /notes kholta hai (sample + buy wahi).
import { existsSync, readFileSync } from 'node:fs';
import { DEFAULT_HERO_BANNERS, activeHeroBanners } from '../src/data/heroBanners';

const home = readFileSync('src/pages/HomePage.tsx', 'utf8');
const slide = readFileSync('src/components/home/HeroBannerSlide.tsx', 'utf8');
const carousel = readFileSync('src/components/home/MobileHeroCarousel.tsx', 'utf8');
const fail = (msg: string): never => {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
};

if (home.includes('HandwrittenNotesSection')) fail('homepage me neeche wala notes section wapas aa gaya');
if (existsSync('src/components/home/HandwrittenNotesSection.tsx')) {
  fail('HandwrittenNotesSection component file abhi bhi hai');
}
if (DEFAULT_HERO_BANNERS[0]?.id !== 'handwritten-notes') fail('default banner me notes pehla nahi');

// DB purane banner de tab bhi notes pehla; offer window me dusra,
// window ke bahar offer gayab aur notes fir bhi pehla.
const inWindow = activeHeroBanners(
  [{ ...DEFAULT_HERO_BANNERS[2], id: 'local-pdf', sortOrder: 1 }],
  new Date('2027-01-02T12:00:00+05:30')
);
const inIds = inWindow.map((b) => b.id).join(',');
if (inIds !== 'handwritten-notes,new-year-offer,free-omr-pdf,pyq-library,kids-worksheets') {
  fail(`slider order/count galat hai (offer window): ${inIds}`);
}
const outWindow = activeHeroBanners([], new Date('2027-01-05T12:00:00+05:30'));
const outIds = outWindow.map((b) => b.id).join(',');
if (outIds !== 'handwritten-notes,test-pass,free-omr-pdf,pyq-library,kids-worksheets') {
  fail(`slider order/count galat hai (offer ke baad): ${outIds}`);
}

for (const text of [
  'हाथ की लिखाई वाले',
  'CTET · MP TET',
  '₹149',
  'असली page ऐसा दिखेगा',
  '/images/notes/notes-cover.webp',
  '/images/notes/notes-page.webp',
  'Kalam Notes',
]) {
  if (!slide.includes(text)) fail(`notes banner slide me "${text}" gayab hai`);
}
if (!slide.includes("case 'handwritten-notes':")) fail('notes slide design id se nahi juda');
if (!carousel.includes('HANDWRITTEN_NOTES_BANNER_ID')) fail('carousel me notes intercept nahi');
if (!carousel.includes("onNavigate('notes')")) fail('notes slide /notes par nahi jata');
if (carousel.includes('notesSampleOpen')) fail('purana sample modal wapas aa gaya');
if (!carousel.includes("trackOMREvent('product_cta_clicked'")) fail('product_cta_clicked event nahi');
if (carousel.includes('Razorpay') || carousel.includes('openCheckout')) fail('notes par nakli checkout jud gaya');
for (const asset of [
  'public/images/notes/notes-cover.webp',
  'public/images/notes/notes-page.webp',
  'public/fonts/kalam-regular.woff2',
  'public/fonts/kalam-bold.woff2',
]) {
  if (!existsSync(asset)) fail(`asset gayab hai: ${asset}`);
}

console.log('PASS: handwritten notes banner slider pehli slide, click seedha /notes, neeche section nahi');

// CTET Paper 1 Notes live: checkout + free sample PDF + fail-closed gate.
const notesPage = readFileSync('src/pages/NotesPage.tsx', 'utf8');
for (const text of [
  'ctet-paper-1-notes',
  'खरीदें ₹149',
  '/notes/ctet-paper1-notes-sample-hindi.pdf',
  '/notes/ctet-paper1-notes-sample-english.pdf',
  '50 chapter · 780 MCQ',
]) {
  if (!notesPage.includes(text)) fail(`NotesPage me "${text}" gayab hai`);
}
for (const asset of [
  'public/notes/ctet-paper1-notes-sample-hindi.pdf',
  'public/notes/ctet-paper1-notes-sample-english.pdf',
]) {
  if (!existsSync(asset)) fail(`sample asset gayab hai: ${asset}`);
}
const razorpayLib = readFileSync('api/_lib/razorpay.ts', 'utf8');
if (!razorpayLib.includes("productFamily: 'handwritten-notes'")) fail('notes plan server catalog me nahi');
const createOrder = readFileSync('api/payments/create-order.ts', 'utf8');
if (!createOrder.includes('DELIVERY_NOT_READY')) fail('notes fail-closed asset gate gayab hai');
console.log('PASS: CTET Paper 1 notes checkout + free sample + fail-closed gate');
