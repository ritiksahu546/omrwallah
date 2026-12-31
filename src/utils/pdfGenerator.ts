import type { jsPDF } from 'jspdf';
import { OMRConfig } from '../types/omr';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  CORNER_MARK_INSET_MM,
  CORNER_MARK_SIZE_MM,
  OMRColumnLayout,
  OMRComputedLayout,
  OMRIdGridSpec,
  OMRPageLayout,
  RectMm,
  computeOMRLayout,
  formatQuestionNumber,
  sanitizeFooterText,
} from './omrLayoutEngine';
import {
  buildSheetBarcodeValue,
  buildSheetQrPayload,
  encodeCode128B,
  generateQRMatrix,
} from './barcodeGenerator';

// Standard PDF core fonts use WinAnsi encoding; map typographic symbols cleanly so
// every viewer (Adobe, Chrome PDFium, macOS Preview, mobile, Ghostscript) renders crisp text.
function pdfText(raw: string | undefined | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '|')
    .replace(/\u00D7/g, 'x')
    .replace(/[\u2713\u2714]/g, 'check')
    .replace(/[\u2715\u2716\u2717\u2718]/g, 'X')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}


// Devanagari (Hindi) akshar jsPDF core font (WinAnsi) me nahi hote — pehle
// pdfText unhe space bana deta tha, isliye Hindi naam PDF me gayab ho jata tha.
// Ab aisa text browser canvas se tasveer bana kar PDF me lagta hai, akshar
// bilkul sahi dikhte hain. Sirf Latin text pehle jaisa vector rehta hai.
function hasNonWinAnsi(text: string): boolean {
  return /[^\x20-\x7E\xA0-\xFF]/.test(text);
}

function measureCanvasTextMm(pdf: jsPDF, text: string): number {
  const fontPt = (pdf as unknown as { getFontSize?: () => number }).getFontSize?.() || 10;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = `700 100px "Noto Sans Devanagari", "Mangal", sans-serif`;
      // 100px par naapi chaudaai ko pt->mm (1pt = 0.3528mm) me badlo.
      return (ctx.measureText(text).width / 100) * fontPt * 0.3528;
    }
  }
  return text.length * fontPt * 0.22;
}

function drawPdfText(
  pdf: jsPDF,
  raw: string,
  x: number,
  y: number,
  options?: { align?: 'left' | 'center' | 'right'; baseline?: 'middle' | 'alphabetic' }
): void {
  const text = String(raw || '');
  if (!text) return;
  if (!hasNonWinAnsi(text) || typeof document === 'undefined') {
    pdf.text(pdfText(text), x, y, options as never);
    return;
  }
  const fontPt = (pdf as unknown as { getFontSize?: () => number }).getFontSize?.() || 10;
  const fontInfo = (pdf as unknown as { getFont?: () => { fontStyle?: string } }).getFont?.();
  const bold = fontInfo?.fontStyle === 'bold';
  const colorRaw = (pdf as unknown as { getTextColor?: () => string }).getTextColor?.() || '#000000';
  const scale = 6;
  const fontPx = Math.max(12, Math.round(fontPt * scale));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    pdf.text(pdfText(text), x, y, options as never);
    return;
  }
  const font = `${bold ? '700' : '400'} ${fontPx}px "Noto Sans Devanagari", "Mangal", sans-serif`;
  ctx.font = font;
  const textWidthPx = Math.ceil(ctx.measureText(text).width);
  const padPx = Math.ceil(fontPx * 0.25);
  canvas.width = textWidthPx + padPx * 2;
  canvas.height = Math.ceil(fontPx * 1.5);
  const ctx2 = canvas.getContext('2d');
  if (!ctx2) return;
  ctx2.font = font;
  ctx2.fillStyle = colorRaw.startsWith('#') ? colorRaw : '#000000';
  ctx2.textBaseline = 'middle';
  ctx2.fillText(text, padPx, canvas.height / 2);
  const widthMm = (canvas.width / scale) * 0.3528;
  const heightMm = (canvas.height / scale) * 0.3528;
  const align = options?.align || 'left';
  const drawX = align === 'center' ? x - widthMm / 2 : align === 'right' ? x - widthMm : x;
  const drawY = options?.baseline === 'middle' ? y - heightMm / 2 : y - heightMm * 0.72;
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', drawX, drawY, widthMm, heightMm, undefined, 'FAST');
}

function getPdfFontFamily(fontFamily: OMRConfig['page']['fontFamily']): 'helvetica' | 'times' | 'courier' {
  switch (fontFamily) {
    case 'serif':
      return 'times';
    case 'mono':
      return 'courier';
    default:
      return 'helvetica';
  }
}

function hexToRgb(hex: string | undefined, fallback: [number, number, number] = [0, 0, 0]): [number, number, number] {
  if (!hex) return fallback;
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  } else if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return fallback;
}

function truncateTextToWidth(pdf: jsPDF, text: string, maxWidthMm: number): string {
  if (!text || maxWidthMm <= 2) return '';
  if (hasNonWinAnsi(text)) {
    const raw = String(text).trim();
    if (measureCanvasTextMm(pdf, raw) <= maxWidthMm) return raw;
    let cut = raw;
    while (cut.length > 1 && measureCanvasTextMm(pdf, `${cut}...`) > maxWidthMm) {
      cut = cut.slice(0, -1);
    }
    return `${cut.trimEnd()}...`;
  }
  const safe = pdfText(text);
  if (!safe) return '';
  if (pdf.getTextWidth(safe) <= maxWidthMm) return safe;
  let cut = safe;
  while (cut.length > 1 && pdf.getTextWidth(`${cut}...`) > maxWidthMm) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}...`;
}

function drawDottedLine(
  pdf: jsPDF,
  x1: number,
  y: number,
  x2: number,
  color: [number, number, number]
) {
  if (x2 <= x1 + 1) return;
  pdf.setDrawColor(color[0], color[1], color[2]);
  pdf.setLineWidth(0.2);
  const step = 1.1;
  for (let x = x1; x < x2; x += step) {
    const endX = Math.min(x + 0.45, x2);
    pdf.line(x, y, endX, y);
  }
}

async function resolveLogoDataUrl(logoUrl?: string): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  if (!logoUrl || !logoUrl.trim()) return null;
  const trimmed = logoUrl.trim();
  if (trimmed.startsWith('data:image/')) {
    const format: 'PNG' | 'JPEG' = trimmed.toLowerCase().includes('image/png') ? 'PNG' : 'JPEG';
    return { dataUrl: trimmed, format };
  }
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  try {
    const isRelative = trimmed.startsWith('/') && !trimmed.startsWith('//');
    if (!isRelative) {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:' && parsed.protocol !== 'blob:') {
        return null;
      }
    }
    const res = await fetch(trimmed, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/') || blob.size > 5 * 1024 * 1024) {
      return null;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    if (!dataUrl.startsWith('data:image/')) return null;
    const format: 'PNG' | 'JPEG' = dataUrl.toLowerCase().includes('image/png') ? 'PNG' : 'JPEG';
    return { dataUrl, format };
  } catch {
    return null;
  }
}

function drawDefaultShieldEmblem(
  pdf: jsPDF,
  x: number,
  y: number,
  size: number,
  strokeRgb: [number, number, number]
) {
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(strokeRgb[0], strokeRgb[1], strokeRgb[2]);
  pdf.setLineWidth(0.45);
  pdf.rect(x, y, size, size, 'FD');

  // Simple geometric academic shield outline inside the crest box
  const cx = x + size / 2;
  const topY = y + size * 0.2;
  const midY = y + size * 0.56;
  const botY = y + size * 0.82;
  const halfW = size * 0.28;

  pdf.setLineWidth(0.4);
  pdf.lines(
    [
      [halfW, size * 0.08],
      [0, midY - (topY + size * 0.08)],
      [-halfW, botY - midY],
      [-halfW, midY - botY],
      [0, -(midY - (topY + size * 0.08))],
    ],
    cx,
    topY,
    [1, 1],
    'S',
    true
  );

  // Small crisp checkmark inside shield
  pdf.setLineWidth(0.42);
  pdf.line(cx - size * 0.11, y + size * 0.50, cx - size * 0.02, y + size * 0.60);
  pdf.line(cx - size * 0.02, y + size * 0.60, cx + size * 0.14, y + size * 0.40);
}

function drawCornerMarksAndTimingTrack(pdf: jsPDF, layout: OMRComputedLayout) {
  if (!layout.enableCornerMarks) return;

  const markSize = CORNER_MARK_SIZE_MM;
  const inset = CORNER_MARK_INSET_MM;
  pdf.setFillColor(0, 0, 0);

  // 4 solid black registration corner squares strictly outside frameRect
  pdf.rect(inset, inset, markSize, markSize, 'F');
  pdf.rect(A4_WIDTH_MM - inset - markSize, inset, markSize, markSize, 'F');
  pdf.rect(inset, A4_HEIGHT_MM - inset - markSize, markSize, markSize, 'F');
  pdf.rect(A4_WIDTH_MM - inset - markSize, A4_HEIGHT_MM - inset - markSize, markSize, markSize, 'F');

  // Subtle vertical alignment timing ticks strictly in outer left/right margins
  const trackTop = 18;
  const trackBottom = A4_HEIGHT_MM - 18;
  const tickCount = 26;
  const step = (trackBottom - trackTop) / (tickCount - 1);
  const tickW = 1.6;
  const tickH = 0.9;
  const leftTickX = inset + (markSize - tickW) / 2;
  const rightTickX = A4_WIDTH_MM - inset - markSize + (markSize - tickW) / 2;

  for (let i = 0; i < tickCount; i++) {
    const ty = trackTop + i * step - tickH / 2;
    pdf.rect(leftTickX, ty, tickW, tickH, 'F');
    pdf.rect(rightTickX, ty, tickW, tickH, 'F');
  }
}

function drawWatermark(pdf: jsPDF, config: OMRConfig, fontFamily: 'helvetica' | 'times' | 'courier') {
  if (!config.watermark?.enabled) return;
  const text = pdfText(config.watermark.text || 'OFFICIAL OMR').toUpperCase();
  if (!text) return;

  // Light neutral gray watermark behind content so it prints cleanly in B&W without obscuring bubbles
  const opacity = Math.max(0.04, Math.min(0.18, config.watermark.opacity ?? 0.07));
  const gray = Math.round(255 - opacity * 220);
  pdf.setTextColor(gray, gray, gray);
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(34);
  pdf.text(text, A4_WIDTH_MM / 2, A4_HEIGHT_MM / 2, {
    align: 'center',
    angle: 35,
  });
}

function drawPage1Header(
  pdf: jsPDF,
  config: OMRConfig,
  rect: RectMm,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number],
  logoAsset: { dataUrl: string; format: 'PNG' | 'JPEG' } | null
) {
  const h = config.header;
  const logoSize = h.logoSize === 'large' ? 14 : h.logoSize === 'small' ? 9.5 : 12;
  const setBoxW = config.enableSetSeries ? 16.5 : 0;
  const setBoxH = 12.2;

  const hasLeftLogo = h.logoPosition === 'left';
  const hasRightLogo = h.logoPosition === 'right';
  const hasCenterLogo = h.logoPosition === 'center';

  // Side Logo (Left)
  if (hasLeftLogo) {
    const lx = rect.x;
    const ly = rect.y + 0.4;
    if (logoAsset) {
      try {
        pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
        pdf.setLineWidth(0.3);
        pdf.rect(lx, ly, logoSize, logoSize, 'S');
        pdf.addImage(logoAsset.dataUrl, logoAsset.format, lx + 0.5, ly + 0.5, logoSize - 1, logoSize - 1, undefined, 'FAST');
      } catch {
        drawDefaultShieldEmblem(pdf, lx, ly, logoSize, primaryRgb);
      }
    } else {
      drawDefaultShieldEmblem(pdf, lx, ly, logoSize, primaryRgb);
    }
  }

  // Right Side: optional right logo + Set/Code box
  let rightReservedW = 0;
  if (config.enableSetSeries) {
    const sx = rect.x + rect.w - setBoxW;
    const sy = rect.y + 0.4;
    pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    pdf.setLineWidth(0.45);
    pdf.rect(sx, sy, setBoxW, setBoxH, 'S');

    // Top label bar
    pdf.setFillColor(241, 245, 249);
    pdf.rect(sx, sy, setBoxW, 4.1, 'FD');
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(5.8);
    pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    pdf.text('SET / CODE', sx + setBoxW / 2, sy + 2.2, { align: 'center', baseline: 'middle' });

    // Set letter
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(13.5);
    pdf.text(pdfText(h.setSeries || 'A').toUpperCase().slice(0, 3), sx + setBoxW / 2, sy + 8.3, {
      align: 'center',
      baseline: 'middle',
    });
    rightReservedW += setBoxW + 2.5;
  }

  if (hasRightLogo) {
    const lx = rect.x + rect.w - rightReservedW - logoSize;
    const ly = rect.y + 0.4;
    if (logoAsset) {
      try {
        pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
        pdf.setLineWidth(0.3);
        pdf.rect(lx, ly, logoSize, logoSize, 'S');
        pdf.addImage(logoAsset.dataUrl, logoAsset.format, lx + 0.5, ly + 0.5, logoSize - 1, logoSize - 1, undefined, 'FAST');
      } catch {
        drawDefaultShieldEmblem(pdf, lx, ly, logoSize, primaryRgb);
      }
    } else {
      drawDefaultShieldEmblem(pdf, lx, ly, logoSize, primaryRgb);
    }
    rightReservedW += logoSize + 2.5;
  }

  const leftReservedW = hasLeftLogo ? logoSize + 2.5 : 0;
  // When center-aligned, keep symmetric text region if space permits so title sits centered on A4
  const symmetricPad =
    h.textAlignment === 'center' ? Math.max(leftReservedW, rightReservedW) : 0;
  const textAreaX =
    h.textAlignment === 'center' ? rect.x + symmetricPad : rect.x + leftReservedW;
  const textAreaW =
    h.textAlignment === 'center'
      ? Math.max(60, rect.w - symmetricPad * 2)
      : Math.max(60, rect.w - leftReservedW - rightReservedW);

  const align: 'left' | 'center' | 'right' =
    h.textAlignment === 'left' ? 'left' : h.textAlignment === 'right' ? 'right' : 'center';
  const anchorX =
    align === 'left'
      ? textAreaX
      : align === 'right'
      ? textAreaX + textAreaW
      : textAreaX + textAreaW / 2;

  let yCursor = rect.y + 0.4;

  // Centered logo above text
  if (hasCenterLogo) {
    const cLogo = h.logoSize === 'large' ? 11 : h.logoSize === 'small' ? 7.5 : 9.2;
    const lx = rect.x + (rect.w - cLogo) / 2;
    if (logoAsset) {
      try {
        pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
        pdf.setLineWidth(0.3);
        pdf.rect(lx, yCursor, cLogo, cLogo, 'S');
        pdf.addImage(logoAsset.dataUrl, logoAsset.format, lx + 0.4, yCursor + 0.4, cLogo - 0.8, cLogo - 0.8, undefined, 'FAST');
      } catch {
        drawDefaultShieldEmblem(pdf, lx, yCursor, cLogo, primaryRgb);
      }
    } else {
      drawDefaultShieldEmblem(pdf, lx, yCursor, cLogo, primaryRgb);
    }
    yCursor += cLogo + 1.2;
  }

  // School / Institute Name (auto-scaled dynamically to prevent silent clipping)
  let titleFontPt = h.headerFontSize === 'large' ? 14 : h.headerFontSize === 'small' ? 10.5 : 12.2;
  const rawSchoolName = (h.schoolName || 'OMR ANSWER SHEET').toUpperCase();
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(titleFontPt);
  while (titleFontPt > 7.5 && (hasNonWinAnsi(rawSchoolName) ? measureCanvasTextMm(pdf, rawSchoolName) : pdf.getTextWidth(pdfText(rawSchoolName))) > textAreaW) {
    titleFontPt = Number((titleFontPt - 0.4).toFixed(1));
    pdf.setFontSize(titleFontPt);
  }
  pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  const schoolName = truncateTextToWidth(pdf, rawSchoolName, textAreaW);
  drawPdfText(pdf, schoolName, anchorX, yCursor + titleFontPt * 0.34, { align });
  yCursor += titleFontPt * 0.42 + 0.8;

  // Tagline
  if (h.tagline && h.tagline.trim()) {
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(7.2);
    pdf.setTextColor(60, 68, 82);
    const tag = truncateTextToWidth(pdf, h.tagline.toUpperCase(), textAreaW);
    drawPdfText(pdf, tag, anchorX, yCursor + 2.0, { align });
    yCursor += 3.1;
  }

  // Contact info
  if (h.contactInfo && h.contactInfo.trim()) {
    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(6.6);
    pdf.setTextColor(80, 90, 105);
    const contact = truncateTextToWidth(pdf, h.contactInfo, textAreaW);
    drawPdfText(pdf, contact, anchorX, yCursor + 1.8, { align });
    yCursor += 2.7;
  }

  // OMR ANSWER SHEET badge + optional Session
  const badgeText = 'OMR ANSWER SHEET';
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(7.2);
  const badgeW = pdf.getTextWidth(badgeText) + 5.0;
  const badgeH = 3.8;
  const sessionText = h.sessionYear && h.sessionYear.trim() ? `Session: ${pdfText(h.sessionYear)}` : '';
  const sessionW = sessionText ? pdf.getTextWidth(sessionText) + 2.5 : 0;
  const combinedW = badgeW + sessionW;

  let badgeX = anchorX - combinedW / 2;
  if (align === 'left') badgeX = anchorX;
  else if (align === 'right') badgeX = anchorX - combinedW;

  pdf.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.rect(badgeX, yCursor + 0.3, badgeW, badgeH, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.text(badgeText, badgeX + badgeW / 2, yCursor + 0.3 + badgeH / 2 + 0.15, {
    align: 'center',
    baseline: 'middle',
  });

  if (sessionText) {
    pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(7.2);
    pdf.text(sessionText, badgeX + badgeW + 2.2, yCursor + 0.3 + badgeH / 2 + 0.15, {
      align: 'left',
      baseline: 'middle',
    });
  }
  yCursor += badgeH + 0.9;

  // Custom note
  if (h.customNote && h.customNote.trim()) {
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(6.9);
    pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    const note = truncateTextToWidth(pdf, h.customNote, textAreaW);
    drawPdfText(pdf, note, anchorX, yCursor + 1.8, { align });
  }

  // Divider line at bottom of headerRect
  if (h.showDivider) {
    pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    pdf.setLineWidth(0.45);
    pdf.line(rect.x, rect.y + rect.h - 0.3, rect.x + rect.w, rect.y + rect.h - 0.3);
  }
}

function drawContinuationHeader(
  pdf: jsPDF,
  config: OMRConfig,
  page: OMRPageLayout,
  rect: RectMm,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number]
) {
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.35);
  pdf.rect(rect.x, rect.y, rect.w, rect.h, 'FD');

  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  const leftText = truncateTextToWidth(
    pdf,
    `${(config.header.schoolName || 'OMR ANSWER SHEET').toUpperCase()} - ${config.header.examName || 'OMR SHEET'}`,
    rect.w * 0.62
  );
  drawPdfText(pdf, leftText, rect.x + 2.5, rect.y + 4.1, { align: 'left', baseline: 'middle' });

  const subLeft = `Continued Answer Sheet | Questions ${page.startQ} to ${page.endQ}${
    config.enableSetSeries ? ` | Set: ${pdfText(config.header.setSeries || 'A')}` : ''
  }`;
  pdf.setFont(fontFamily, 'normal');
  pdf.setFontSize(6.8);
  pdf.setTextColor(71, 85, 105);
  drawPdfText(pdf, subLeft, rect.x + 2.5, rect.y + 8.0, { align: 'left', baseline: 'middle' });

  // Right side Roll No quick write-in & page badge
  const pageBadge = `PAGE ${page.pageNumber} OF ${page.totalPages}`;
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(7.2);
  const badgeW = pdf.getTextWidth(pageBadge) + 4.5;
  const badgeX = rect.x + rect.w - badgeW - 2.2;
  pdf.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.rect(badgeX, rect.y + 1.8, badgeW, 4.0, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.text(pageBadge, badgeX + badgeW / 2, rect.y + 3.9, { align: 'center', baseline: 'middle' });

  if (config.enableRollNumber) {
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(6.8);
    pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    const rollLbl = 'ROLL NO:';
    const rollLblX = badgeX - 38;
    pdf.text(rollLbl, rollLblX, rect.y + 8.1, { align: 'left', baseline: 'middle' });
    drawDottedLine(pdf, rollLblX + 12.5, rect.y + 9.0, rect.x + rect.w - 2.2, primaryRgb);
  }
}

function drawIdGrid(
  pdf: jsPDF,
  grid: OMRIdGridSpec,
  x: number,
  y: number,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number]
) {
  const padX = 2.0;
  const padY = 1.6;
  const titleBarH = 3.8;

  // Outer card border
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.32);
  pdf.rect(x, y, grid.widthMm, grid.heightMm, 'FD');

  // Title strip
  pdf.setFillColor(241, 245, 249);
  pdf.rect(x, y, grid.widthMm, titleBarH, 'FD');
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(6.2);
  pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.text(pdfText(grid.title), x + grid.widthMm / 2, y + titleBarH / 2 + 0.1, {
    align: 'center',
    baseline: 'middle',
  });

  const colUnitW = Math.max(grid.boxW, grid.bubbleD);
  const innerW = grid.digits * colUnitW + Math.max(0, grid.digits - 1) * grid.colGap;
  const startX = x + Math.max(padX, (grid.widthMm - innerW) / 2);
  let cursorY = y + titleBarH + 1.0;

  // Top write-in boxes
  if (grid.showBoxes) {
    pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    pdf.setLineWidth(0.28);
    pdf.setFillColor(248, 250, 252);
    for (let c = 0; c < grid.digits; c++) {
      const bx = startX + c * (colUnitW + grid.colGap) + (colUnitW - grid.boxW) / 2;
      pdf.rect(bx, cursorY, grid.boxW, grid.boxH, 'FD');
    }
    cursorY += grid.boxH + 0.9;
  }

  // 0-9 Bubbles
  if (grid.showBubbles) {
    const r = grid.bubbleD / 2;
    const digitFontPt = Number(Math.max(4.8, grid.bubbleD * 1.65).toFixed(1));
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(digitFontPt);
    pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    pdf.setLineWidth(0.24);
    pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);

    for (let c = 0; c < grid.digits; c++) {
      const cx = startX + c * (colUnitW + grid.colGap) + colUnitW / 2;
      for (let d = 0; d <= 9; d++) {
        const cy = cursorY + d * (grid.bubbleD + grid.rowGap) + r;
        pdf.circle(cx, cy, r, 'S');
        pdf.text(String(d), cx, cy + 0.12, { align: 'center', baseline: 'middle' });
      }
    }
  }
}

function drawMetaFieldsBox(
  pdf: jsPDF,
  config: OMRConfig,
  rect: RectMm,
  narrowWidth: boolean,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number]
) {
  if (rect.h <= 1) return;

  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.32);
  pdf.rect(rect.x, rect.y, rect.w, rect.h, 'FD');

  interface FieldRow {
    items: Array<{
      label: string;
      value?: string;
      weight: number;
      customBoxes?: number;
    }>;
  }

  const rows: FieldRow[] = [];

  if (config.enableSubjectExam || config.enableDateField) {
    if (narrowWidth && config.enableSubjectExam && config.enableDateField) {
      rows.push({
        items: [{ label: 'EXAM:', value: config.header.examName || '', weight: 1 }],
      });
      rows.push({
        items: [
          { label: 'SUBJECT:', value: config.header.subjectName || '', weight: 1.65 },
          { label: 'DATE:', value: config.header.date || '___/___/20__', weight: 0.65 },
        ],
      });
    } else {
      const rowItems: FieldRow['items'] = [];
      if (config.enableSubjectExam) {
        rowItems.push({ label: 'EXAM:', value: config.header.examName || '', weight: 1.35 });
        rowItems.push({ label: 'SUBJECT:', value: config.header.subjectName || '', weight: 1.35 });
      }
      if (config.enableDateField) {
        rowItems.push({ label: 'DATE:', value: config.header.date || '___/___/20__', weight: 0.55 });
      }
      rows.push({ items: rowItems });
    }
  }

  if (config.enableCandidateName || config.enableClassBatch) {
    if (narrowWidth && config.enableCandidateName && config.enableClassBatch) {
      rows.push({ items: [{ label: 'CANDIDATE NAME:', weight: 1 }] });
      rows.push({ items: [{ label: 'CLASS / BATCH:', weight: 1 }] });
    } else {
      const rowItems: FieldRow['items'] = [];
      if (config.enableCandidateName) rowItems.push({ label: 'CANDIDATE NAME:', weight: 1.65 });
      if (config.enableClassBatch) rowItems.push({ label: 'CLASS / BATCH:', weight: 1 });
      rows.push({ items: rowItems });
    }
  }

  if (config.enableFatherName) {
    rows.push({ items: [{ label: "FATHER'S NAME:", weight: 1 }] });
  }

  const customFields = config.customFields || [];
  if (customFields.length > 0) {
    const perRow = narrowWidth ? 1 : 2;
    for (let i = 0; i < customFields.length; i += perRow) {
      const slice = customFields.slice(i, i + perRow);
      rows.push({
        items: slice.map((cf) => ({
          label: `${String(cf.label || '').toUpperCase()}:`,
          weight: 1,
          customBoxes: cf.type === 'boxes' || cf.type === 'bubbles' ? cf.digits || 5 : undefined,
        })),
      });
    }
  }

  if (rows.length === 0) return;

  const padX = 2.2;
  const padY = 1.4;
  const usableH = Math.max(4, rect.h - padY * 2);
  const rowStep = usableH / rows.length;
  const labelFontPt = rect.h < 18 ? 6.4 : 7.0;

  rows.forEach((row, rIdx) => {
    const baseY = rect.y + padY + (rIdx + 0.62) * rowStep;
    const totalWeight = row.items.reduce((acc, it) => acc + it.weight, 0);
    const gap = 2.6;
    const availW = rect.w - padX * 2 - Math.max(0, row.items.length - 1) * gap;
    let curX = rect.x + padX;

    row.items.forEach((item) => {
      const itemW = (availW * item.weight) / totalWeight;
      pdf.setFont(fontFamily, 'bold');
      pdf.setFontSize(labelFontPt);
      pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      const lbl = String(item.label || '');
      drawPdfText(pdf, lbl, curX, baseY, { align: 'left' });

      const lblW = pdf.getTextWidth(lbl) + 1.4;
      const valStartX = curX + lblW;
      const valEndX = curX + itemW;

      if (item.customBoxes && valEndX > valStartX + 4) {
        const count = Math.min(10, Math.max(2, item.customBoxes));
        const bw = Math.min(3.4, (valEndX - valStartX - (count - 1) * 0.5) / count);
        const bh = Math.min(3.5, rowStep - 1.0);
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
        pdf.setLineWidth(0.24);
        for (let b = 0; b < count; b++) {
          pdf.rect(valStartX + b * (bw + 0.5), baseY - bh + 0.7, bw, bh, 'FD');
        }
      } else {
        if (item.value && item.value.trim()) {
          const maxValW = Math.max(8, valEndX - valStartX - 0.6);
          const cleanVal = String(item.value || '');
          pdf.setFont(fontFamily, 'normal');
          let valFontPt = labelFontPt;
          pdf.setFontSize(valFontPt);
          while (valFontPt > 4.5 && pdf.getTextWidth(cleanVal) > maxValW) {
            valFontPt = Number((valFontPt - 0.25).toFixed(2));
            pdf.setFontSize(valFontPt);
          }
          pdf.setTextColor(30, 41, 59);
          const fittedVal = truncateTextToWidth(pdf, cleanVal, maxValW);
          drawPdfText(pdf, fittedVal, valStartX + 0.4, baseY - 0.25, { align: 'left' });
        }
        drawDottedLine(pdf, valStartX, baseY + 0.65, valEndX, primaryRgb);
      }

      curX += itemW + gap;
    });
  });
}

function drawMarkingGuideBox(
  pdf: jsPDF,
  rect: RectMm,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number]
) {
  if (rect.h < 7 || rect.w < 30) return;

  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.3);
  pdf.rect(rect.x, rect.y, rect.w, rect.h, 'FD');

  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(6.5);
  pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.text('MARKING METHOD (USE BLUE / BLACK BALL PEN ONLY)', rect.x + rect.w / 2, rect.y + 2.6, {
    align: 'center',
    baseline: 'middle',
  });

  const midY = rect.y + rect.h * 0.68;
  const r = 1.6;

  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(6.1);

  const corLabel = 'CORRECT (FULL)';
  const wrLabel = 'WRONG (CROSS / PARTIAL)';
  const corLabelW = pdf.getTextWidth(corLabel);
  const wrLabelW = pdf.getTextWidth(wrLabel);

  const corGroupW = r * 2 + 1.5 + corLabelW;
  const wrGroupW = r * 2 + 1.4 + r * 2 + 1.5 + wrLabelW;
  const groupGap = Math.max(6.0, Math.min(12.0, rect.w - corGroupW - wrGroupW - 6.0));
  const totalW = corGroupW + groupGap + wrGroupW;
  const startX = rect.x + Math.max(2.5, (rect.w - totalW) / 2);

  // Correct example: solid filled circle + label
  const corX = startX + r;
  pdf.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.3);
  pdf.circle(corX, midY, r, 'FD');
  pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.text(corLabel, corX + r + 1.5, midY + 0.1, { align: 'left', baseline: 'middle' });

  // Wrong examples: crossed circle + partial dot circle + label
  const wrX = startX + corGroupW + groupGap + r;
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.28);
  pdf.circle(wrX, midY, r, 'FD');
  pdf.line(wrX - 1.05, midY - 1.05, wrX + 1.05, midY + 1.05);
  pdf.line(wrX + 1.05, midY - 1.05, wrX - 1.05, midY + 1.05);

  const wrX2 = wrX + r * 2 + 1.4;
  pdf.setFillColor(255, 255, 255);
  pdf.circle(wrX2, midY, r, 'FD');
  pdf.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.circle(wrX2, midY, 0.55, 'F');

  pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.text(wrLabel, wrX2 + r + 1.5, midY + 0.1, { align: 'left', baseline: 'middle' });
}

function drawCandidateBand(
  pdf: jsPDF,
  config: OMRConfig,
  layout: OMRComputedLayout,
  rect: RectMm,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number]
) {
  const band = layout.candidateBand;
  if (!band.enabled || band.mode === 'none') return;

  if (band.mode === 'meta-only') {
    drawMetaFieldsBox(pdf, config, rect, false, fontFamily, primaryRgb);
    return;
  }

  if (band.mode === 'side-by-side') {
    // Left: ID bubble grids compactly arranged
    let gx = rect.x;
    const gy = rect.y + Math.max(0, (rect.h - band.gridsHeightMm) / 2);
    for (const g of band.grids) {
      drawIdGrid(pdf, g, gx, gy, fontFamily, primaryRgb);
      gx += g.widthMm + 2.5;
    }

    // Right: Candidate info fields stacked over compact Marking Method box
    const rightX = rect.x + band.gridsWidthMm + 3.0;
    const rightW = Math.max(40, rect.x + rect.w - rightX);
    const guideH = band.showMarkingGuide ? 11.5 : 0;
    const metaAvailH =
      band.metaHeightMm > 0
        ? Math.max(band.metaHeightMm, rect.h - (guideH > 0 ? guideH + 1.8 : 0))
        : 0;

    if (metaAvailH > 0) {
      drawMetaFieldsBox(
        pdf,
        config,
        { x: rightX, y: rect.y, w: rightW, h: metaAvailH },
        rightW < 105,
        fontFamily,
        primaryRgb
      );
    }

    if (band.showMarkingGuide) {
      const guideY = metaAvailH > 0 ? rect.y + metaAvailH + 1.8 : rect.y;
      const actualGuideH = Math.max(9.5, rect.y + rect.h - guideY);
      drawMarkingGuideBox(
        pdf,
        { x: rightX, y: guideY, w: rightW, h: actualGuideH },
        fontFamily,
        primaryRgb
      );
    }
    return;
  }

  // Stacked mode (when multiple wide bubble grids like Roll + Reg + Centre are all enabled)
  let curY = rect.y;
  if (band.metaHeightMm > 0) {
    drawMetaFieldsBox(
      pdf,
      config,
      { x: rect.x, y: curY, w: rect.w, h: band.metaHeightMm },
      false,
      fontFamily,
      primaryRgb
    );
    curY += band.metaHeightMm + 1.8;
  }

  const gridsStartX = rect.x + Math.max(0, (rect.w - band.gridsWidthMm) / 2);
  let gx = gridsStartX;
  for (const g of band.grids) {
    drawIdGrid(pdf, g, gx, curY + 0.8, fontFamily, primaryRgb);
    gx += g.widthMm + 2.5;
  }
}

function drawQuestionColumn(
  pdf: jsPDF,
  config: OMRConfig,
  layout: OMRComputedLayout,
  page: OMRPageLayout,
  col: OMRColumnLayout,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number]
) {
  const { x, y, w, h } = col.rect;
  const colHeaderH = page.colHeaderH;
  const rowH = page.rowHeightMm;
  const secH = page.sectionBannerH;
  const bubbleD = page.bubbleDiameterMm;
  const bubbleR = bubbleD / 2;

  const borderLineW =
    config.bubble?.borderThickness === 'thick'
      ? 0.42
      : config.bubble?.borderThickness === 'thin'
      ? 0.20
      : 0.30;

  // Column Header Strip (transparent column body lets optional watermark remain cleanly visible)
  pdf.setFillColor(226, 232, 240);
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.32);
  pdf.rect(x, y, w, colHeaderH, 'FD');

  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(Math.min(7.5, Math.max(6.0, page.qNumFontPt - 0.3)));
  pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  const qColCenterX = x + 1.4 + page.qNumWidthMm / 2;
  pdf.text('Q.No.', qColCenterX, y + colHeaderH / 2 + 0.12, {
    align: 'center',
    baseline: 'middle',
  });

  // Option Header Labels aligned directly above bubble centers
  for (let o = 0; o < layout.optionsCount; o++) {
    const cx = x + page.optionCentersOffsetMm[o];
    drawPdfText(pdf, layout.optionLabels[o], cx, y + colHeaderH / 2 + 0.12, {
      align: 'center',
      baseline: 'middle',
    });
  }

  // Rows & Section Banners
  let curY = y + colHeaderH;
  for (let i = 0; i < col.items.length; i++) {
    const item = col.items[i];
    if (item.type === 'section') {
      pdf.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      pdf.rect(x, curY, w, secH, 'F');
      const rawSecLabel = String(item.label || '').toUpperCase();
      let secFontPt = 6.2;
      const maxSecW = Math.max(8, w - 1.6);
      pdf.setFont(fontFamily, 'bold');
      pdf.setFontSize(secFontPt);
      while (secFontPt > 4.4 && pdf.getTextWidth(rawSecLabel) > maxSecW) {
        secFontPt = Number((secFontPt - 0.2).toFixed(1));
        pdf.setFontSize(secFontPt);
      }
      pdf.setTextColor(255, 255, 255);
      const secText = truncateTextToWidth(pdf, rawSecLabel, maxSecW);
      drawPdfText(pdf, secText, x + w / 2, curY + secH / 2 + 0.12, {
        align: 'center',
        baseline: 'middle',
      });
      curY += secH;
      continue;
    }

    const qNum = item.qNum;
    const cy = curY + rowH / 2;

    // Alternating subtle row tint for visual tracking
    if (qNum % 2 === 0) {
      pdf.setFillColor(248, 250, 252);
      pdf.rect(x + 0.15, curY, w - 0.3, rowH, 'F');
    }

    // Row divider line
    pdf.setDrawColor(218, 224, 232);
    pdf.setLineWidth(0.15);
    pdf.line(x, curY + rowH, x + w, curY + rowH);

    // Question number
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(page.qNumFontPt);
    pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    const qLabel = formatQuestionNumber(qNum, config.numberingStyle);
    pdf.text(qLabel, x + 1.4 + page.qNumWidthMm - 0.4, cy + 0.12, {
      align: 'right',
      baseline: 'middle',
    });

    // Vector Option Bubbles (explicitly reset white fill on every bubble since setTextColor updates PDF fill color)
    pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    pdf.setLineWidth(borderLineW);
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(page.bubbleFontPt);

    for (let o = 0; o < layout.optionsCount; o++) {
      const cx = x + page.optionCentersOffsetMm[o];
      const bx = cx - bubbleR;
      const by = cy - bubbleR;

      pdf.setFillColor(255, 255, 255);
      if (config.bubble?.shape === 'square') {
        pdf.rect(bx, by, bubbleD, bubbleD, 'FD');
      } else if (config.bubble?.shape === 'rounded') {
        pdf.roundedRect(bx, by, bubbleD, bubbleD, 0.75, 0.75, 'FD');
      } else {
        pdf.circle(cx, cy, bubbleR, 'FD');
      }

      pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      drawPdfText(pdf, layout.optionLabels[o], cx, cy + 0.12, {
        align: 'center',
        baseline: 'middle',
      });
    }

    curY += rowH;
  }

  // Crisp outer column rectangle drawn on top so corners are spotless
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.35);
  pdf.rect(x, y, w, h, 'S');
}

function drawVectorCode128(
  pdf: jsPDF,
  value: string,
  rect: RectMm,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number]
) {
  const encoded = encodeCode128B(value, 10);
  const labelH = 2.6;
  const barH = Math.max(3.5, rect.h - labelH - 0.6);
  const moduleW = rect.w / encoded.totalModules;

  pdf.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  for (const bar of encoded.bars) {
    const bx = rect.x + bar.x * moduleW;
    const bw = Math.max(0.14, bar.width * moduleW);
    pdf.rect(bx, rect.y + 0.2, bw, barH, 'F');
  }

  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(5.4);
  pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.text(encoded.text, rect.x + rect.w / 2, rect.y + barH + 1.7, {
    align: 'center',
    baseline: 'middle',
  });
}

function drawVectorQrCode(
  pdf: jsPDF,
  payload: string,
  x: number,
  y: number,
  boxSizeMm: number,
  primaryRgb: [number, number, number]
) {
  const qr = generateQRMatrix(payload);
  const quiet = 1.1;
  const inner = Math.max(6, boxSizeMm - quiet * 2);
  const cell = inner / qr.size;

  // Crisp white backing with thin border
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.25);
  pdf.rect(x, y, boxSizeMm, boxSizeMm, 'FD');

  pdf.setFillColor(0, 0, 0);
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r * qr.size + c]) {
        pdf.rect(x + quiet + c * cell, y + quiet + r * cell, cell + 0.015, cell + 0.015, 'F');
      }
    }
  }
}

function drawBottomBlock(
  pdf: jsPDF,
  config: OMRConfig,
  layout: OMRComputedLayout,
  page: OMRPageLayout,
  rect: RectMm,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number]
) {
  const b = layout.bottomBlock;
  if (!b.enabled) return;

  const barcodeVal = buildSheetBarcodeValue(config, page.pageNumber, page.totalPages);
  const qrPayload = buildSheetQrPayload(config, page.pageNumber, page.totalPages);

  // Determine left (Instructions) and right (Signatures + Codes) geometry
  const hasRightPanel = b.showSignatures || b.showBarcode || b.showQr;
  const gap = 2.6;

  let leftW = 0;
  let rightX = rect.x;
  let rightW = rect.w;

  if (b.showInstructions && hasRightPanel) {
    leftW = b.instructionsWidthMm > 0 ? Math.min(rect.w - gap - 40, b.instructionsWidthMm) : Number((rect.w * 0.48).toFixed(2));
    rightX = rect.x + leftW + gap;
    rightW = rect.w - leftW - gap;
  } else if (b.showInstructions && !hasRightPanel) {
    leftW = rect.w;
  }

  // 1. Instructions Box (multiline wrapping with dynamic height fit — zero truncation)
  if (b.showInstructions) {
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    pdf.setLineWidth(0.3);
    pdf.rect(rect.x, rect.y, leftW, rect.h, 'FD');

    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(6.5);
    pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    pdf.text('IMPORTANT INSTRUCTIONS', rect.x + 2.2, rect.y + 3.0);

    pdf.setDrawColor(180, 190, 202);
    pdf.setLineWidth(0.2);
    pdf.line(rect.x + 2.2, rect.y + 3.9, rect.x + leftW - 2.2, rect.y + 3.9);

    const visibleIns = (config.instructions || [])
      .map((line) => String(line || '').trim())
      .filter(Boolean)
      .slice(0, b.maxInstructions);
    const maxLineW = Math.max(20, leftW - 4.4);
    const bodyTopY = rect.y + 4.9;
    const availBodyH = Math.max(4, rect.y + rect.h - bodyTopY - 1.1);

    let fontPt = b.instructionFontPt || 6.0;
    let lineH = b.instructionLineHeightMm || 2.55;
    let itemGap = b.instructionItemGapMm || 0.65;
    let wrappedItems: string[][] = [];

    for (let attempt = 0; attempt < 10; attempt++) {
      pdf.setFont(fontFamily, 'normal');
      pdf.setFontSize(fontPt);
      wrappedItems = visibleIns.map((line, idx) => {
        const full = `${idx + 1}. ${line}`;
        if (!hasNonWinAnsi(full)) return pdf.splitTextToSize(full, maxLineW) as string[];
        const words = full.split(/\s+/).filter(Boolean);
        const out: string[] = [];
        let cur = '';
        for (const w of words) {
          const next = cur ? `${cur} ${w}` : w;
          if (cur && measureCanvasTextMm(pdf, next) > maxLineW) {
            out.push(cur);
            cur = w;
          } else {
            cur = next;
          }
        }
        if (cur) out.push(cur);
        return out.length ? out : [full];
      });
      const totalLines = wrappedItems.reduce((acc, lines) => acc + lines.length, 0);
      const requiredH = totalLines * lineH + Math.max(0, wrappedItems.length - 1) * itemGap;
      if (requiredH <= availBodyH || fontPt <= 4.5) {
        break;
      }
      fontPt = Number(Math.max(4.5, fontPt - 0.2).toFixed(1));
      lineH = Number(Math.max(1.85, fontPt * 0.42).toFixed(2));
      itemGap = Number(Math.max(0.25, itemGap - 0.08).toFixed(2));
    }

    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(fontPt);
    pdf.setTextColor(30, 41, 59);

    let insY = bodyTopY + fontPt * 0.32;
    const maxBaselineY = rect.y + rect.h - 0.85;
    for (let i = 0; i < wrappedItems.length; i++) {
      const lines = wrappedItems[i];
      for (let l = 0; l < lines.length; l++) {
        if (insY <= maxBaselineY) {
          drawPdfText(pdf, lines[l], rect.x + 2.2, insY);
        }
        insY += lineH;
      }
      insY += itemGap;
    }
  }

  // 2. Right Panel: Signatures + Functional Code 128 Barcode + Functional QR Code
  if (!hasRightPanel) return;

  // Reserve QR square on far right if enabled
  const qrSize = b.showQr ? Math.min(rect.h, 16.5) : 0;
  const qrGap = b.showQr ? 2.4 : 0;
  const sigAndBarW = rightW - (b.showQr ? qrSize + qrGap : 0);

  if (b.showQr) {
    const qx = rightX + rightW - qrSize;
    const qy = rect.y + Math.max(0, (rect.h - qrSize) / 2);
    drawVectorQrCode(pdf, qrPayload, qx, qy, qrSize, primaryRgb);
  }

  const barcodeH = b.showBarcode ? Math.min(8.2, Math.max(6.4, rect.h * 0.38)) : 0;
  const sigH = b.showSignatures
    ? Math.max(8.0, rect.h - (b.showBarcode ? barcodeH + 1.4 : 0))
    : 0;

  if (b.showSignatures) {
    const sigBoxes: string[] = [];
    if (config.enableSignatureBox) sigBoxes.push('CANDIDATE SIGNATURE');
    if (config.enableInvigilatorSign) sigBoxes.push('INVIGILATOR SIGNATURE');

    const sigGap = 2.2;
    const singleSigW =
      (sigAndBarW - Math.max(0, sigBoxes.length - 1) * sigGap) / Math.max(1, sigBoxes.length);

    sigBoxes.forEach((lbl, idx) => {
      const sx = rightX + idx * (singleSigW + sigGap);
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      pdf.setLineWidth(0.3);
      pdf.rect(sx, rect.y, singleSigW, sigH, 'FD');

      pdf.setDrawColor(148, 163, 184);
      pdf.setLineWidth(0.2);
      pdf.line(sx + 2.5, rect.y + sigH - 3.6, sx + singleSigW - 2.5, rect.y + sigH - 3.6);

      pdf.setFont(fontFamily, 'bold');
      pdf.setFontSize(5.8);
      pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      drawPdfText(pdf, lbl, sx + singleSigW / 2, rect.y + sigH - 1.6, {
        align: 'center',
        baseline: 'middle',
      });
    });
  }

  if (b.showBarcode) {
    const by = b.showSignatures ? rect.y + sigH + 1.4 : rect.y + Math.max(0, (rect.h - barcodeH) / 2);
    const actualBarH = Math.max(6.0, rect.y + rect.h - by);
    const barBoxW = Math.min(sigAndBarW, 56);
    const barX = rightX + (sigAndBarW - barBoxW) / 2;

    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.22);
    pdf.rect(rightX, by, sigAndBarW, actualBarH, 'FD');

    drawVectorCode128(
      pdf,
      barcodeVal,
      { x: barX + 1.5, y: by + 0.5, w: Math.max(24, barBoxW - 3.0), h: actualBarH - 0.8 },
      fontFamily,
      primaryRgb
    );
  }
}

function drawFooter(
  pdf: jsPDF,
  config: OMRConfig,
  page: OMRPageLayout,
  rect: RectMm,
  fontFamily: 'helvetica' | 'times' | 'courier',
  primaryRgb: [number, number, number]
) {
  pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  pdf.setLineWidth(0.28);
  pdf.line(rect.x, rect.y, rect.x + rect.w, rect.y);

  const midY = rect.y + rect.h * 0.58;
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(6.2);
  pdf.setTextColor(71, 85, 105);

  const leftInfo = `A4 (210 x 297 mm) | Q.${page.startQ}-${page.endQ}`;
  drawPdfText(pdf, leftInfo, rect.x, midY, { align: 'left', baseline: 'middle' });

  const rightInfo = `Page ${page.pageNumber} of ${page.totalPages}`;
  drawPdfText(pdf, rightInfo, rect.x + rect.w, midY, { align: 'right', baseline: 'middle' });

  const centerText = truncateTextToWidth(
    pdf,
    sanitizeFooterText(config.footerText),
    Math.max(40, rect.w - 76)
  );
  pdf.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  drawPdfText(pdf, centerText, rect.x + rect.w / 2, midY, { align: 'center', baseline: 'middle' });
}

/**
 * Validates option labels for vector PDF export.
 * Standard PDF fonts (WinAnsi encoding) do not support Devanagari script (अ, ब, स...)
 * or characters outside the printable Latin / basic multilingual range.
 */
export function checkUnsupportedOptionLabels(optionLabels?: string[]): { unsupported: boolean; message?: string } {
  if (!optionLabels || !Array.isArray(optionLabels)) return { unsupported: false };
  for (const lbl of optionLabels) {
    if (!lbl) continue;
    // Devanagari/Hindi label canvas-render se sahi chapte hain, rok nahi hai.
    if (lbl.length > 3) {
      return {
        unsupported: true,
        message: `Option label "${lbl}" bahut lamba hai. Chhota label rakho (A, B, 1, 2 ya अ, ब).`,
      };
    }
  }
  return { unsupported: false };
}

/**
 * Generates a true vector-based A4 (210 × 297 mm) jsPDF document directly from OMRConfig
 * using the shared deterministic layout engine. Supports single-page and automatic multi-page sheets.
 */
export async function generateOMRVectorPdf(config: OMRConfig): Promise<jsPDF> {
  const labelCheck = checkUnsupportedOptionLabels(config.optionLabels);
  if (labelCheck.unsupported) {
    throw new Error(labelCheck.message);
  }

  const { jsPDF: JsPDFCtor } = await import('jspdf');
  const layout = computeOMRLayout(config);
  const logoAsset = await resolveLogoDataUrl(config.header?.logoUrl);

  const pdf = new JsPDFCtor({
    orientation: 'portrait',
    unit: 'mm',
    format: [A4_WIDTH_MM, A4_HEIGHT_MM],
    compress: true,
  });

  const fontFamily = getPdfFontFamily(config.page?.fontFamily || 'sans');
  const primaryRgb: [number, number, number] = layout.isMono
    ? [0, 0, 0]
    : hexToRgb(config.bubble?.fillColor, [15, 23, 42]);

  for (let pIdx = 0; pIdx < layout.pages.length; pIdx++) {
    const page = layout.pages[pIdx];
    if (pIdx > 0) {
      pdf.addPage([A4_WIDTH_MM, A4_HEIGHT_MM], 'portrait');
    }

    // Pure white A4 sheet background
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, A4_WIDTH_MM, A4_HEIGHT_MM, 'F');

    // Optional watermark behind elements
    drawWatermark(pdf, config, fontFamily);

    // Registration marks strictly outside inner frame
    drawCornerMarksAndTimingTrack(pdf, layout);

    // Outer professional sheet border
    if (config.header?.showBorder !== false) {
      pdf.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      pdf.setLineWidth(0.55);
      pdf.rect(
        layout.frameRect.x,
        layout.frameRect.y,
        layout.frameRect.w,
        layout.frameRect.h,
        'S'
      );
    }

    // Header (Page 1 full institute header, Page 2+ compact continuation header)
    if (page.isFirstPage) {
      drawPage1Header(pdf, config, page.headerRect, fontFamily, primaryRgb, logoAsset);
    } else {
      drawContinuationHeader(pdf, config, page, page.headerRect, fontFamily, primaryRgb);
    }

    // Compact Candidate Info & Roll/Reg/Centre Bubble Grids (Page 1)
    if (page.candidateRect) {
      drawCandidateBand(pdf, config, layout, page.candidateRect, fontFamily, primaryRgb);
    }

    // Question Columns (Vector bubbles + numbers + section headers)
    for (const col of page.columns) {
      drawQuestionColumn(pdf, config, layout, page, col, fontFamily, primaryRgb);
    }

    // Last-page Instructions, Signatures, Functional Code 128 Barcode & QR Code
    if (page.bottomRect) {
      drawBottomBlock(pdf, config, layout, page, page.bottomRect, fontFamily, primaryRgb);
    }

    // Clean Footer on every page
    drawFooter(pdf, config, page, page.footerRect, fontFamily, primaryRgb);
  }

  return pdf;
}

/**
 * Generates and downloads a crisp vector A4 OMR PDF directly from OMRConfig.
 */
export async function downloadOMRVectorPdf(
  config: OMRConfig,
  filename: string = 'OMRWallah-Sheet.pdf'
): Promise<boolean> {
  try {
    const labelCheck = checkUnsupportedOptionLabels(config.optionLabels);
    if (labelCheck.unsupported) {
      console.warn('[PDF Download Rejected]:', labelCheck.message);
      return false;
    }
    const pdf = await generateOMRVectorPdf(config);
    const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
    pdf.save(safeName);
    return true;
  } catch (error) {
    console.error('Error generating vector OMR PDF:', error);
    return false;
  }
}

/**
 * Backwards-compatible entry point.
 * Prefer passing OMRConfig directly (or as the 3rd argument) for instant true vector PDF generation.
 */
export async function downloadOMRPdf(
  elementIdOrConfig: string | OMRConfig,
  filename: string = 'OMRWallah-Sheet.pdf',
  config?: OMRConfig
): Promise<boolean> {
  const resolvedConfig = typeof elementIdOrConfig === 'object' ? elementIdOrConfig : config;
  if (resolvedConfig) {
    return downloadOMRVectorPdf(resolvedConfig, filename);
  }

  // Fallback only if a legacy caller passed only an elementId without config
  const elementId = typeof elementIdOrConfig === 'string' ? elementIdOrConfig : 'printable-omr-container';
  try {
    await printOMRSheet(elementId);
    return true;
  } catch {
    return false;
  }
}

/**
 * Prints the rendered A4 OMR sheet(s) cleanly at exact 210 × 297 mm scale (single or multi-page).
 */
export async function printOMRSheet(elementId: string = 'printable-omr-container'): Promise<void> {
  const element = document.getElementById(elementId);
  if (!element) {
    window.print();
    return;
  }

  try {
    const safeElementId = elementId.replace(/[^a-zA-Z0-9_-]/g, '');
    const printFrame = document.createElement('iframe');
    printFrame.setAttribute('sandbox', 'allow-modals allow-same-origin');
    printFrame.style.position = 'fixed';
    printFrame.style.top = '-9999px';
    printFrame.style.left = '-9999px';
    printFrame.style.width = '210mm';
    printFrame.style.height = '297mm';
    printFrame.style.border = 'none';
    printFrame.id = 'omr-print-iframe';

    document.body.appendChild(printFrame);

    const frameDoc = printFrame.contentDocument || printFrame.contentWindow?.document;
    if (!frameDoc) {
      document.body.removeChild(printFrame);
      window.print();
      return;
    }

    // Clone only the clean A4 pages (stripping preview badges and any script tags)
    const clone = element.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[data-preview-only="true"], script').forEach((n) => n.remove());

    frameDoc.open();
    frameDoc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>OMR Sheet Print (A4)</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 0;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              color: #000000 !important;
              width: 210mm !important;
            }
            ${safeElementId ? `#${safeElementId}` : 'body > div'} {
              display: block !important;
              transform: none !important;
              margin: 0 !important;
              padding: 0 !important;
              width: 210mm !important;
              background: #ffffff !important;
            }
            .omr-a4-page {
              width: 210mm !important;
              height: 297mm !important;
              margin: 0 !important;
              box-shadow: none !important;
              border-radius: 0 !important;
              page-break-after: always !important;
              break-after: page !important;
              overflow: hidden !important;
            }
            .omr-a4-page:last-child {
              page-break-after: auto !important;
              break-after: auto !important;
            }
          </style>
        </head>
        <body>
          ${clone.outerHTML}
        </body>
      </html>
    `);
    frameDoc.close();

    setTimeout(() => {
      try {
        printFrame.contentWindow?.focus();
        printFrame.contentWindow?.print();
      } catch (e) {
        console.error('Iframe print error, falling back to window.print', e);
        window.print();
      } finally {
        setTimeout(() => {
          if (printFrame.parentNode) {
            printFrame.parentNode.removeChild(printFrame);
          }
        }, 1500);
      }
    }, 220);
  } catch (err) {
    console.error('Error preparing print iframe:', err);
    window.print();
  }
}
