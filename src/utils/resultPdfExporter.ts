import { UnifiedAttemptResult } from '../types/pyq';
import {
  describeDroppedPolicy,
  formatDurationSeconds,
  resolveAnswerKeyStatus,
} from './unifiedScoringEngine';

/**
 * Generates a real A4 Result Scorecard PDF for any UnifiedAttemptResult
 * (OMR PYQ or Local PDF Practice). Uses dynamic import of jsPDF so the PDF
 * library is loaded strictly on demand. Zero fabricated ranks, AIR, or percentiles.
 */
export async function generateUnifiedResultPdf(result: UnifiedAttemptResult): Promise<{
  bytes: Uint8Array;
  fileName: string;
}> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 18;
  let y = 14;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 16;
    }
  };

  const keyMeta = resolveAnswerKeyStatus(result);
  const isMissingKey = keyMeta.status === 'missing';
  const isPartialKey = keyMeta.status === 'partial';
  const hasAnswerKey = !isMissingKey;
  const responseAnsweredCount = result.questionReviews.filter((r) =>
    Boolean(r.studentAnswer && r.studentAnswer.trim())
  ).length;
  const responseBlankCount = Math.max(0, result.totalQuestions - responseAnsweredCount);

  // Header Banner
  doc.setFillColor(4, 120, 87); // #047857
  doc.roundedRect(marginX, y, contentW, 24, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(
    isMissingKey
      ? 'OMRWALLAH — OMR RESPONSE & TIME SUMMARY'
      : isPartialKey
      ? 'OMRWALLAH — PARTIAL KEY RESULT SCORECARD'
      : 'OMRWALLAH — PRACTICE RESULT SCORECARD',
    marginX + 5,
    y + 8.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(220, 252, 231);
  const titleLines = doc.splitTextToSize(result.paperTitle, contentW - 10) as string[];
  doc.text(titleLines[0] || result.paperTitle, marginX + 5, y + 14.5);

  doc.setFontSize(7.8);
  const metaText = `${result.examName}  |  Mode: ${result.examMode.toUpperCase()}  |  Version: v${
    result.paperVersion
  }  |  Submitted: ${new Date(result.submittedAt).toLocaleString()}`;
  doc.text(metaText, marginX + 5, y + 20.5);
  y += 28;

  // Demonstration Notice if applicable
  if (result.isDemonstration) {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, y, contentW, 9, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(146, 64, 14);
    doc.text(
      'DEMONSTRATION / SAMPLE — NOT AN OFFICIAL PYQ (Practice & Testing Scorecard)',
      pageWidth / 2,
      y + 5.7,
      { align: 'center' }
    );
    y += 12.5;
  }

  // Primary Summary KPIs (4 cards across)
  const kpiW = (contentW - 9) / 4;
  const kpis = hasAnswerKey
    ? [
        { label: 'FINAL SCORE', value: `${result.finalScore} / ${result.maximumMarks}` },
        { label: 'PERCENTAGE', value: `${result.percentage.toFixed(2)}%` },
        { label: 'ACCURACY', value: `${result.accuracy.toFixed(2)}%` },
        { label: 'TIME TAKEN', value: formatDurationSeconds(result.timeTakenSeconds) },
      ]
    : [
        { label: 'TOTAL QUESTIONS', value: String(result.totalQuestions) },
        { label: 'ANSWERED', value: String(responseAnsweredCount) },
        { label: 'BLANK', value: String(responseBlankCount) },
        { label: 'TIME TAKEN', value: formatDurationSeconds(result.timeTakenSeconds) },
      ];

  kpis.forEach((k, idx) => {
    const x = marginX + idx * (kpiW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, kpiW, 17, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 3, y + 5.5);

    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(k.value, x + 3, y + 13);
  });
  y += 21.5;

  if (!hasAnswerKey) {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(245, 158, 11);
    doc.roundedRect(marginX, y, contentW, 12, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(120, 53, 15);
    doc.text(
      'No answer key was provided for this practice sheet. Score was not calculated — only your recorded OMR bubble responses and time are shown below.',
      marginX + 3,
      y + 7.2,
      { maxWidth: contentW - 6 }
    );
    y += 16;
  } else {
    if (isPartialKey) {
      doc.setFillColor(254, 243, 199);
      doc.setDrawColor(245, 158, 11);
      doc.roundedRect(marginX, y, contentW, 12, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(120, 53, 15);
      doc.text(
        `Partial Answer Key: ${keyMeta.evaluatedCount} of ${result.totalQuestions} questions evaluated. Remaining ${keyMeta.notEvaluatedCount} questions are marked NOT EVALUATED and excluded from maximum marks.`,
        marginX + 3,
        y + 7.2,
        { maxWidth: contentW - 6 }
      );
      y += 15.5;
    }

    // Attempt & Marking Breakdown Strip
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(187, 247, 208);
    doc.roundedRect(marginX, y, contentW, 16, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(20, 83, 45);
    const notEvalSegment =
      keyMeta.notEvaluatedCount > 0 ? `   |   Not Eval: ${keyMeta.notEvaluatedCount}` : '';
    doc.text(
      `Total: ${result.totalQuestions}   |   Attempted: ${result.attempted}   |   Correct: ${result.correct}   |   Incorrect: ${result.incorrect}   |   Unattempted: ${result.unattempted}${notEvalSegment}   |   Dropped: ${result.dropped}`,
      marginX + 3,
      y + 6.2
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Positive Marks: +${result.positiveMarks}   |   Negative Marks: -${result.negativeMarks}   |   Bonus Marks: +${result.bonusMarks}   |   Final Score: ${result.finalScore}`,
      marginX + 3,
      y + 12.2
    );
    y += 20;

    // Dropped Policy Note
    if (result.dropped > 0 || result.droppedPolicy) {
      const policyLines = doc.splitTextToSize(
        `Dropped Question Policy: ${describeDroppedPolicy(result.droppedPolicy)}`,
        contentW - 4
      ) as string[];
      ensureSpace(policyLines.length * 4 + 4);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(policyLines, marginX, y);
      y += policyLines.length * 4 + 3.5;
    }

    // Section-Wise Performance Table
    if (result.sectionPerformance.length > 0) {
      ensureSpace(22);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text('Section-Wise Performance', marginX, y);
      y += 4.5;

      doc.setFillColor(241, 245, 249);
      doc.rect(marginX, y, contentW, 7, 'F');
      doc.setFontSize(7.6);
      doc.setTextColor(71, 85, 105);
      doc.text('Section', marginX + 2, y + 4.8);
      doc.text('Qs', marginX + 88, y + 4.8);
      doc.text('Att', marginX + 100, y + 4.8);
      doc.text('Cor', marginX + 114, y + 4.8);
      doc.text('Inc', marginX + 128, y + 4.8);
      doc.text('Score', marginX + 142, y + 4.8);
      doc.text('Acc%', marginX + 165, y + 4.8);
      y += 7;

      doc.setFont('helvetica', 'normal');
      for (const sec of result.sectionPerformance) {
        ensureSpace(7);
        doc.setTextColor(15, 23, 42);
        const secName = sec.sectionName.length > 44 ? `${sec.sectionName.slice(0, 42)}…` : sec.sectionName;
        doc.text(secName, marginX + 2, y + 4.8);
        doc.text(String(sec.totalQuestions), marginX + 88, y + 4.8);
        doc.text(String(sec.attempted), marginX + 100, y + 4.8);
        doc.text(String(sec.correct), marginX + 114, y + 4.8);
        doc.text(String(sec.incorrect), marginX + 128, y + 4.8);
        doc.text(`${sec.score}/${sec.maxScore}`, marginX + 142, y + 4.8);
        doc.text(`${sec.accuracy.toFixed(0)}%`, marginX + 165, y + 4.8);

        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.15);
        doc.line(marginX, y + 6.5, marginX + contentW, y + 6.5);
        y += 6.8;
      }
      y += 5;
    }
  }

  // Question-Wise Review
  ensureSpace(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(hasAnswerKey ? 'Question-Wise Review' : 'Recorded OMR Responses', marginX, y);
  y += 4.5;

  const drawReviewHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, contentW, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    doc.text('Q#', marginX + 2, y + 4.5);
    doc.text('Your Ans', marginX + 16, y + 4.5);
    doc.text('Accepted Key', marginX + 38, y + 4.5);
    doc.text('Status', marginX + 68, y + 4.5);
    doc.text('Marks', marginX + 94, y + 4.5);
    doc.text('Subject / Note', marginX + 112, y + 4.5);
    y += 6.5;
  };

  drawReviewHeader();

  for (const row of result.questionReviews) {
    if (y + 6.5 > bottomLimit) {
      doc.addPage();
      y = 16;
      drawReviewHeader();
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(15, 23, 42);
    doc.text(`Q${row.questionNo}`, marginX + 2, y + 4.3);
    doc.text(row.studentAnswer || '—', marginX + 16, y + 4.3);
    doc.text(
      !hasAnswerKey || row.status === 'not_evaluated'
        ? '—'
        : row.isDropped
        ? 'DROPPED'
        : row.acceptedAnswers.join(' / ') || 'N/A',
      marginX + 38,
      y + 4.3
    );

    if (!hasAnswerKey) {
      if (row.studentAnswer) doc.setTextColor(4, 120, 87);
      else doc.setTextColor(100, 116, 139);
      doc.text(row.studentAnswer ? 'ANS / NOT EVAL' : 'NOT EVALUATED', marginX + 68, y + 4.3);
    } else if (row.status === 'not_evaluated') {
      doc.setTextColor(180, 83, 9);
      doc.text(row.studentAnswer ? 'ANS / NOT EVAL' : 'NOT EVALUATED', marginX + 68, y + 4.3);
    } else {
      if (row.status === 'correct') doc.setTextColor(22, 101, 52);
      else if (row.status === 'incorrect') doc.setTextColor(185, 28, 28);
      else if (row.status === 'dropped') doc.setTextColor(180, 83, 9);
      else doc.setTextColor(100, 116, 139);
      doc.text(row.status.toUpperCase(), marginX + 68, y + 4.3);
    }

    doc.setTextColor(15, 23, 42);
    const marksLabel =
      !hasAnswerKey || row.status === 'not_evaluated'
        ? '—'
        : row.marksAwarded > 0
        ? `+${row.marksAwarded}`
        : String(row.marksAwarded);
    doc.text(marksLabel, marginX + 94, y + 4.3);

    const note = row.subject || row.sectionName || '';
    doc.setTextColor(71, 85, 105);
    doc.text(note.length > 36 ? `${note.slice(0, 34)}…` : note, marginX + 112, y + 4.3);

    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.15);
    doc.line(marginX, y + 5.8, marginX + contentW, y + 5.8);
    y += 6;
  }

  // Stamp footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'OMRWallah — Practice Today. Perform Better Tomorrow. Free self-evaluation scorecard (No fake AIR/percentile).',
      marginX,
      pageHeight - 8.5
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  const arrayBuffer = doc.output('arraybuffer');
  const bytes = new Uint8Array(arrayBuffer);
  const safeSlug = (result.paperSlug || result.paperId).replace(/[^a-z0-9-_]/gi, '-').slice(0, 50) || 'result';
  const fileName = `omrwallah-scorecard-${safeSlug}.pdf`;
  return { bytes, fileName };
}

function triggerBrowserPdfDownload(bytes: Uint8Array, fileName: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadUnifiedResultPdf(
  result: UnifiedAttemptResult,
  ownerScope = 'guest'
): Promise<{ fileName: string; bytes: Uint8Array }> {
  const { bytes, fileName } = await generateUnifiedResultPdf(result);
  triggerBrowserPdfDownload(bytes, fileName);

  const { inferUnifiedAttemptMode, recordStudentPdfDownload } = await import(
    '../services/studentWorkspaceService'
  );
  const keyMeta = resolveAnswerKeyStatus(result);
  const scoreSummary =
    keyMeta.status === 'missing'
      ? 'Not Evaluated — answer key nahi di gayi'
      : keyMeta.status === 'partial'
      ? `${result.finalScore}/${result.maximumMarks} (${Math.round(result.percentage)}%) • Partial ${keyMeta.evaluatedCount}/${result.totalQuestions}`
      : `${result.finalScore}/${result.maximumMarks} (${Math.round(result.percentage)}%)`;

  recordStudentPdfDownload(
    {
      resultId: result.id,
      attemptId: result.attemptId,
      title: result.paperTitle,
      examName: result.examName,
      mode: inferUnifiedAttemptMode(result),
      fileName,
      scoreSummary,
    },
    ownerScope
  );

  return { fileName, bytes };
}

/**
 * Generates a real A4 Result Scorecard PDF for any standard OMR Practice TestResult.
 * Uses dynamic import of jsPDF so the PDF library stays off the homepage bundle.
 */
export async function generateStandardOMRResultPdf(result: import('../types/omr').TestResult): Promise<{
  bytes: Uint8Array;
  fileName: string;
}> {
  const { jsPDF } = await import('jspdf');
  const { formatMarksLabel, roundMarks } = await import('./practiceEngine');

  const keyMeta = resolveAnswerKeyStatus(result);
  const isMissingKey = keyMeta.status === 'missing';
  const isPartialKey = keyMeta.status === 'partial';
  const markingCorrect = result.markingCorrect ?? 4;
  const markingWrong = result.markingWrong ?? -1;
  const maxScore = isMissingKey
    ? 0
    : result.maxScore || roundMarks(keyMeta.evaluatedCount * markingCorrect);
  const percentage =
    !isMissingKey && maxScore > 0 ? Math.max(0, Math.round((result.score / maxScore) * 100)) : 0;
  const positiveMarks = roundMarks(result.correct * markingCorrect);
  const negativeMarks = roundMarks(Math.abs(result.wrong * markingWrong));

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Header Banner (#14532D V23 dark green)
  doc.setFillColor(20, 83, 45);
  doc.rect(0, 0, pageW, 36, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(
    isMissingKey
      ? 'OMRWALLAH RESPONSE & TIME SUMMARY'
      : isPartialKey
      ? 'OMRWALLAH PARTIAL KEY SCORECARD'
      : 'OMRWALLAH EVALUATION SCORECARD',
    14,
    15
  );

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const titleLines = doc.splitTextToSize(`Assessment: ${result.testName}`, pageW - 28) as string[];
  doc.text(titleLines[0] || `Assessment: ${result.testName}`, 14, 23.5);
  doc.text(
    `Date: ${result.date}   |   Time Taken: ${result.timeTaken}   |   Marking: ${formatMarksLabel(
      markingCorrect,
      markingWrong
    )}`,
    14,
    30
  );

  // Summary Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 42, pageW - 28, 28, 3, 3, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    isMissingKey
      ? 'Score: Not Evaluated — answer key nahi di gayi'
      : isPartialKey
      ? `Net Score: ${result.score} / ${maxScore} (${percentage}%) — Partial Key`
      : `Net Score: ${result.score} / ${maxScore} (${percentage}%)`,
    20,
    52
  );

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  if (isMissingKey) {
    const blankCount = Math.max(0, result.totalQuestions - result.attempted);
    doc.text(
      `Total Questions: ${result.totalQuestions}   |   Answered: ${result.attempted}   |   Blank: ${blankCount}`,
      20,
      60
    );
    doc.text(
      'Not Evaluated — answer key nahi di gayi. Only recorded bubble responses and time are shown below.',
      20,
      66
    );
  } else {
    doc.text(
      `Total Qs: ${result.totalQuestions}   |   Evaluated: ${keyMeta.evaluatedCount}   |   Attempted: ${result.attempted}   |   Accuracy: ${result.accuracy}%`,
      20,
      60
    );
    const notEvalLabel =
      keyMeta.notEvaluatedCount > 0 ? `   |   Not Eval: ${keyMeta.notEvaluatedCount}` : '';
    doc.text(
      `Correct: ${result.correct} (+${positiveMarks})   |   Incorrect: ${result.wrong} (${negativeMarks === 0 ? '0' : `-${negativeMarks}`})   |   Skipped: ${result.unattempted}${notEvalLabel}`,
      20,
      66
    );
  }

  let yPos = 78;

  if (result.sectionPerformance && result.sectionPerformance.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Subject / Section Breakdown:', 14, yPos);
    yPos += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const sec of result.sectionPerformance) {
      if (yPos > pageH - 22) {
        doc.addPage();
        yPos = 18;
      }
      if (isMissingKey || sec.maxScore === 0) {
        const secAnswered =
          typeof sec.attempted === 'number'
            ? sec.attempted
            : Math.max(0, sec.totalQuestions - (sec.unattempted ?? 0));
        doc.text(
          `- ${sec.sectionName}: Not Evaluated — answer key nahi di gayi (Total: ${sec.totalQuestions} Qs, Answered: ${secAnswered})`,
          18,
          yPos
        );
      } else {
        const notEvalStr =
          sec.notEvaluated && sec.notEvaluated > 0 ? `, Not Evaluated: ${sec.notEvaluated}` : '';
        doc.text(
          `- ${sec.sectionName}: ${sec.score}/${sec.maxScore} Marks (Correct: ${sec.correct}, Wrong: ${sec.wrong}, Accuracy: ${sec.accuracy}%${notEvalStr})`,
          18,
          yPos
        );
      }
      yPos += 5.5;
    }
    yPos += 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Question-by-Question Evaluation Matrix:', 14, yPos);
  yPos += 6;

  doc.setFontSize(8.5);
  const cols = 4;
  const colW = (pageW - 28) / cols;
  const rowsPerCol = Math.ceil(result.totalQuestions / cols);

  for (let r = 0; r < rowsPerCol; r++) {
    if (yPos > pageH - 18) {
      doc.addPage();
      yPos = 18;
    }
    for (let c = 0; c < cols; c++) {
      const qNum = c * rowsPerCol + r + 1;
      if (qNum > result.totalQuestions) continue;

      const sAns = result.answers[qNum] || '-';
      const kAns = result.answerKey[qNum] || '-';
      const status = !result.answerKey[qNum]
        ? 'NOT-EVAL'
        : !result.answers[qNum]
          ? 'SKIP'
          : sAns === kAns
            ? 'OK'
            : 'ERR';

      const xPos = 14 + c * colW;
      doc.setFont('courier', status === 'ERR' ? 'bold' : 'normal');
      if (status === 'OK') doc.setTextColor(22, 101, 52);
      else if (status === 'ERR') doc.setTextColor(225, 29, 72);
      else doc.setTextColor(100, 116, 139);

      doc.text(`Q${String(qNum).padStart(3, '0')}: ${sAns} (Key:${kAns}) [${status}]`, xPos, yPos);
    }
    yPos += 4.5;
  }

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'OMRWallah — Practice Today. Perform Better Tomorrow. Free self-evaluation scorecard.',
      14,
      pageH - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - 14, pageH - 8, { align: 'right' });
  }

  const safeTitle = (result.testName || 'Scorecard')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50);
  const fileName = `OMRWallah-${safeTitle}-Report.pdf`;
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return { bytes, fileName };
}

export async function downloadStandardOMRResultPdf(
  result: import('../types/omr').TestResult,
  ownerScope = 'guest'
): Promise<{ fileName: string; bytes: Uint8Array }> {
  const { bytes, fileName } = await generateStandardOMRResultPdf(result);
  triggerBrowserPdfDownload(bytes, fileName);

  const { inferTestResultMode, recordStudentPdfDownload } = await import(
    '../services/studentWorkspaceService'
  );
  const keyMeta = resolveAnswerKeyStatus(result);
  const maxScore =
    keyMeta.status === 'missing'
      ? 0
      : result.maxScore || result.totalQuestions * (result.markingCorrect || 4) || 100;
  const pct =
    keyMeta.status !== 'missing' && maxScore > 0
      ? Math.max(0, Math.round((result.score / maxScore) * 100))
      : 0;
  const scoreSummary =
    keyMeta.status === 'missing'
      ? 'Not Evaluated — answer key nahi di gayi'
      : keyMeta.status === 'partial'
      ? `${result.score}/${maxScore} (${pct}%) • Partial ${keyMeta.evaluatedCount}/${result.totalQuestions}`
      : `${result.score}/${maxScore} (${pct}%)`;

  recordStudentPdfDownload(
    {
      resultId: result.id,
      attemptId: result.attemptId,
      title: result.testName,
      examName: 'OMR Practice',
      mode: inferTestResultMode(result),
      fileName,
      scoreSummary,
    },
    ownerScope
  );

  return { fileName, bytes };
}

/**
 * Unified one-click Result PDF download usable from ResultsPage and Student Dashboard
 * for all 4 attempt modes (OMR, PYQ, CBT, Mock).
 */
export async function downloadAnyResultPdf(params: {
  unifiedResult?: UnifiedAttemptResult | null;
  testResult?: import('../types/omr').TestResult | null;
  ownerScope?: string;
}): Promise<{ fileName: string; bytes: Uint8Array } | null> {
  const scope = params.ownerScope || 'guest';
  if (params.unifiedResult) {
    return downloadUnifiedResultPdf(params.unifiedResult, scope);
  }
  if (params.testResult) {
    const { findUnifiedResultById } = await import('../services/studentWorkspaceService');
    const matchedUnified =
      (params.testResult.attemptId ? findUnifiedResultById(params.testResult.attemptId, scope) : null) ||
      findUnifiedResultById(params.testResult.id, scope);
    if (matchedUnified) {
      return downloadUnifiedResultPdf(matchedUnified, scope);
    }
    return downloadStandardOMRResultPdf(params.testResult, scope);
  }
  return null;
}

