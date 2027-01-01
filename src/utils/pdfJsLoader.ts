/**
 * PDF.js loader — Sentry OMRWALLAH-8 root fix.
 *
 * Modern pdfjs-dist build `Iterator.prototype` bina guard ke use karta hai
 * ("Can't find variable: Iterator"). Purane Safari/browser me global
 * `Iterator` hota hi nahi, isliye Local PDF Practice worker crash ho jata tha.
 * Legacy build me wahi polyfill pehle se hai, isliye jahan Iterator nahi hai
 * wahan legacy main + legacy worker load hota hai. Modern browser par
 * pehle jaisa hi halka modern build chalta hai — koi badlav nahi.
 */

export function needsLegacyPdfJs(
  scope: Record<string, unknown> = globalThis as Record<string, unknown>
): boolean {
  return typeof scope.Iterator === 'undefined';
}

type PdfJsModule = typeof import('pdfjs-dist');

let cached: Promise<PdfJsModule> | null = null;

export function loadPdfJs(): Promise<PdfJsModule> {
  if (!cached) {
    cached = (async () => {
      const legacy = needsLegacyPdfJs();
      const pdfjs = (
        legacy
          ? await import('pdfjs-dist/legacy/build/pdf.mjs')
          : await import('pdfjs-dist')
      ) as PdfJsModule;
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = legacy
          ? new URL(
              'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
              import.meta.url
            ).toString()
          : new URL(
              'pdfjs-dist/build/pdf.worker.min.mjs',
              import.meta.url
            ).toString();
      }
      return pdfjs;
    })();
    // Load fail ho to cache saaf, taaki dobara try ho sake
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
