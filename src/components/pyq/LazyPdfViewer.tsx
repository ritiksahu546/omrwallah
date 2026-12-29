import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface LazyPdfViewerProps {
  /** Relative path (e.g. /pyq-pdfs/demo.pdf), blob/data URL, or authorized external PDF URL */
  src?: string;
  /** In-memory PDF binary (used for Student-Owned Local PDF Practice — never uploaded) */
  data?: Uint8Array | ArrayBuffer | null;
  title?: string;
  allowDownload?: boolean;
  downloadFileName?: string;
  externalFallbackUrl?: string;
  /** Controlled page number (1-indexed) to preserve position across mobile tab switches */
  currentPage?: number;
  onPageChange?: (page: number) => void;
  /** Controlled zoom scale (default 1.0) */
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
  onDocumentMeta?: (meta: { numPages: number }) => void;
  compact?: boolean;
  className?: string;
}

type PdfDocumentProxy = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<any>;
  destroy: () => Promise<void> | void;
};

export const LazyPdfViewer: React.FC<LazyPdfViewerProps> = ({
  src,
  data,
  title = 'Question Paper PDF',
  allowDownload = false,
  downloadFileName = 'question-paper.pdf',
  externalFallbackUrl,
  currentPage,
  onPageChange,
  zoom,
  onZoomChange,
  onDocumentMeta,
  compact = false,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<PdfDocumentProxy | null>(null);
  const renderTaskRef = useRef<any>(null);

  const [internalPage, setInternalPage] = useState<number>(currentPage || 1);
  const [internalZoom, setInternalZoom] = useState<number>(zoom || 1);
  const [numPages, setNumPages] = useState<number>(0);
  const [loadingDoc, setLoadingDoc] = useState<boolean>(true);
  const [renderingPage, setRenderingPage] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [pageInput, setPageInput] = useState<string>(String(currentPage || 1));
  const [containerWidth, setContainerWidth] = useState<number>(0);

  const activePage = currentPage !== undefined ? currentPage : internalPage;
  const activeZoom = zoom !== undefined ? zoom : internalZoom;

  const setPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(numPages || 1, nextPage));
      setInternalPage(clamped);
      setPageInput(String(clamped));
      onPageChange?.(clamped);
    },
    [numPages, onPageChange]
  );

  const setZoomValue = useCallback(
    (nextZoom: number) => {
      const clamped = Math.round(Math.max(0.6, Math.min(2.2, nextZoom)) * 100) / 100;
      setInternalZoom(clamped);
      onZoomChange?.(clamped);
    },
    [onZoomChange]
  );

  useEffect(() => {
    setPageInput(String(activePage));
  }, [activePage]);

  // Observe available scroll container width so fit-to-width stays crisp on all viewports
  useEffect(() => {
    if (typeof window === 'undefined' || !scrollWrapRef.current) return;
    const el = scrollWrapRef.current;
    const updateWidth = () => {
      setContainerWidth(Math.max(260, el.clientWidth - 24));
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Track browser fullscreen changes
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement === containerRef.current));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Dynamically load pdfjs-dist ONLY inside client browser effect
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let cancelled = false;
    let loadingTask: any = null;

    const loadPdf = async () => {
      setLoadingDoc(true);
      setLoadError(null);
      setNumPages(0);

      if (pdfDocRef.current) {
        try {
          await pdfDocRef.current.destroy();
        } catch {}
        pdfDocRef.current = null;
      }

      if (!data && (!src || !src.trim())) {
        setLoadingDoc(false);
        setLoadError('No question paper PDF source is configured for this paper yet.');
        return;
      }

      try {
        const pdfjs = await import('pdfjs-dist');
        if (!pdfjs.GlobalWorkerOptions.workerSrc) {
          pdfjs.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
          ).toString();
        }

        if (data) {
          // Copy buffer so PDF.js worker transfer never detaches caller's retained Uint8Array
          const sourceBytes =
            data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data.slice(0));
          loadingTask = pdfjs.getDocument({ data: sourceBytes });
        } else if (src && src.startsWith('data:application/pdf')) {
          const base64 = src.split(',')[1] || '';
          const binaryStr = window.atob(base64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          loadingTask = pdfjs.getDocument({ data: bytes });
        } else {
          loadingTask = pdfjs.getDocument({
            url: src,
            withCredentials: false,
          });
        }

        const doc = (await loadingTask.promise) as PdfDocumentProxy;
        if (cancelled) {
          await doc.destroy();
          return;
        }

        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        onDocumentMeta?.({ numPages: doc.numPages });

        const targetPage = Math.max(1, Math.min(doc.numPages, currentPage || 1));
        setInternalPage(targetPage);
        setPageInput(String(targetPage));
        setLoadingDoc(false);
      } catch (err: any) {
        if (cancelled) return;
        console.warn('PDF.js viewer could not embed source:', err);
        setLoadingDoc(false);
        const isExternal = Boolean(src && /^https?:\/\//i.test(src));
        setLoadError(
          isExternal
            ? 'This authorized external PDF cannot be embedded directly inside the page due to source CORS/header restrictions. Open it directly in a new tab below.'
            : 'Unable to render this PDF document. Please verify the PDF file or open the authorized source link.'
        );
      }
    };

    loadPdf();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
      }
      if (loadingTask && typeof loadingTask.destroy === 'function') {
        try {
          loadingTask.destroy();
        } catch {}
      }
      if (pdfDocRef.current) {
        try {
          pdfDocRef.current.destroy();
        } catch {}
        pdfDocRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, data]);

  // Render active page onto canvas whenever page, zoom, or containerWidth changes
  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || loadingDoc || loadError || numPages === 0) return;

    let cancelled = false;

    const renderPage = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
        renderTaskRef.current = null;
      }

      setRenderingPage(true);
      try {
        const clampedPage = Math.max(1, Math.min(doc.numPages, activePage));
        const page = await doc.getPage(clampedPage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitWidthScale =
          containerWidth > 0 ? Math.min(1.8, Math.max(0.45, containerWidth / baseViewport.width)) : 1;
        const cssScale = fitWidthScale * activeZoom;
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);

        const viewport = page.getViewport({ scale: cssScale });
        const renderViewport = page.getViewport({ scale: cssScale * outputScale });

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const task = page.render({
          canvasContext: ctx,
          viewport: renderViewport,
        });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) {
          setRenderingPage(false);
        }
      } catch (err: any) {
        if (err?.name === 'RenderingCancelledException' || cancelled) return;
        setRenderingPage(false);
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
      }
    };
  }, [activePage, activeZoom, containerWidth, loadingDoc, loadError, numPages]);

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el || typeof document === 'undefined') return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Some sandboxed iframes restrict Fullscreen API; fail gracefully
      setIsFullscreen((prev) => !prev);
    }
  };

  const handleDownload = () => {
    if (!allowDownload || typeof document === 'undefined') return;
    if (data) {
      const bytes =
        data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data.slice(0));
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if (src) {
      const a = document.createElement('a');
      a.href = src;
      a.download = downloadFileName;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      setPage(parsed);
    } else {
      setPageInput(String(activePage));
    }
  };

  // Fallback link sirf tab jab caller explicitly de (admin preview).
  // Student workspace official/source link nahi dikhata — branded PDF hai.
  const fallbackHref = externalFallbackUrl || '';

  return (
    <div
      ref={containerRef}
      className={`flex flex-col bg-slate-100 border border-slate-200 rounded-xl overflow-hidden ${
        isFullscreen ? 'fixed inset-0 z-[120] rounded-none' : ''
      } ${className}`}
    >
      {/* PDF Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 bg-white border-b border-slate-200 px-3 ${
          compact ? 'py-1.5' : 'py-2'
        }`}
      >
        {/* Page controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage(activePage - 1)}
            disabled={loadingDoc || activePage <= 1}
            className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            aria-label="Previous PDF page"
            title="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <form onSubmit={handlePageJumpSubmit} className="flex items-center gap-1 text-xs font-medium text-slate-700">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Current PDF page"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => {
                const parsed = parseInt(pageInput, 10);
                if (!Number.isNaN(parsed)) setPage(parsed);
                else setPageInput(String(activePage));
              }}
              className="w-10 min-h-[36px] sm:min-h-[32px] text-center py-1 px-1 border border-slate-300 rounded-md text-xs font-semibold tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-green-700/20 focus:border-green-700"
            />
            <span className="text-slate-500 tabular-nums">/ {numPages || '—'}</span>
          </form>

          <button
            type="button"
            onClick={() => setPage(activePage + 1)}
            disabled={loadingDoc || numPages === 0 || activePage >= numPages}
            className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            aria-label="Next PDF page"
            title="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Zoom & Utility Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoomValue(activeZoom - 0.15)}
            disabled={loadingDoc || activeZoom <= 0.6}
            className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors cursor-pointer"
            aria-label="Zoom out"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-semibold text-slate-700 tabular-nums min-w-[38px] text-center">
            {Math.round(activeZoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoomValue(activeZoom + 0.15)}
            disabled={loadingDoc || activeZoom >= 2.2}
            className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors cursor-pointer"
            aria-label="Zoom in"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoomValue(1)}
            disabled={loadingDoc || activeZoom === 1}
            className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors cursor-pointer"
            aria-label="Reset zoom"
            title="Fit width (100%)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {allowDownload && (src || data) && (
            <button
              type="button"
              onClick={handleDownload}
              className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-green-700/30 bg-green-50 text-green-800 hover:bg-green-100 text-xs font-semibold transition-colors cursor-pointer"
              title="Download authorized question paper PDF"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen PDF viewer'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Scrollable PDF Canvas Body */}
      <div
        ref={scrollWrapRef}
        className="flex-1 overflow-auto p-3 sm:p-4 flex flex-col items-center justify-start min-h-[320px]"
      >
        {loadingDoc && (
          <div className="my-auto py-16 flex flex-col items-center justify-center text-center gap-3 text-slate-600">
            <Loader2 className="w-7 h-7 animate-spin text-green-700" />
            <div className="text-sm font-medium">Loading {title}…</div>
            <p className="text-xs text-slate-500 max-w-xs">
              Rendering crisp pages locally with PDF.js.
            </p>
          </div>
        )}

        {!loadingDoc && loadError && (
          <div className="my-auto max-w-md w-full bg-white border border-amber-200 rounded-xl p-6 text-center shadow-sm">
            <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 mb-1.5">
              Direct PDF Preview Unavailable
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">{loadError}</p>
            {fallbackHref ? (
              <a
                href={fallbackHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-green-800 hover:bg-green-900 text-white text-xs font-semibold transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Open Authorized PDF in New Tab
              </a>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <FileText className="w-4 h-4" />
                Verify the PDF file path or upload a valid PDF document.
              </div>
            )}
          </div>
        )}

        {!loadingDoc && !loadError && (
          <div className="relative bg-white shadow-md border border-slate-200">
            {renderingPage && (
              <div className="absolute inset-0 bg-white/60 flex items-center justify-center z-10">
                <Loader2 className="w-5 h-5 animate-spin text-green-700" />
              </div>
            )}
            <canvas
              ref={canvasRef}
              aria-label={`${title} — Page ${activePage} of ${numPages}`}
              className="block max-w-none"
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default LazyPdfViewer;
