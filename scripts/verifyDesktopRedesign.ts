// Desktop homepage redesign file same-to-same; mobile homepage alag hai.
import { readFileSync } from 'node:fs';

const home = readFileSync('src/pages/HomePage.tsx', 'utf8');
const desktop = readFileSync('src/components/home/DesktopHomeRedesign.tsx', 'utf8');
const navbar = readFileSync('src/components/common/Navbar.tsx', 'utf8');
const footer = readFileSync('src/components/common/Footer.tsx', 'utf8');
const notes = readFileSync('src/pages/NotesPage.tsx', 'utf8');
const app = readFileSync('src/App.tsx', 'utf8');
const fail = (msg: string): never => {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
};

// Mobile homepage waisa hi, desktop naya component
if (!home.includes('md:hidden')) fail('mobile homepage gayab');
if (!home.includes('<DesktopHomeRedesign')) fail('desktop redesign homepage me nahi');
if (!desktop.includes('hidden bg-[#f3f6fb]') || !desktop.includes('md:block')) {
  fail('desktop redesign sirf desktop par nahi');
}

// File wala text
for (const text of [
  'हाथ की लिखाई वाले Notes',
  'Practice today.',
  'Print. Practice.',
  'Real exam practice.',
  'Start your preparation',
  'Handwritten Notes',
  'Free OMR PDFs',
  'Previous Year Papers',
  'Total OMR + CBT',
  'Popular exams',
  'Choose your exam to find relevant resources.',
  'Answer sheets &amp; tools',
  'Your preparation',
  'Popular free OMR sheets',
  'Compare plans',
  '₹149',
]) {
  if (!desktop.includes(text)) fail(`desktop redesign me "${text}" gayab hai`);
}

// Column file jaise: practice 5, exams 6, stats 4, pdf 2
for (const cls of ['min-[1001px]:grid-cols-5', 'min-[1201px]:grid-cols-6', 'grid-cols-4', 'grid-cols-2']) {
  if (!desktop.includes(cls)) fail(`desktop column class ${cls} gayab hai`);
}

// Navbar file jaisa flat, search ke andar button nahi
for (const text of ['Free PDFs', 'OMR Practice', 'CBT Tests', 'PYQ Papers', 'Notes', 'Test Pass', 'Tools', 'Search exams, PDFs…', 'Create OMR', 'नया']) {
  if (!navbar.includes(text)) fail(`navbar me "${text}" gayab hai`);
}
if (navbar.includes('desktopNavGroups')) fail('navbar me purane dropdown group wapas aa gaye');
const searchForm = navbar.slice(navbar.indexOf('Search exams, PDFs…') - 2000, navbar.indexOf('Search exams, PDFs…') + 500);
if (searchForm.includes('type="submit"')) fail('navbar search ke andar extra button aa gaya');

// Footer desktop file jaisa, mobile footer barkarar
for (const text of ['Desktop footer', 'Handwritten Notes', 'Free OMR sheets, digital practice']) {
  if (!footer.includes(text)) fail(`footer me "${text}" gayab hai`);
}
if (!footer.includes('md:hidden')) fail('mobile footer gayab');

// Notes page + route, nakli checkout nahi
for (const text of ['CTET Paper 1 Notes', 'CTET Paper 2 Notes', 'MP TET Notes', 'मुफ़्त Sample', 'खरीदें', 'Notes जल्द आ रहे हैं']) {
  if (!notes.includes(text)) fail(`notes page me "${text}" gayab hai`);
}
if (notes.includes('Razorpay') || notes.includes('openCheckout')) fail('notes par nakli checkout jud gaya');
if (!app.includes("'notes'")) fail('app me notes route nahi');

console.log('PASS: desktop homepage redesign same-to-same, navbar flat bina extra button, mobile untouched, notes page live route');
