import React, { useEffect } from 'react';
import { OMRConfig } from '../../types/omr';
import { OMRSheetRenderer } from './OMRSheetRenderer';
import {
  X,
  Download,
  Printer,
  ArrowRight,
  CheckCircle2,
  Play,
  Loader2,
} from 'lucide-react';

interface TemplatePreviewModalProps {
  title: string;
  subtitle?: string;
  config: OMRConfig | null;
  isDownloading?: boolean;
  onClose: () => void;
  onDownloadPdf?: () => void;
  onCustomize?: () => void;
  onStartPractice?: () => void;
  unofficialNote?: string;
}

export const TemplatePreviewModal: React.FC<TemplatePreviewModalProps> = ({
  title,
  subtitle,
  config,
  isDownloading = false,
  onClose,
  onDownloadPdf,
  onCustomize,
  onStartPractice,
  unofficialNote,
}) => {
  useEffect(() => {
    if (!config) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [config, onClose]);

  if (!config) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="omr-preview-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="min-w-0">
            <h2
              id="omr-preview-modal-title"
              className="text-sm sm:text-base font-black text-slate-900 truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onDownloadPdf && (
              <button
                type="button"
                disabled={isDownloading}
                onClick={onDownloadPdf}
                className="px-3.5 py-2 bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                {isDownloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{isDownloading ? 'Generating PDF...' : 'Download A4 PDF'}</span>
              </button>
            )}
            {onStartPractice && (
              <button
                type="button"
                onClick={onStartPractice}
                className="px-3.5 py-2 bg-[#1E1B4B] hover:bg-[#312E81] text-white font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Start Online Practice</span>
              </button>
            )}
            {onCustomize && (
              <button
                type="button"
                onClick={onCustomize}
                className="px-3 py-2 bg-white hover:bg-indigo-50/70 text-[#1E1B4B] border border-slate-300 hover:border-indigo-300 font-bold text-xs rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>Customize</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Rendered Full A4 Sheet */}
        <div className="flex-1 overflow-auto bg-slate-200/80 p-4 sm:p-6 flex justify-center">
          <div className="inline-block">
            <OMRSheetRenderer config={config} interactive={false} scale={0.76} />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1 font-semibold text-[#1E1B4B]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Black &amp; White A4 Print Ready</span>
            </span>
            <span className="hidden sm:flex items-center gap-1">
              <Printer className="w-3.5 h-3.5 text-slate-400" />
              <span>Print at 100% Actual Size (70–80 GSM)</span>
            </span>
            {unofficialNote && (
              <span className="text-[11px] text-amber-800 font-semibold">
                {unofficialNote}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-600 hover:text-slate-900 font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
