/**
 * 100% browser-local PDF operations using lazy-loaded pdf-lib and pdfjs-dist.
 * Files never leave the user's device. Zero Firebase or server uploads.
 */

export const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB per file
export const MAX_MERGE_TOTAL_BYTES = 60 * 1024 * 1024; // 60 MB aggregate merge limit
export const MAX_IMAGES_TOTAL_BYTES = 40 * 1024 * 1024; // 40 MB aggregate images-to-PDF limit
export const MAX_PDF_PAGES = 200;
export const MAX_MERGE_FILES = 15;
export const MAX_IMAGES_TO_PDF = 30;
export const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per image
export const MAX_CANVAS_PIXELS = 24_000_000; // 24 MP safe browser canvas ceiling

export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  // "%PDF-"
  return (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export function hasImageMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return true;
  return false;
}

export interface PdfInspectResult {
  pageCount: number;
  pageSizes: Array<{ width: number; height: number }>;
  fileSizeBytes: number;
}

export interface PdfExportFile {
  fileName: string;
  blob: Blob;
  pageCount: number;
}

export interface RenderedPageImage {
  pageNumber: number;
  blob: Blob;
  url: string;
  width: number;
  height: number;
  fileName: string;
}

function formatFriendlyPdfError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (/encrypt|password/i.test(msg)) {
    return new Error(
      'This PDF is password-protected or encrypted. Please unlock it first before using browser tools.'
    );
  }
  if (/No PDF header|Invalid PDF|Failed to parse|bad XRef/i.test(msg)) {
    return new Error(
      'This file does not appear to be a valid PDF or may be corrupted. Please try another PDF.'
    );
  }
  if (err instanceof Error && err.message.length > 0 && err.message.length < 220) {
    return err;
  }
  return new Error('Could not process this PDF file locally. Please check the file and try again.');
}

function toPdfBlob(bytes: Uint8Array): Blob {
  // Always copy to a fresh ArrayBuffer-backed Uint8Array for strict TS BlobPart compatibility
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

export function sanitizeBaseName(fileName: string, fallback = 'document'): string {
  const stripped = fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return stripped.slice(0, 60) || fallback;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validatePdfFile(file: File): void {
  const isPdfType = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdfType) {
    throw new Error(`"${file.name}" is not a PDF file. Please select a .pdf document.`);
  }
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes).`);
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error(
      `"${file.name}" is ${formatBytes(file.size)}, which exceeds the safe browser limit of ${formatBytes(MAX_PDF_BYTES)}.`
    );
  }
}

async function loadPdfLib() {
  return import('pdf-lib');
}

async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  }
  return pdfjs;
}

export async function inspectPdf(file: File): Promise<PdfInspectResult> {
  validatePdfFile(file);
  try {
    const { PDFDocument } = await loadPdfLib();
    const buffer = await file.arrayBuffer();
    if (!hasPdfMagicBytes(new Uint8Array(buffer.slice(0, 8)))) {
      throw new Error(`"${file.name}" does not have a valid PDF file signature (%PDF-).`);
    }
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: false });
    const count = doc.getPageCount();
    if (count === 0) throw new Error('This PDF contains zero pages.');
    if (count > MAX_PDF_PAGES) {
      throw new Error(
        `This PDF has ${count} pages, which exceeds the safe browser limit of ${MAX_PDF_PAGES} pages.`
      );
    }
    const pageSizes = doc.getPages().map((p) => {
      const sz = p.getSize();
      return { width: Math.round(sz.width), height: Math.round(sz.height) };
    });
    return { pageCount: count, pageSizes, fileSizeBytes: file.size };
  } catch (err) {
    throw formatFriendlyPdfError(err);
  }
}

export function parsePageRanges(input: string, maxPages: number): number[] {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Enter at least one page number or range (for example: 1-3, 5).');
  }
  const tokens = trimmed.split(',').map((t) => t.trim()).filter(Boolean);
  const pages: number[] = [];
  const seen = new Set<number>();

  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
        throw new Error(`Page range "${token}" is outside 1–${maxPages}.`);
      }
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        if (!seen.has(p)) {
          seen.add(p);
          pages.push(p);
        }
      }
      continue;
    }
    const singleMatch = token.match(/^(\d+)$/);
    if (singleMatch) {
      const p = Number(singleMatch[1]);
      if (p < 1 || p > maxPages) {
        throw new Error(`Page ${p} is outside 1–${maxPages}.`);
      }
      if (!seen.has(p)) {
        seen.add(p);
        pages.push(p);
      }
      continue;
    }
    throw new Error(`Invalid page token "${token}". Use formats like 1, 2-4, 7.`);
  }

  if (pages.length === 0) {
    throw new Error('No valid pages selected.');
  }
  return pages;
}

export async function mergePdfs(
  files: File[],
  onProgress?: (pct: number, label: string) => void
): Promise<PdfExportFile> {
  if (files.length < 2) {
    throw new Error('Please add at least 2 PDF files to merge.');
  }
  if (files.length > MAX_MERGE_FILES) {
    throw new Error(`You can merge up to ${MAX_MERGE_FILES} PDF files at once.`);
  }
  files.forEach(validatePdfFile);
  const aggregateBytes = files.reduce((sum, f) => sum + f.size, 0);
  if (aggregateBytes > MAX_MERGE_TOTAL_BYTES) {
    throw new Error(
      `Combined PDF size (${formatBytes(aggregateBytes)}) exceeds the safe browser limit of ${formatBytes(MAX_MERGE_TOTAL_BYTES)}.`
    );
  }

  try {
    const { PDFDocument } = await loadPdfLib();
    const out = await PDFDocument.create();
    let totalPages = 0;

    for (let i = 0; i < files.length; i++) {
      onProgress?.(Math.round((i / files.length) * 90), `Reading ${files[i].name}...`);
      const bytes = await files[i].arrayBuffer();
      if (!hasPdfMagicBytes(new Uint8Array(bytes.slice(0, 8)))) {
        throw new Error(`"${files[i].name}" does not have a valid PDF file signature (%PDF-).`);
      }
      const src = await PDFDocument.load(bytes, { ignoreEncryption: false });
      const count = src.getPageCount();
      totalPages += count;
      if (totalPages > MAX_PDF_PAGES) {
        throw new Error(
          `Combined page count (${totalPages}) exceeds the safe browser limit of ${MAX_PDF_PAGES} pages.`
        );
      }
      const indices = src.getPageIndices();
      const copied = await out.copyPages(src, indices);
      copied.forEach((p) => out.addPage(p));
    }

    onProgress?.(95, 'Finalizing merged PDF...');
    const saved = await out.save();
    onProgress?.(100, 'Ready to download');
    return {
      fileName: `omrwallah-merged-${files.length}-files.pdf`,
      blob: toPdfBlob(saved),
      pageCount: out.getPageCount(),
    };
  } catch (err) {
    throw formatFriendlyPdfError(err);
  }
}

export async function splitPdf(
  file: File,
  mode: 'range' | 'all',
  rangeText: string,
  onProgress?: (pct: number, label: string) => void
): Promise<PdfExportFile[]> {
  validatePdfFile(file);
  try {
    const { PDFDocument } = await loadPdfLib();
    const bytes = await file.arrayBuffer();
    const src = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const count = src.getPageCount();
    if (count > MAX_PDF_PAGES) {
      throw new Error(`This PDF exceeds the ${MAX_PDF_PAGES}-page browser limit.`);
    }
    const base = sanitizeBaseName(file.name);

    if (mode === 'range') {
      const selected = parsePageRanges(rangeText, count);
      onProgress?.(40, `Extracting ${selected.length} page(s)...`);
      const out = await PDFDocument.create();
      const copied = await out.copyPages(
        src,
        selected.map((p) => p - 1)
      );
      copied.forEach((p) => out.addPage(p));
      const saved = await out.save();
      onProgress?.(100, 'Ready to download');
      return [
        {
          fileName: `${base}-pages-${selected[0]}-to-${selected[selected.length - 1]}.pdf`,
          blob: toPdfBlob(saved),
          pageCount: selected.length,
        },
      ];
    }

    // Split every page into its own PDF (cap single-click split outputs to 40 for memory safety)
    if (count > 40) {
      throw new Error(
        `Splitting into individual files supports up to 40 pages at once (this PDF has ${count}). Use "Extract Range" for larger PDFs.`
      );
    }
    const outputs: PdfExportFile[] = [];
    for (let i = 0; i < count; i++) {
      onProgress?.(Math.round(((i + 1) / count) * 100), `Creating page ${i + 1} of ${count}...`);
      const single = await PDFDocument.create();
      const [copied] = await single.copyPages(src, [i]);
      single.addPage(copied);
      const saved = await single.save();
      outputs.push({
        fileName: `${base}-page-${i + 1}.pdf`,
        blob: toPdfBlob(saved),
        pageCount: 1,
      });
    }
    return outputs;
  } catch (err) {
    throw formatFriendlyPdfError(err);
  }
}

export async function rotatePdfPages(
  file: File,
  rotationsByPage: Record<number, number>,
  onProgress?: (pct: number, label: string) => void
): Promise<PdfExportFile> {
  validatePdfFile(file);
  try {
    const { PDFDocument, degrees } = await loadPdfLib();
    const bytes = await file.arrayBuffer();
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const pages = doc.getPages();
    if (pages.length > MAX_PDF_PAGES) {
      throw new Error(`This PDF exceeds the ${MAX_PDF_PAGES}-page browser limit.`);
    }
    onProgress?.(50, 'Applying page rotations...');
    pages.forEach((page, idx) => {
      const delta = rotationsByPage[idx + 1] || 0;
      if (delta % 360 !== 0) {
        const current = page.getRotation().angle;
        page.setRotation(degrees((current + delta + 3600) % 360));
      }
    });
    const saved = await doc.save();
    onProgress?.(100, 'Ready to download');
    return {
      fileName: `${sanitizeBaseName(file.name)}-rotated.pdf`,
      blob: toPdfBlob(saved),
      pageCount: pages.length,
    };
  } catch (err) {
    throw formatFriendlyPdfError(err);
  }
}

export async function reorderPdfPages(
  file: File,
  newOrder1Based: number[],
  onProgress?: (pct: number, label: string) => void
): Promise<PdfExportFile> {
  validatePdfFile(file);
  try {
    const { PDFDocument } = await loadPdfLib();
    const bytes = await file.arrayBuffer();
    const src = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const count = src.getPageCount();
    if (count > MAX_PDF_PAGES) {
      throw new Error(`This PDF exceeds the ${MAX_PDF_PAGES}-page browser limit.`);
    }
    if (newOrder1Based.length === 0) {
      throw new Error('At least one page must remain in the output PDF.');
    }
    onProgress?.(50, 'Reordering pages...');
    const out = await PDFDocument.create();
    const indices = newOrder1Based.map((p) => {
      if (p < 1 || p > count) throw new Error(`Invalid page number ${p}.`);
      return p - 1;
    });
    const copied = await out.copyPages(src, indices);
    copied.forEach((p) => out.addPage(p));
    const saved = await out.save();
    onProgress?.(100, 'Ready to download');
    return {
      fileName: `${sanitizeBaseName(file.name)}-reordered.pdf`,
      blob: toPdfBlob(saved),
      pageCount: out.getPageCount(),
    };
  } catch (err) {
    throw formatFriendlyPdfError(err);
  }
}

export async function deletePdfPages(
  file: File,
  pagesToDelete1Based: number[],
  onProgress?: (pct: number, label: string) => void
): Promise<PdfExportFile> {
  validatePdfFile(file);
  try {
    const { PDFDocument } = await loadPdfLib();
    const bytes = await file.arrayBuffer();
    const src = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const count = src.getPageCount();
    if (count > MAX_PDF_PAGES) {
      throw new Error(`This PDF exceeds the ${MAX_PDF_PAGES}-page browser limit.`);
    }
    const delSet = new Set(pagesToDelete1Based);
    const keepIndices: number[] = [];
    for (let i = 0; i < count; i++) {
      if (!delSet.has(i + 1)) keepIndices.push(i);
    }
    if (keepIndices.length === 0) {
      throw new Error('You cannot delete every page. Keep at least one page.');
    }
    onProgress?.(55, `Keeping ${keepIndices.length} of ${count} pages...`);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, keepIndices);
    copied.forEach((p) => out.addPage(p));
    const saved = await out.save();
    onProgress?.(100, 'Ready to download');
    return {
      fileName: `${sanitizeBaseName(file.name)}-edited.pdf`,
      blob: toPdfBlob(saved),
      pageCount: out.getPageCount(),
    };
  } catch (err) {
    throw formatFriendlyPdfError(err);
  }
}

async function convertFileToPngBytes(file: File): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image "${file.name}".`));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable in this browser.');
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image conversion failed.'))), 'image/png')
    );
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function imagesToPdf(
  files: File[],
  pageMode: 'a4-portrait' | 'a4-landscape' | 'fit',
  marginPt: number,
  onProgress?: (pct: number, label: string) => void
): Promise<PdfExportFile> {
  if (files.length === 0) throw new Error('Please add at least one image (JPG, PNG, or WebP).');
  if (files.length > MAX_IMAGES_TO_PDF) {
    throw new Error(`You can combine up to ${MAX_IMAGES_TO_PDF} images into one PDF at a time.`);
  }
  for (const f of files) {
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(f.type) && !/\.(jpe?g|png|webp)$/i.test(f.name)) {
      throw new Error(`"${f.name}" is unsupported. Use JPG, PNG, or WebP images.`);
    }
    if (f.size > MAX_IMAGE_FILE_BYTES) {
      throw new Error(`"${f.name}" exceeds the ${formatBytes(MAX_IMAGE_FILE_BYTES)} per-image limit.`);
    }
  }
  const totalImgBytes = files.reduce((sum, f) => sum + f.size, 0);
  if (totalImgBytes > MAX_IMAGES_TOTAL_BYTES) {
    throw new Error(
      `Combined image size (${formatBytes(totalImgBytes)}) exceeds the safe browser limit of ${formatBytes(MAX_IMAGES_TOTAL_BYTES)}.`
    );
  }

  try {
    const { PDFDocument } = await loadPdfLib();
    const out = await PDFDocument.create();

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      onProgress?.(Math.round(((i + 0.5) / files.length) * 95), `Embedding ${f.name}...`);
      const isJpg = f.type === 'image/jpeg' || /\.jpe?g$/i.test(f.name);
      const isPng = f.type === 'image/png' || /\.png$/i.test(f.name);

      let embedded;
      const headBytes = new Uint8Array(await f.slice(0, 16).arrayBuffer());
      if (!hasImageMagicBytes(headBytes)) {
        throw new Error(`"${f.name}" does not have a valid JPG, PNG, or WebP file signature.`);
      }
      if (isJpg) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        embedded = await out.embedJpg(bytes);
      } else if (isPng) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        embedded = await out.embedPng(bytes);
      } else {
        const pngData = await convertFileToPngBytes(f);
        embedded = await out.embedPng(pngData.bytes);
      }

      const imgW = embedded.width;
      const imgH = embedded.height;

      if (pageMode === 'fit') {
        const page = out.addPage([imgW + marginPt * 2, imgH + marginPt * 2]);
        page.drawImage(embedded, { x: marginPt, y: marginPt, width: imgW, height: imgH });
      } else {
        const pageW = pageMode === 'a4-portrait' ? 595.28 : 841.89;
        const pageH = pageMode === 'a4-portrait' ? 841.89 : 595.28;
        const page = out.addPage([pageW, pageH]);
        const availW = Math.max(20, pageW - marginPt * 2);
        const availH = Math.max(20, pageH - marginPt * 2);
        const scale = Math.min(availW / imgW, availH / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        page.drawImage(embedded, {
          x: (pageW - drawW) / 2,
          y: (pageH - drawH) / 2,
          width: drawW,
          height: drawH,
        });
      }
    }

    const saved = await out.save();
    onProgress?.(100, 'Ready to download');
    return {
      fileName: `omrwallah-images-${files.length}.pdf`,
      blob: toPdfBlob(saved),
      pageCount: out.getPageCount(),
    };
  } catch (err) {
    throw formatFriendlyPdfError(err);
  }
}

export async function renderPdfToImages(
  file: File,
  format: 'png' | 'jpeg',
  scale: number,
  rangeText: string,
  onProgress?: (pct: number, label: string) => void
): Promise<RenderedPageImage[]> {
  validatePdfFile(file);
  let doc: Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']>['promise']> | null = null;

  try {
    const pdfjs = await loadPdfJs();
    const rawBuffer = await file.arrayBuffer();
    const sourceBytes = new Uint8Array(rawBuffer.slice(0));
    const task = pdfjs.getDocument({ data: sourceBytes });
    doc = await task.promise;

    const total = doc.numPages;
    if (total > MAX_PDF_PAGES) {
      throw new Error(`This PDF has ${total} pages (safe limit: ${MAX_PDF_PAGES}).`);
    }

    const targetPages = rangeText.trim()
      ? parsePageRanges(rangeText, total)
      : Array.from({ length: Math.min(total, 20) }, (_, i) => i + 1);

    if (targetPages.length > 25) {
      throw new Error('Please render up to 25 pages at a time to avoid running out of browser memory.');
    }

    const base = sanitizeBaseName(file.name);
    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const results: RenderedPageImage[] = [];

    for (let i = 0; i < targetPages.length; i++) {
      const pageNum = targetPages[i];
      onProgress?.(Math.round(((i + 0.5) / targetPages.length) * 100), `Rendering page ${pageNum}...`);
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const canvasW = Math.ceil(viewport.width);
      const canvasH = Math.ceil(viewport.height);
      if (canvasW * canvasH > MAX_CANVAS_PIXELS) {
        throw new Error(
          `Page ${pageNum} at ${scale}x scale (${canvasW}×${canvasH} px) exceeds the safe 24 MP browser canvas limit. Lower the render scale.`
        );
      }
      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable.');

      if (format === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      await page.render({ canvasContext: ctx, viewport, canvas } as Parameters<typeof page.render>[0]).promise;
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error(`Failed to render page ${pageNum}.`))),
          mime,
          format === 'jpeg' ? 0.9 : undefined
        )
      );

      results.push({
        pageNumber: pageNum,
        blob,
        url: URL.createObjectURL(blob),
        width: canvas.width,
        height: canvas.height,
        fileName: `${base}-page-${pageNum}.${ext}`,
      });
    }

    onProgress?.(100, 'Rendered successfully');
    return results;
  } catch (err) {
    throw formatFriendlyPdfError(err);
  } finally {
    if (doc) {
      try {
        const destroyable = doc as { destroy?: () => Promise<void> };
        if (typeof destroyable.destroy === 'function') {
          await destroyable.destroy();
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
