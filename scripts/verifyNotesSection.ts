// Homepage Handwritten Notes section (preview jaisa notebook layout).
// Notes checkout abhi live nahi: Buy par nakli payment nahi, "जल्द आ रहा है"
// + interest track; Sample asal notes page dikhata hai.
import { existsSync, readFileSync } from 'node:fs';

const home = readFileSync('src/pages/HomePage.tsx', 'utf8');
const section = readFileSync('src/components/home/HandwrittenNotesSection.tsx', 'utf8');
const fail = (msg: string) => {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
};

if (!home.includes('<HandwrittenNotesSection variant="mobile" />')) fail('mobile homepage me notes section nahi');
if (!home.includes('<HandwrittenNotesSection variant="desktop" />')) fail('desktop homepage me notes section nahi');
for (const text of ['हाथ की लिखाई', 'CTET · MP TET', 'मुफ़्त Sample देखें', 'सभी Notes देखें', 'असली page ऐसा दिखेगा', '₹149', 'जल्द आ रहा है']) {
  if (!section.includes(text)) fail(`notes section me "${text}" gayab hai`);
}
for (const id of ['ctet-paper-1-notes', 'ctet-paper-2-notes', 'mp-tet-notes']) {
  if (!section.includes(id)) fail(`product card ${id} gayab hai`);
}
if (section.includes('Razorpay') || section.includes('openCheckout')) fail('notes par nakli checkout jud gaya');
if (!section.includes("trackOMREvent('sample_viewed'")) fail('sample_viewed event nahi');
if (!section.includes("trackOMREvent('product_cta_clicked'")) fail('product_cta_clicked event nahi');
for (const asset of [
  'public/images/notes/notes-cover.webp',
  'public/images/notes/notes-page.webp',
  'public/fonts/kalam-regular.woff2',
  'public/fonts/kalam-bold.woff2',
]) {
  if (!existsSync(asset)) fail(`asset gayab hai: ${asset}`);
}

console.log('PASS: homepage handwritten notes section (mobile+desktop), sample asal page, buy = jald aayega + interest track');
