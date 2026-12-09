import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsPDF } from 'jspdf';
import {
  DEMO_CTET_PDF_FILENAME,
  DEMO_CTET_SAMPLE_QUESTIONS,
  DEMO_CTET_SECTIONS,
} from '../src/data/demoPyqPaper';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PYQ_PDF_OUT_DIR = path.resolve(ROOT_DIR, 'public/pyq-pdfs');

const DEMO_HEADER_BANNER =
  'DEMONSTRATION / SAMPLE — NOT AN OFFICIAL PYQ  |  OMRWALLAH PRACTICE TESTING ONLY';

function drawPageChrome(doc: jsPDF, pageNum: number, totalPages: number) {
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm

  // Top amber/green notice bar on EVERY page
  doc.setFillColor(254, 243, 199); // warm amber-100
  doc.setDrawColor(217, 119, 6); // amber-600
  doc.setLineWidth(0.3);
  doc.rect(12, 8, pageWidth - 24, 9, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(146, 64, 14); // amber-800
  doc.text(DEMO_HEADER_BANNER, pageWidth / 2, 13.7, { align: 'center' });

  // Bottom footer bar on EVERY page
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(12, pageHeight - 15, pageWidth - 12, pageHeight - 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'OMRWallah • Demonstration / Sample Question Paper (Not an Official CBSE/CTET PYQ) • Free Practice',
    12,
    pageHeight - 10.5
  );
  doc.text(`Page ${pageNum} of ${totalPages}`, pageWidth - 12, pageHeight - 10.5, {
    align: 'right',
  });
}

/**
 * Generates the real multi-page A4 demonstration sample PDF at
 * public/pyq-pdfs/demo-ctet-sample-paper.pdf with all 30 original questions.
 */
export function generateDemoPyqPdf(): {
  filePath: string;
  pageCount: number;
  sizeBytes: number;
} {
  fs.mkdirSync(PYQ_PDF_OUT_DIR, { recursive: true });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const maxContentY = pageHeight - 22;

  // Cover / Header block on Page 1
  let cursorY = 23;

  doc.setFillColor(22, 101, 52); // V23 primary green #166534
  doc.roundedRect(marginX, cursorY, contentWidth, 24, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  doc.text(
    'CTET PAPER 1 STYLE PRACTICE SET (30 QUESTIONS)',
    pageWidth / 2,
    cursorY + 9,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(220, 252, 231);
  doc.text(
    'DEMONSTRATION / SAMPLE — NOT AN OFFICIAL PYQ  •  Paper Code: DEMO-CTET-P1-30Q',
    pageWidth / 2,
    cursorY + 15.5,
    { align: 'center' }
  );
  doc.setFontSize(8.2);
  doc.text(
    'Total Questions: 30  |  Max Marks: 30 (+1 / 0)  |  Duration: 30 Minutes  |  Official CTET Portal: https://ctet.nic.in/',
    pageWidth / 2,
    cursorY + 21,
    { align: 'center' }
  );

  cursorY += 29;

  // Brief Instructions box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, cursorY, contentWidth, 24, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('IMPORTANT NOTICE & INSTRUCTIONS', marginX + 3, cursorY + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const introLines = [
    '1. This paper is an original 30-question DEMONSTRATION / SAMPLE practice set created solely for testing OMRWallah.',
    '2. It is NOT an official CBSE/CTET previous year question paper. Visit https://ctet.nic.in/ for official CTET papers.',
    '3. Mark your answers on the Digital OMR Sheet alongside this PDF. Marking scheme: +1 for correct, 0 negative marking.',
  ];
  introLines.forEach((line, idx) => {
    doc.text(line, marginX + 3, cursorY + 11 + idx * 4.2);
  });

  cursorY += 29;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > maxContentY) {
      doc.addPage();
      cursorY = 23;
    }
  };

  for (const section of DEMO_CTET_SECTIONS) {
    const sectionQuestions = DEMO_CTET_SAMPLE_QUESTIONS.filter(
      (q) => q.questionNo >= section.startQ && q.questionNo <= section.endQ
    );

    // Ensure section header + at least first question stay together
    ensureSpace(34);

    doc.setFillColor(240, 253, 244); // emerald/green-50
    doc.setDrawColor(134, 239, 172); // green-300
    doc.setLineWidth(0.3);
    doc.rect(marginX, cursorY, contentWidth, 8.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(20, 83, 45); // #14532D
    doc.text(
      `${section.name}  (Q${section.startQ} – Q${section.endQ})`,
      marginX + 3,
      cursorY + 5.6
    );
    cursorY += 12;

    for (const q of sectionQuestions) {
      const qLabel = `Q${q.questionNo}. ${q.questionText}`;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      const qLines = doc.splitTextToSize(qLabel, contentWidth - 2) as string[];

      const optionLabels = ['(A)', '(B)', '(C)', '(D)'] as const;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      const optionBlocks = q.options.map((opt, idx) =>
        doc.splitTextToSize(`${optionLabels[idx]} ${opt}`, contentWidth - 8) as string[]
      );

      const totalOptionLines = optionBlocks.reduce((acc, lines) => acc + lines.length, 0);
      const estimatedHeight = qLines.length * 4.4 + totalOptionLines * 4.0 + 7.5;

      ensureSpace(estimatedHeight);

      // Question text
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(15, 23, 42);
      doc.text(qLines, marginX + 1, cursorY);
      cursorY += qLines.length * 4.4 + 1.2;

      // Options
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(30, 41, 59);
      for (const optLines of optionBlocks) {
        doc.text(optLines, marginX + 5.5, cursorY);
        cursorY += optLines.length * 4.0 + 0.6;
      }

      // Subtle divider between questions
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.18);
      doc.line(marginX, cursorY + 1, marginX + contentWidth, cursorY + 1);
      cursorY += 4.5;
    }

    cursorY += 2;
  }

  // Stamp top demo banner + footer on EVERY page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawPageChrome(doc, p, totalPages);
  }

  const outPath = path.join(PYQ_PDF_OUT_DIR, DEMO_CTET_PDF_FILENAME);
  const bytes = Buffer.from(doc.output('arraybuffer'));
  if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    throw new Error('Generated demo CTET sample PDF is missing valid %PDF- header');
  }
  fs.writeFileSync(outPath, bytes);

  return {
    filePath: outPath,
    pageCount: totalPages,
    sizeBytes: bytes.length,
  };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const res = generateDemoPyqPdf();
  console.log(
    `Generated demonstration sample PDF: ${res.filePath} (${(res.sizeBytes / 1024).toFixed(1)} KB, ${res.pageCount} pages)`
  );
}
