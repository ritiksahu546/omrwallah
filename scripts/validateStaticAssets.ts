import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STATIC_OMR_PDFS,
  CTET_STATIC_OMR_PDFS,
  OMR_PREVIEW_IMAGE_WIDTH,
  OMR_PREVIEW_IMAGE_HEIGHT,
} from '../src/data/staticPdfs';
import { BASE_URL } from '../src/utils/seo';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PDF_MAGIC = Buffer.from('%PDF-');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MIN_PDF_BYTES = 8 * 1024;
const MIN_PNG_BYTES = 10 * 1024;

function readPngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (!buf.subarray(0, 8).equals(PNG_MAGIC)) return null;
  // PNG IHDR chunk starts at byte 12 ('IHDR'), width at 16..20, height at 20..24 (big-endian uint32)
  const chunkType = buf.subarray(12, 16).toString('ascii');
  if (chunkType !== 'IHDR') return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

export function validateStaticAssets(targetDirName: 'public' | 'dist' = 'public'): {
  ok: boolean;
  errors: string[];
  pdfCount: number;
  imageCount: number;
  sitemapImageCount: number;
} {
  const baseDir = path.resolve(ROOT_DIR, targetDirName);
  const errors: string[] = [];
  let pdfCount = 0;
  let imageCount = 0;

  for (const item of STATIC_OMR_PDFS) {
    // 1. Validate static PDF
    const pdfAbs = path.join(baseDir, 'pdfs', item.pdfFilename);
    if (!fs.existsSync(pdfAbs)) {
      errors.push(`Missing static PDF: ${targetDirName}/pdfs/${item.pdfFilename}`);
    } else {
      const buf = fs.readFileSync(pdfAbs);
      if (buf.length < MIN_PDF_BYTES) {
        errors.push(
          `Static PDF too small/empty (${buf.length} bytes): ${targetDirName}/pdfs/${item.pdfFilename}`
        );
      } else if (!buf.subarray(0, 5).equals(PDF_MAGIC)) {
        errors.push(`Invalid PDF signature: ${targetDirName}/pdfs/${item.pdfFilename}`);
      } else {
        pdfCount++;
      }
    }

    // 2. Validate preview PNG
    const imgAbs = path.join(baseDir, 'images/omr', item.previewFilename);
    if (!fs.existsSync(imgAbs)) {
      errors.push(`Missing preview image: ${targetDirName}/images/omr/${item.previewFilename}`);
    } else {
      const buf = fs.readFileSync(imgAbs);
      if (buf.length < MIN_PNG_BYTES) {
        errors.push(
          `Preview image too small/empty (${buf.length} bytes): ${targetDirName}/images/omr/${item.previewFilename}`
        );
      } else {
        const dims = readPngDimensions(buf);
        if (!dims) {
          errors.push(`Invalid PNG signature/IHDR: ${targetDirName}/images/omr/${item.previewFilename}`);
        } else if (
          dims.width !== OMR_PREVIEW_IMAGE_WIDTH ||
          dims.height !== OMR_PREVIEW_IMAGE_HEIGHT
        ) {
          errors.push(
            `Unexpected PNG dimensions (${dims.width}x${dims.height}, expected ${OMR_PREVIEW_IMAGE_WIDTH}x${OMR_PREVIEW_IMAGE_HEIGHT}): ${targetDirName}/images/omr/${item.previewFilename}`
          );
        } else {
          imageCount++;
        }
      }
    }
  }

  // 3. Validate sitemap.xml image entries
  const sitemapAbs = path.join(baseDir, 'sitemap.xml');
  let sitemapImageCount = 0;
  const expectedImageEntries = STATIC_OMR_PDFS.length + CTET_STATIC_OMR_PDFS.length; // 8 + 2 = 10

  if (!fs.existsSync(sitemapAbs)) {
    errors.push(`Missing sitemap: ${targetDirName}/sitemap.xml`);
  } else {
    const xml = fs.readFileSync(sitemapAbs, 'utf-8');
    if (!xml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"')) {
      errors.push(`${targetDirName}/sitemap.xml is missing Google Image Sitemap xmlns:image namespace`);
    }
    const locMatches = [...xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => m[1]);
    sitemapImageCount = locMatches.length;
    if (sitemapImageCount < expectedImageEntries) {
      errors.push(
        `${targetDirName}/sitemap.xml has ${sitemapImageCount} <image:loc> entries, expected at least ${expectedImageEntries}`
      );
    }
    for (const item of STATIC_OMR_PDFS) {
      const expectedLoc = `${BASE_URL}${item.previewImage}`;
      if (!locMatches.includes(expectedLoc)) {
        errors.push(`${targetDirName}/sitemap.xml missing <image:loc>${expectedLoc}</image:loc>`);
      }
    }
  }

  // 4. Validate social share Open Graph banner (og-image.png, 1200x630 PNG)
  const ogImageAbs = path.join(baseDir, 'og-image.png');
  if (!fs.existsSync(ogImageAbs)) {
    errors.push(`Missing Open Graph image: ${targetDirName}/og-image.png`);
  } else {
    const ogBuf = fs.readFileSync(ogImageAbs);
    if (ogBuf.length < MIN_PNG_BYTES) {
      errors.push(
        `Open Graph image too small/empty (${ogBuf.length} bytes): ${targetDirName}/og-image.png`
      );
    } else {
      const dims = readPngDimensions(ogBuf);
      if (!dims) {
        errors.push(`Invalid PNG signature/IHDR: ${targetDirName}/og-image.png`);
      } else if (dims.width !== 1200 || dims.height !== 630) {
        errors.push(
          `Unexpected og-image.png dimensions (${dims.width}x${dims.height}, expected 1200x630): ${targetDirName}/og-image.png`
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    pdfCount,
    imageCount,
    sitemapImageCount,
  };
}

// Run as CLI when executed directly
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const dirArg = process.argv.find((a) => a.startsWith('--dir='));
  const targetDir: 'public' | 'dist' =
    dirArg && dirArg.split('=')[1] === 'dist' ? 'dist' : 'public';

  const result = validateStaticAssets(targetDir);
  if (!result.ok) {
    console.error(`\n[Static Asset Validation FAILED] (${targetDir}/)\n`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    console.error(
      '\nRemediation: Run "npm run generate:static-assets" to generate all required A4 PDFs, preview PNGs, and sitemap image entries before building.\n'
    );
    process.exit(1);
  }

  console.log(
    `[Static Asset Validation PASSED] (${targetDir}/): ${result.pdfCount}/${STATIC_OMR_PDFS.length} PDFs, ${result.imageCount}/${STATIC_OMR_PDFS.length} preview PNGs (${OMR_PREVIEW_IMAGE_WIDTH}x${OMR_PREVIEW_IMAGE_HEIGHT}), ${result.sitemapImageCount} sitemap image entries.`
  );
}
