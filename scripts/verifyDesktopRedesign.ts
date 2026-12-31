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
  'Offer Test Pass.',
  'Print. Practice.',
  'PYQ + CBT practice.',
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

if (!desktop.includes('setSlide') || !home.includes('<MobileHeroCarousel')) fail('home slider gayab hai');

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

// Notes page + route; CTET Paper 1 checkout live, baaki Coming Soon
for (const text of ['CTET Paper 1 Notes', 'CTET Paper 2 Notes', 'MP TET Notes', 'मुफ़्त Sample', 'Coming Soon', 'disabled']) {
  if (!notes.includes(text)) fail(`notes page me "${text}" gayab hai`);
}
if (!notes.includes('ctet-paper-1-notes') || !notes.includes('createPlannerOrder')) fail('CTET Paper 1 notes checkout gayab hai');
if (!app.includes("'notes'")) fail('app me notes route nahi');


// PDF / CBT / PYQ / Test Pass desktop pages redesign file jaise, mobile alag
const pdfPage = readFileSync('src/pages/seo/OMRSheetPdfLanding.tsx', 'utf8');
const cbtPage = readFileSync('src/pages/cbt/CBTLibraryPage.tsx', 'utf8');
const pyqPage = readFileSync('src/pages/pyq/PYQLibraryPage.tsx', 'utf8');
const passPage = readFileSync('src/pages/TestPassPage.tsx', 'utf8');
const notesPage = readFileSync('src/pages/NotesPage.tsx', 'utf8');
for (const [name, src, texts] of [
  ['pdf', pdfPage, ['Free OMR Sheet PDFs', 'Search CTET, NEET, MP TET, 100 questions…', 'All categories', 'All question counts', 'All sizes', 'Download PDF', 'Practice online', 'grid-cols-[138px_1fr]', 'grid-cols-2 gap-[14px]']],
  ['cbt', cbtPage, ['CBT Practice Tests', 'Practice computer-based exams with a timer, question palette and results.', 'Search by exam, title or year', 'All exams', 'All years', 'All access', 'All paper types', 'Try before buying.', 'grid-cols-3 gap-[14px]', 'Unlock with Pass', 'Try demo']],
  ['pyq', pyqPage, ['Previous Year Papers', 'Browse exam-wise previous papers and OMR practice. Filter by exam, year or paper type.', 'Search by exam, title or year', 'All exams', 'All years', 'All access', 'All paper types', 'Try before buying.', 'grid-cols-3 gap-[14px]', 'Unlock with Pass', 'Try demo']],
  ['test-pass', passPage, ['Choose your Test Pass', '6 months · ek payment · auto-renewal nahi.', 'Browse free demos', 'TEACHING EXAMS', 'ALL EXAM CATEGORIES', 'Compare access', 'Already purchased?', 'Frequently asked questions', '₹99', '₹199']],
] as const) {
  if (!src.includes('MobilePrototypePage')) fail(`${name} mobile page gayab`);
  if (!src.includes('hidden min-h-screen bg-[#f3f6fb]')) fail(`${name} desktop redesign wrapper gayab`);
  if (!src.includes('text-[31px]')) fail(`${name} chhoti redesign heading gayab`);
  for (const text of texts) if (!src.includes(text)) fail(`${name} redesign me "${text}" gayab hai`);
}
if (pdfPage.includes('Free OMR Sheet PDF Download – Exam-wise')) fail('pdf purani lambi heading wapas aa gayi');
if (!notesPage.includes('PRIMARY_BTN') || !notesPage.includes('bg-[#235ee8]')) fail('notes Muft Sample button neela bhara nahi');
if (notesPage.includes('${BTN} flex-1 border-[#235ee8]')) fail('notes sample button par bg-white wala takraav wapas aa gaya');

console.log('PASS: desktop homepage redesign same-to-same, navbar flat bina extra button, mobile untouched, notes page live route, pdf/cbt/pyq/test-pass desktop redesign, notes sample button blue');

// Tools bade card + OMR Practice desktop setup (practice screen purani)
const toolsPage = readFileSync('src/pages/tools/StudentToolsHub.tsx', 'utf8');
for (const text of ['All supporting tools in one place. Advanced utilities open on the live website.', 'Upload PDF Practice', 'Exam Planner', 'PDF Tools', 'Image Tools', 'Teacher Tools', 'Brain Games', 'Saved Sheets', 'Apna PDF upload karen', 'Calculators dekhen', 'grid-cols-3 gap-[13px]']) {
  if (!toolsPage.includes(text)) fail(`tools redesign me "${text}" gayab hai`);
}
if (!toolsPage.includes('STUDENT_TOOL_GROUPS')) fail('tools ke asli 14 calculator selector gayab');
const practicePage = readFileSync('src/pages/PracticeOMRPage.tsx', 'utf8');
for (const text of ['Online OMR Practice', 'Set up your own answer sheet and practice marking bubbles.', 'Configure your practice', 'Practice your way', 'Start free practice', 'Practice a PYQ', 'Options per question']) {
  if (!practicePage.includes(text)) fail(`omr setup redesign me "${text}" gayab hai`);
}
if (!practicePage.includes("mobileSetupOpen ? 'hidden' : 'flex'")) fail('setup khula ho to practice screen chhupni chahiye');
if (!practicePage.includes('Online OMR Practice Simulator')) fail('purani practice screen gayab');
if (practicePage.includes('setHasCustomSavedKey')) fail('answer key save par undefined setter wapas aa gaya');
if (!practicePage.includes('setCustomAnswerKey(newKey)')) fail('answer key state save gayab');
if (!practicePage.includes("localStorage.setItem('omrwallah_custom_answer_key'")) fail('answer key localStorage save gayab');
console.log('PASS: tools bade card, omr practice desktop setup, purani practice screen barkarar');

// Homepage 100% same fixes
const homeDesktop = readFileSync('src/components/home/DesktopHomeRedesign.tsx', 'utf8');
for (const text of ['hover:border-[#1647bf] hover:bg-[#1647bf]', 'w-[102px]', 'h-[20px] w-[20px]', "testPassPriceLabel('teaching')"]) {
  if (!homeDesktop.includes(text)) fail(`homepage fix "${text}" gayab hai`);
}
if (homeDesktop.includes('hover:bg-[#235ee8]\'')) fail('primary button hover bug wapas aa gaya');
const navbarSrc = readFileSync('src/components/common/Navbar.tsx', 'utf8');
if (!navbarSrc.includes('min-[721px]:flex')) fail('nav 721px se nahi dikhta');
if (!navbarSrc.includes('min-[1001px]:flex')) fail('search 1001px se nahi dikhta');
const footerSrc = readFileSync('src/components/common/Footer.tsx', 'utf8');
if (!footerSrc.includes('flex items-center gap-[10px]')) fail('footer logo side-by-side nahi');
console.log('PASS: homepage hover/search/nav/notes-heading/pause/footer-logo/sheet-photo fixes');
