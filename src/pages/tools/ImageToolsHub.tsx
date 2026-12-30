import React, { useCallback, useEffect, useState } from 'react';
import {
  FileUp,
  UserSquare2,
  PenTool,
  Minimize2,
  Crop,
  RefreshCw,
  Ruler,
  Download,
  ShieldCheck,
  AlertCircle,
  Lock,
  Unlock,
  Loader2,
} from 'lucide-react';
import { ToolHubShell, ToolFaqItem } from '../../components/platform/ToolHubShell';
import {
  PLATFORM_HUBS,
  IMAGE_TOOLS_LIST,
  PDF_TOOLS_LIST,
  STUDENT_TOOLS_LIST,
  TEACHER_TOOLS_LIST,
} from '../../data/platformCatalog';
import { recordRecentTool } from '../../utils/localProgressStore';
import { trackEvent } from '../../utils/analytics';
import {
  LoadedImageInfo,
  OutputImageFormat,
  ProcessedImageResult,
  MAX_IMAGE_BYTES,
  downloadImageBlob,
  formatFileSize,
  loadImageFile,
  processImage,
  safeRevokeUrl,
} from '../../utils/imageBrowserOps';

export const IMAGE_TOOLS_FAQS: ToolFaqItem[] = [
  {
    q: 'Are my exam photos and signatures uploaded to a server?',
    a: 'No. Every image tool processes files directly inside your browser using HTML5 Canvas. Your personal photos and signatures stay strictly on your device.',
  },
  {
    q: 'Why are the exam photo and signature dimensions editable?',
    a: 'Official exam notifications change pixel dimensions, DPI, and KB limits across years and exam boards. Starting templates here are editable guidelines only — always verify the exact requirement from your latest official notification.',
  },
  {
    q: 'Why might compression not reach my exact target KB?',
    a: 'Lossless PNG files ignore quality sliders, and very large pixel dimensions have a minimum compressed size. Switching to JPG or WebP and reducing pixel width/height helps hit tighter KB caps.',
  },
  {
    q: 'Do these image tools add watermarks or require sign-in?',
    a: 'No. All 8 image tools are 100% free, unlimited, watermark-free, and require no login.',
  },
];

type ImageToolId =
  | 'photo-resizer'
  | 'signature-resizer'
  | 'compressor'
  | 'cropper'
  | 'jpg-to-png'
  | 'png-to-jpg'
  | 'webp-converter'
  | 'dimensions-calc';

const TOOL_ICONS: Record<ImageToolId, React.ElementType> = {
  'photo-resizer': UserSquare2,
  'signature-resizer': PenTool,
  compressor: Minimize2,
  cropper: Crop,
  'jpg-to-png': RefreshCw,
  'png-to-jpg': RefreshCw,
  'webp-converter': RefreshCw,
  'dimensions-calc': Ruler,
};

const EDITABLE_PHOTO_PRESETS = [
  { label: 'Editable: 350×450 px, ≤50 KB', w: 350, h: 450, kb: 50 },
  { label: 'Editable: 200×230 px, ≤50 KB', w: 200, h: 230, kb: 50 },
  { label: 'Editable: 413×531 px (3.5×4.5 cm @300 DPI)', w: 413, h: 531, kb: 100 },
  { label: 'Editable: 600×600 px square, ≤100 KB', w: 600, h: 600, kb: 100 },
];

const EDITABLE_SIGN_PRESETS = [
  { label: 'Editable: 140×60 px, ≤20 KB', w: 140, h: 60, kb: 20 },
  { label: 'Editable: 300×120 px, ≤30 KB', w: 300, h: 120, kb: 30 },
  { label: 'Editable: 400×150 px, ≤50 KB', w: 400, h: 150, kb: 50 },
];

interface ImageToolsHubProps {
  onNavigate: (route: string) => void;
  routeSearch?: string;
}

export const ImageToolsHub: React.FC<ImageToolsHubProps> = ({ onNavigate, routeSearch }) => {
  const initialTool = (() => {
    const t = new URLSearchParams(routeSearch || '').get('tool');
    return (IMAGE_TOOLS_LIST.some((x) => x.id === t) ? t : 'photo-resizer') as ImageToolId;
  })();

  const [activeTool, setActiveTool] = useState<ImageToolId>(initialTool);
  const [loaded, setLoaded] = useState<LoadedImageInfo | null>(null);
  const [result, setResult] = useState<ProcessedImageResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Shared controls
  const [width, setWidth] = useState(350);
  const [height, setHeight] = useState(450);
  const [lockAspect, setLockAspect] = useState(true);
  const [targetKbEnabled, setTargetKbEnabled] = useState(true);
  const [targetKbInput, setTargetKbInput] = useState('50');
  const [quality, setQuality] = useState(0.85);

  const parsedTargetKb = targetKbInput.trim() === '' ? NaN : Number(targetKbInput);
  const targetKbValid =
    Number.isFinite(parsedTargetKb) && parsedTargetKb >= 5 && parsedTargetKb <= 5000;
  const targetKbError =
    targetKbEnabled && !targetKbValid
      ? 'Enter a target size between 5 and 5000 KB.'
      : null;

  const setTargetKb = (val: number) => setTargetKbInput(String(val));
  const [outputFormat, setOutputFormat] = useState<OutputImageFormat>('image/jpeg');
  const [grayscale, setGrayscale] = useState(false);
  const [contrast, setContrast] = useState(100);

  // Cropper controls (percentages 0..100)
  const [cropX, setCropX] = useState(10);
  const [cropY, setCropY] = useState(10);
  const [cropW, setCropW] = useState(80);
  const [cropH, setCropH] = useState(80);

  // Dimensions calculator controls
  const [calcUnit, setCalcUnit] = useState<'cm' | 'mm' | 'in'>('cm');
  const [calcW, setCalcW] = useState(3.5);
  const [calcH, setCalcH] = useState(4.5);
  const [calcDpi, setCalcDpi] = useState(300);
  const workspaceRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const param = new URLSearchParams(routeSearch || '').get('tool');
    if (param && IMAGE_TOOLS_LIST.some((t) => t.id === param)) {
      setActiveTool(param as ImageToolId);
    }
  }, [routeSearch]);

  const clearObjectUrls = useCallback((l: LoadedImageInfo | null, r: ProcessedImageResult | null) => {
    safeRevokeUrl(l?.url);
    safeRevokeUrl(r?.url);
  }, []);

  useEffect(() => {
    return () => {
      clearObjectUrls(loaded, result);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const meta = IMAGE_TOOLS_LIST.find((t) => t.id === activeTool);
    if (meta) {
      recordRecentTool(meta.id, meta.title, meta.route, 'image');
      trackEvent('tool_started', { tool_category: 'image', tool_name: meta.id });
    }
  }, [activeTool]);

  const switchTool = (next: ImageToolId) => {
    setResult((prev) => {
      safeRevokeUrl(prev?.url);
      return null;
    });
    setError(null);
    setActiveTool(next);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/image-tools?tool=${next}`);
    }
    requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    if (next === 'photo-resizer') {
      setWidth(350);
      setHeight(450);
      setTargetKb(50);
      setTargetKbEnabled(true);
      setOutputFormat('image/jpeg');
      setGrayscale(false);
    } else if (next === 'signature-resizer') {
      setWidth(300);
      setHeight(120);
      setTargetKb(30);
      setTargetKbEnabled(true);
      setOutputFormat('image/jpeg');
      setGrayscale(true);
      setContrast(125);
    } else if (next === 'compressor') {
      if (loaded) {
        setWidth(loaded.width);
        setHeight(loaded.height);
      }
      setTargetKb(100);
      setTargetKbEnabled(true);
      setOutputFormat('image/jpeg');
      setGrayscale(false);
      setContrast(100);
    } else if (next === 'jpg-to-png') {
      setOutputFormat('image/png');
      setTargetKbEnabled(false);
      setGrayscale(false);
      setContrast(100);
    } else if (next === 'png-to-jpg') {
      setOutputFormat('image/jpeg');
      setTargetKbEnabled(false);
      setGrayscale(false);
      setContrast(100);
    } else if (next === 'webp-converter') {
      setOutputFormat('image/webp');
      setTargetKbEnabled(false);
      setGrayscale(false);
      setContrast(100);
    }
  };

  const handleFile = async (file: File) => {
    setError(null);
    setResult((prev) => {
      safeRevokeUrl(prev?.url);
      return null;
    });
    setBusy(true);
    try {
      const info = await loadImageFile(file);
      setLoaded((prev) => {
        safeRevokeUrl(prev?.url);
        return info;
      });
      if (
        activeTool === 'compressor' ||
        activeTool === 'jpg-to-png' ||
        activeTool === 'png-to-jpg' ||
        activeTool === 'webp-converter' ||
        activeTool === 'cropper'
      ) {
        setWidth(info.width);
        setHeight(info.height);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load image.');
    } finally {
      setBusy(false);
    }
  };

  const handleWidthChange = (nextW: number) => {
    const safeW = Math.max(1, nextW || 1);
    setWidth(safeW);
    if (lockAspect && loaded && loaded.width > 0) {
      setHeight(Math.max(1, Math.round((safeW / loaded.width) * loaded.height)));
    }
  };

  const handleHeightChange = (nextH: number) => {
    const safeH = Math.max(1, nextH || 1);
    setHeight(safeH);
    if (lockAspect && loaded && loaded.height > 0) {
      setWidth(Math.max(1, Math.round((safeH / loaded.height) * loaded.width)));
    }
  };

  const applyAspectCrop = (ratioW: number, ratioH: number) => {
    if (!loaded) return;
    const imgRatio = loaded.width / loaded.height;
    const targetRatio = ratioW / ratioH;
    if (imgRatio > targetRatio) {
      const newW = (targetRatio / imgRatio) * 100;
      setCropW(Math.round(newW));
      setCropH(100);
      setCropX(Math.round((100 - newW) / 2));
      setCropY(0);
    } else {
      const newH = (imgRatio / targetRatio) * 100;
      setCropW(100);
      setCropH(Math.round(newH));
      setCropX(0);
      setCropY(Math.round((100 - newH) / 2));
    }
  };

  const runProcess = async () => {
    if (!loaded) {
      setError('Please upload an image first.');
      return;
    }
    if (targetKbError) {
      setError(targetKbError);
      return;
    }
    setBusy(true);
    setError(null);
    setResult((prev) => {
      safeRevokeUrl(prev?.url);
      return null;
    });

    try {
      const crop =
        activeTool === 'cropper'
          ? {
              sx: (cropX / 100) * loaded.width,
              sy: (cropY / 100) * loaded.height,
              sw: Math.max(10, (cropW / 100) * loaded.width),
              sh: Math.max(10, (cropH / 100) * loaded.height),
            }
          : undefined;

      const outW =
        activeTool === 'cropper' && crop
          ? Math.round(crop.sw)
          : activeTool === 'jpg-to-png' ||
              activeTool === 'png-to-jpg' ||
              activeTool === 'webp-converter'
            ? loaded.width
            : width;
      const outH =
        activeTool === 'cropper' && crop
          ? Math.round(crop.sh)
          : activeTool === 'jpg-to-png' ||
              activeTool === 'png-to-jpg' ||
              activeTool === 'webp-converter'
            ? loaded.height
            : height;

      const res = await processImage(loaded, {
        targetWidth: outW,
        targetHeight: outH,
        format: outputFormat,
        quality,
        targetKb: targetKbEnabled ? parsedTargetKb : null,
        grayscale: activeTool === 'signature-resizer' ? grayscale : false,
        contrast: activeTool === 'signature-resizer' ? contrast : 100,
        suffix: activeTool,
        crop,
      });
      setResult(res);
      trackEvent('image_processed', {
        tool_category: 'image',
        tool_name: activeTool,
        tool_status: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image processing failed.');
      trackEvent('image_processed', {
        tool_category: 'image',
        tool_name: activeTool,
        tool_status: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  // Dimension calculator math
  const toInches = (val: number) =>
    calcUnit === 'in' ? val : calcUnit === 'cm' ? val / 2.54 : val / 25.4;
  const calcPxW = Math.round(toInches(calcW) * calcDpi);
  const calcPxH = Math.round(toInches(calcH) * calcDpi);
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(Math.max(1, calcPxW), Math.max(1, calcPxH));
  const aspectRatioLabel = `${Math.round(calcPxW / d)}:${Math.round(calcPxH / d)}`;

  const activeMeta = IMAGE_TOOLS_LIST.find((t) => t.id === activeTool) || IMAGE_TOOLS_LIST[0];

  return (
    <ToolHubShell
      hub={PLATFORM_HUBS.image}
      h1="Free Exam Photo, Signature & Image Tools"
      subtitle="Resize exam photos, clean signatures, compress images to a target KB, crop aspect ratios, and convert JPG, PNG, and WebP privately inside your browser."
      instructions={[
        'Select one of the 8 image tools from the category bar above.',
        'Upload your photo or signature (JPG, PNG, or WebP up to 15 MB).',
        'Verify your exam notification requirements and adjust width, height, format, or target KB.',
        'Compare the before/after dimensions and file size, then download immediately.',
      ]}
      notice={
        <div className="rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-teal-900">
          <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
          <span>
            <strong>Private Local Processing:</strong> Images are edited strictly inside your
            browser. Starter exam presets are editable examples — always confirm exact dimensions
            and KB limits from your official exam notification.
          </span>
        </div>
      }
      faqs={IMAGE_TOOLS_FAQS}
      relatedLinks={[
        PDF_TOOLS_LIST[5],
        PDF_TOOLS_LIST[0],
        STUDENT_TOOLS_LIST[7],
        TEACHER_TOOLS_LIST[0],
      ]}
      onNavigate={onNavigate}
      mobileTools={IMAGE_TOOLS_LIST}
      activeToolId={activeTool}
      onSelectMobileTool={(id) => switchTool(id as ImageToolId)}
    >
      <div className="space-y-6">
        {/* Tool Selector */}
        <div className="hidden grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 md:grid">
          {IMAGE_TOOLS_LIST.map((tool) => {
            const Icon = TOOL_ICONS[tool.id as ImageToolId];
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={active}
                onClick={() => switchTool(tool.id as ImageToolId)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 min-h-[72px] ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-teal-300 hover:bg-teal-50/40'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-teal-700'}`} />
                <span className="text-[11px] sm:text-xs font-bold leading-tight">{tool.title}</span>
              </button>
            );
          })}
        </div>

        {/* Workspace Card */}
        <div ref={workspaceRef} className="ow-card p-5 sm:p-7 space-y-5 scroll-mt-20">
          <div className="border-b border-slate-200 pb-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">{activeMeta.title}</h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{activeMeta.shortDesc}</p>
          </div>

          {activeTool === 'dimensions-calc' ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Unit</label>
                  <select
                    value={calcUnit}
                    onChange={(e) => setCalcUnit(e.target.value as 'cm' | 'mm' | 'in')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="cm">Centimetres (cm)</option>
                    <option value="mm">Millimetres (mm)</option>
                    <option value="in">Inches (in)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Width ({calcUnit})</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={calcW}
                    onChange={(e) => setCalcW(Number(e.target.value) || 0.1)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Height ({calcUnit})</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={calcH}
                    onChange={(e) => setCalcH(Number(e.target.value) || 0.1)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">DPI / PPI</label>
                  <input
                    type="number"
                    min="72"
                    max="1200"
                    value={calcDpi}
                    onChange={(e) => setCalcDpi(Math.max(72, Number(e.target.value) || 300))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-teal-50 border border-teal-200">
                  <div className="text-xs font-bold text-teal-800 uppercase">Required Pixels</div>
                  <div className="text-2xl font-extrabold text-slate-900 font-mono mt-1">
                    {calcPxW} × {calcPxH} px
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-bold text-slate-600 uppercase">Aspect Ratio</div>
                  <div className="text-2xl font-extrabold text-slate-900 font-mono mt-1">
                    {aspectRatioLabel}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-bold text-slate-600 uppercase">Total Megapixels</div>
                  <div className="text-2xl font-extrabold text-slate-900 font-mono mt-1">
                    {((calcPxW * calcPxH) / 1_000_000).toFixed(2)} MP
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Upload area */}
              <label className="block rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 hover:border-teal-400 hover:bg-teal-50/30 p-6 text-center cursor-pointer transition-colors">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void handleFile(f);
                      e.target.value = '';
                    }
                  }}
                />
                <FileUp className="w-7 h-7 text-teal-700 mx-auto mb-2" />
                <div className="text-sm font-bold text-slate-900">
                  {loaded ? `Loaded: ${loaded.name}` : 'Click to choose an image (JPG, PNG, or WebP)'}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Max {formatFileSize(MAX_IMAGE_BYTES)} • Processed locally, zero uploads
                </p>
              </label>

              {/* Editable presets for Photo / Signature */}
              {activeTool === 'photo-resizer' && (
                <div className="flex flex-wrap gap-2">
                  {EDITABLE_PHOTO_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setLockAspect(false);
                        setWidth(p.w);
                        setHeight(p.h);
                        setTargetKbEnabled(true);
                        setTargetKb(p.kb);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:border-teal-400 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
              {activeTool === 'signature-resizer' && (
                <div className="flex flex-wrap gap-2">
                  {EDITABLE_SIGN_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setLockAspect(false);
                        setWidth(p.w);
                        setHeight(p.h);
                        setTargetKbEnabled(true);
                        setTargetKb(p.kb);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:border-teal-400 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Controls Grid */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {(activeTool === 'photo-resizer' ||
                  activeTool === 'signature-resizer' ||
                  activeTool === 'compressor') && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Width (px)</label>
                      <input
                        type="number"
                        min={1}
                        max={8000}
                        value={width}
                        onChange={(e) => handleWidthChange(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                        <span>Height (px)</span>
                        <button
                          type="button"
                          onClick={() => setLockAspect((v) => !v)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 cursor-pointer"
                        >
                          {lockAspect ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          {lockAspect ? 'Locked' : 'Free'}
                        </button>
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={8000}
                        value={height}
                        onChange={(e) => handleHeightChange(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                      />
                    </div>
                  </>
                )}

                {activeTool === 'cropper' && (
                  <div className={`col-span-full space-y-3 ${!loaded ? 'opacity-60' : ''}`}>
                    {!loaded && (
                      <p className="text-xs font-semibold text-slate-500">
                        Upload an image first to enable aspect presets and crop sliders.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {[
                        ['1:1', 1, 1],
                        ['3.5:4.5', 3.5, 4.5],
                        ['4:3', 4, 3],
                        ['16:9', 16, 9],
                        ['3:1 (Sign)', 3, 1],
                      ].map(([label, rw, rh]) => (
                        <button
                          key={String(label)}
                          type="button"
                          disabled={!loaded}
                          onClick={() => applyAspectCrop(Number(rw), Number(rh))}
                          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-teal-400 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed text-xs font-bold cursor-pointer"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-bold text-slate-700">
                      <label>
                        X Offset ({cropX}%)
                        <input
                          type="range"
                          disabled={!loaded}
                          min={0}
                          max={Math.max(0, 100 - cropW)}
                          value={cropX}
                          onChange={(e) => setCropX(Number(e.target.value))}
                          className="w-full accent-teal-700 disabled:cursor-not-allowed"
                        />
                      </label>
                      <label>
                        Y Offset ({cropY}%)
                        <input
                          type="range"
                          disabled={!loaded}
                          min={0}
                          max={Math.max(0, 100 - cropH)}
                          value={cropY}
                          onChange={(e) => setCropY(Number(e.target.value))}
                          className="w-full accent-teal-700 disabled:cursor-not-allowed"
                        />
                      </label>
                      <label>
                        Width ({cropW}%)
                        <input
                          type="range"
                          disabled={!loaded}
                          min={10}
                          max={100 - cropX}
                          value={cropW}
                          onChange={(e) => setCropW(Number(e.target.value))}
                          className="w-full accent-teal-700 disabled:cursor-not-allowed"
                        />
                      </label>
                      <label>
                        Height ({cropH}%)
                        <input
                          type="range"
                          disabled={!loaded}
                          min={10}
                          max={100 - cropY}
                          value={cropH}
                          onChange={(e) => setCropH(Number(e.target.value))}
                          className="w-full accent-teal-700 disabled:cursor-not-allowed"
                        />
                      </label>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Output Format</label>
                  <select
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value as OutputImageFormat)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="image/jpeg">JPG (Smallest photos)</option>
                    <option value="image/png">PNG (Lossless)</option>
                    <option value="image/webp">WebP (Modern web)</option>
                  </select>
                </div>

                <div>
                  <label className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1">
                    <span>Target Size (KB)</span>
                    <input
                      type="checkbox"
                      checked={targetKbEnabled}
                      onChange={(e) => setTargetKbEnabled(e.target.checked)}
                      className="accent-teal-700"
                    />
                  </label>
                  {targetKbEnabled ? (
                    <div className="space-y-1">
                      <input
                        type="number"
                        min={5}
                        max={5000}
                        step="any"
                        value={targetKbInput}
                        onChange={(e) => setTargetKbInput(e.target.value)}
                        aria-invalid={Boolean(targetKbError)}
                        placeholder="5–5000"
                        className={`w-full px-3 py-2 rounded-lg border bg-white text-sm ${
                          targetKbError ? 'border-rose-400 focus:outline-rose-500' : 'border-slate-300'
                        }`}
                      />
                      <p
                        className={`text-[11px] leading-snug ${
                          targetKbError ? 'text-rose-700 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {targetKbError || 'Allowed range: 5–5000 KB'}
                      </p>
                    </div>
                  ) : (
                    <div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        disabled={outputFormat === 'image/png'}
                        value={quality}
                        onChange={(e) => setQuality(Number(e.target.value))}
                        className="w-full accent-teal-700"
                      />
                      <span className="text-[11px] text-slate-500">
                        {outputFormat === 'image/png'
                          ? 'Lossless PNG'
                          : `Quality: ${Math.round(quality * 100)}%`}
                      </span>
                    </div>
                  )}
                </div>

                {activeTool === 'signature-resizer' && (
                  <div className="col-span-full flex flex-wrap items-center gap-5 pt-2 border-t border-slate-200 text-xs font-bold text-slate-700">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grayscale}
                        onChange={(e) => setGrayscale(e.target.checked)}
                        className="accent-teal-700"
                      />
                      Grayscale ink look
                    </label>
                    <label className="flex items-center gap-2">
                      Contrast ({contrast}%)
                      <input
                        type="range"
                        min={80}
                        max={220}
                        value={contrast}
                        onChange={(e) => setContrast(Number(e.target.value))}
                        className="accent-teal-700"
                      />
                    </label>
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start gap-2 text-xs sm:text-sm text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy || !loaded}
                onClick={() => void runProcess()}
                className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer min-h-[44px]"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Process Image</span>
              </button>

              {/* Before / After Preview */}
              {(loaded || result) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {loaded && (
                    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700 flex justify-between">
                        <span>Original</span>
                        <span className="font-mono">
                          {loaded.width}×{loaded.height}px • {formatFileSize(loaded.sizeBytes)}
                        </span>
                      </div>
                      <div className="relative flex items-center justify-center bg-slate-100 p-4 min-h-[220px]">
                        <div className="relative inline-block">
                          <img
                            src={loaded.url}
                            alt="Original uploaded preview"
                            className="max-h-60 object-contain rounded"
                          />
                          {activeTool === 'cropper' && (
                            <div
                              className="absolute border-2 border-teal-500 bg-teal-500/15 pointer-events-none"
                              style={{
                                left: `${cropX}%`,
                                top: `${cropY}%`,
                                width: `${cropW}%`,
                                height: `${cropH}%`,
                              }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {result && (
                    <div className="rounded-xl border border-teal-300 bg-white overflow-hidden">
                      <div className="px-3.5 py-2 bg-teal-50 border-b border-teal-200 text-xs font-bold text-teal-900 flex justify-between">
                        <span>Processed Output</span>
                        <span className="font-mono">
                          {result.width}×{result.height}px • {formatFileSize(result.sizeBytes)}
                        </span>
                      </div>
                      <div className="flex items-center justify-center bg-slate-100 p-4 min-h-[220px]">
                        <img
                          src={result.url}
                          alt="Processed image preview"
                          className="max-h-60 object-contain rounded"
                        />
                      </div>
                      <div className="p-3.5 space-y-2 border-t border-slate-200">
                        {result.note && (
                          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                            {result.note}
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-slate-500 truncate">{result.fileName}</span>
                          <button
                            type="button"
                            onClick={() => downloadImageBlob(result.blob, result.fileName)}
                            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ToolHubShell>
  );
};
