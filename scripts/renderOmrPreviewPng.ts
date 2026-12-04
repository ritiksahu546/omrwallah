import sharp from 'sharp';
import { OMRConfig } from '../src/types/omr';
import {
  A4_WIDTH_MM,
  A4_HEIGHT_MM,
  CORNER_MARK_INSET_MM,
  CORNER_MARK_SIZE_MM,
  OMRComputedLayout,
  computePageBubbleCoordinatesMm,
  formatQuestionNumber,
  sanitizeFooterText,
} from '../src/utils/omrLayoutEngine';
import {
  buildSheetBarcodeValue,
  buildSheetQrPayload,
  encodeCode128B,
  generateQRMatrix,
} from '../src/utils/barcodeGenerator';
import {
  OMR_PREVIEW_IMAGE_WIDTH,
  OMR_PREVIEW_IMAGE_HEIGHT,
} from '../src/data/staticPdfs';

function esc(raw: string | undefined | null): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function ptToMm(pt: number): number {
  return Number((pt * 0.352778).toFixed(3));
}

/**
 * Pure Node.js fallback renderer (zero Ghostscript / ImageMagick required).
 * Renders Page 1 of an OMRComputedLayout into a crisp 600x848 monochrome PNG via sharp
 * using the exact millimeter coordinates shared with pdfGenerator.ts.
 */
export async function renderOmrPreviewPngWithSharp(
  config: OMRConfig,
  layout: OMRComputedLayout,
  outputPath: string
): Promise<void> {
  const page = layout.pages[0];
  const font = 'Liberation Sans, DejaVu Sans, Arial, Helvetica, sans-serif';
  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OMR_PREVIEW_IMAGE_WIDTH}" height="${OMR_PREVIEW_IMAGE_HEIGHT}" viewBox="0 0 ${A4_WIDTH_MM} ${A4_HEIGHT_MM}">`
  );
  parts.push(`<rect x="0" y="0" width="${A4_WIDTH_MM}" height="${A4_HEIGHT_MM}" fill="#ffffff"/>`);

  // 4-corner registration marks + side timing track
  if (layout.enableCornerMarks) {
    const s = CORNER_MARK_SIZE_MM;
    const inset = CORNER_MARK_INSET_MM;
    const corners = [
      [inset, inset],
      [A4_WIDTH_MM - inset - s, inset],
      [inset, A4_HEIGHT_MM - inset - s],
      [A4_WIDTH_MM - inset - s, A4_HEIGHT_MM - inset - s],
    ];
    for (const [cx, cy] of corners) {
      parts.push(`<rect x="${cx}" y="${cy}" width="${s}" height="${s}" fill="#000000"/>`);
    }
    const trackStartY = inset + s + 4;
    const trackEndY = A4_HEIGHT_MM - inset - s - 4;
    const step = 10;
    for (let y = trackStartY; y <= trackEndY; y += step) {
      parts.push(`<rect x="${inset + 1}" y="${y}" width="1.8" height="0.9" fill="#000000"/>`);
      parts.push(
        `<rect x="${A4_WIDTH_MM - inset - 2.8}" y="${y}" width="1.8" height="0.9" fill="#000000"/>`
      );
    }
  }

  // Outer sheet border
  const f = layout.frameRect;
  parts.push(
    `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" fill="none" stroke="#000000" stroke-width="0.55"/>`
  );

  // Header
  const h = page.headerRect;
  parts.push(
    `<line x1="${h.x}" y1="${h.y + h.h}" x2="${h.x + h.w}" y2="${h.y + h.h}" stroke="#000000" stroke-width="0.4"/>`
  );
  const emblemS = Math.min(11.5, h.h - 3);
  parts.push(
    `<rect x="${h.x + 1.5}" y="${h.y + 1.5}" width="${emblemS}" height="${emblemS}" fill="none" stroke="#000000" stroke-width="0.35"/>`
  );
  parts.push(
    `<text x="${h.x + h.w / 2}" y="${h.y + 5.6}" font-family="${font}" font-size="4.4" font-weight="bold" text-anchor="middle" fill="#000000">${esc(
      config.header?.schoolName || 'OMR ANSWER SHEET'
    )}</text>`
  );
  if (config.header?.tagline) {
    parts.push(
      `<text x="${h.x + h.w / 2}" y="${h.y + 9.4}" font-family="${font}" font-size="2.3" text-anchor="middle" fill="#222222">${esc(
        config.header.tagline.toUpperCase()
      )}</text>`
    );
  }
  const badgeW = 34;
  parts.push(
    `<rect x="${h.x + h.w / 2 - badgeW / 2}" y="${h.y + h.h - 4.3}" width="${badgeW}" height="3.2" rx="0.5" fill="#000000"/>`
  );
  parts.push(
    `<text x="${h.x + h.w / 2}" y="${h.y + h.h - 1.9}" font-family="${font}" font-size="2.0" font-weight="bold" text-anchor="middle" fill="#ffffff">OMR ANSWER SHEET</text>`
  );
  if (config.header?.setSeries) {
    const sbW = 16;
    const sbH = Math.min(11.5, h.h - 3);
    const sbX = h.x + h.w - sbW - 1.5;
    const sbY = h.y + 1.5;
    parts.push(
      `<rect x="${sbX}" y="${sbY}" width="${sbW}" height="${sbH}" fill="none" stroke="#000000" stroke-width="0.35"/>`
    );
    parts.push(
      `<line x1="${sbX}" y1="${sbY + 3.5}" x2="${sbX + sbW}" y2="${sbY + 3.5}" stroke="#000000" stroke-width="0.25"/>`
    );
    parts.push(
      `<text x="${sbX + sbW / 2}" y="${sbY + 2.6}" font-family="${font}" font-size="1.7" font-weight="bold" text-anchor="middle" fill="#000000">SET / CODE</text>`
    );
    parts.push(
      `<text x="${sbX + sbW / 2}" y="${sbY + sbH - 2.3}" font-family="${font}" font-size="4.2" font-weight="bold" text-anchor="middle" fill="#000000">${esc(
        config.header.setSeries
      )}</text>`
    );
  }

  // Candidate band
  if (page.candidateRect) {
    const c = page.candidateRect;
    const grids = layout.candidateBand.grids;
    let gridRightX = c.x;
    for (const g of grids) {
      parts.push(
        `<rect x="${gridRightX}" y="${c.y}" width="${g.widthMm}" height="${g.heightMm}" fill="none" stroke="#000000" stroke-width="0.35"/>`
      );
      parts.push(
        `<text x="${gridRightX + g.widthMm / 2}" y="${c.y + 2.8}" font-family="${font}" font-size="1.9" font-weight="bold" text-anchor="middle" fill="#000000">${esc(
          g.title
        )}</text>`
      );
      const totalInnerW = g.digits * g.boxW + Math.max(0, g.digits - 1) * g.colGap;
      const startX = gridRightX + (g.widthMm - totalInnerW) / 2;
      const boxY = c.y + 4.1;
      for (let d = 0; d < g.digits; d++) {
        const bx = startX + d * (g.boxW + g.colGap);
        if (g.showBoxes) {
          parts.push(
            `<rect x="${bx}" y="${boxY}" width="${g.boxW}" height="${g.boxH}" fill="none" stroke="#000000" stroke-width="0.25"/>`
          );
        }
        if (g.showBubbles) {
          const r = g.bubbleD / 2;
          const bStartY = boxY + (g.showBoxes ? g.boxH + 1.2 : 0.4);
          for (let digit = 0; digit <= 9; digit++) {
            const cy = bStartY + digit * (g.bubbleD + g.rowGap) + r;
            const cx = bx + g.boxW / 2;
            parts.push(
              `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#000000" stroke-width="0.22"/>`
            );
            parts.push(
              `<text x="${cx}" y="${cy + r * 0.35}" font-family="${font}" font-size="${Number(
                (g.bubbleD * 0.56).toFixed(2)
              )}" text-anchor="middle" fill="#000000">${digit}</text>`
            );
          }
        }
      }
      gridRightX += g.widthMm + 2.2;
    }

    const metaX = grids.length > 0 ? gridRightX : c.x;
    const metaW = Math.max(20, c.x + c.w - metaX);
    const metaH = layout.candidateBand.showMarkingGuide ? c.h - 10 : c.h;
    parts.push(
      `<rect x="${metaX}" y="${c.y}" width="${metaW}" height="${metaH}" fill="#fafafa" stroke="#000000" stroke-width="0.32"/>`
    );
    parts.push(
      `<text x="${metaX + 2.5}" y="${c.y + metaH * 0.36}" font-family="${font}" font-size="2.1" font-weight="bold" fill="#000000">EXAM: ${esc(
        config.header?.examName
      )}    SUBJECT: ${esc(config.header?.subjectName)}    DATE: ___/___/20___</text>`
    );
    parts.push(
      `<text x="${metaX + 2.5}" y="${c.y + metaH * 0.76}" font-family="${font}" font-size="2.1" font-weight="bold" fill="#000000">CANDIDATE NAME: ________________________________   CLASS / BATCH: ___________________</text>`
    );

    if (layout.candidateBand.showMarkingGuide) {
      const mgY = c.y + metaH + 1.6;
      const mgH = c.h - metaH - 1.6;
      parts.push(
        `<rect x="${metaX}" y="${mgY}" width="${metaW}" height="${mgH}" fill="none" stroke="#000000" stroke-width="0.28"/>`
      );
      parts.push(
        `<text x="${metaX + metaW / 2}" y="${mgY + mgH * 0.42}" font-family="${font}" font-size="1.9" font-weight="bold" text-anchor="middle" fill="#000000">MARKING METHOD (USE BLUE / BLACK BALL PEN ONLY)</text>`
      );
      parts.push(
        `<text x="${metaX + metaW / 2}" y="${mgY + mgH * 0.82}" font-family="${font}" font-size="1.8" text-anchor="middle" fill="#111111">● CORRECT (FULL)       ⊗ ◉ WRONG (CROSS / PARTIAL)</text>`
      );
    }
  }

  // Question Columns + Bubbles
  const bubbles = computePageBubbleCoordinatesMm(layout, 0);
  const bubbleFontMm = ptToMm(page.bubbleFontPt);
  const qNumFontMm = ptToMm(page.qNumFontPt);

  for (const col of page.columns) {
    const r = col.rect;
    parts.push(
      `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="#000000" stroke-width="0.35"/>`
    );
    parts.push(
      `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${page.colHeaderH}" fill="#eaeaea" stroke="#000000" stroke-width="0.3"/>`
    );
    parts.push(
      `<text x="${r.x + 1.5}" y="${r.y + page.colHeaderH * 0.68}" font-family="${font}" font-size="2.1" font-weight="bold" fill="#000000">Q.No.</text>`
    );
    for (let o = 0; o < layout.optionsCount; o++) {
      const ox = r.x + page.optionCentersOffsetMm[o];
      parts.push(
        `<text x="${ox}" y="${r.y + page.colHeaderH * 0.68}" font-family="${font}" font-size="2.1" font-weight="bold" text-anchor="middle" fill="#000000">${esc(
          layout.optionLabels[o]
        )}</text>`
      );
    }

    let curY = r.y + page.colHeaderH;
    for (const item of col.items) {
      if (item.type === 'section') {
        parts.push(
          `<rect x="${r.x}" y="${curY}" width="${r.w}" height="${page.sectionBannerH}" fill="#111111"/>`
        );
        parts.push(
          `<text x="${r.x + r.w / 2}" y="${curY + page.sectionBannerH * 0.72}" font-family="${font}" font-size="2.0" font-weight="bold" text-anchor="middle" fill="#ffffff">${esc(
            item.label.toUpperCase()
          )}</text>`
        );
        curY += page.sectionBannerH;
      } else {
        const qLabel = formatQuestionNumber(item.qNum, config.numberingStyle);
        parts.push(
          `<text x="${r.x + page.qNumWidthMm - 0.8}" y="${
            curY + page.rowHeightMm / 2 + qNumFontMm * 0.34
          }" font-family="${font}" font-size="${qNumFontMm}" font-weight="bold" text-anchor="end" fill="#000000">${esc(
            qLabel
          )}</text>`
        );
        curY += page.rowHeightMm;
      }
    }
  }

  for (const b of bubbles) {
    parts.push(
      `<circle cx="${b.cxMm}" cy="${b.cyMm}" r="${b.radiusMm}" fill="#ffffff" stroke="#000000" stroke-width="0.28"/>`
    );
    parts.push(
      `<text x="${b.cxMm}" y="${b.cyMm + bubbleFontMm * 0.35}" font-family="${font}" font-size="${bubbleFontMm}" font-weight="bold" text-anchor="middle" fill="#000000">${esc(
        b.optionLabel
      )}</text>`
    );
  }

  // Bottom block (Instructions, Signatures, Code 128 Barcode, QR Code)
  if (page.bottomRect) {
    const b = page.bottomRect;
    const qrS = layout.bottomBlock.showQr ? Math.min(15.5, b.h - 1.2) : 0;
    const rightAvailW = b.w - (qrS > 0 ? qrS + 3 : 0);

    if (layout.bottomBlock.showInstructions) {
      const insW = layout.bottomBlock.instructionsWidthMm;
      parts.push(
        `<rect x="${b.x}" y="${b.y}" width="${insW}" height="${b.h}" fill="#fafafa" stroke="#000000" stroke-width="0.3"/>`
      );
      parts.push(
        `<text x="${b.x + 2}" y="${b.y + 3.2}" font-family="${font}" font-size="2.0" font-weight="bold" fill="#000000">IMPORTANT INSTRUCTIONS</text>`
      );
      const instrs = (config.instructions || []).slice(0, 4);
      instrs.forEach((line, idx) => {
        parts.push(
          `<text x="${b.x + 2}" y="${b.y + 6.4 + idx * 2.9}" font-family="${font}" font-size="1.75" fill="#222222">${idx + 1}. ${esc(
            line.slice(0, 74)
          )}</text>`
        );
      });
    }

    const sigStartX = layout.bottomBlock.showInstructions
      ? b.x + layout.bottomBlock.instructionsWidthMm + 2.4
      : b.x;
    const sigAreaW = Math.max(25, b.x + rightAvailW - sigStartX);
    const sigH = layout.bottomBlock.sigBoxHeightMm;

    if (layout.bottomBlock.showSignatures) {
      const halfW = (sigAreaW - 2) / 2;
      parts.push(
        `<rect x="${sigStartX}" y="${b.y}" width="${halfW}" height="${sigH}" fill="none" stroke="#000000" stroke-width="0.3"/>`
      );
      parts.push(
        `<text x="${sigStartX + halfW / 2}" y="${b.y + sigH - 1.2}" font-family="${font}" font-size="1.8" font-weight="bold" text-anchor="middle" fill="#000000">CANDIDATE SIGNATURE</text>`
      );
      parts.push(
        `<rect x="${sigStartX + halfW + 2}" y="${b.y}" width="${halfW}" height="${sigH}" fill="none" stroke="#000000" stroke-width="0.3"/>`
      );
      parts.push(
        `<text x="${sigStartX + halfW + 2 + halfW / 2}" y="${b.y + sigH - 1.2}" font-family="${font}" font-size="1.8" font-weight="bold" text-anchor="middle" fill="#000000">INVIGILATOR SIGNATURE</text>`
      );
    }

    if (layout.bottomBlock.showBarcode) {
      const bcVal = buildSheetBarcodeValue(config, page.pageNumber, page.totalPages);
      const encoded = encodeCode128B(bcVal, 8);
      const bcY = b.y + sigH + 1.4;
      const bcH = Math.max(3.6, b.h - sigH - 3.6);
      const bcW = Math.min(sigAreaW - 4, 52);
      const bcX = sigStartX + (sigAreaW - bcW) / 2;
      const modW = bcW / encoded.totalModules;
      for (const bar of encoded.bars) {
        parts.push(
          `<rect x="${(bcX + bar.x * modW).toFixed(3)}" y="${bcY.toFixed(3)}" width="${(
            bar.width * modW
          ).toFixed(3)}" height="${bcH.toFixed(3)}" fill="#000000"/>`
        );
      }
      parts.push(
        `<text x="${sigStartX + sigAreaW / 2}" y="${b.y + b.h - 0.5}" font-family="${font}" font-size="1.55" font-weight="bold" text-anchor="middle" fill="#000000">${esc(
          encoded.text
        )}</text>`
      );
    }

    if (qrS > 0) {
      const qr = generateQRMatrix(buildSheetQrPayload(config, page.pageNumber, page.totalPages));
      const qrX = b.x + b.w - qrS;
      const qrY = b.y + (b.h - qrS) / 2;
      parts.push(
        `<rect x="${qrX}" y="${qrY}" width="${qrS}" height="${qrS}" fill="#ffffff" stroke="#000000" stroke-width="0.25"/>`
      );
      const pad = 0.8;
      const cell = (qrS - pad * 2) / qr.size;
      for (let row = 0; row < qr.size; row++) {
        for (let colIdx = 0; colIdx < qr.size; colIdx++) {
          if (qr.modules[row * qr.size + colIdx]) {
            parts.push(
              `<rect x="${(qrX + pad + colIdx * cell).toFixed(3)}" y="${(
                qrY +
                pad +
                row * cell
              ).toFixed(3)}" width="${(cell + 0.03).toFixed(3)}" height="${(cell + 0.03).toFixed(
                3
              )}" fill="#000000"/>`
            );
          }
        }
      }
    }
  }

  // Footer
  const ft = page.footerRect;
  parts.push(
    `<line x1="${ft.x}" y1="${ft.y}" x2="${ft.x + ft.w}" y2="${ft.y}" stroke="#000000" stroke-width="0.25"/>`
  );
  const ftMidY = ft.y + ft.h * 0.68;
  parts.push(
    `<text x="${ft.x}" y="${ftMidY}" font-family="${font}" font-size="1.9" fill="#222222">A4 (210 x 297 mm) | Q.${page.startQ}-${page.endQ}</text>`
  );
  parts.push(
    `<text x="${ft.x + ft.w / 2}" y="${ftMidY}" font-family="${font}" font-size="1.9" font-weight="bold" text-anchor="middle" fill="#000000">${esc(
      sanitizeFooterText(config.footerText)
    )}</text>`
  );
  parts.push(
    `<text x="${ft.x + ft.w}" y="${ftMidY}" font-family="${font}" font-size="1.9" text-anchor="end" fill="#222222">Page ${page.pageNumber} of ${page.totalPages}</text>`
  );

  parts.push('</svg>');

  await sharp(Buffer.from(parts.join('')))
    .flatten({ background: '#ffffff' })
    .grayscale()
    .png({ compressionLevel: 9, palette: true, colours: 64 })
    .toFile(outputPath);
}
