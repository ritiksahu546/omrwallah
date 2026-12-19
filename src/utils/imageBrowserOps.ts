/**
 * 100% browser-local image manipulation utilities using HTML5 Canvas.
 * Zero uploads, zero external APIs, automatic object URL cleanup helpers.
 */

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_IMAGE_PIXELS = 24_000_000; // 24 MP safe decoded/canvas ceiling

export function hasValidImageHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true; // JPEG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true; // PNG
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return true; // WebP
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return true; // GIF
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return true; // BMP
  return false;
}

export type OutputImageFormat = 'image/jpeg' | 'image/png' | 'image/webp';

export interface LoadedImageInfo {
  width: number;
  height: number;
  sizeBytes: number;
  type: string;
  name: string;
  url: string;
  image: HTMLImageElement;
}

export interface ProcessedImageResult {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: OutputImageFormat;
  fileName: string;
  qualityUsed: number;
  note?: string;
}

export function safeRevokeUrl(url: string | null | undefined): void {
  if (url && url.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatToExt(format: OutputImageFormat): string {
  if (format === 'image/png') return 'png';
  if (format === 'image/webp') return 'webp';
  return 'jpg';
}

export function sanitizeImageName(name: string, fallback = 'image'): string {
  return (
    name
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || fallback
  );
}

export async function loadImageFile(file: File): Promise<LoadedImageInfo> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name)) {
    throw new Error(`"${file.name}" is not a supported image file. Use JPG, PNG, or WebP.`);
  }
  if (file.size === 0) throw new Error('This image file is empty.');
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(
      `"${file.name}" is ${formatFileSize(file.size)}, exceeding the safe browser limit of ${formatFileSize(MAX_IMAGE_BYTES)}.`
    );
  }
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!hasValidImageHeader(header)) {
    throw new Error(`"${file.name}" does not have a valid image file signature (JPG, PNG, WebP, GIF, or BMP).`);
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode "${file.name}". Please try a JPG, PNG, or WebP.`));
      el.src = url;
    });
    if (image.naturalWidth * image.naturalHeight > MAX_IMAGE_PIXELS) {
      throw new Error(
        `"${file.name}" is ${image.naturalWidth}×${image.naturalHeight} px, exceeding the safe 24 MP browser limit.`
      );
    }
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      sizeBytes: file.size,
      type: file.type || 'image/jpeg',
      name: file.name,
      url,
      image,
    };
  } catch (err) {
    safeRevokeUrl(url);
    throw err;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, format: OutputImageFormat, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Browser failed to encode this image format.'))),
      format,
      format === 'image/png' ? undefined : Math.max(0.05, Math.min(1, quality))
    );
  });
}

function drawToCanvas(
  source: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetW: number,
  targetH: number,
  options: {
    fillWhite?: boolean;
    grayscale?: boolean;
    contrast?: number;
  }
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available.');

  if (options.fillWhite) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (options.grayscale || (options.contrast && options.contrast !== 100)) {
    const parts: string[] = [];
    if (options.grayscale) parts.push('grayscale(100%)');
    if (options.contrast && options.contrast !== 100) parts.push(`contrast(${options.contrast}%)`);
    ctx.filter = parts.join(' ');
  }

  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  ctx.filter = 'none';
  return canvas;
}

export interface ProcessImageOptions {
  targetWidth: number;
  targetHeight: number;
  format: OutputImageFormat;
  quality?: number; // 0.1 - 1.0
  targetKb?: number | null;
  grayscale?: boolean;
  contrast?: number; // 100 = default
  suffix?: string;
  crop?: { sx: number; sy: number; sw: number; sh: number };
}

export async function processImage(
  loaded: LoadedImageInfo,
  opts: ProcessImageOptions
): Promise<ProcessedImageResult> {
  const width = Math.max(1, Math.min(8000, Math.round(opts.targetWidth)));
  const height = Math.max(1, Math.min(8000, Math.round(opts.targetHeight)));
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new Error(`Target dimensions (${width}×${height} px) exceed the safe 24 MP browser canvas limit.`);
  }
  const sx = opts.crop ? Math.max(0, Math.round(opts.crop.sx)) : 0;
  const sy = opts.crop ? Math.max(0, Math.round(opts.crop.sy)) : 0;
  const sw = opts.crop ? Math.max(1, Math.round(opts.crop.sw)) : loaded.width;
  const sh = opts.crop ? Math.max(1, Math.round(opts.crop.sh)) : loaded.height;

  const canvas = drawToCanvas(loaded.image, sx, sy, sw, sh, width, height, {
    fillWhite: opts.format === 'image/jpeg',
    grayscale: opts.grayscale,
    contrast: opts.contrast,
  });

  let blob: Blob;
  let qualityUsed = opts.quality ?? 0.9;
  let note: string | undefined;

  if (opts.targetKb && opts.targetKb > 0) {
    const targetBytes = opts.targetKb * 1024;
    if (opts.format === 'image/png') {
      blob = await canvasToBlob(canvas, opts.format, 1);
      qualityUsed = 1;
      if (blob.size > targetBytes) {
        note =
          'PNG is lossless, so quality sliders cannot shrink it. Switch output to JPG or WebP — or reduce pixel dimensions — to hit your target KB.';
      }
    } else {
      // Binary search quality between 0.08 and 0.96 to get closest size <= targetBytes
      let low = 0.08;
      let high = 0.96;
      let bestBlob: Blob | null = null;
      let bestQ = high;

      for (let i = 0; i < 8; i++) {
        const mid = (low + high) / 2;
        const candidate = await canvasToBlob(canvas, opts.format, mid);
        if (candidate.size <= targetBytes) {
          bestBlob = candidate;
          bestQ = mid;
          low = mid;
        } else {
          high = mid;
        }
      }

      if (bestBlob) {
        blob = bestBlob;
        qualityUsed = bestQ;
      } else {
        blob = await canvasToBlob(canvas, opts.format, 0.08);
        qualityUsed = 0.08;
        note = `Lowest quality still produced ${formatFileSize(blob.size)}, which is above ${opts.targetKb} KB. Reduce the width/height or try WebP format.`;
      }
    }
  } else {
    blob = await canvasToBlob(canvas, opts.format, qualityUsed);
  }

  const ext = formatToExt(opts.format);
  const fileName = `${sanitizeImageName(loaded.name)}-${opts.suffix || 'edited'}.${ext}`;

  return {
    blob,
    url: URL.createObjectURL(blob),
    width,
    height,
    sizeBytes: blob.size,
    format: opts.format,
    fileName,
    qualityUsed,
    note,
  };
}

export function downloadImageBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => safeRevokeUrl(url), 1500);
}
