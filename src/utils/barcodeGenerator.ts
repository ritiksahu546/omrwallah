import QRCode from 'qrcode';
import { OMRConfig } from '../types/omr';

/**
 * ISO/IEC 15417 Code 128 bar/space module width patterns (indices 0..106).
 * Each entry lists alternating bar, space, bar, space, bar, space widths (Stop code 106 has 7 elements).
 */
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112',
];

const START_CODE_B = 104;
const STOP_CODE = 106;

export interface Code128Bar {
  /** Starting module offset (includes quiet zone) */
  x: number;
  /** Width in modules */
  width: number;
}

export interface EncodedCode128 {
  text: string;
  bars: Code128Bar[];
  totalModules: number;
}

/**
 * Sanitizes input to printable ASCII (32..126) and produces a standards-compliant
 * Code 128B barcode bar sequence with Start B, Modulo-103 checksum, Stop code, and quiet zones.
 */
export function encodeCode128B(rawText: string, quietZoneModules: number = 10): EncodedCode128 {
  const sanitized = (rawText || 'OMRWALLAH')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, 22) || 'OMRWALLAH';

  const codes: number[] = [START_CODE_B];
  let checksum = START_CODE_B;

  for (let i = 0; i < sanitized.length; i++) {
    const val = sanitized.charCodeAt(i) - 32;
    const clamped = val >= 0 && val <= 94 ? val : 0;
    codes.push(clamped);
    checksum += clamped * (i + 1);
  }

  codes.push(checksum % 103);
  codes.push(STOP_CODE);

  const bars: Code128Bar[] = [];
  let cursor = quietZoneModules;

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) continue;
    for (let j = 0; j < pattern.length; j++) {
      const w = parseInt(pattern[j], 10);
      if (j % 2 === 0) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w;
    }
  }

  return {
    text: sanitized,
    bars,
    totalModules: cursor + quietZoneModules,
  };
}

export interface QRMatrixData {
  payload: string;
  size: number;
  /** Row-major boolean grid of dark modules (length === size * size) */
  modules: boolean[];
}

/**
 * Generates a real scannable QR code matrix synchronously (works in both Browser & Node.js).
 */
export function generateQRMatrix(payload: string): QRMatrixData {
  const safePayload = (payload || 'https://omrwallah.in').trim().slice(0, 180);
  const qr = QRCode.create(safePayload, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const raw = qr.modules.data;
  const modules: boolean[] = new Array(size * size);
  for (let i = 0; i < size * size; i++) {
    modules[i] = Boolean(raw[i]);
  }
  return { payload: safePayload, size, modules };
}

/**
 * Builds a concise, scannable Code 128B sheet identifier.
 */
export function buildSheetBarcodeValue(config: OMRConfig, pageNumber: number = 1, totalPages: number = 1): string {
  const idStr = (config.id || '').trim();
  let idCode = 'SHEET';

  if (
    !idStr ||
    /^sheet_/i.test(idStr) ||
    /^omr-sheet-/i.test(idStr) ||
    /^omr-default/i.test(idStr)
  ) {
    idCode = 'SHEET';
  } else {
    const firstSegment = idStr
      .split(/[-_]+/)
      .map((part) => part.toUpperCase().replace(/[^A-Z0-9]/g, ''))
      .find((part) => part.length > 0 && part !== 'OMR');
    idCode = (firstSegment || 'SHEET').slice(0, 6);
  }

  const setCode = (config.header.setSeries || 'A')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 2) || 'A';
  const pageSuffix = totalPages > 1 ? `-P${pageNumber}` : '';
  const base = `OMR-${config.questionsCount}Q-${setCode}-${idCode}`;
  const maxBaseLen = Math.max(8, 20 - pageSuffix.length);
  return `${base.slice(0, maxBaseLen)}${pageSuffix}`;
}

/**
 * Builds a structured, factual QR payload describing the OMR sheet configuration.
 */
export function buildSheetQrPayload(
  config: OMRConfig,
  pageNumber: number = 1,
  totalPages: number = 1
): string {
  const idPart = (config.id || 'omr').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
  const setPart = (config.header.setSeries || 'A').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4);
  const startQ = config.startingQuestionNumber || 1;
  return `OMRWALLAH|ID:${idPart}|Q:${config.questionsCount}|START:${startQ}|OPT:${config.optionsCount}|SET:${setPart}|PAGE:${pageNumber}/${totalPages}`;
}
