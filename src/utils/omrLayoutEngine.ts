import { OMRConfig, OMRSectionConfig } from '../types/omr';

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const MM_TO_PX = 96 / 25.4; // Exact CSS 96 DPI px per mm (210mm = 793.7px, 297mm = 1122.5px)
export const CORNER_MARK_INSET_MM = 4.5;
export const CORNER_MARK_SIZE_MM = 4.2;
export const CORNER_MARK_CENTER_MM = CORNER_MARK_INSET_MM + CORNER_MARK_SIZE_MM / 2; // 6.6mm from each edge

export interface OMRBubbleCoordMm {
  qNum: number;
  pageNumber: number;
  columnIndex: number;
  optionIndex: number;
  optionLabel: string;
  cxMm: number;
  cyMm: number;
  radiusMm: number;
}

export interface RectMm {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OMRColumnItemSection {
  type: 'section';
  section: OMRSectionConfig;
  label: string;
}

export interface OMRColumnItemQuestion {
  type: 'question';
  qNum: number;
}

export type OMRColumnItem = OMRColumnItemSection | OMRColumnItemQuestion;

export interface OMRColumnLayout {
  index: number;
  rect: RectMm;
  items: OMRColumnItem[];
  questionCount: number;
  sectionCount: number;
  startQ: number;
  endQ: number;
}

export interface OMRIdGridSpec {
  id: 'roll' | 'reg' | 'center';
  title: string;
  digits: number;
  showBoxes: boolean;
  showBubbles: boolean;
  widthMm: number;
  heightMm: number;
  boxW: number;
  boxH: number;
  bubbleD: number;
  colGap: number;
  rowGap: number;
}

export interface OMRCandidateBandSpec {
  enabled: boolean;
  mode: 'none' | 'meta-only' | 'side-by-side' | 'stacked';
  heightMm: number;
  metaHeightMm: number;
  gridsHeightMm: number;
  gridsWidthMm: number;
  grids: OMRIdGridSpec[];
  showMarkingGuide: boolean;
  compactMeta: boolean;
}

export interface OMRBottomBlockSpec {
  enabled: boolean;
  heightMm: number;
  sigBoxHeightMm: number;
  maxInstructions: number;
  instructionsWidthMm: number;
  instructionFontPt: number;
  instructionLineHeightMm: number;
  instructionItemGapMm: number;
  wrappedInstructionLineCount: number;
  showInstructions: boolean;
  showSignatures: boolean;
  showBarcode: boolean;
  showQr: boolean;
}

export interface OMRPageLayout {
  pageNumber: number;
  totalPages: number;
  isFirstPage: boolean;
  isLastPage: boolean;
  startQ: number;
  endQ: number;
  headerRect: RectMm;
  candidateRect: RectMm | null;
  gridRect: RectMm;
  bottomRect: RectMm | null;
  footerRect: RectMm;
  columns: OMRColumnLayout[];
  columnsCount: number;
  colGapMm: number;
  colHeaderH: number;
  sectionBannerH: number;
  rowHeightMm: number;
  bubbleDiameterMm: number;
  bubbleGapXMm: number;
  bubbleFontPt: number;
  qNumWidthMm: number;
  qNumFontPt: number;
  optionCentersOffsetMm: number[];
}

export interface OMRComputedLayout {
  pageWidthMm: number;
  pageHeightMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  frameRect: RectMm;
  contentRect: RectMm;
  enableCornerMarks: boolean;
  isMono: boolean;
  optionsCount: number;
  optionLabels: string[];
  columnsCount: number;
  totalPages: number;
  headerHeightPage1Mm: number;
  continuationHeaderHeightMm: number;
  candidateBand: OMRCandidateBandSpec;
  bottomBlock: OMRBottomBlockSpec;
  footerHeightMm: number;
  pages: OMRPageLayout[];
}

// Physical pen-marking & readability constraints (mm)
const MIN_BUBBLE_MM = 3.2;
const MAX_BUBBLE_MM = 4.7;
const MIN_ROW_MM = 4.55;
const MAX_ROW_MM = 7.6;
const SECTION_BANNER_H = 4.3;
const COL_HEADER_H = 5.4;
const FOOTER_H = 5.2;
const BLOCK_GAP = 1.8;

/**
 * Formats question numbers consistently across preview and PDF.
 */
export function formatQuestionNumber(
  n: number,
  numberingStyle: OMRConfig['numberingStyle']
): string {
  switch (numberingStyle) {
    case 'leading-zeros':
      return n < 10 ? `0${n}` : `${n}`;
    case 'q-prefix':
      return `Q${n}`;
    case 'q-dot':
      return `Q.${n}`;
    default:
      return `${n}`;
  }
}

/**
 * Returns sanitized footer text free of unsupported machine-readable / security verification claims.
 */
export function sanitizeFooterText(rawFooter?: string): string {
  const cleaned = (rawFooter || '').trim();
  if (!cleaned) return 'OMRWallah • Printable A4 OMR Answer Sheet';
  if (/secure-verified|machine[\s-]*readable/i.test(cleaned)) {
    return cleaned
      .replace(/•?\s*machine[\s-]*readable/gi, '')
      .replace(/•?\s*secure[\s-]*verified/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim() || 'OMRWallah • Printable A4 OMR Answer Sheet';
  }
  return cleaned;
}

function getNormalizedSections(config: OMRConfig): OMRSectionConfig[] {
  if (!config.enableSections && (!config.sections || config.sections.length === 0)) {
    return [];
  }
  if (!config.sections || config.sections.length === 0) return [];
  return config.sections
    .map((s) => {
      const start = Number(s.startQuestion ?? s.startQ ?? 0);
      const end = Number(s.endQuestion ?? s.endQ ?? 0);
      return {
        ...s,
        startQ: start,
        endQ: end,
        startQuestion: start,
        endQuestion: end,
      };
    })
    .filter((s) => s.startQ > 0);
}

function getSectionStartingAt(sections: OMRSectionConfig[], qNum: number): OMRSectionConfig | null {
  for (const s of sections) {
    if (s.startQ === qNum) return s;
  }
  return null;
}

function computeHeaderHeightMm(config: OMRConfig): number {
  const h = config.header;
  let height = 9.5; // Institute name + OMR ANSWER SHEET pill
  if (h.headerFontSize === 'large') height += 1.6;
  if (h.logoPosition === 'center') {
    height += h.logoSize === 'large' ? 12.5 : h.logoSize === 'small' ? 8.5 : 10.5;
  }
  if (h.tagline && h.tagline.trim()) height += 3.2;
  if (h.contactInfo && h.contactInfo.trim()) height += 2.8;
  if (h.customNote && h.customNote.trim()) height += 3.2;
  if (h.showDivider) height += 1.2;

  // Ensure enough room for side logo or set box
  const logoMinH =
    h.logoPosition !== 'center'
      ? h.logoSize === 'large'
        ? 15
        : h.logoSize === 'small'
        ? 10.5
        : 13
      : 0;
  const setMinH = config.enableSetSeries ? 13.5 : 0;
  return Number(Math.max(height, logoMinH + 1.5, setMinH + 1.5).toFixed(2));
}

function computeMetaFieldsRowCount(config: OMRConfig, narrowWidth: boolean): number {
  let rows = 0;
  if (config.enableSubjectExam || config.enableDateField) {
    rows += narrowWidth && config.enableSubjectExam && config.enableDateField ? 2 : 1;
  }
  if (config.enableCandidateName || config.enableClassBatch) {
    rows += narrowWidth && config.enableCandidateName && config.enableClassBatch ? 2 : 1;
  }
  if (config.enableFatherName) rows += 1;
  const customCount = config.customFields?.length || 0;
  if (customCount > 0) {
    const perRow = narrowWidth ? 1 : 2;
    rows += Math.ceil(customCount / perRow);
  }
  return rows;
}

function buildIdGridSpec(
  id: 'roll' | 'reg' | 'center',
  title: string,
  digits: number,
  showBoxes: boolean,
  showBubbles: boolean,
  compact: boolean
): OMRIdGridSpec {
  const clampedDigits = Math.max(2, Math.min(12, digits));
  const boxW = compact ? 3.8 : 4.2;
  const boxH = compact ? 4.2 : 4.6;
  const bubbleD = compact ? 2.85 : 3.15;
  const colGap = compact ? 0.65 : 0.85;
  const rowGap = compact ? 0.55 : 0.65;
  const colUnitW = Math.max(boxW, bubbleD);
  const titleBarH = 3.8;
  const padX = 2.0;
  const padY = 1.6;

  const gridInnerW = clampedDigits * colUnitW + Math.max(0, clampedDigits - 1) * colGap;
  const minTitleW = Math.max(22, title.length * 1.65 + 4);
  const widthMm = Number((Math.max(gridInnerW, minTitleW) + padX * 2).toFixed(2));

  let heightMm = padY * 2 + titleBarH + 0.8;
  if (showBoxes) heightMm += boxH + (showBubbles ? 0.9 : 0);
  if (showBubbles) heightMm += 10 * bubbleD + 9 * rowGap;

  return {
    id,
    title,
    digits: clampedDigits,
    showBoxes,
    showBubbles,
    widthMm,
    heightMm: Number(heightMm.toFixed(2)),
    boxW,
    boxH,
    bubbleD,
    colGap,
    rowGap,
  };
}

function computeCandidateBand(config: OMRConfig, contentW: number): OMRCandidateBandSpec {
  const isDense = config.questionsCount >= 120;
  const grids: OMRIdGridSpec[] = [];

  if (config.enableRollNumber) {
    const style = config.rollNumberStyle || 'both';
    grids.push(
      buildIdGridSpec(
        'roll',
        'ROLL NUMBER',
        config.rollNumberDigits || 7,
        style === 'boxes' || style === 'both',
        style === 'bubbles' || style === 'both',
        isDense
      )
    );
  }
  if (config.enableRegistrationNumber) {
    grids.push(
      buildIdGridSpec(
        'reg',
        'REGISTRATION NO.',
        config.registrationNumberDigits || 8,
        true,
        true,
        isDense
      )
    );
  }
  if (config.enableCenterCode) {
    grids.push(
      buildIdGridSpec(
        'center',
        'CENTRE CODE',
        config.centerCodeDigits || 5,
        true,
        true,
        isDense
      )
    );
  }

  const hasBubbleGrid = grids.some((g) => g.showBubbles);
  const hasAnyGrid = grids.length > 0;
  const metaRowsWide = computeMetaFieldsRowCount(config, false);
  const hasMeta = metaRowsWide > 0;

  if (!hasAnyGrid && !hasMeta) {
    return {
      enabled: false,
      mode: 'none',
      heightMm: 0,
      metaHeightMm: 0,
      gridsHeightMm: 0,
      gridsWidthMm: 0,
      grids: [],
      showMarkingGuide: false,
      compactMeta: isDense,
    };
  }

  if (!hasAnyGrid) {
    const rowH = isDense ? 5.1 : 5.6;
    const metaH = Number((metaRowsWide * rowH + 3.2).toFixed(2));
    return {
      enabled: true,
      mode: 'meta-only',
      heightMm: metaH,
      metaHeightMm: metaH,
      gridsHeightMm: 0,
      gridsWidthMm: 0,
      grids: [],
      showMarkingGuide: false,
      compactMeta: isDense,
    };
  }

  const totalGridsW =
    grids.reduce((acc, g) => acc + g.widthMm, 0) + Math.max(0, grids.length - 1) * 2.5;
  const maxGridH = Math.max(...grids.map((g) => g.heightMm));

  // If grids fit on the left with >= 74mm remaining for candidate metadata + marking guide,
  // place them side-by-side to eliminate wasted vertical & horizontal whitespace!
  const remainingForRight = contentW - totalGridsW - 3.0;
  if (remainingForRight >= 74) {
    const metaRowsNarrow = computeMetaFieldsRowCount(config, remainingForRight < 105);
    const metaRowH = isDense ? 5.0 : 5.4;
    const metaH = metaRowsNarrow > 0 ? metaRowsNarrow * metaRowH + 3.0 : 0;
    const markingGuideH = hasBubbleGrid ? 11.5 : 0;
    const rightTotalH = metaH + (metaH > 0 && markingGuideH > 0 ? 1.8 : 0) + markingGuideH;
    const bandH = Number(Math.max(maxGridH + 2.4, rightTotalH + 2.4).toFixed(2));

    return {
      enabled: true,
      mode: 'side-by-side',
      heightMm: bandH,
      metaHeightMm: Number(metaH.toFixed(2)),
      gridsHeightMm: Number(maxGridH.toFixed(2)),
      gridsWidthMm: Number(totalGridsW.toFixed(2)),
      grids,
      showMarkingGuide: hasBubbleGrid,
      compactMeta: isDense,
    };
  }

  // Otherwise (e.g., Roll + Registration + Centre all enabled simultaneously), stack cleanly
  const metaRowH = isDense ? 4.9 : 5.4;
  const metaH = hasMeta ? Number((metaRowsWide * metaRowH + 3.0).toFixed(2)) : 0;
  const gridsBoxH = Number((maxGridH + 2.4).toFixed(2));
  const totalH = Number((metaH + (metaH > 0 ? 1.8 : 0) + gridsBoxH).toFixed(2));

  return {
    enabled: true,
    mode: 'stacked',
    heightMm: totalH,
    metaHeightMm: metaH,
    gridsHeightMm: gridsBoxH,
    gridsWidthMm: Number(totalGridsW.toFixed(2)),
    grids,
    showMarkingGuide: false,
    compactMeta: isDense,
  };
}

/**
 * Conservative proportional character-width estimator (in mm) matching Helvetica/sans core fonts.
 * Includes a slight safety margin so layout height calculation never underestimates jsPDF splitTextToSize.
 */
function estimateTextWidthMm(
  text: string,
  fontSizePt: number,
  fontFamily: OMRConfig['page']['fontFamily'] = 'sans'
): number {
  const ptToMm = 25.4 / 72; // 0.35278 mm per pt
  if (fontFamily === 'mono') {
    return text.length * 0.62 * fontSizePt * ptToMm * 1.05;
  }
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') units += 0.29;
    else if ('iIl1|!.,;:\'`()[]'.includes(ch)) units += 0.30;
    else if ('fjrt-/"'.includes(ch)) units += 0.36;
    else if ('mMwW@%'.includes(ch)) units += 0.86;
    else if (ch >= 'A' && ch <= 'Z') units += 0.68;
    else if (ch >= '0' && ch <= '9') units += 0.58;
    else units += 0.55;
  }
  return units * fontSizePt * ptToMm * 1.06;
}

/**
 * Wraps a single instruction string into multiline lines without truncating text.
 */
export function wrapInstructionTextMm(
  text: string,
  maxWidthMm: number,
  fontSizePt: number,
  fontFamily: OMRConfig['page']['fontFamily'] = 'sans'
): string[] {
  const cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  if (maxWidthMm <= 6) return [cleaned];

  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (estimateTextWidthMm(candidate, fontSizePt, fontFamily) <= maxWidthMm) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = '';
      }
      // Handle exceptionally long single tokens without spaces by slicing safely
      if (estimateTextWidthMm(word, fontSizePt, fontFamily) <= maxWidthMm) {
        current = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          if (chunk && estimateTextWidthMm(chunk + ch, fontSizePt, fontFamily) > maxWidthMm) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function computeBottomBlock(config: OMRConfig, contentW: number): OMRBottomBlockSpec {
  const cleanedInstructions = (config.instructions || [])
    .map((line) => String(line || '').trim())
    .filter(Boolean);
  const showInstructions = Boolean(config.enableInstructions && cleanedInstructions.length > 0);
  const showSignatures = Boolean(config.enableSignatureBox || config.enableInvigilatorSign);
  const showBarcode = Boolean(config.enableBarcode);
  const showQr = Boolean(config.enableQrCode);

  if (!showInstructions && !showSignatures && !showBarcode && !showQr) {
    return {
      enabled: false,
      heightMm: 0,
      sigBoxHeightMm: 0,
      maxInstructions: 0,
      instructionsWidthMm: 0,
      instructionFontPt: 6.0,
      instructionLineHeightMm: 2.55,
      instructionItemGapMm: 0.65,
      wrappedInstructionLineCount: 0,
      showInstructions: false,
      showSignatures: false,
      showBarcode: false,
      showQr: false,
    };
  }

  const isDense = config.questionsCount >= 140;
  const maxInstructions = isDense ? 4 : 6;
  const visibleIns = showInstructions ? cleanedInstructions.slice(0, maxInstructions) : [];

  const hasRightPanel = showSignatures || showBarcode || showQr;
  const instructionsWidthMm = showInstructions
    ? hasRightPanel
      ? Number((contentW * 0.48).toFixed(2))
      : Number(contentW.toFixed(2))
    : 0;

  const instructionFontPt = isDense ? 5.6 : 6.0;
  const instructionLineHeightMm = isDense ? 2.4 : 2.6;
  const instructionItemGapMm = isDense ? 0.55 : 0.7;

  const maxLineW = Math.max(24, instructionsWidthMm - 4.6);
  const fontFamily = config.page?.fontFamily || 'sans';
  let wrappedLineCount = 0;
  if (showInstructions) {
    visibleIns.forEach((line, idx) => {
      const wrapped = wrapInstructionTextMm(`${idx + 1}. ${line}`, maxLineW, instructionFontPt, fontFamily);
      wrappedLineCount += Math.max(1, wrapped.length);
    });
  }

  let sigBoxHeightMm = isDense ? 10.5 : 12.2;
  let heightMm = 0;

  if (showInstructions) {
    const headerAndPadMm = 5.4;
    const itemGapsMm = Math.max(0, visibleIns.length - 1) * instructionItemGapMm;
    const insHeight = headerAndPadMm + wrappedLineCount * instructionLineHeightMm + itemGapsMm + 1.4;
    const codeStripH = showBarcode || showQr ? (showQr ? 11.0 : 8.0) : 0;
    const rightHeight =
      (showSignatures ? sigBoxHeightMm : 0) +
      (showSignatures && codeStripH > 0 ? 1.4 : 0) +
      codeStripH;
    heightMm = Math.max(insHeight, rightHeight, showQr ? 15.5 : 12.5);
  } else {
    const codeBlockH = showQr ? 15.5 : showBarcode ? 10.5 : 0;
    sigBoxHeightMm = Math.max(sigBoxHeightMm, codeBlockH);
    heightMm = Math.max(showSignatures ? sigBoxHeightMm : 0, codeBlockH);
  }

  return {
    enabled: true,
    heightMm: Number((heightMm + 1.4).toFixed(2)),
    sigBoxHeightMm: Number(sigBoxHeightMm.toFixed(2)),
    maxInstructions,
    instructionsWidthMm,
    instructionFontPt,
    instructionLineHeightMm,
    instructionItemGapMm,
    wrappedInstructionLineCount: wrappedLineCount,
    showInstructions,
    showSignatures,
    showBarcode,
    showQr,
  };
}

function getQNumWidthMm(config: OMRConfig): number {
  const maxQ = (config.startingQuestionNumber || 1) + config.questionsCount - 1;
  const digits = maxQ >= 1000 ? 4 : maxQ >= 100 ? 3 : 2;
  const prefixExtra =
    config.numberingStyle === 'q-dot'
      ? 2.8
      : config.numberingStyle === 'q-prefix'
      ? 2.1
      : 0;
  return Number((digits * 1.9 + 2.2 + prefixExtra).toFixed(2));
}

function getMinColumnWidthMm(config: OMRConfig, bubbleD: number): number {
  const qNumW = getQNumWidthMm(config);
  const opts = Math.max(2, Math.min(6, config.optionsCount || 4));
  const minGapX = opts >= 5 ? 0.85 : 1.05;
  const padX = 2.6;
  return padX + qNumW + 1.0 + opts * bubbleD + Math.max(0, opts - 1) * minGapX;
}

function getMaxReadableColumns(config: OMRConfig, contentW: number): number {
  for (let c = 5; c >= 1; c--) {
    const gap = c >= 5 ? 2.0 : c === 4 ? 2.4 : 3.2;
    const colW = (contentW - (c - 1) * gap) / c;
    if (colW >= getMinColumnWidthMm(config, MIN_BUBBLE_MM)) {
      return c;
    }
  }
  return 1;
}

/**
 * Computes bubble diameter, horizontal spacing, and font sizes for a given column width & row height.
 */
function computeColumnMetrics(
  config: OMRConfig,
  colW: number,
  rowH: number
): {
  bubbleDiameterMm: number;
  bubbleGapXMm: number;
  bubbleFontPt: number;
  qNumWidthMm: number;
  qNumFontPt: number;
  optionCentersOffsetMm: number[];
} {
  const opts = Math.max(2, Math.min(6, config.optionsCount || 4));
  const qNumWidthMm = getQNumWidthMm(config);
  const padL = 1.4;
  const padR = 1.4;
  const afterQGap = 1.0;
  const bubblesAreaW = Math.max(10, colW - padL - qNumWidthMm - afterQGap - padR);

  // Target bubble size driven by user bubble.size preference, bounded by row height and column width
  const sizePref =
    config.bubble?.size === 'large'
      ? 4.45
      : config.bubble?.size === 'small'
      ? 3.4
      : 3.95;

  const maxFromRow = Math.max(MIN_BUBBLE_MM, Math.min(MAX_BUBBLE_MM, rowH - 1.25));
  const minGapX = opts >= 5 ? 0.8 : 1.0;
  const maxFromWidth = (bubblesAreaW - Math.max(0, opts - 1) * minGapX) / opts;

  const bubbleDiameterMm = Number(
    Math.max(MIN_BUBBLE_MM, Math.min(sizePref, maxFromRow, maxFromWidth, MAX_BUBBLE_MM)).toFixed(2)
  );

  // Distribute bubbles cleanly across bubblesAreaW with even spacing
  const totalBubblesW = opts * bubbleDiameterMm;
  const freeW = Math.max(0, bubblesAreaW - totalBubblesW);
  const rawGap = opts > 1 ? freeW / (opts + 0.5) : 0;
  const maxGapPref =
    config.bubble?.spacing === 'compact'
      ? 1.5
      : config.bubble?.spacing === 'spacious'
      ? 4.2
      : 3.0;
  const bubbleGapXMm = Number(Math.max(0.7, Math.min(maxGapPref, rawGap)).toFixed(2));

  const occupiedW = totalBubblesW + Math.max(0, opts - 1) * bubbleGapXMm;
  const startX = padL + qNumWidthMm + afterQGap + Math.max(0, (bubblesAreaW - occupiedW) / 2);

  const optionCentersOffsetMm: number[] = [];
  for (let i = 0; i < opts; i++) {
    optionCentersOffsetMm.push(
      Number((startX + i * (bubbleDiameterMm + bubbleGapXMm) + bubbleDiameterMm / 2).toFixed(2))
    );
  }

  const bubbleFontPt = Number(Math.max(5.8, Math.min(8.4, bubbleDiameterMm * 1.72)).toFixed(1));
  const qNumFontPt = Number(Math.max(6.4, Math.min(8.6, rowH * 1.25)).toFixed(1));

  return {
    bubbleDiameterMm,
    bubbleGapXMm,
    bubbleFontPt,
    qNumWidthMm,
    qNumFontPt,
    optionCentersOffsetMm,
  };
}

/**
 * Packs a contiguous question range [startIdx..endIdx) into `colsCount` columns and reports
 * the maximum vertical height required by any column given a row height.
 */
function buildColumnsForRange(
  startQ: number,
  count: number,
  colsCount: number,
  sections: OMRSectionConfig[]
): { columnsItems: OMRColumnItem[][]; maxEffectiveUnits: number; maxRows: number; maxSectionsInCol: number } {
  const actualCols = Math.min(colsCount, Math.max(1, count));
  const perCol = Math.ceil(count / actualCols);
  const columnsItems: OMRColumnItem[][] = [];
  let maxRows = 0;
  let maxSectionsInCol = 0;
  let maxEffectiveUnits = 0;

  for (let c = 0; c < actualCols; c++) {
    const items: OMRColumnItem[] = [];
    let qInCol = 0;
    let sInCol = 0;
    for (let r = 0; r < perCol; r++) {
      const offset = c * perCol + r;
      if (offset >= count) break;
      const qNum = startQ + offset;
      const sec = getSectionStartingAt(sections, qNum);
      if (sec) {
        const sStart = sec.startQuestion ?? sec.startQ;
        const sEnd = sec.endQuestion ?? sec.endQ;
        items.push({
          type: 'section',
          section: sec,
          label: `${sec.name} (Q.${sStart}–${sEnd})`,
        });
        sInCol++;
      }
      items.push({ type: 'question', qNum });
      qInCol++;
    }
    if (items.length > 0) {
      columnsItems.push(items);
      if (qInCol > maxRows) maxRows = qInCol;
      if (sInCol > maxSectionsInCol) maxSectionsInCol = sInCol;
      const eff = qInCol + sInCol * (SECTION_BANNER_H / MIN_ROW_MM);
      if (eff > maxEffectiveUnits) maxEffectiveUnits = eff;
    }
  }

  return { columnsItems, maxEffectiveUnits, maxRows, maxSectionsInCol };
}

/**
 * Checks exact required height of the tallest column for a given question range and row height.
 */
function maxColumnRequiredHeightMm(
  columnsItems: OMRColumnItem[][],
  rowHeightMm: number
): number {
  let maxH = COL_HEADER_H;
  for (const col of columnsItems) {
    let h = COL_HEADER_H;
    for (const item of col) {
      h += item.type === 'section' ? SECTION_BANNER_H : rowHeightMm;
    }
    if (h > maxH) maxH = h;
  }
  return maxH;
}

/**
 * Computes the largest readable row height (bounded by [MIN_ROW_MM, MAX_ROW_MM])
 * that fits all columns inside `availGridH`. Returns null if even MIN_ROW_MM overflows.
 */
function solveRowHeightMm(
  columnsItems: OMRColumnItem[][],
  availGridH: number,
  gridDensity: OMRConfig['gridDensity']
): number | null {
  let maxAllowed = MAX_ROW_MM;
  if (gridDensity === 'compact') maxAllowed = 6.0;
  else if (gridDensity === 'standard') maxAllowed = 6.9;
  else if (gridDensity === 'spacious') maxAllowed = 7.6;

  let tightestRowH = maxAllowed;
  for (const col of columnsItems) {
    let qCount = 0;
    let sCount = 0;
    for (const item of col) {
      if (item.type === 'question') qCount++;
      else sCount++;
    }
    if (qCount === 0) continue;
    const usable = availGridH - COL_HEADER_H - sCount * SECTION_BANNER_H - 0.6;
    if (usable <= 0) return null;
    const h = usable / qCount;
    if (h < tightestRowH) tightestRowH = h;
  }

  if (tightestRowH < MIN_ROW_MM) return null;
  return Number(Math.min(maxAllowed, tightestRowH).toFixed(2));
}

/**
 * Chooses the optimal readable column count based on user preference, question count,
 * options count, and available vertical height on Page 1.
 */
function selectOptimalColumns(
  config: OMRConfig,
  contentW: number,
  availSinglePageGridH: number,
  sections: OMRSectionConfig[]
): number {
  const maxColsByWidth = getMaxReadableColumns(config, contentW);
  const qCount = config.questionsCount;

  // Respect explicit column choice if user selected 1..5 (clamped to width limit so bubbles never overlap)
  if (config.layoutColumns && config.layoutColumns !== 'auto') {
    const requested = parseInt(String(config.layoutColumns), 10);
    if (!Number.isNaN(requested) && requested >= 1 && requested <= 5) {
      return Math.min(requested, maxColsByWidth);
    }
  }

  // Natural preferred column order per question count range
  let preferredOrder: number[];
  if (qCount <= 25) {
    preferredOrder = [1, 2];
  } else if (qCount <= 60) {
    preferredOrder = [2, 3, 1];
  } else if (qCount <= 90) {
    preferredOrder = [3, 4, 2];
  } else if (qCount <= 120) {
    preferredOrder = [4, 3, 5];
  } else if (qCount <= 160) {
    preferredOrder = [5, 4];
  } else {
    preferredOrder = [5, 4];
  }

  const validCandidates = preferredOrder.filter((c) => c <= maxColsByWidth);
  if (validCandidates.length === 0) return maxColsByWidth;

  // 1. Try to find the first preferred column count that fits comfortably on 1 single page
  for (const c of validCandidates) {
    const { columnsItems } = buildColumnsForRange(
      config.startingQuestionNumber || 1,
      qCount,
      c,
      sections
    );
    const rowH = solveRowHeightMm(columnsItems, availSinglePageGridH, config.gridDensity);
    if (rowH !== null) {
      // For <= 25 questions in 1 column, check if 1 column feels comfortable (otherwise 2 cols)
      if (qCount <= 25 && c === 1 && rowH < 5.4 && validCandidates.includes(2)) {
        continue;
      }
      return c;
    }
  }

  // 2. If none of the preferred candidates fit on 1 page, try any higher column count allowed by width
  for (let c = 1; c <= maxColsByWidth; c++) {
    const { columnsItems } = buildColumnsForRange(
      config.startingQuestionNumber || 1,
      qCount,
      c,
      sections
    );
    const rowH = solveRowHeightMm(columnsItems, availSinglePageGridH, config.gridDensity);
    if (rowH !== null) return c;
  }

  // 3. Multi-page sheet needed! Pick the most balanced, comfortable column count (e.g. 4 cols for 200Q across 2 pages = 4×25 per page!)
  if (qCount >= 160) return Math.min(4, maxColsByWidth);
  return validCandidates[0];
}

/**
 * Finds the maximum number of questions starting at `startQ` (up to `remaining`)
 * that cleanly fit inside `availGridH` across `colsCount` columns with rowHeight >= MIN_ROW_MM.
 */
function findMaxQuestionsFittingPage(
  startQ: number,
  remaining: number,
  colsCount: number,
  availGridH: number,
  sections: OMRSectionConfig[],
  gridDensity: OMRConfig['gridDensity']
): number {
  // Fast check: does everything fit?
  const allPack = buildColumnsForRange(startQ, remaining, colsCount, sections);
  if (solveRowHeightMm(allPack.columnsItems, availGridH, gridDensity) !== null) {
    return remaining;
  }

  // Binary search maximum fitting count
  let low = 1;
  let high = remaining - 1;
  let best = 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const pack = buildColumnsForRange(startQ, mid, colsCount, sections);
    if (solveRowHeightMm(pack.columnsItems, availGridH, gridDensity) !== null) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  // Prefer splitting cleanly right before a subject section boundary near the midpoint
  // (e.g., NEET 180Q splits cleanly at Q1-90 Physics+Chemistry on Page 1 and Q91-180 Biology on Page 2)
  if (sections.length > 0 && remaining > best) {
    const targetHalf = Math.ceil(remaining / 2);
    let bestSectionCut: number | null = null;
    let bestDist = Infinity;
    for (const sec of sections) {
      const cutCount = sec.startQ - startQ;
      if (cutCount >= colsCount * 4 && cutCount <= best) {
        const dist = Math.abs(cutCount - targetHalf);
        if (dist <= Math.max(10, colsCount * 3) && dist < bestDist) {
          bestDist = dist;
          bestSectionCut = cutCount;
        }
      }
    }
    if (bestSectionCut !== null) {
      return bestSectionCut;
    }
  }

  // Snap down to a neat multiple of colsCount when possible so page splits are visually balanced
  // (e.g., 100Q per page instead of 103Q on Page 1 and 97Q on Page 2)
  if (best >= colsCount * 5) {
    const snapped = Math.floor(best / colsCount) * colsCount;
    if (snapped >= colsCount) {
      // Also prefer rounding to a multiple of colsCount near the midpoint when splitting large exams (e.g. 200Q -> 100 + 100)
      const niceHalf = Math.ceil(remaining / 2);
      const niceHalfAligned = Math.ceil(niceHalf / colsCount) * colsCount;
      if (remaining > best && niceHalfAligned <= best && niceHalfAligned >= colsCount * 5) {
        return niceHalfAligned;
      }
      return snapped;
    }
  }

  return best;
}

/**
 * Master deterministic A4 OMR layout calculator.
 * Shared verbatim by OMRSheetRenderer (preview) and pdfGenerator (vector jsPDF)
 * so preview and downloaded PDF always match 1:1 with zero clipped or missing questions.
 */
export function computeOMRLayout(config: OMRConfig): OMRComputedLayout {
  const questionsCount = Math.max(1, Math.min(200, Math.round(config.questionsCount || 50)));
  const startingQ = Math.max(1, Math.round(config.startingQuestionNumber || 1));
  const optionsCount = Math.max(2, Math.min(6, Math.round(config.optionsCount || 4)));
  const fallbackLabels = ['A', 'B', 'C', 'D', 'E', 'F'];
  const optionLabels = Array.from({ length: optionsCount }, (_, i) =>
    (config.optionLabels?.[i] || fallbackLabels[i]).trim() || fallbackLabels[i]
  );

  const enableCornerMarks = config.enableCornerMarks !== false;
  const isMono = config.printMode !== 'navy';

  // Safe A4 margins keeping corner marks (4.5mm..8.7mm) strictly outside the inner frame
  const minSafeMarginX = enableCornerMarks ? 10.5 : 8.0;
  const minSafeMarginY = enableCornerMarks ? 10.5 : 8.0;
  const marginLeftMm = Number(
    Math.max(minSafeMarginX, Math.min(16, config.page?.marginLeft ?? 10.5)).toFixed(2)
  );
  const marginRightMm = Number(
    Math.max(minSafeMarginX, Math.min(16, config.page?.marginRight ?? 10.5)).toFixed(2)
  );
  const marginTopMm = Number(
    Math.max(minSafeMarginY, Math.min(16, config.page?.marginTop ?? 10.5)).toFixed(2)
  );
  const marginBottomMm = Number(
    Math.max(minSafeMarginY, Math.min(16, config.page?.marginBottom ?? 10.5)).toFixed(2)
  );

  const frameRect: RectMm = {
    x: marginLeftMm,
    y: marginTopMm,
    w: Number((A4_WIDTH_MM - marginLeftMm - marginRightMm).toFixed(2)),
    h: Number((A4_HEIGHT_MM - marginTopMm - marginBottomMm).toFixed(2)),
  };

  const framePadX = config.header?.showBorder !== false ? 2.4 : 0.8;
  const framePadY = config.header?.showBorder !== false ? 2.0 : 0.8;
  const contentRect: RectMm = {
    x: Number((frameRect.x + framePadX).toFixed(2)),
    y: Number((frameRect.y + framePadY).toFixed(2)),
    w: Number((frameRect.w - framePadX * 2).toFixed(2)),
    h: Number((frameRect.h - framePadY * 2).toFixed(2)),
  };

  const normalizedConfig: OMRConfig = {
    ...config,
    questionsCount,
    startingQuestionNumber: startingQ,
    optionsCount,
    optionLabels,
  };

  const sections = getNormalizedSections(normalizedConfig);
  const headerHeightPage1Mm = computeHeaderHeightMm(normalizedConfig);
  const continuationHeaderHeightMm = 11.0;
  const candidateBand = computeCandidateBand(normalizedConfig, contentRect.w);
  const bottomBlock = computeBottomBlock(normalizedConfig, contentRect.w);

  // Available vertical height for question grid on a single-page sheet
  const page1OverheadSingle =
    headerHeightPage1Mm +
    BLOCK_GAP +
    (candidateBand.enabled ? candidateBand.heightMm + BLOCK_GAP : 0) +
    (bottomBlock.enabled ? bottomBlock.heightMm + BLOCK_GAP : 0) +
    FOOTER_H +
    1.2;

  const availSinglePageGridH = Math.max(40, contentRect.h - page1OverheadSingle);

  // Available grid heights when spanning multiple pages
  const page1OverheadMulti =
    headerHeightPage1Mm +
    BLOCK_GAP +
    (candidateBand.enabled ? candidateBand.heightMm + BLOCK_GAP : 0) +
    FOOTER_H +
    1.2;
  const availPage1MultiGridH = Math.max(40, contentRect.h - page1OverheadMulti);

  const contOverheadMiddle = continuationHeaderHeightMm + BLOCK_GAP + FOOTER_H + 1.2;
  const availMiddleGridH = Math.max(40, contentRect.h - contOverheadMiddle);

  const contOverheadLast =
    continuationHeaderHeightMm +
    BLOCK_GAP +
    (bottomBlock.enabled ? bottomBlock.heightMm + BLOCK_GAP : 0) +
    FOOTER_H +
    1.2;
  const availLastGridH = Math.max(40, contentRect.h - contOverheadLast);

  const columnsCount = selectOptimalColumns(
    normalizedConfig,
    contentRect.w,
    availSinglePageGridH,
    sections
  );
  const colGapMm = columnsCount >= 5 ? 2.0 : columnsCount === 4 ? 2.4 : 3.2;

  // Paginate questions deterministically with ZERO clipping
  interface RawPageRange {
    startQ: number;
    count: number;
    isFirst: boolean;
    isLast: boolean;
  }

  const pageRanges: RawPageRange[] = [];

  // First check: can all questions fit cleanly on 1 single page?
  const singlePack = buildColumnsForRange(startingQ, questionsCount, columnsCount, sections);
  const singleRowH = solveRowHeightMm(
    singlePack.columnsItems,
    availSinglePageGridH,
    normalizedConfig.gridDensity
  );

  if (singleRowH !== null) {
    pageRanges.push({
      startQ: startingQ,
      count: questionsCount,
      isFirst: true,
      isLast: true,
    });
  } else {
    // Automatically distribute across multiple readable A4 pages
    let cursorQ = startingQ;
    let remaining = questionsCount;
    let pageIdx = 0;

    while (remaining > 0) {
      const isFirst = pageIdx === 0;
      const availForLast = isFirst ? availSinglePageGridH : availLastGridH;
      const tryAllPack = buildColumnsForRange(cursorQ, remaining, columnsCount, sections);

      if (
        !isFirst &&
        solveRowHeightMm(tryAllPack.columnsItems, availForLast, normalizedConfig.gridDensity) !== null
      ) {
        pageRanges.push({
          startQ: cursorQ,
          count: remaining,
          isFirst,
          isLast: true,
        });
        remaining = 0;
        break;
      }

      const availHere = isFirst ? availPage1MultiGridH : availMiddleGridH;
      const take = findMaxQuestionsFittingPage(
        cursorQ,
        remaining,
        columnsCount,
        availHere,
        sections,
        normalizedConfig.gridDensity
      );

      pageRanges.push({
        startQ: cursorQ,
        count: take,
        isFirst,
        isLast: false,
      });

      cursorQ += take;
      remaining -= take;
      pageIdx++;

      // Safety guard against pathological configs
      if (pageIdx > 20) break;
    }

    // Ensure the last page has room for the bottomBlock; if not, keep bottomBlock on an extra page or verify fit
    if (pageRanges.length > 0) {
      const last = pageRanges[pageRanges.length - 1];
      last.isLast = true;
      const lastPack = buildColumnsForRange(last.startQ, last.count, columnsCount, sections);
      if (
        bottomBlock.enabled &&
        solveRowHeightMm(
          lastPack.columnsItems,
          last.isFirst ? availSinglePageGridH : availLastGridH,
          normalizedConfig.gridDensity
        ) === null
      ) {
        // Split the last page slightly earlier so bottom block never overlaps question rows
        const maxWithBottom = findMaxQuestionsFittingPage(
          last.startQ,
          last.count,
          columnsCount,
          last.isFirst ? availSinglePageGridH : availLastGridH,
          sections,
          normalizedConfig.gridDensity
        );
        if (maxWithBottom < last.count) {
          const overflowStart = last.startQ + maxWithBottom;
          const overflowCount = last.count - maxWithBottom;
          last.count = maxWithBottom;
          last.isLast = false;
          pageRanges.push({
            startQ: overflowStart,
            count: overflowCount,
            isFirst: false,
            isLast: true,
          });
        }
      }
    }
  }

  const totalPages = pageRanges.length;

  // Materialize exact mm rectangles and column metrics for every page
  const pages: OMRPageLayout[] = pageRanges.map((pr, idx) => {
    const pageNumber = idx + 1;
    const isFirstPage = idx === 0;
    const isLastPage = idx === totalPages - 1;

    let yCursor = contentRect.y;

    const headerH = isFirstPage ? headerHeightPage1Mm : continuationHeaderHeightMm;
    const headerRect: RectMm = {
      x: contentRect.x,
      y: Number(yCursor.toFixed(2)),
      w: contentRect.w,
      h: headerH,
    };
    yCursor += headerH + BLOCK_GAP;

    let candidateRect: RectMm | null = null;
    if (isFirstPage && candidateBand.enabled) {
      candidateRect = {
        x: contentRect.x,
        y: Number(yCursor.toFixed(2)),
        w: contentRect.w,
        h: candidateBand.heightMm,
      };
      yCursor += candidateBand.heightMm + BLOCK_GAP;
    }

    const footerRect: RectMm = {
      x: contentRect.x,
      y: Number((contentRect.y + contentRect.h - FOOTER_H).toFixed(2)),
      w: contentRect.w,
      h: FOOTER_H,
    };

    let bottomRect: RectMm | null = null;
    let gridBottomLimit = footerRect.y - 1.2;
    if (isLastPage && bottomBlock.enabled) {
      const bY = footerRect.y - 1.2 - bottomBlock.heightMm;
      bottomRect = {
        x: contentRect.x,
        y: Number(bY.toFixed(2)),
        w: contentRect.w,
        h: bottomBlock.heightMm,
      };
      gridBottomLimit = bY - BLOCK_GAP;
    }

    const availGridH = Number(Math.max(20, gridBottomLimit - yCursor).toFixed(2));
    const pack = buildColumnsForRange(pr.startQ, pr.count, columnsCount, sections);
    const actualCols = pack.columnsItems.length;
    const rowHeightMm =
      solveRowHeightMm(pack.columnsItems, availGridH, normalizedConfig.gridDensity) ??
      MIN_ROW_MM;

    const actualGridH = Number(
      Math.min(availGridH, maxColumnRequiredHeightMm(pack.columnsItems, rowHeightMm) + 0.6).toFixed(2)
    );

    const gridRect: RectMm = {
      x: contentRect.x,
      y: Number(yCursor.toFixed(2)),
      w: contentRect.w,
      h: actualGridH,
    };

    const colW = Number(
      ((gridRect.w - Math.max(0, actualCols - 1) * colGapMm) / Math.max(1, actualCols)).toFixed(2)
    );
    const metrics = computeColumnMetrics(normalizedConfig, colW, rowHeightMm);

    const columns: OMRColumnLayout[] = pack.columnsItems.map((items, cIdx) => {
      const qItems = items.filter((it): it is OMRColumnItemQuestion => it.type === 'question');
      const sCount = items.length - qItems.length;
      const colH = Number(
        Math.min(
          actualGridH,
          COL_HEADER_H + sCount * SECTION_BANNER_H + qItems.length * rowHeightMm + 0.5
        ).toFixed(2)
      );
      return {
        index: cIdx,
        rect: {
          x: Number((gridRect.x + cIdx * (colW + colGapMm)).toFixed(2)),
          y: gridRect.y,
          w: colW,
          h: colH,
        },
        items,
        questionCount: qItems.length,
        sectionCount: sCount,
        startQ: qItems[0]?.qNum ?? pr.startQ,
        endQ: qItems[qItems.length - 1]?.qNum ?? pr.startQ,
      };
    });

    return {
      pageNumber,
      totalPages,
      isFirstPage,
      isLastPage,
      startQ: pr.startQ,
      endQ: pr.startQ + pr.count - 1,
      headerRect,
      candidateRect,
      gridRect,
      bottomRect,
      footerRect,
      columns,
      columnsCount: actualCols,
      colGapMm,
      colHeaderH: COL_HEADER_H,
      sectionBannerH: SECTION_BANNER_H,
      rowHeightMm,
      bubbleDiameterMm: metrics.bubbleDiameterMm,
      bubbleGapXMm: metrics.bubbleGapXMm,
      bubbleFontPt: metrics.bubbleFontPt,
      qNumWidthMm: metrics.qNumWidthMm,
      qNumFontPt: metrics.qNumFontPt,
      optionCentersOffsetMm: metrics.optionCentersOffsetMm,
    };
  });

  return {
    pageWidthMm: A4_WIDTH_MM,
    pageHeightMm: A4_HEIGHT_MM,
    marginLeftMm,
    marginRightMm,
    marginTopMm,
    marginBottomMm,
    frameRect,
    contentRect,
    enableCornerMarks,
    isMono,
    optionsCount,
    optionLabels,
    columnsCount,
    totalPages,
    headerHeightPage1Mm,
    continuationHeaderHeightMm,
    candidateBand,
    bottomBlock,
    footerHeightMm: FOOTER_H,
    pages,
  };
}

/**
 * Single source of truth for exact bubble center coordinates (in mm on A4 210 × 297 mm)
 * shared by OMRSheetRenderer (preview), pdfGenerator (vector PDF), and omrImageProcessor (scanner).
 */
export function computePageBubbleCoordinatesMm(
  layout: OMRComputedLayout,
  pageIndex: number = 0
): OMRBubbleCoordMm[] {
  const page = layout.pages[pageIndex];
  if (!page) return [];

  const coords: OMRBubbleCoordMm[] = [];
  const radiusMm = Number((page.bubbleDiameterMm / 2).toFixed(3));

  for (const col of page.columns) {
    let curY = col.rect.y + page.colHeaderH;
    for (const item of col.items) {
      if (item.type === 'section') {
        curY += page.sectionBannerH;
        continue;
      }

      const cyMm = Number((curY + page.rowHeightMm / 2).toFixed(3));
      for (let o = 0; o < layout.optionsCount; o++) {
        const cxMm = Number((col.rect.x + page.optionCentersOffsetMm[o]).toFixed(3));
        coords.push({
          qNum: item.qNum,
          pageNumber: page.pageNumber,
          columnIndex: col.index,
          optionIndex: o,
          optionLabel: layout.optionLabels[o],
          cxMm,
          cyMm,
          radiusMm,
        });
      }
      curY += page.rowHeightMm;
    }
  }

  return coords;
}
