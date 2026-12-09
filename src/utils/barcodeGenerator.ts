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
  const qrModule = QRCode as unknown as {
    create?: typeof QRCode.create;
    default?: { create?: typeof QRCode.create };
  };
  const createFn = qrModule?.create ?? qrModule?.default?.create;
  if (typeof createFn !== 'function') {
    throw new Error('QRCode.create is unavailable in current runtime');
  }
  const qr = createFn(safePayload, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const raw = qr.modules.data;
  const modules: boolean[] = new Array(size * size);
  for (let i = 0; i < size * size; i++) {
    modules[i] = Boolean(raw[i]);
  }
  return { payload: safePayload, size, modules };
}

/**
 * Encodes all dark QR modules into a single SVG path string (avoids sub-pixel gaps and
 * excessive DOM nodes when rendered inside scaled A4 previews).
 */
export function buildQrSvgPath(qr: QRMatrixData): string {
  const parts: string[] = [];
  for (let r = 0; r < qr.size; r++) {
    const rowOffset = r * qr.size;
    let c = 0;
    while (c < qr.size) {
      if (!qr.modules[rowOffset + c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < qr.size && qr.modules[rowOffset + c]) {
        c++;
      }
      const runLen = c - start;
      parts.push(`M${start} ${r}h${runLen}v1h-${runLen}z`);
    }
  }
  return parts.join('');
}

const PNG_CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function pngCrc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = PNG_CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngAdler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = pngCrc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(triple >>> 18) & 63];
    out += chars[(triple >>> 12) & 63];
    out += has1 ? chars[(triple >>> 6) & 63] : '=';
    out += has2 ? chars[triple & 63] : '=';
  }
  return out;
}

/**
 * Synchronously encodes a QRMatrixData into a crisp, standards-compliant 1-bit grayscale
 * PNG data URL (works identically in Browser, SSR, scaled CSS transforms, and print iframes).
 */
export function buildQrPngDataUrl(
  qr: QRMatrixData,
  modulePx: number = 4,
  quietModules: number = 1
): string {
  const scale = Math.max(1, Math.min(8, Math.round(modulePx)));
  const quiet = Math.max(0, Math.min(4, Math.round(quietModules)));
  const totalModules = qr.size + quiet * 2;
  const imgSize = totalModules * scale;
  const rowBytes = Math.ceil(imgSize / 8);
  const raw = new Uint8Array(imgSize * (1 + rowBytes));

  // Build each scanline (filter byte 0 + 1-bit packed pixels where 1 = white, 0 = black)
  for (let mr = 0; mr < totalModules; mr++) {
    const qrRow = mr - quiet;
    const lineBuf = new Uint8Array(rowBytes);
    lineBuf.fill(0xff); // Default all pixels white (bit 1)

    if (qrRow >= 0 && qrRow < qr.size) {
      const rowOffset = qrRow * qr.size;
      for (let mc = 0; mc < qr.size; mc++) {
        if (!qr.modules[rowOffset + mc]) continue;
        const xStart = (mc + quiet) * scale;
        for (let dx = 0; dx < scale; dx++) {
          const px = xStart + dx;
          lineBuf[px >>> 3] &= ~(0x80 >>> (px & 7)); // Set bit to 0 (black)
        }
      }
    }

    for (let dy = 0; dy < scale; dy++) {
      const y = mr * scale + dy;
      const offset = y * (1 + rowBytes);
      raw[offset] = 0; // Filter type 0 (None)
      raw.set(lineBuf, offset + 1);
    }
  }

  // Wrap raw scanlines in valid zlib stream with uncompressed DEFLATE stored blocks
  const MAX_BLOCK = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / MAX_BLOCK));
  const zlib = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  zlib[0] = 0x78; // CMF: deflate, 32K window
  zlib[1] = 0x01; // FLG: fastest, check bits valid (0x7801 % 31 === 0)
  let zOff = 2;
  for (let pos = 0; pos < raw.length; pos += MAX_BLOCK) {
    const len = Math.min(MAX_BLOCK, raw.length - pos);
    const isLast = pos + len >= raw.length ? 1 : 0;
    zlib[zOff++] = isLast; // BFINAL | BTYPE=00 (stored)
    zlib[zOff++] = len & 0xff;
    zlib[zOff++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    zlib[zOff++] = nlen & 0xff;
    zlib[zOff++] = (nlen >>> 8) & 0xff;
    zlib.set(raw.subarray(pos, pos + len), zOff);
    zOff += len;
  }
  const adler = pngAdler32(raw);
  new DataView(zlib.buffer).setUint32(zOff, adler, false);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, imgSize, false);
  ihdrView.setUint32(4, imgSize, false);
  ihdr[8] = 1; // Bit depth: 1-bit
  ihdr[9] = 0; // Color type: Grayscale
  ihdr[10] = 0; // Compression: deflate
  ihdr[11] = 0; // Filter: standard
  ihdr[12] = 0; // Interlace: none

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makePngChunk('IHDR', ihdr);
  const idatChunk = makePngChunk('IDAT', zlib);
  const iendChunk = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length
  );
  let pOff = 0;
  png.set(signature, pOff); pOff += signature.length;
  png.set(ihdrChunk, pOff); pOff += ihdrChunk.length;
  png.set(idatChunk, pOff); pOff += idatChunk.length;
  png.set(iendChunk, pOff);

  return `data:image/png;base64,${bytesToBase64(png)}`;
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
