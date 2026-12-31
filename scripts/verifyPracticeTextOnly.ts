// Practice workspace: Paper PDF preview phone par hang karta tha
// (150-question branded PDF browser me banta tha). Ritik ka faisla:
// practice me sirf Questions text + OMR, PDF sirf download button se.
// Local PDF practice (student ki apni upload) viewer barkarar rahe.
import { readFileSync } from 'node:fs';

const src = readFileSync('src/pages/pyq/PYQPracticeWorkspace.tsx', 'utf8');
const fail = (msg: string) => {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
};

if (src.includes('buildBrandedPdfPreviewForPaper')) fail('preview PDF builder abhi bhi practice me hai');
if (src.includes('paperView')) fail('Paper PDF | Questions toggle abhi bhi hai');
if (src.includes('previewPdf')) fail('preview PDF state abhi bhi hai');
if (src.includes('paper PDF ban raha hai')) fail('hang wala loading text abhi bhi hai');
if (!src.includes("useState<'questions' | 'omr'>('questions')")) fail('mobile tab Questions default nahi');
if (!src.includes('handleBrandedPdfDownload')) fail('alag PDF download button gayab hai');
if (!src.includes('data={localPdfBytes}')) fail('Local PDF practice viewer gayab hai');
if (src.includes('src={mode ===')) fail('published paper PDF viewer abhi bhi hai');

console.log('PASS: practice text-only (Questions + OMR), PDF download alag, local PDF viewer barkarar');
