/**
 * Crisp A4 PDF generators for OMRWallah Teacher Tools & Free Resources Hub.
 * Dynamically imports jsPDF so it stays out of the initial homepage bundle.
 */

export interface PrintableWorksheetConfig {
  schoolName: string;
  examTitle: string;
  subject: string;
  className: string;
  date: string;
  totalMarks: string;
  duration: string;
  instructions: string;
  prompts: string[];
  answerLinesPerItem: number;
  showStudentInfo: boolean;
}

export interface MathProblemItem {
  prompt: string;
  answer: string;
}

export interface McqPaperItem {
  question: string;
  options: [string, string, string, string];
  correct: 'A' | 'B' | 'C' | 'D';
  marks: number;
}

async function createDoc() {
  const { jsPDF } = await import('jspdf');
  return new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
}

function drawHeaderBlock(
  doc: import('jspdf').jsPDF,
  opts: {
    schoolName: string;
    examTitle: string;
    subject: string;
    className: string;
    date: string;
    totalMarks?: string;
    duration?: string;
    showStudentInfo?: boolean;
  }
): number {
  const pageW = 210;
  const margin = 14;
  let y = 14;

  doc.setDrawColor(30, 27, 75);
  doc.setLineWidth(0.6);
  doc.rect(margin, y - 4, pageW - margin * 2, 24);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(30, 27, 75);
  doc.text(opts.schoolName || 'School / Coaching Institute', pageW / 2, y + 2, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(opts.examTitle || 'Practice Worksheet', pageW / 2, y + 8, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const metaParts = [
    opts.subject ? `Subject: ${opts.subject}` : '',
    opts.className ? `Class: ${opts.className}` : '',
    opts.date ? `Date: ${opts.date}` : '',
    opts.duration ? `Time: ${opts.duration}` : '',
    opts.totalMarks ? `Max Marks: ${opts.totalMarks}` : '',
  ].filter(Boolean);
  doc.text(metaParts.join('   |   '), pageW / 2, y + 15, { align: 'center' });

  y += 26;

  if (opts.showStudentInfo !== false) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text('Student Name: ___________________________', margin, y);
    doc.text('Roll No: _______________', 115, y);
    doc.text('Section: ________', 165, y);
    y += 6;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageW - margin, y);
    y += 6;
  }

  return y;
}

function drawFooter(doc: import('jspdf').jsPDF) {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Generated free with OMRWallah (omrwallah.in)', 14, 289);
    doc.text(`Page ${i} of ${totalPages}`, 196, 289, { align: 'right' });
  }
}

export async function exportWorksheetPdf(cfg: PrintableWorksheetConfig): Promise<void> {
  const doc = await createDoc();
  const margin = 14;
  let y = drawHeaderBlock(doc, cfg);

  if (cfg.instructions.trim()) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(`Instructions: ${cfg.instructions}`, 182);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4 + 4;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);

  cfg.prompts.forEach((p, idx) => {
    const needed = 8 + cfg.answerLinesPerItem * 7;
    if (y + needed > 276) {
      doc.addPage();
      y = 18;
    }
    const lines = doc.splitTextToSize(`${idx + 1}. ${p}`, 182);
    doc.text(lines, margin, y);
    y += lines.length * 5 + 2;

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    for (let l = 0; l < cfg.answerLinesPerItem; l++) {
      doc.line(margin + 5, y + l * 6.5, 196, y + l * 6.5);
    }
    y += cfg.answerLinesPerItem * 6.5 + 5;
  });

  drawFooter(doc);
  doc.save(`omrwallah-worksheet-${(cfg.subject || 'class').toLowerCase().replace(/\s+/g, '-')}.pdf`);
}

export async function exportMathWorksheetPdf(
  meta: {
    schoolName: string;
    examTitle: string;
    subject: string;
    className: string;
    date: string;
    totalMarks: string;
    duration: string;
  },
  problems: MathProblemItem[],
  includeAnswerKey: boolean,
  columns: 2 | 3
): Promise<void> {
  const doc = await createDoc();
  const margin = 14;
  let y = drawHeaderBlock(doc, { ...meta, showStudentInfo: true });

  const colW = (182 - (columns - 1) * 6) / columns;
  const rowH = 14;
  let col = 0;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);

  problems.forEach((item, idx) => {
    if (y + rowH > 276) {
      doc.addPage();
      y = 18;
      col = 0;
    }
    const x = margin + col * (colW + 6);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y - 5, colW, rowH - 2, 1.5, 1.5);
    doc.setFont('helvetica', 'bold');
    doc.text(`${idx + 1}.`, x + 2.5, y + 1);
    doc.setFont('helvetica', 'normal');
    doc.text(`${item.prompt} = ________`, x + 9, y + 1);

    col += 1;
    if (col >= columns) {
      col = 0;
      y += rowH;
    }
  });

  if (includeAnswerKey) {
    doc.addPage();
    let ky = 20;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(30, 27, 75);
    doc.text(`Answer Key — ${meta.examTitle || 'Mathematics Worksheet'}`, 105, ky, {
      align: 'center',
    });
    ky += 10;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);

    const kCols = 4;
    const kColW = 182 / kCols;
    problems.forEach((item, idx) => {
      const r = Math.floor(idx / kCols);
      const c = idx % kCols;
      const py = ky + r * 7;
      if (py > 276) return;
      doc.text(`${idx + 1}. ${item.answer}`, margin + c * kColW, py);
    });
  }

  drawFooter(doc);
  doc.save('omrwallah-maths-worksheet.pdf');
}

export async function exportMcqPaperPdf(
  meta: {
    schoolName: string;
    examTitle: string;
    subject: string;
    className: string;
    date: string;
    totalMarks: string;
    duration: string;
    instructions: string;
  },
  items: McqPaperItem[],
  includeAnswerKey: boolean
): Promise<void> {
  const doc = await createDoc();
  const margin = 14;
  let y = drawHeaderBlock(doc, { ...meta, showStudentInfo: true });

  if (meta.instructions.trim()) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(meta.instructions, 182);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4 + 4;
  }

  items.forEach((q, idx) => {
    const qLines = doc.splitTextToSize(
      `Q${idx + 1}. ${q.question}  [${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}]`,
      182
    );
    const needed = qLines.length * 4.8 + 14;
    if (y + needed > 276) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(qLines, margin, y);
    y += qLines.length * 4.8 + 1;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    const labels = ['A', 'B', 'C', 'D'];
    doc.text(`(${labels[0]}) ${q.options[0]}`, margin + 4, y);
    doc.text(`(${labels[1]}) ${q.options[1]}`, 108, y);
    y += 5;
    doc.text(`(${labels[2]}) ${q.options[2]}`, margin + 4, y);
    doc.text(`(${labels[3]}) ${q.options[3]}`, 108, y);
    y += 7.5;
  });

  if (includeAnswerKey) {
    doc.addPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(30, 27, 75);
    doc.text(`Answer Key — ${meta.examTitle || 'MCQ Question Paper'}`, 105, 20, {
      align: 'center',
    });
    let ky = 32;
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    const cols = 5;
    const colW = 182 / cols;
    items.forEach((q, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      doc.text(`Q${idx + 1}: ${q.correct}`, margin + c * colW, ky + r * 8);
    });
  }

  drawFooter(doc);
  doc.save('omrwallah-mcq-question-paper.pdf');
}

export async function exportAnswerKeyGridPdf(
  title: string,
  subtitle: string,
  entries: Array<{ q: number; ans: string }>
): Promise<void> {
  const doc = await createDoc();
  let y = drawHeaderBlock(doc, {
    schoolName: 'Answer Key Sheet',
    examTitle: title || 'Official Practice Answer Key',
    subject: subtitle || `${entries.length} Questions`,
    className: '',
    date: new Date().toISOString().slice(0, 10),
    showStudentInfo: false,
  });

  const cols = 5;
  const colW = 182 / cols;
  const cellH = 8.5;
  let r = 0;

  entries.forEach((entry, idx) => {
    const c = idx % cols;
    if (idx > 0 && c === 0) r += 1;
    const py = y + r * cellH;
    if (py + cellH > 278) {
      doc.addPage();
      y = 18;
      r = 0;
    }
    const drawY = y + r * cellH;
    const x = 14 + c * colW;
    doc.setDrawColor(203, 213, 225);
    doc.rect(x, drawY, colW, cellH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`${entry.q}.`, x + 3, drawY + 5.7);
    doc.setTextColor(30, 27, 75);
    doc.text(entry.ans, x + colW - 4, drawY + 5.7, { align: 'right' });
  });

  drawFooter(doc);
  doc.save('omrwallah-answer-key.pdf');
}

export async function exportQuestionNumberingPdf(
  title: string,
  sections: Array<{ name: string; count: number; marksEach: number }>
): Promise<void> {
  const doc = await createDoc();
  let y = drawHeaderBlock(doc, {
    schoolName: 'Question Numbering Sheet',
    examTitle: title || 'Structured Response Sheet',
    subject: `${sections.reduce((s, x) => s + x.count, 0)} Questions`,
    className: '',
    date: new Date().toISOString().slice(0, 10),
    showStudentInfo: true,
  });

  let num = 1;
  sections.forEach((sec) => {
    if (y + 16 > 276) {
      doc.addPage();
      y = 18;
    }
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y - 4, 182, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 27, 75);
    doc.text(
      `${sec.name} (${sec.count} questions × ${sec.marksEach} marks)`,
      17,
      y + 1
    );
    y += 9;

    const cols = 4;
    const colW = 182 / cols;
    let col = 0;
    for (let i = 0; i < sec.count; i++) {
      if (y + 9 > 276) {
        doc.addPage();
        y = 18;
        col = 0;
      }
      const x = 14 + col * colW;
      doc.setDrawColor(203, 213, 225);
      doc.rect(x, y - 4, colW - 2, 7.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text(`Q${num}:`, x + 2.5, y + 1);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      doc.text(`[  /${sec.marksEach}]`, x + colW - 4, y + 1, { align: 'right' });
      num += 1;
      col += 1;
      if (col >= cols) {
        col = 0;
        y += 9;
      }
    }
    if (col !== 0) y += 9;
    y += 4;
  });

  drawFooter(doc);
  doc.save('omrwallah-question-numbering.pdf');
}

export async function exportBlankAnswerSheetPdf(
  title: string,
  style: 'lined' | 'grid' | 'dot',
  spacingMm: number,
  showMargin: boolean
): Promise<void> {
  const doc = await createDoc();
  const topY = drawHeaderBlock(doc, {
    schoolName: 'Blank Answer Sheet',
    examTitle: title || 'Written Examination Sheet',
    subject: '',
    className: '',
    date: '',
    showStudentInfo: true,
  });

  const left = 14;
  const right = 196;
  const bottom = 278;

  if (showMargin && style === 'lined') {
    doc.setDrawColor(244, 114, 182);
    doc.setLineWidth(0.3);
    doc.line(left + 16, topY, left + 16, bottom);
  }

  if (style === 'lined') {
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    for (let y = topY + spacingMm; y <= bottom; y += spacingMm) {
      doc.line(left, y, right, y);
    }
  } else if (style === 'grid') {
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    for (let y = topY; y <= bottom; y += spacingMm) {
      doc.line(left, y, right, y);
    }
    for (let x = left; x <= right; x += spacingMm) {
      doc.line(x, topY, x, bottom);
    }
  } else {
    doc.setFillColor(148, 163, 184);
    for (let y = topY + spacingMm / 2; y <= bottom; y += spacingMm) {
      for (let x = left + spacingMm / 2; x <= right; x += spacingMm) {
        doc.circle(x, y, 0.35, 'F');
      }
    }
  }

  drawFooter(doc);
  doc.save(`omrwallah-blank-${style}-sheet.pdf`);
}

export async function exportMultiplicationTablesPdf(fromTable: number, toTable: number): Promise<void> {
  const doc = await createDoc();
  const start = Math.max(1, Math.min(20, fromTable));
  const end = Math.max(start, Math.min(20, toTable));
  const margin = 14;
  let y = 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(30, 27, 75);
  doc.text(`Multiplication Tables (${start} to ${end})`, 105, y, { align: 'center' });
  y += 10;

  const cols = 4;
  const colW = (182 - (cols - 1) * 4) / cols;
  const boxH = 54;
  let col = 0;

  for (let t = start; t <= end; t++) {
    if (y + boxH > 278) {
      doc.addPage();
      y = 18;
      col = 0;
    }
    const x = margin + col * (colW + 4);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, y, colW, boxH, 2, 2);
    doc.setFillColor(241, 245, 249);
    doc.rect(x, y, colW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 27, 75);
    doc.text(`Table of ${t}`, x + colW / 2, y + 5.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    for (let m = 1; m <= 10; m++) {
      doc.text(`${t} × ${m} = ${t * m}`, x + colW / 2, y + 12.5 + (m - 1) * 4.2, {
        align: 'center',
      });
    }

    col += 1;
    if (col >= cols) {
      col = 0;
      y += boxH + 5;
    }
  }

  drawFooter(doc);
  doc.save(`omrwallah-multiplication-tables-${start}-${end}.pdf`);
}

export async function exportStudyPlannerPdf(title: string): Promise<void> {
  const doc = await createDoc();
  let y = drawHeaderBlock(doc, {
    schoolName: 'Weekly Study Planner',
    examTitle: title || 'Balanced Exam Preparation Schedule',
    subject: '7-Day Printable Grid',
    className: '',
    date: '',
    showStudentInfo: false,
  });

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const slots = ['Morning', 'Afternoon', 'Evening', 'Revision'];
  const dayColW = 28;
  const slotW = (182 - dayColW) / slots.length;

  doc.setFillColor(30, 27, 75);
  doc.rect(14, y, 182, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('Day', 16, y + 6);
  slots.forEach((s, i) => {
    doc.text(s, 14 + dayColW + i * slotW + 2, y + 6);
  });
  y += 9;

  doc.setTextColor(30, 41, 59);
  days.forEach((day) => {
    doc.setDrawColor(203, 213, 225);
    doc.rect(14, y, dayColW, 24);
    doc.setFont('helvetica', 'bold');
    doc.text(day, 16, y + 13);
    slots.forEach((_, i) => {
      doc.rect(14 + dayColW + i * slotW, y, slotW, 24);
    });
    y += 24;
  });

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 27, 75);
  doc.text('Top 3 Weekly Goals & Notes:', 14, y);
  y += 5;
  doc.setDrawColor(203, 213, 225);
  for (let i = 0; i < 4; i++) {
    doc.line(14, y + i * 7, 196, y + i * 7);
  }

  drawFooter(doc);
  doc.save('omrwallah-weekly-study-planner.pdf');
}
