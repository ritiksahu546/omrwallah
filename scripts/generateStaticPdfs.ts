import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { STATIC_OMR_PDFS, OMR_PREVIEW_IMAGE_WIDTH, OMR_PREVIEW_IMAGE_HEIGHT } from '../src/data/staticPdfs';
import { generateOMRVectorPdf } from '../src/utils/pdfGenerator';
import {
  computeOMRLayout,
  computePageBubbleCoordinatesMm,
  A4_WIDTH_MM,
  A4_HEIGHT_MM,
} from '../src/utils/omrLayoutEngine';
import { renderOmrPreviewPngWithSharp } from './renderOmrPreviewPng';
import { generateDemoPyqPdf } from './generateDemoPyqPdf';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PDF_OUT_DIR = path.resolve(ROOT_DIR, 'public/pdfs');
const IMG_OUT_DIR = path.resolve(ROOT_DIR, 'public/images/omr');

function assertLayoutIntegrity(
  label: string,
  expectedQuestions: number,
  expectedOptions: number,
  layout: ReturnType<typeof computeOMRLayout>
) {
  const seenQuestions = new Set<number>();
  const { x: fx, y: fy, w: fw, h: fh } = layout.frameRect;
  const eps = 0.08;

  if (fx < 0 || fy < 0 || fx + fw > A4_WIDTH_MM + eps || fy + fh > A4_HEIGHT_MM + eps) {
    throw new Error(`[${label}] Frame rect exceeds A4 dimensions`);
  }

  for (let pIdx = 0; pIdx < layout.pages.length; pIdx++) {
    const page = layout.pages[pIdx];

    // Check horizontal separation between adjacent columns
    for (let c = 1; c < page.columns.length; c++) {
      const prev = page.columns[c - 1].rect;
      const curr = page.columns[c].rect;
      if (prev.x + prev.w > curr.x + eps) {
        throw new Error(
          `[${label}] Page ${page.pageNumber}: column ${c - 1} overlaps column ${c}`
        );
      }
    }

    // Check every column stays inside frameRect and doesn't overlap bottomRect/footerRect
    const maxAllowedBottomY = page.bottomRect
      ? page.bottomRect.y
      : page.footerRect.y;

    for (const col of page.columns) {
      const r = col.rect;
      if (r.x < fx - eps || r.x + r.w > fx + fw + eps) {
        throw new Error(
          `[${label}] Page ${page.pageNumber} col ${col.index}: horizontal overflow outside frame`
        );
      }
      if (r.y < fy - eps || r.y + r.h > maxAllowedBottomY + eps) {
        throw new Error(
          `[${label}] Page ${page.pageNumber} col ${col.index}: vertical overflow (bottom=${(
            r.y + r.h
          ).toFixed(2)}mm > max=${maxAllowedBottomY.toFixed(2)}mm)`
        );
      }
    }

    // Check exact bubble coordinates from shared single-source-of-truth engine
    const pageBubbles = computePageBubbleCoordinatesMm(layout, pIdx);
    const byQuestion = new Map<number, typeof pageBubbles>();
    for (const b of pageBubbles) {
      const list = byQuestion.get(b.qNum) || [];
      list.push(b);
      byQuestion.set(b.qNum, list);
    }

    for (const [qNum, bubbles] of byQuestion.entries()) {
      if (seenQuestions.has(qNum)) {
        throw new Error(`[${label}] Duplicate question Q${qNum}`);
      }
      seenQuestions.add(qNum);

      if (bubbles.length !== expectedOptions) {
        throw new Error(
          `[${label}] Q${qNum} has ${bubbles.length} bubbles, expected ${expectedOptions}`
        );
      }

      const col = page.columns[bubbles[0].columnIndex];
      const cr = col.rect;
      let prevRight = -Infinity;

      for (const b of bubbles) {
        const left = b.cxMm - b.radiusMm;
        const right = b.cxMm + b.radiusMm;
        const top = b.cyMm - b.radiusMm;
        const bottom = b.cyMm + b.radiusMm;

        if (left < cr.x - eps || right > cr.x + cr.w + eps) {
          throw new Error(
            `[${label}] Q${qNum} bubble ${b.optionLabel} clips horizontally outside column`
          );
        }
        if (top < cr.y - eps || bottom > cr.y + cr.h + eps) {
          throw new Error(
            `[${label}] Q${qNum} bubble ${b.optionLabel} clips vertically outside column (bottom=${bottom.toFixed(
              2
            )} > ${(cr.y + cr.h).toFixed(2)})`
          );
        }
        if (left < prevRight - eps) {
          throw new Error(
            `[${label}] Q${qNum} bubble ${b.optionLabel} overlaps previous bubble`
          );
        }
        prevRight = right;
      }
    }
  }

  for (let q = 1; q <= expectedQuestions; q++) {
    if (!seenQuestions.has(q)) {
      throw new Error(`[${label}] Missing question Q${q}`);
    }
  }
  if (seenQuestions.size !== expectedQuestions) {
    throw new Error(
      `[${label}] Expected ${expectedQuestions} questions, found ${seenQuestions.size}`
    );
  }
}

function ensureGhostscriptFontmap(): string | null {
  const libDir = '/usr/share/fonts/truetype/liberation';
  if (!fs.existsSync(path.join(libDir, 'LiberationSans-Regular.ttf'))) {
    return null;
  }
  const mapDir = '/tmp/omrwallah-gs-fontmap';
  fs.mkdirSync(mapDir, { recursive: true });
  const fontmap = [
    `/Helvetica (${libDir}/LiberationSans-Regular.ttf) ;`,
    `/Helvetica-Bold (${libDir}/LiberationSans-Bold.ttf) ;`,
    `/Helvetica-Oblique (${libDir}/LiberationSans-Italic.ttf) ;`,
    `/Helvetica-BoldOblique (${libDir}/LiberationSans-BoldItalic.ttf) ;`,
    `/NimbusSans-Regular (${libDir}/LiberationSans-Regular.ttf) ;`,
    `/NimbusSans-Bold (${libDir}/LiberationSans-Bold.ttf) ;`,
    `/NimbusSans-Italic (${libDir}/LiberationSans-Italic.ttf) ;`,
    `/NimbusSans-BoldItalic (${libDir}/LiberationSans-BoldItalic.ttf) ;`,
    `/Times-Roman (${libDir}/LiberationSerif-Regular.ttf) ;`,
    `/Times-Bold (${libDir}/LiberationSerif-Bold.ttf) ;`,
    `/Times-Italic (${libDir}/LiberationSerif-Italic.ttf) ;`,
    `/Times-BoldItalic (${libDir}/LiberationSerif-BoldItalic.ttf) ;`,
    `/Courier (${libDir}/LiberationMono-Regular.ttf) ;`,
    `/Courier-Bold (${libDir}/LiberationMono-Bold.ttf) ;`,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(mapDir, 'Fontmap.GS'), fontmap, 'utf-8');
  return mapDir;
}

function hasSystemPdfRasterizer(): boolean {
  try {
    execFileSync('gs', ['--version'], { stdio: 'ignore' });
    execFileSync('convert', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(pngSig)) {
    throw new Error(`Invalid PNG binary: ${filePath}`);
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const OG_IMAGE_WIDTH = 1200;
const OG_IMAGE_HEIGHT = 630;
const OG_IMAGE_OUT_PATH = path.resolve(ROOT_DIR, 'public/og-image.png');
const OG_IMAGE_SOURCE_PATH = path.resolve(
  ROOT_DIR,
  'src/assets/images/omrwallah_og_banner_1796545449291.jpg'
);

async function ensureOgImage() {
  if (fs.existsSync(OG_IMAGE_OUT_PATH)) {
    try {
      const { width, height } = readPngDimensions(OG_IMAGE_OUT_PATH);
      if (width === OG_IMAGE_WIDTH && height === OG_IMAGE_HEIGHT) {
        const kb = (fs.statSync(OG_IMAGE_OUT_PATH).size / 1024).toFixed(1);
        console.log(`  OK og-image.png (${kb} KB, ${width}x${height})`);
        return;
      }
    } catch {
      // Regenerate below if corrupted
    }
  }

  if (!fs.existsSync(OG_IMAGE_SOURCE_PATH)) {
    throw new Error(
      `Missing public/og-image.png and source banner (${OG_IMAGE_SOURCE_PATH}) not found.`
    );
  }

  const sharp = (await import('sharp')).default;
  await sharp(OG_IMAGE_SOURCE_PATH)
    .resize(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, { fit: 'cover', position: 'centre' })
    .png({ compressionLevel: 9 })
    .toFile(OG_IMAGE_OUT_PATH);

  const { width, height } = readPngDimensions(OG_IMAGE_OUT_PATH);
  if (width !== OG_IMAGE_WIDTH || height !== OG_IMAGE_HEIGHT) {
    throw new Error(
      `[og-image.png] Expected ${OG_IMAGE_WIDTH}x${OG_IMAGE_HEIGHT}, got ${width}x${height}`
    );
  }
  const kb = (fs.statSync(OG_IMAGE_OUT_PATH).size / 1024).toFixed(1);
  console.log(`  OK generated og-image.png (${kb} KB, ${width}x${height})`);
}

async function main() {
  fs.mkdirSync(PDF_OUT_DIR, { recursive: true });
  fs.mkdirSync(IMG_OUT_DIR, { recursive: true });

  const forceSharp = process.argv.includes('--sharp');
  const useGs = !forceSharp && hasSystemPdfRasterizer();
  const fontmapDir = useGs ? ensureGhostscriptFontmap() : null;

  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const onlyIds = onlyArg
    ? new Set(
        onlyArg
          .slice('--only='.length)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    : null;
  const targets = onlyIds
    ? STATIC_OMR_PDFS.filter((item) => onlyIds.has(item.id) || onlyIds.has(item.pdfFilename))
    : STATIC_OMR_PDFS;
  if (onlyIds && targets.length === 0) {
    throw new Error(`No matching static PDFs found for ${onlyArg}`);
  }

  console.log(
    `Generating ${targets.length} static A4 OMR PDFs + real preview images (${
      useGs ? 'Ghostscript + ImageMagick' : 'Pure Node.js jsPDF + sharp'
    })...`
  );

  const sweepStaleTempFiles = () => {
    if (!fs.existsSync(IMG_OUT_DIR)) return;
    for (const entry of fs.readdirSync(IMG_OUT_DIR)) {
      if (entry.startsWith('.tmp-')) {
        try {
          fs.unlinkSync(path.join(IMG_OUT_DIR, entry));
        } catch {
          // ignore cleanup failure
        }
      }
    }
  };
  sweepStaleTempFiles();

  for (const item of targets) {
    // 1. Validate layout geometry via shared engine
    const layout = computeOMRLayout(item.config);
    assertLayoutIntegrity(item.pdfFilename, item.questions, item.options, layout);

    // 2. Generate real vector A4 PDF via existing pdfGenerator.ts
    const pdf = await generateOMRVectorPdf(item.config);
    const pdfBytes = Buffer.from(pdf.output('arraybuffer'));
    if (!pdfBytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw new Error(`[${item.pdfFilename}] Output is not a valid PDF binary`);
    }

    const pdfPath = path.join(PDF_OUT_DIR, item.pdfFilename);
    fs.writeFileSync(pdfPath, pdfBytes);

    const finalPngPath = path.join(IMG_OUT_DIR, item.previewFilename);

    if (useGs) {
      // 3a. Render Page 1 of the actual PDF using Ghostscript (200 DPI crisp raster)
      const rawPngPath = path.join(IMG_OUT_DIR, `.tmp-${item.previewFilename}`);
      try {
        const gsArgs = [
          '-dSAFER',
          '-dBATCH',
          '-dNOPAUSE',
          ...(fontmapDir ? [`-I${fontmapDir}`] : []),
          '-sDEVICE=png16m',
          '-r200',
          '-dTextAlphaBits=4',
          '-dGraphicsAlphaBits=4',
          '-dFirstPage=1',
          '-dLastPage=1',
          `-sOutputFile=${rawPngPath}`,
          pdfPath,
        ];

        const gsOut = execFileSync('gs', gsArgs, {
          encoding: 'utf-8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        if (
          /Error reading a content stream|Unable to substitute for font|File did not complete/i.test(
            gsOut
          )
        ) {
          throw new Error(`[${item.pdfFilename}] Ghostscript reported font/stream error:\n${gsOut}`);
        }

        // 4a. Resize to exact A4 preview dimensions (600x848), flatten white background, strip metadata, optimize monochrome PNG
        execFileSync(
          'convert',
          [
            rawPngPath,
            '-background',
            'white',
            '-alpha',
            'remove',
            '-alpha',
            'off',
            '-filter',
            'Lanczos',
            '-resize',
            `${OMR_PREVIEW_IMAGE_WIDTH}x${OMR_PREVIEW_IMAGE_HEIGHT}!`,
            '-colorspace',
            'Gray',
            '-colors',
            '64',
            '-strip',
            '-define',
            'png:compression-level=9',
            '-define',
            'png:compression-strategy=1',
            finalPngPath,
          ],
          { stdio: 'pipe' }
        );
      } finally {
        if (fs.existsSync(rawPngPath)) {
          fs.unlinkSync(rawPngPath);
        }
      }
    } else {
      // 3b. Pure Node.js fallback using sharp (zero Ghostscript / ImageMagick dependency)
      await renderOmrPreviewPngWithSharp(item.config, layout, finalPngPath);
    }

    // 5. Verify final image dimensions directly from PNG IHDR bytes
    const { width, height } = readPngDimensions(finalPngPath);
    if (width !== OMR_PREVIEW_IMAGE_WIDTH || height !== OMR_PREVIEW_IMAGE_HEIGHT) {
      throw new Error(
        `[${item.previewFilename}] Expected ${OMR_PREVIEW_IMAGE_WIDTH}x${OMR_PREVIEW_IMAGE_HEIGHT}, got ${width}x${height}`
      );
    }

    // 5b. Halki WebP thumbnail (mobile card ke liye, asal PNG preview/OG ke liye rehta hai)
    const sharp = (await import('sharp')).default;
    const thumbPath = finalPngPath.replace(/-preview\.png$/, '-preview-thumb.webp');
    await sharp(finalPngPath).resize({ width: 360 }).webp({ quality: 55 }).toFile(thumbPath);

    const pdfKb = (pdfBytes.length / 1024).toFixed(1);
    const pngKb = (fs.statSync(finalPngPath).size / 1024).toFixed(1);
    console.log(
      `  OK ${item.pdfFilename} (${pdfKb} KB, ${layout.pages.length}p, ${layout.columnsCount} cols, ${item.questions} Qs, 0 clipped) -> ${item.previewFilename} (${pngKb} KB, ${width}x${height})`
    );
  }

  if (!onlyIds) {
    await ensureOgImage();

    const demoPdf = generateDemoPyqPdf();
    console.log(
      `  OK demo PYQ PDF public/pyq-pdfs/demo-ctet-sample-paper.pdf (${(
        demoPdf.sizeBytes / 1024
      ).toFixed(1)} KB, ${demoPdf.pageCount} pages)`
    );
  }

  console.log('All static OMR PDFs, preview images, og-image.png, and demo PYQ PDF generated and verified.');
}

main().catch((err) => {
  console.error('Static PDF generation failed:', err);
  process.exit(1);
});
