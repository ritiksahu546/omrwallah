import { OMRConfig } from '../types/omr';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  CORNER_MARK_CENTER_MM,
  CORNER_MARK_INSET_MM,
  CORNER_MARK_SIZE_MM,
  OMRBubbleCoordMm,
  computeOMRLayout,
  computePageBubbleCoordinatesMm,
} from './omrLayoutEngine';

export type BubbleClassificationStatus = 'filled' | 'empty' | 'multiple' | 'low-confidence';

export interface QuestionScanResult {
  questionNo: number;
  status: BubbleClassificationStatus;
  markedOption: string; // 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | ''
  detectedOptions: string[];
  optionDarkness: Record<string, number>; // 0..1 relative darkness score per option
  confidence: number; // 0..100
  needsReview: boolean;
}

export interface GridCalibrationBounds {
  top: number;    // 0.05..0.60 (fraction of sheet height where question grid starts)
  bottom: number; // 0.50..0.96 (fraction of sheet height where question grid ends)
  left: number;   // 0.02..0.40 (fraction of sheet width where question grid starts)
  right: number;  // 0.60..0.98 (fraction of sheet width where question grid ends)
}

export interface OMRScanAnalysisOutput {
  results: Record<number, QuestionScanResult>;
  markedAnswers: Record<number, string>;
  annotatedImageUrl: string;
  normalizedImageUrl: string;
  detectedBounds: GridCalibrationBounds;
  cornersDetected: number;
  averageConfidence: number;
  uncertainQuestions: number[];
  filledCount: number;
  emptyCount: number;
  multipleCount: number;
}

export interface AnalyzeOMROptions {
  imageDataUrl: string;
  rotationDeg?: number;
  config: OMRConfig;
  sensitivity?: 'lenient' | 'medium' | 'strict';
  autoStraighten?: boolean;
  customBounds?: GridCalibrationBounds;
  pageIndex?: number;
}

/**
 * Computes default normalized grid bounds for an OMRConfig directly from the shared layout engine
 */
export function getDefaultGridBounds(
  config: OMRConfig,
  pageIndex: number = 0
): GridCalibrationBounds {
  const layout = computeOMRLayout(config);
  const page = layout.pages[pageIndex] || layout.pages[0];
  if (page) {
    return {
      top: Number((page.gridRect.y / A4_HEIGHT_MM).toFixed(4)),
      bottom: Number(((page.gridRect.y + page.gridRect.h) / A4_HEIGHT_MM).toFixed(4)),
      left: Number((page.gridRect.x / A4_WIDTH_MM).toFixed(4)),
      right: Number(((page.gridRect.x + page.gridRect.w) / A4_WIDTH_MM).toFixed(4)),
    };
  }
  return { top: 0.34, bottom: 0.90, left: 0.06, right: 0.94 };
}

/**
 * Loads an image data URL into an HTMLImageElement
 */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file. Please upload a valid PNG, JPG, or WebP image.'));
    img.src = src;
  });
}

/**
 * Renders the source image with rotation applied onto a standardized working canvas
 */
function createRotatedCanvas(img: HTMLImageElement, rotationDeg: number): HTMLCanvasElement {
  const normRot = ((rotationDeg % 360) + 360) % 360;
  const swapDims = normRot === 90 || normRot === 270;

  const rawW = swapDims ? img.naturalHeight || img.height : img.naturalWidth || img.width;
  const rawH = swapDims ? img.naturalWidth || img.width : img.naturalHeight || img.height;

  // Target width around 900px for accurate & fast pixel sampling
  const targetW = 900;
  const scale = targetW / Math.max(1, rawW);
  const targetH = Math.max(400, Math.round(rawH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);

  ctx.save();
  ctx.translate(targetW / 2, targetH / 2);
  ctx.rotate((normRot * Math.PI) / 180);
  if (swapDims) {
    ctx.drawImage(img, -targetH / 2, -targetW / 2, targetH, targetW);
  } else {
    ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
  }
  ctx.restore();

  return canvas;
}

/**
 * Detects dark registration corner anchors strictly within the outer corner zones
 * so the inner frame border, header logo, or timing ticks do not pull anchor centroids inward.
 */
function detectCornerRegistrationAnchors(
  gray: Uint8Array,
  width: number,
  height: number
): { cornersFound: number; contentBox: { minX: number; maxX: number; minY: number; maxY: number } } {
  // Corner squares sit at 4.5..8.7mm from edges (~2.1%..4.1% X, ~1.5%..2.9% Y), strictly outside 10.5mm border
  const searchW = Math.max(24, Math.floor(width * 0.048));
  const searchH = Math.max(24, Math.floor(height * 0.036));
  const darkCutoff = 95; // 0 = black, 255 = white

  const findAnchorInRegion = (startX: number, endX: number, startY: number, endY: number) => {
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (let y = startY; y < endY; y++) {
      const rowOffset = y * width;
      for (let x = startX; x < endX; x++) {
        if (gray[rowOffset + x] < darkCutoff) {
          sumX += x;
          sumY += y;
          count++;
        }
      }
    }
    if (count >= 40) {
      return { x: sumX / count, y: sumY / count, found: true };
    }
    return { x: (startX + endX) / 2, y: (startY + endY) / 2, found: false };
  };

  const pad = 2;
  const tl = findAnchorInRegion(pad, searchW, pad, searchH);
  const tr = findAnchorInRegion(width - searchW, width - pad, pad, searchH);
  const bl = findAnchorInRegion(pad, searchW, height - searchH, height - pad);
  const br = findAnchorInRegion(width - searchW, width - pad, height - searchH, height - pad);

  const cornersFound = [tl, tr, bl, br].filter((c) => c.found).length;

  const minX = tl.found && bl.found ? (tl.x + bl.x) / 2 : width * (CORNER_MARK_CENTER_MM / A4_WIDTH_MM);
  const maxX =
    tr.found && br.found
      ? (tr.x + br.x) / 2
      : width * ((A4_WIDTH_MM - CORNER_MARK_CENTER_MM) / A4_WIDTH_MM);
  const minY = tl.found && tr.found ? (tl.y + tr.y) / 2 : height * (CORNER_MARK_CENTER_MM / A4_HEIGHT_MM);
  const maxY =
    bl.found && br.found
      ? (bl.y + br.y) / 2
      : height * ((A4_HEIGHT_MM - CORNER_MARK_CENTER_MM) / A4_HEIGHT_MM);

  return {
    cornersFound,
    contentBox: { minX, maxX, minY, maxY },
  };
}

/**
 * Performs genuine pixel-level OMR bubble detection on an uploaded or captured image
 * using the exact bubble coordinates from computeOMRLayout (1:1 parity with Preview & PDF).
 */
export async function analyzeOMRImage(options: AnalyzeOMROptions): Promise<OMRScanAnalysisOutput> {
  const {
    imageDataUrl,
    rotationDeg = 0,
    config,
    sensitivity = 'medium',
    autoStraighten = true,
    customBounds,
    pageIndex = 0,
  } = options;

  const img = await loadImage(imageDataUrl);
  const workCanvas = createRotatedCanvas(img, rotationDeg);
  const width = workCanvas.width;
  const height = workCanvas.height;
  const ctx = workCanvas.getContext('2d')!;

  const imageData = ctx.getImageData(0, 0, width, height);
  const rgba = imageData.data;

  // 1. Convert RGBA to grayscale luminance and compute histogram for contrast normalization
  const gray = new Uint8Array(width * height);
  const hist = new Uint32Array(256);

  for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
    const lum = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    gray[p] = lum;
    hist[lum]++;
  }

  // Find 5th and 95th percentile for contrast stretching
  const totalPixels = width * height;
  let cumulative = 0;
  let p5 = 20;
  let p95 = 240;
  for (let v = 0; v < 256; v++) {
    cumulative += hist[v];
    if (cumulative <= totalPixels * 0.05) p5 = v;
    if (cumulative <= totalPixels * 0.95) p95 = v;
  }
  const range = Math.max(40, p95 - p5);
  for (let p = 0; p < totalPixels; p++) {
    const norm = Math.round(((gray[p] - p5) / range) * 255);
    gray[p] = Math.max(0, Math.min(255, norm));
  }

  // 2. Compute deterministic layout and map corner registration marks to exact A4 mm coordinates
  const layout = computeOMRLayout(config);
  const resolvedPageIdx = Math.max(0, Math.min(layout.pages.length - 1, pageIndex));
  const page = layout.pages[resolvedPageIdx];
  const { cornersFound, contentBox } = detectCornerRegistrationAnchors(gray, width, height);
  const baseBounds = customBounds || getDefaultGridBounds(config, resolvedPageIdx);

  let activeBounds: GridCalibrationBounds = { ...baseBounds };
  if (!customBounds && autoStraighten && cornersFound === 4 && page) {
    const spanPxX = contentBox.maxX - contentBox.minX;
    const spanPxY = contentBox.maxY - contentBox.minY;
    if (spanPxX >= width * 0.55 && spanPxY >= height * 0.55) {
      const spanMmX = A4_WIDTH_MM - 2 * CORNER_MARK_CENTER_MM;
      const spanMmY = A4_HEIGHT_MM - 2 * CORNER_MARK_CENTER_MM;
      const scaleX = spanPxX / spanMmX;
      const scaleY = spanPxY / spanMmY;
      const originX = contentBox.minX - CORNER_MARK_CENTER_MM * scaleX;
      const originY = contentBox.minY - CORNER_MARK_CENTER_MM * scaleY;

      activeBounds = {
        left: Math.max(0.02, Math.min(0.4, (originX + page.gridRect.x * scaleX) / width)),
        right: Math.max(0.6, Math.min(0.98, (originX + (page.gridRect.x + page.gridRect.w) * scaleX) / width)),
        top: Math.max(0.05, Math.min(0.65, (originY + page.gridRect.y * scaleY) / height)),
        bottom: Math.max(0.45, Math.min(0.97, (originY + (page.gridRect.y + page.gridRect.h) * scaleY) / height)),
      };
    }
  }

  // Sensitivity thresholds
  const filledThreshold =
    sensitivity === 'lenient' ? 0.19 : sensitivity === 'strict' ? 0.33 : 0.25;
  const uncertainThreshold =
    sensitivity === 'lenient' ? 0.11 : sensitivity === 'strict' ? 0.20 : 0.15;

  const gridLeftPx = activeBounds.left * width;
  const gridRightPx = activeBounds.right * width;
  const gridTopPx = activeBounds.top * height;
  const gridBottomPx = activeBounds.bottom * height;

  const gridWidthPx = Math.max(100, gridRightPx - gridLeftPx);
  const gridHeightPx = Math.max(100, gridBottomPx - gridTopPx);

  // Prepare annotation overlay canvas
  const annotCanvas = document.createElement('canvas');
  annotCanvas.width = width;
  annotCanvas.height = height;
  const annotCtx = annotCanvas.getContext('2d')!;
  annotCtx.drawImage(workCanvas, 0, 0);

  // Draw calibrated grid boundary rectangle
  annotCtx.strokeStyle = 'rgba(37, 99, 235, 0.85)';
  annotCtx.lineWidth = 2.5;
  annotCtx.setLineDash([6, 4]);
  annotCtx.strokeRect(gridLeftPx, gridTopPx, gridWidthPx, gridHeightPx);
  annotCtx.setLineDash([]);

  // 3. Extract exact bubble coordinates from the shared layout engine
  const pageBubbles = computePageBubbleCoordinatesMm(layout, resolvedPageIdx);
  const bubblesByQuestion = new Map<number, OMRBubbleCoordMm[]>();
  for (const b of pageBubbles) {
    const list = bubblesByQuestion.get(b.qNum);
    if (list) list.push(b);
    else bubblesByQuestion.set(b.qNum, [b]);
  }

  const results: Record<number, QuestionScanResult> = {};
  const markedAnswers: Record<number, string> = {};
  const uncertainQuestions: number[] = [];

  let filledCount = 0;
  let emptyCount = 0;
  let multipleCount = 0;
  let confidenceSum = 0;

  const gridMmW = Math.max(1, page?.gridRect.w || 180);
  const gridMmH = Math.max(1, page?.gridRect.h || 180);
  const gridMmX = page?.gridRect.x || 12;
  const gridMmY = page?.gridRect.y || 80;

  // 4. Sample each question and option bubble at its exact layout-engine coordinate
  for (const [qNum, qBubbles] of bubblesByQuestion.entries()) {
    const optionDarkness: Record<string, number> = {};
    const optionCenters: Record<string, { cx: number; cy: number; r: number }> = {};

    for (const b of qBubbles) {
      const cx = gridLeftPx + ((b.cxMm - gridMmX) / gridMmW) * gridWidthPx;
      const cy = gridTopPx + ((b.cyMm - gridMmY) / gridMmH) * gridHeightPx;
      const bubbleRadius = Math.max(3.5, (b.radiusMm / gridMmW) * gridWidthPx);
      optionCenters[b.optionLabel] = { cx, cy, r: bubbleRadius };

      // Sample interior pixels vs local background ring to measure relative bubble fill
      const innerR = Math.max(2.5, bubbleRadius * 0.78);
      const outerRMin = bubbleRadius * 1.15;
      const outerRMax = bubbleRadius * 1.55;

      let innerDarkSum = 0;
      let innerDarkPixels = 0;
      let innerTotal = 0;

      let ringLumSum = 0;
      let ringTotal = 0;

      const minY = Math.max(0, Math.floor(cy - outerRMax));
      const maxY = Math.min(height - 1, Math.ceil(cy + outerRMax));
      const minX = Math.max(0, Math.floor(cx - outerRMax));
      const maxX = Math.min(width - 1, Math.ceil(cx + outerRMax));

      for (let py = minY; py <= maxY; py++) {
        const dy = py - cy;
        const rowOff = py * width;
        for (let px = minX; px <= maxX; px++) {
          const dx = px - cx;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const lum = gray[rowOff + px];

          if (dist <= innerR) {
            innerTotal++;
            const darkness = (255 - lum) / 255;
            innerDarkSum += darkness;
            if (lum < 145) {
              innerDarkPixels++;
            }
          } else if (dist >= outerRMin && dist <= outerRMax) {
            ringLumSum += lum;
            ringTotal++;
          }
        }
      }

      const localBgLum = ringTotal > 0 ? ringLumSum / ringTotal : 235;
      const meanInnerLum = innerTotal > 0 ? 255 - (innerDarkSum / innerTotal) * 255 : 235;
      const relativeDrop = Math.max(0, (localBgLum - meanInnerLum) / Math.max(100, localBgLum));
      const darkDensity = innerTotal > 0 ? innerDarkPixels / innerTotal : 0;

      // Combined darkness score (balances printed bubble outline/letter vs filled ink interior)
      const rawScore = relativeDrop * 0.55 + darkDensity * 0.45;
      const adjustedScore = Math.max(0, Math.min(1, (rawScore - 0.08) / 0.72));
      optionDarkness[b.optionLabel] = Number(adjustedScore.toFixed(3));
    }

    // Rank options by darkness
    const sorted = Object.entries(optionDarkness).sort((a, b) => b[1] - a[1]);
    const [bestLabel, bestScore] = sorted[0] || ['', 0];
    const [, secondScore] = sorted[1] || ['', 0];

    const filledOpts = sorted
      .filter(([, score]) => score >= filledThreshold)
      .map(([lbl]) => lbl);

    let status: BubbleClassificationStatus = 'empty';
    let markedOption = '';
    let confidence = 95;
    let needsReview = false;

    if (filledOpts.length > 1 || (bestScore >= filledThreshold && secondScore >= bestScore * 0.78)) {
      status = 'multiple';
      markedOption = bestLabel;
      needsReview = true;
      multipleCount++;
      uncertainQuestions.push(qNum);
      confidence = Math.max(30, Math.round((1 - secondScore / Math.max(0.01, bestScore)) * 100));
    } else if (filledOpts.length === 1) {
      status = 'filled';
      markedOption = bestLabel;
      filledCount++;
      const separation = bestScore - secondScore;
      confidence = Math.min(99, Math.max(68, Math.round(65 + separation * 75)));
    } else if (bestScore >= uncertainThreshold) {
      status = 'low-confidence';
      markedOption = bestLabel;
      needsReview = true;
      uncertainQuestions.push(qNum);
      confidence = Math.max(40, Math.round((bestScore / filledThreshold) * 70));
    } else {
      status = 'empty';
      markedOption = '';
      emptyCount++;
      confidence = Math.min(99, Math.round((1 - bestScore / filledThreshold) * 100));
    }

    if (markedOption && status !== 'empty') {
      markedAnswers[qNum] = markedOption;
    }

    confidenceSum += confidence;

    results[qNum] = {
      questionNo: qNum,
      status,
      markedOption,
      detectedOptions: filledOpts.length > 0 ? filledOpts : bestScore >= uncertainThreshold ? [bestLabel] : [],
      optionDarkness,
      confidence,
      needsReview,
    };

    // Draw visual overlay markers on annotCanvas at exact bubble centers
    for (const b of qBubbles) {
      const center = optionCenters[b.optionLabel];
      if (!center) continue;

      annotCtx.beginPath();
      annotCtx.arc(center.cx, center.cy, center.r + 1.4, 0, Math.PI * 2);

      if (status === 'multiple' && optionDarkness[b.optionLabel] >= uncertainThreshold) {
        annotCtx.strokeStyle = '#ef4444';
        annotCtx.lineWidth = 2.2;
        annotCtx.fillStyle = 'rgba(239, 68, 68, 0.24)';
        annotCtx.fill();
        annotCtx.stroke();
      } else if (status === 'low-confidence' && b.optionLabel === markedOption) {
        annotCtx.strokeStyle = '#f59e0b';
        annotCtx.lineWidth = 2.2;
        annotCtx.fillStyle = 'rgba(245, 158, 11, 0.24)';
        annotCtx.fill();
        annotCtx.stroke();
      } else if (status === 'filled' && b.optionLabel === markedOption) {
        annotCtx.strokeStyle = '#10b981';
        annotCtx.lineWidth = 2.2;
        annotCtx.fillStyle = 'rgba(16, 185, 129, 0.24)';
        annotCtx.fill();
        annotCtx.stroke();
      } else {
        annotCtx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        annotCtx.lineWidth = 0.8;
        annotCtx.stroke();
      }
    }
  }

  const totalSampled = Math.max(1, Object.keys(results).length);
  const averageConfidence = Math.round(confidenceSum / totalSampled);

  return {
    results,
    markedAnswers,
    annotatedImageUrl: annotCanvas.toDataURL('image/jpeg', 0.92),
    normalizedImageUrl: workCanvas.toDataURL('image/jpeg', 0.92),
    detectedBounds: activeBounds,
    cornersDetected: cornersFound,
    averageConfidence,
    uncertainQuestions,
    filledCount,
    emptyCount,
    multipleCount,
  };
}

/**
 * Generates a realistic high-resolution filled OMR sheet image on an HTML5 Canvas
 * using the exact shared computeOMRLayout geometry (matching Preview, PDF, and Scanner 1:1).
 */
export function generateSampleFilledOMRImage(
  config: OMRConfig,
  answerKey: Record<number, string> = {},
  pageIndex: number = 0
): { dataUrl: string; groundTruthAnswers: Record<number, string> } {
  const width = 900;
  const height = Math.round((width * A4_HEIGHT_MM) / A4_WIDTH_MM); // 1273px exact A4 aspect
  const pxPerMmX = width / A4_WIDTH_MM;
  const pxPerMmY = height / A4_HEIGHT_MM;
  const mx = (mmVal: number) => mmVal * pxPerMmX;
  const my = (mmVal: number) => mmVal * pxPerMmY;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const layout = computeOMRLayout(config);
  const resolvedPageIdx = Math.max(0, Math.min(layout.pages.length - 1, pageIndex));
  const page = layout.pages[resolvedPageIdx];

  // Paper background
  ctx.fillStyle = '#fdfdfd';
  ctx.fillRect(0, 0, width, height);

  // Corner registration marks at exact CORNER_MARK_INSET_MM / CORNER_MARK_SIZE_MM
  ctx.fillStyle = '#000000';
  const markW = mx(CORNER_MARK_SIZE_MM);
  const markH = my(CORNER_MARK_SIZE_MM);
  ctx.fillRect(mx(CORNER_MARK_INSET_MM), my(CORNER_MARK_INSET_MM), markW, markH);
  ctx.fillRect(mx(A4_WIDTH_MM - CORNER_MARK_INSET_MM - CORNER_MARK_SIZE_MM), my(CORNER_MARK_INSET_MM), markW, markH);
  ctx.fillRect(mx(CORNER_MARK_INSET_MM), my(A4_HEIGHT_MM - CORNER_MARK_INSET_MM - CORNER_MARK_SIZE_MM), markW, markH);
  ctx.fillRect(
    mx(A4_WIDTH_MM - CORNER_MARK_INSET_MM - CORNER_MARK_SIZE_MM),
    my(A4_HEIGHT_MM - CORNER_MARK_INSET_MM - CORNER_MARK_SIZE_MM),
    markW,
    markH
  );

  // Outer frame matching layout.frameRect
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(mx(layout.frameRect.x), my(layout.frameRect.y), mx(layout.frameRect.w), my(layout.frameRect.h));

  // Header block matching page.headerRect
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    (config.header?.schoolName || 'OMRWALLAH NATIONAL MOCK TEST').toUpperCase(),
    width / 2,
    my(page.headerRect.y + 7.5)
  );
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(
    `${config.header?.examName || 'Competitive Assessment'} • ${config.questionsCount} Questions`,
    width / 2,
    my(page.headerRect.y + 13.5)
  );

  // Candidate box matching page.candidateRect
  if (page.candidateRect) {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(
      mx(page.candidateRect.x),
      my(page.candidateRect.y),
      mx(page.candidateRect.w),
      my(page.candidateRect.h)
    );
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'left';
    ctx.fillText(
      'CANDIDATE: SAMPLE FILLED OMR SHEET (REAL PIXEL SCAN TEST)',
      mx(page.candidateRect.x + 3),
      my(page.candidateRect.y + 7)
    );
    ctx.fillText(
      `ROLL NO: 20250891 | SET: ${config.header?.setSeries || 'A'} | Q.${page.startQ}-${page.endQ}`,
      mx(page.candidateRect.x + 3),
      my(page.candidateRect.y + 13)
    );
  }

  // Question grid matching page.columns & computePageBubbleCoordinatesMm 1:1
  const optionLabels = layout.optionLabels;
  const optionsCount = layout.optionsCount;
  const groundTruthAnswers: Record<number, string> = {};
  const bubbleR = mx(page.bubbleDiameterMm / 2);

  for (const col of page.columns) {
    const colX = mx(col.rect.x);
    const colY = my(col.rect.y);
    const colW = mx(col.rect.w);
    const colH = my(col.rect.h);
    const colHeaderH = my(page.colHeaderH);

    // Column Header
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(colX, colY, colW, colHeaderH);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Q.No', mx(col.rect.x + 1.4 + page.qNumWidthMm / 2), colY + colHeaderH / 2);

    for (let o = 0; o < optionsCount; o++) {
      ctx.fillText(optionLabels[o], mx(col.rect.x + page.optionCentersOffsetMm[o]), colY + colHeaderH / 2);
    }

    let curYMm = col.rect.y + page.colHeaderH;
    for (const item of col.items) {
      if (item.type === 'section') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(colX, my(curYMm), colW, my(page.sectionBannerH));
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 8.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(item.label.toUpperCase(), colX + colW / 2, my(curYMm + page.sectionBannerH / 2));
        curYMm += page.sectionBannerH;
        continue;
      }

      const qNum = item.qNum;
      const cyMm = curYMm + page.rowHeightMm / 2;
      const cy = my(cyMm);

      if (qNum % 2 === 0) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(colX + 0.5, my(curYMm), colW - 1, my(page.rowHeightMm));
      }

      // Question number
      ctx.fillStyle = '#1e293b';
      ctx.font = `bold ${Math.max(8, Math.min(11, Math.floor(my(page.rowHeightMm) * 0.52)))}px monospace`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(qNum), mx(col.rect.x + 1.4 + page.qNumWidthMm - 0.4), cy);

      // Deterministic filled/wrong/blank pattern for realistic scanner verification
      const keyOpt = answerKey[qNum] || optionLabels[(qNum * 3 + col.index) % optionsCount];
      let chosenOpt = '';
      if (qNum % 13 === 0) {
        chosenOpt = '';
      } else if (qNum % 7 === 0) {
        const altIdx = (optionLabels.indexOf(keyOpt) + 1) % optionsCount;
        chosenOpt = optionLabels[altIdx];
      } else {
        chosenOpt = keyOpt;
      }

      if (chosenOpt) {
        groundTruthAnswers[qNum] = chosenOpt;
      }

      for (let o = 0; o < optionsCount; o++) {
        const lbl = optionLabels[o];
        const cx = mx(col.rect.x + page.optionCentersOffsetMm[o]);

        ctx.beginPath();
        ctx.arc(cx, cy, bubbleR, 0, Math.PI * 2);

        if (lbl === chosenOpt) {
          ctx.fillStyle = '#111827';
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      curYMm += page.rowHeightMm;
    }

    // Outer column outline
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(colX, colY, colW, colH);
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.94),
    groundTruthAnswers,
  };
}
