import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileUp,
  Layers,
  Scissors,
  RotateCw,
  ArrowUp,
  ArrowDown,
  Trash2,
  Image as ImageIcon,
  FileImage,
  Download,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  X,
} from 'lucide-react';
import { ToolHubShell, ToolFaqItem } from '../../components/platform/ToolHubShell';
import {
  PLATFORM_HUBS,
  PDF_TOOLS_LIST,
  IMAGE_TOOLS_LIST,
  STUDENT_TOOLS_LIST,
  TEACHER_TOOLS_LIST,
} from '../../data/platformCatalog';
import { recordRecentTool } from '../../utils/localProgressStore';
import { trackEvent } from '../../utils/analytics';
import {
  MAX_PDF_BYTES,
  MAX_PDF_PAGES,
  formatBytes,
  inspectPdf,
  mergePdfs,
  splitPdf,
  rotatePdfPages,
  reorderPdfPages,
  deletePdfPages,
  imagesToPdf,
  renderPdfToImages,
  triggerBlobDownload,
  PdfExportFile,
  RenderedPageImage,
} from '../../utils/pdfBrowserOps';

export const PDF_TOOLS_FAQS: ToolFaqItem[] = [
  {
    q: 'Are my PDF files uploaded to any server?',
    a: 'No. All 7 PDF tools run 100% locally inside your web browser using JavaScript. Your admit cards, notes, and question papers never leave your device.',
  },
  {
    q: 'What file size and page limits apply?',
    a: 'For smooth browser memory safety, each PDF supports up to 25 MB and 200 pages. Splitting into individual files supports up to 40 pages at once, and PDF to Image renders up to 25 selected pages per batch.',
  },
  {
    q: 'Can I merge or edit password-protected PDFs?',
    a: 'Encrypted or password-protected PDFs cannot be modified automatically. Unlock the PDF first using its password before loading it here.',
  },
  {
    q: 'Are these PDF tools completely free with no watermarks?',
    a: 'Yes. Every PDF tool on OMRWallah is 100% free, requires no login, and never adds watermarks to your downloaded files.',
  },
];

type PdfToolId =
  | 'merge'
  | 'split'
  | 'rotate'
  | 'reorder'
  | 'delete'
  | 'image-to-pdf'
  | 'pdf-to-image';

const TOOL_ICONS: Record<PdfToolId, React.ElementType> = {
  merge: Layers,
  split: Scissors,
  rotate: RotateCw,
  reorder: ArrowUp,
  delete: Trash2,
  'image-to-pdf': ImageIcon,
  'pdf-to-image': FileImage,
};

interface PdfToolsHubProps {
  onNavigate: (route: string) => void;
  routeSearch?: string;
}

export const PdfToolsHub: React.FC<PdfToolsHubProps> = ({ onNavigate, routeSearch }) => {
  const initialTool = (() => {
    const t = new URLSearchParams(routeSearch || '').get('tool');
    const valid = PDF_TOOLS_LIST.some((x) => x.id === t);
    return (valid ? t : 'merge') as PdfToolId;
  })();

  const [activeTool, setActiveTool] = useState<PdfToolId>(initialTool);
  const [files, setFiles] = useState<File[]>([]);
  const [pageCount, setPageCount] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Tool-specific state
  const [splitMode, setSplitMode] = useState<'range' | 'all'>('range');
  const [rangeText, setRangeText] = useState('1-2');
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [pageOrder, setPageOrder] = useState<number[]>([]);
  const [deletedPages, setDeletedPages] = useState<number[]>([]);
  const [imgPageMode, setImgPageMode] = useState<'a4-portrait' | 'a4-landscape' | 'fit'>('a4-portrait');
  const [imgMargin, setImgMargin] = useState(24);
  const [renderFormat, setRenderFormat] = useState<'png' | 'jpeg'>('png');
  const [renderScale, setRenderScale] = useState(1.5);
  const [renderRange, setRenderRange] = useState('1-3');

  // Outputs
  const [outputs, setOutputs] = useState<PdfExportFile[]>([]);
  const [renderedImages, setRenderedImages] = useState<RenderedPageImage[]>([]);
  const renderedUrlsRef = useRef<string[]>([]);
  const workspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const param = new URLSearchParams(routeSearch || '').get('tool');
    if (param && PDF_TOOLS_LIST.some((t) => t.id === param)) {
      setActiveTool(param as PdfToolId);
    }
  }, [routeSearch]);

  const cleanupRendered = useCallback(() => {
    renderedUrlsRef.current.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {
        // Ignore
      }
    });
    renderedUrlsRef.current = [];
    setRenderedImages([]);
  }, []);

  useEffect(() => {
    return () => {
      cleanupRendered();
    };
  }, [cleanupRendered]);

  useEffect(() => {
    const meta = PDF_TOOLS_LIST.find((t) => t.id === activeTool);
    if (meta) {
      recordRecentTool(meta.id, meta.title, meta.route, 'pdf');
      trackEvent('tool_started', { tool_category: 'pdf', tool_name: meta.id });
    }
  }, [activeTool]);

  const resetWorkspace = (nextTool: PdfToolId) => {
    cleanupRendered();
    setActiveTool(nextTool);
    setFiles([]);
    setPageCount(0);
    setRotations({});
    setPageOrder([]);
    setDeletedPages([]);
    setOutputs([]);
    setError(null);
    setProgress(0);
    setProgressLabel('');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/pdf-tools?tool=${nextTool}`);
    }
    requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleFilesSelected = async (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (list.length === 0) return;
    setError(null);
    setOutputs([]);
    cleanupRendered();

    if (activeTool === 'merge' || activeTool === 'image-to-pdf') {
      setFiles((prev) => [...prev, ...list]);
      return;
    }

    const file = list[0];
    setFiles([file]);
    setBusy(true);
    setProgressLabel('Inspecting PDF...');
    try {
      const info = await inspectPdf(file);
      setPageCount(info.pageCount);
      setPageOrder(Array.from({ length: info.pageCount }, (_, i) => i + 1));
      setRotations({});
      setDeletedPages([]);
      setRangeText(info.pageCount > 1 ? `1-${Math.min(2, info.pageCount)}` : '1');
      setRenderRange(info.pageCount > 1 ? `1-${Math.min(3, info.pageCount)}` : '1');
    } catch (err) {
      setFiles([]);
      setPageCount(0);
      setError(err instanceof Error ? err.message : 'Failed to read PDF.');
    } finally {
      setBusy(false);
      setProgressLabel('');
    }
  };

  const moveFile = (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= files.length) return;
    const copy = [...files];
    [copy[idx], copy[next]] = [copy[next], copy[idx]];
    setFiles(copy);
  };

  const movePageOrder = (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= pageOrder.length) return;
    const copy = [...pageOrder];
    [copy[idx], copy[next]] = [copy[next], copy[idx]];
    setPageOrder(copy);
  };

  const rotateAllBy = (deg: number) => {
    const next: Record<number, number> = {};
    for (let p = 1; p <= pageCount; p++) {
      next[p] = ((rotations[p] || 0) + deg + 360) % 360;
    }
    setRotations(next);
  };

  const toggleDeletePage = (p: number) => {
    setDeletedPages((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const runTool = async () => {
    setError(null);
    setOutputs([]);
    cleanupRendered();
    setBusy(true);
    setProgress(5);
    setProgressLabel('Starting...');

    try {
      if (activeTool === 'merge') {
        const res = await mergePdfs(files, (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        });
        setOutputs([res]);
      } else if (activeTool === 'split') {
        if (!files[0]) throw new Error('Please choose a PDF file first.');
        const res = await splitPdf(files[0], splitMode, rangeText, (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        });
        setOutputs(res);
      } else if (activeTool === 'rotate') {
        if (!files[0]) throw new Error('Please choose a PDF file first.');
        const res = await rotatePdfPages(files[0], rotations, (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        });
        setOutputs([res]);
      } else if (activeTool === 'reorder') {
        if (!files[0]) throw new Error('Please choose a PDF file first.');
        const res = await reorderPdfPages(files[0], pageOrder, (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        });
        setOutputs([res]);
      } else if (activeTool === 'delete') {
        if (!files[0]) throw new Error('Please choose a PDF file first.');
        if (deletedPages.length === 0) throw new Error('Select at least one page to remove.');
        const res = await deletePdfPages(files[0], deletedPages, (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        });
        setOutputs([res]);
      } else if (activeTool === 'image-to-pdf') {
        const res = await imagesToPdf(files, imgPageMode, imgMargin, (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        });
        setOutputs([res]);
      } else if (activeTool === 'pdf-to-image') {
        if (!files[0]) throw new Error('Please choose a PDF file first.');
        const imgs = await renderPdfToImages(
          files[0],
          renderFormat,
          renderScale,
          renderRange,
          (pct, label) => {
            setProgress(pct);
            setProgressLabel(label);
          }
        );
        renderedUrlsRef.current = imgs.map((i) => i.url);
        setRenderedImages(imgs);
      }

      trackEvent('pdf_processed', {
        tool_category: 'pdf',
        tool_name: activeTool,
        tool_status: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
      trackEvent('pdf_processed', {
        tool_category: 'pdf',
        tool_name: activeTool,
        tool_status: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const acceptAttr =
    activeTool === 'image-to-pdf'
      ? 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'
      : 'application/pdf,.pdf';
  const allowMultiple = activeTool === 'merge' || activeTool === 'image-to-pdf';
  const activeMeta = PDF_TOOLS_LIST.find((t) => t.id === activeTool) || PDF_TOOLS_LIST[0];

  return (
    <ToolHubShell
      hub={PLATFORM_HUBS.pdf}
      h1="Free Browser PDF Tools — Merge, Split, Rotate & Convert"
      subtitle="Process PDFs privately right inside your browser. Merge notes, split question papers, rotate scans, reorder or delete pages, and convert between images and PDF without uploading files anywhere."
      instructions={[
        'Choose any of the 7 PDF utilities from the tool bar above.',
        'Drag & drop or browse files from your device (up to 25 MB, 200 pages per PDF).',
        'Adjust page selections, order, rotation angles, or output format.',
        'Click Process and download your watermark-free file immediately.',
      ]}
      notice={
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-rose-900">
          <ShieldCheck className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <span>
            <strong>Local Privacy Guarantee:</strong> All PDF processing runs exclusively inside
            your browser. Your files are never uploaded to OMRWallah or any third-party server.
          </span>
        </div>
      }
      faqs={PDF_TOOLS_FAQS}
      relatedLinks={[
        IMAGE_TOOLS_LIST[0],
        IMAGE_TOOLS_LIST[2],
        TEACHER_TOOLS_LIST[0],
        STUDENT_TOOLS_LIST[2],
      ]}
      onNavigate={onNavigate}
      mobileTools={PDF_TOOLS_LIST}
      activeToolId={activeTool}
      onSelectMobileTool={(id) => resetWorkspace(id as PdfToolId)}
    >
      <div className="space-y-6">
        {/* Tool Selector */}
        <div className="hidden grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 md:grid">
          {PDF_TOOLS_LIST.map((tool) => {
            const Icon = TOOL_ICONS[tool.id as PdfToolId];
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={active}
                onClick={() => resetWorkspace(tool.id as PdfToolId)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 min-h-[74px] ${
                  active
                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-rose-300 hover:bg-rose-50/40'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-rose-600'}`} />
                <span className="text-xs font-bold leading-tight">{tool.title}</span>
              </button>
            );
          })}
        </div>

        {/* Workspace Card */}
        <div ref={workspaceRef} className="ow-card p-5 sm:p-7 space-y-5 scroll-mt-20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {activeMeta.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{activeMeta.shortDesc}</p>
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              Max {formatBytes(MAX_PDF_BYTES)} • {MAX_PDF_PAGES} pages
            </span>
          </div>

          {/* Drop Zone */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void handleFilesSelected(e.dataTransfer.files);
              }
            }}
            className={`block rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-rose-500 bg-rose-50'
                : 'border-slate-300 bg-slate-50/70 hover:border-rose-400 hover:bg-rose-50/30'
            }`}
          >
            <input
              type="file"
              accept={acceptAttr}
              multiple={allowMultiple}
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <FileUp className="w-8 h-8 text-rose-600 mx-auto mb-2" />
            <div className="text-sm font-bold text-slate-900">
              {allowMultiple
                ? `Drop ${activeTool === 'image-to-pdf' ? 'JPG, PNG, or WebP images' : 'PDF files'} here, or click to browse`
                : 'Drop a PDF file here, or click to browse'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Stays 100% on your device • No account required
            </p>
          </label>

          {/* Selected File List */}
          {files.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>
                  Selected {files.length === 1 ? 'File' : `Files (${files.length})`}
                  {pageCount > 0 && !allowMultiple ? ` • ${pageCount} pages` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => resetWorkspace(activeTool)}
                  className="text-rose-700 hover:underline cursor-pointer"
                >
                  Clear all
                </button>
              </div>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                {files.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-slate-900 truncate">{f.name}</span>
                      <span className="text-slate-500 ml-2">{formatBytes(f.size)}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {allowMultiple && (
                        <>
                          <button
                            type="button"
                            onClick={() => moveFile(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move file up"
                            className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-35 hover:bg-slate-50 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveFile(idx, 1)}
                            disabled={idx === files.length - 1}
                            aria-label="Move file down"
                            className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-35 hover:bg-slate-50 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setFiles((prev) => prev.filter((_, i) => i !== idx));
                          if (!allowMultiple) setPageCount(0);
                        }}
                        aria-label="Remove file"
                        className="p-1.5 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tool-specific controls */}
          {activeTool === 'split' && pageCount > 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSplitMode('range')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    splitMode === 'range'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Extract Page Range
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('all')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    splitMode === 'all'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Split Every Page (up to 40)
                </button>
              </div>
              {splitMode === 'range' && (
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Pages to Extract (1–{pageCount})
                  </label>
                  <input
                    type="text"
                    value={rangeText}
                    onChange={(e) => setRangeText(e.target.value)}
                    placeholder="e.g. 1-3, 5, 8-10"
                    className="w-full max-w-sm px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              )}
            </div>
          )}

          {activeTool === 'rotate' && pageCount > 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-700 mr-1">Rotate All:</span>
                {[90, 180, 270].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => rotateAllBy(deg)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-rose-400 text-xs font-bold cursor-pointer"
                  >
                    +{deg}°
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setRotations({})}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-8 gap-2">
                {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => {
                  const angle = rotations[p] || 0;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() =>
                        setRotations((prev) => ({
                          ...prev,
                          [p]: ((prev[p] || 0) + 90) % 360,
                        }))
                      }
                      className={`p-2.5 rounded-lg border text-center cursor-pointer transition-colors ${
                        angle > 0
                          ? 'bg-rose-50 border-rose-300 text-rose-900'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="text-xs font-bold">P{p}</div>
                      <div className="text-[11px] font-mono">{angle}°</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTool === 'reorder' && pageOrder.length > 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Arrange Page Order ({pageOrder.length} pages)
                </span>
                <button
                  type="button"
                  onClick={() => setPageOrder([...pageOrder].reverse())}
                  className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  Reverse Order
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1">
                {pageOrder.map((origPage, idx) => (
                  <div
                    key={`${origPage}-${idx}`}
                    className="px-3 py-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-800">
                      Position {idx + 1} → Original Page {origPage}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => movePageOrder(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move page earlier"
                        className="p-1 rounded border border-slate-200 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePageOrder(idx, 1)}
                        disabled={idx === pageOrder.length - 1}
                        aria-label="Move page later"
                        className="p-1 rounded border border-slate-200 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTool === 'delete' && pageCount > 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-700">
                Tap pages to mark for removal ({deletedPages.length} selected,{' '}
                {pageCount - deletedPages.length} kept)
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 lg:grid-cols-10 gap-2">
                {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => {
                  const marked = deletedPages.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => toggleDeletePage(p)}
                      className={`py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                        marked
                          ? 'bg-rose-600 text-white border-rose-600 line-through'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300'
                      }`}
                    >
                      P{p}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTool === 'image-to-pdf' && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Page Layout</label>
                <select
                  value={imgPageMode}
                  onChange={(e) =>
                    setImgPageMode(e.target.value as 'a4-portrait' | 'a4-landscape' | 'fit')
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="a4-portrait">A4 Portrait</option>
                  <option value="a4-landscape">A4 Landscape</option>
                  <option value="fit">Fit to Image Size</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Page Margin ({imgMargin} pt)
                </label>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={imgMargin}
                  onChange={(e) => setImgMargin(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
              </div>
            </div>
          )}

          {activeTool === 'pdf-to-image' && pageCount > 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Image Format</label>
                <select
                  value={renderFormat}
                  onChange={(e) => setRenderFormat(e.target.value as 'png' | 'jpeg')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="png">PNG (Sharp text)</option>
                  <option value="jpeg">JPG (Smaller size)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Resolution ({renderScale}×)
                </label>
                <select
                  value={renderScale}
                  onChange={(e) => setRenderScale(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value={1}>1× (Compact)</option>
                  <option value={1.5}>1.5× (Balanced)</option>
                  <option value={2}>2× (High quality)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Pages (max 25 per run)
                </label>
                <input
                  type="text"
                  value={renderRange}
                  onChange={(e) => setRenderRange(e.target.value)}
                  placeholder="e.g. 1-3"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start gap-2 text-xs sm:text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Progress */}
          {busy && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                  {progressLabel || 'Processing locally...'}
                </span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-rose-600 transition-all duration-200"
                  style={{ width: `${Math.max(8, progress)}%` }}
                />
              </div>
            </div>
          )}

          {/* Primary Action */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || files.length === 0}
              onClick={() => void runTool()}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:border disabled:border-slate-300 disabled:cursor-not-allowed text-white text-sm font-bold transition-colors cursor-pointer inline-flex items-center gap-2 min-h-[44px]"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>Process Locally</span>
            </button>
            {files.length === 0 && (
              <span className="text-xs font-medium text-slate-500">
                Upload a file first to enable processing.
              </span>
            )}
          </div>

          {/* PDF Output Downloads */}
          {outputs.length > 0 && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
              <div className="text-sm font-extrabold text-emerald-900">
                Done — {outputs.length} file{outputs.length > 1 ? 's' : ''} ready to download
              </div>
              <div className="space-y-2">
                {outputs.map((out) => (
                  <div
                    key={out.fileName}
                    className="bg-white rounded-lg border border-emerald-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="text-xs sm:text-sm min-w-0">
                      <div className="font-bold text-slate-900 truncate">{out.fileName}</div>
                      <div className="text-slate-500">
                        {out.pageCount} page{out.pageCount > 1 ? 's' : ''} •{' '}
                        {formatBytes(out.blob.size)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerBlobDownload(out.blob, out.fileName)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rendered Image Previews */}
          {renderedImages.length > 0 && (
            <div className="space-y-3">
              <div className="text-sm font-extrabold text-slate-900">
                Rendered {renderedImages.length} page image{renderedImages.length > 1 ? 's' : ''}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderedImages.map((img) => (
                  <div
                    key={img.pageNumber}
                    className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                  >
                    <img
                      src={img.url}
                      alt={`Rendered PDF page ${img.pageNumber}`}
                      className="w-full h-56 object-contain bg-slate-100"
                    />
                    <div className="p-3 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold text-slate-900">Page {img.pageNumber}</div>
                        <div className="text-slate-500">
                          {img.width}×{img.height}px • {formatBytes(img.blob.size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => triggerBlobDownload(img.blob, img.fileName)}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Save
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolHubShell>
  );
};
