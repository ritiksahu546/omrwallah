import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Save,
  Download,
  Printer,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sparkles,
  Sliders,
  Type,
  Layout,
  FileText,
  HelpCircle,
  Settings,
  Eye,
  RotateCcw,
  Check,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { OMRConfig } from '../types/omr';
import { DEFAULT_OMR_CONFIG, TEMPLATES_DATA, getTodayFormattedDate } from '../data/templates';
import { OMRSheetRenderer } from '../components/omr/OMRSheetRenderer';
import { CreatorHelpfulGuide } from '../components/omr/CreatorHelpfulGuide';
import { OMREditorBasicTab } from '../components/omr/OMREditorBasicTab';
import { OMREditorHeaderTab } from '../components/omr/OMREditorHeaderTab';
import { OMREditorFieldsTab } from '../components/omr/OMREditorFieldsTab';
import { OMREditorDesignTab } from '../components/omr/OMREditorDesignTab';
import { OMREditorPageTab } from '../components/omr/OMREditorPageTab';
import { OMREditorInstructionsTab } from '../components/omr/OMREditorInstructionsTab';
import { OMREditorAdvancedTab } from '../components/omr/OMREditorAdvancedTab';
import { checkUnsupportedOptionLabels, downloadOMRVectorPdf, printOMRSheet } from '../utils/pdfGenerator';
import { notifyPdfDownloaded } from '../utils/postDownloadBanner';
import { computeOMRLayout } from '../utils/omrLayoutEngine';
import { trackOMREvent } from '../utils/analytics';
import { generateUniqueSheetId, isSharedStaticSheetId } from '../services/omrFirebaseService';

interface OMRCreatorPageProps {
  initialConfig?: OMRConfig;
  onSaveSheet: (config: OMRConfig) => void | Promise<OMRConfig | void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
}

export const OMRCreatorPage: React.FC<OMRCreatorPageProps> = ({
  initialConfig,
  onSaveSheet,
  showToast,
  onNavigate,
  onSelectTemplate,
}) => {
  const [config, setConfig] = useState<OMRConfig>(() => {
    const base = initialConfig || {
      ...DEFAULT_OMR_CONFIG,
      header: {
        ...DEFAULT_OMR_CONFIG.header,
        date: getTodayFormattedDate(),
      },
    };
    return isSharedStaticSheetId(base.id)
      ? { ...base, id: generateUniqueSheetId() }
      : base;
  });
  const [activeTab, setActiveTab] = useState<'basic' | 'fields' | 'design' | 'page' | 'header' | 'instructions' | 'advanced'>('basic');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const tabScrollRef = useRef<HTMLDivElement>(null);

  // Calculate exact scale required to fit width or full page without horizontal overflow
  const calculateFitScale = useCallback((mode: 'width' | 'page' = 'width') => {
    if (scrollContainerRef.current) {
      const containerWidth = scrollContainerRef.current.clientWidth;
      const containerHeight = scrollContainerRef.current.clientHeight;
      const isSmallScreen = window.innerWidth < 1024;
      const padX = isSmallScreen ? 16 : 32;
      const padY = isSmallScreen ? 16 : 32;

      const availW = Math.max(240, containerWidth - padX);
      const availH = Math.max(240, containerHeight - padY);

      // Base unscaled dimensions of A4 at 96 DPI: 794px × 1123px
      const scaleW = Number((availW / 794).toFixed(2));
      const scaleH = Number((availH / 1123).toFixed(2));

      if (mode === 'page') {
        return Math.min(1.0, Math.max(0.2, Math.min(scaleW, scaleH)));
      }
      return Math.min(1.0, Math.max(0.2, scaleW));
    }

    if (typeof window !== 'undefined') {
      if (window.innerWidth < 1024) {
        const availW = window.innerWidth - 24;
        return Math.min(0.55, Math.max(0.25, Number((availW / 794).toFixed(2))));
      } else {
        const availW = window.innerWidth - 450;
        return Math.min(0.85, Math.max(0.4, Number((availW / 794).toFixed(2))));
      }
    }
    return 0.75;
  }, []);

  const [zoomLevel, setZoomLevel] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      if (window.innerWidth < 1024) {
        return Math.min(0.52, Math.max(0.28, Number(((window.innerWidth - 24) / 794).toFixed(2))));
      } else {
        const availW = window.innerWidth - 450;
        return Math.min(0.85, Math.max(0.45, Number((availW / 794).toFixed(2))));
      }
    }
    return 0.75;
  });

  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  // Auto-fit to screen width when preview opens or window resizes
  useEffect(() => {
    const handleAutoFit = () => {
      const fit = calculateFitScale('width');
      setZoomLevel(fit);
    };

    const timer = setTimeout(handleAutoFit, 80);
    window.addEventListener('resize', handleAutoFit);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleAutoFit);
    };
  }, [mobilePreviewOpen, calculateFitScale]);

  const handleConfigUpdate = (updates: Partial<OMRConfig>) => {
    setConfig((prev) => ({
      ...prev,
      ...updates,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSave = async () => {
    const saved = await onSaveSheet(config);
    if (saved && saved.id) {
      setConfig(saved);
    }
    trackOMREvent('omr_created', {
      question_count: config.questionsCount,
      options_count: config.optionsCount,
      source_page: 'creator',
      action_type: 'save',
    });
  };

  const layoutSummary = computeOMRLayout(config);

  const handleDownloadPdf = async () => {
    const labelCheck = checkUnsupportedOptionLabels(config.optionLabels);
    if (labelCheck.unsupported) {
      showToast(labelCheck.message || 'Unsupported option labels for PDF generation.', 'error');
      return;
    }

    setIsDownloadingPdf(true);
    showToast('Generating print-ready vector A4 PDF...', 'info');

    try {
      const success = await downloadOMRVectorPdf(
        config,
        `${config.header.schoolName || 'OMR'}-${config.questionsCount}Q.pdf`
      );

      if (success) {
        trackOMREvent('omr_created', {
          question_count: config.questionsCount,
          options_count: config.optionsCount,
          source_page: 'creator',
          action_type: 'pdf',
        });
        trackOMREvent('pdf_downloaded', {
          question_count: config.questionsCount,
          options_count: config.optionsCount,
          source_page: 'creator',
        });
        notifyPdfDownloaded({
          id: `creator-${config.questionsCount}q-practice`,
          name: `${config.header?.examName || config.header?.schoolName || 'Custom'} ${config.questionsCount}Q Practice`,
          questionsCount: config.questionsCount,
          optionsCount: config.optionsCount,
          sections: config.sections,
          examType: 'custom',
          sourcePage: 'creator',
        });
        showToast(
          layoutSummary.totalPages > 1
            ? `Vector A4 PDF downloaded (${layoutSummary.totalPages} pages)!`
            : 'Vector A4 PDF downloaded successfully!',
          'success'
        );
      } else {
        showToast('Could not generate PDF. Please try the Print option.', 'error');
      }
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handlePrint = () => {
    trackOMREvent('omr_created', {
      question_count: config.questionsCount,
      options_count: config.optionsCount,
      source_page: 'creator',
      action_type: 'print',
    });
    showToast('Opening print dialog...', 'info');
    printOMRSheet();
  };

  const handleReset = () => {
    const now = new Date().toISOString();
    setConfig({
      ...DEFAULT_OMR_CONFIG,
      id: generateUniqueSheetId(),
      header: {
        ...DEFAULT_OMR_CONFIG.header,
        date: getTodayFormattedDate(),
      },
      createdAt: now,
      updatedAt: now,
    });
    showToast('Reset to default configuration', 'info');
  };

  const handleApplyPresetTemplate = (templateId: string) => {
    const tmpl = TEMPLATES_DATA.find((t) => t.id === templateId);
    if (!tmpl) return;
    setConfig({
      ...tmpl.config,
      id: generateUniqueSheetId(),
      header: {
        ...tmpl.config.header,
        date: getTodayFormattedDate(),
      },
      updatedAt: new Date().toISOString(),
    });
    if (onSelectTemplate) {
      onSelectTemplate(templateId);
    }
    trackOMREvent('template_selected', {
      template_id: tmpl.id,
      exam_type: tmpl.examTag || tmpl.category,
      question_count: tmpl.questions,
      options_count: tmpl.options,
      source_page: 'creator_guide_preset',
    });
    showToast(`Loaded ${tmpl.name} into editor`, 'info');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const tabs = [
    { id: 'basic', label: 'Basic' },
    { id: 'fields', label: 'Fields' },
    { id: 'design', label: 'Design' },
    { id: 'page', label: 'Page' },
    { id: 'header', label: 'Header' },
    { id: 'instructions', label: 'Instructions' },
    { id: 'advanced', label: 'Advanced' },
  ];

  return (
    <div className="flex flex-col min-h-full bg-[#F8FAFC]">
      <div className="flex flex-col min-h-[700px] lg:h-[calc(100vh-72px)] bg-slate-100 overflow-hidden">
      
      {/* ================= TOP EDITOR ACTION BAR ================= */}
      <div className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2.5 flex flex-col md:flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 shadow-2xs z-20">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-1.5 px-2.5 min-h-[44px] py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer shrink-0"
            title="Return to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline whitespace-nowrap">Dashboard</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <h1 className="text-sm sm:text-base font-black text-slate-900 tracking-tight whitespace-nowrap">
                OMR Sheet Creator
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 shrink-0">
                Live Editor
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 font-medium hidden sm:block truncate">
              Customize every detail and see instant live preview
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full lg:w-auto lg:justify-end py-0.5 shrink-0">
          
          {/* Mobile Preview Toggle */}
          <button
            type="button"
            onClick={() => setMobilePreviewOpen(!mobilePreviewOpen)}
            className="lg:hidden min-h-[40px] px-3 min-h-[44px] py-1.5 text-xs font-extrabold bg-indigo-50 hover:bg-indigo-100 text-[#1E1B4B] border border-indigo-200 rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5 text-[#1E1B4B]" />
            <span>{mobilePreviewOpen ? 'Customize' : 'Preview'}</span>
          </button>

          {/* Templates Link */}
          <a
            href="https://omrwallah.in/templates"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onNavigate('templates');
              }
            }}
            title="Browse Ready OMR Templates"
            className="px-2.5 sm:px-3 min-h-[44px] py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Layout className="w-3.5 h-3.5 text-[#1E1B4B]" />
            <span className="hidden sm:inline">Templates</span>
          </a>

          {/* Reset button */}
          <button
            type="button"
            onClick={handleReset}
            title="Reset to default"
            className="grid min-h-[44px] min-w-[44px] place-items-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {/* Save */}
          <button
            type="button"
            onClick={handleSave}
            title="Save Sheet"
            className="px-2.5 sm:px-3 min-h-[44px] py-1.5 text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg shadow-xs transition-colors flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-slate-600" />
            <span>Save</span>
          </button>

          {/* Download PDF */}
          <button
            type="button"
            disabled={isDownloadingPdf}
            onClick={handleDownloadPdf}
            className="px-3 sm:px-4 min-h-[44px] py-1.5 text-xs font-extrabold bg-[#C2410C] hover:bg-[#9A3412] text-white rounded-lg shadow-xs transition-all flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{isDownloadingPdf ? 'Generating...' : 'Download PDF'}</span>
          </button>

          {/* Print OMR */}
          <button
            type="button"
            onClick={handlePrint}
            title="Print OMR"
            className="px-2.5 sm:px-3.5 min-h-[44px] py-1.5 text-xs font-bold bg-[#1E1B4B] hover:bg-[#312E81] text-white rounded-lg shadow-xs transition-colors flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* ================= MAIN 2-PANE WORKSPACE ================= */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* LEFT CONTROLS PANEL */}
        <div
          className={`w-full lg:w-[420px] bg-white border-r border-slate-200 flex flex-col flex-shrink-0 z-10 ${
            mobilePreviewOpen ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Tabs Navigation Header with visible scroll arrows & fade affordance */}
          <div className="relative flex items-center border-b border-slate-200 bg-slate-50/90">
            <button
              type="button"
              aria-label="Scroll settings tabs left"
              onClick={() => tabScrollRef.current?.scrollBy({ left: -140, behavior: 'smooth' })}
              className="shrink-0 w-9 h-10 flex items-center justify-center text-slate-500 hover:text-[#1E1B4B] hover:bg-white border-r border-slate-200 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="relative flex-1 min-w-0">
              <div
                ref={tabScrollRef}
                role="tablist"
                aria-label="OMR sheet settings sections"
                className="flex items-center overflow-x-auto p-1.5 pr-6 gap-1 scrollbar-none overscroll-x-contain touch-pan-x"
              >
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={(e) => {
                      setActiveTab(tab.id as any);
                      e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                    }}
                    className={`min-h-[38px] px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                      activeTab === tab.id
                        ? 'bg-white text-[#1E1B4B] shadow-xs border border-indigo-200/80 font-black'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-slate-50 to-transparent"
              />
            </div>
            <button
              type="button"
              aria-label="Scroll settings tabs right"
              onClick={() => tabScrollRef.current?.scrollBy({ left: 140, behavior: 'smooth' })}
              className="shrink-0 w-9 h-10 flex items-center justify-center text-slate-500 hover:text-[#1E1B4B] hover:bg-white border-l border-slate-200 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Active Sub-tab Content Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 pb-28 lg:pb-6">
            {activeTab === 'basic' && (
              <OMREditorBasicTab config={config} onChange={handleConfigUpdate} />
            )}
            {activeTab === 'fields' && (
              <OMREditorFieldsTab config={config} onChange={handleConfigUpdate} />
            )}
            {activeTab === 'design' && (
              <OMREditorDesignTab config={config} onChange={handleConfigUpdate} />
            )}
            {activeTab === 'page' && (
              <OMREditorPageTab config={config} onChange={handleConfigUpdate} />
            )}
            {activeTab === 'header' && (
              <OMREditorHeaderTab config={config} onChange={handleConfigUpdate} />
            )}
            {activeTab === 'instructions' && (
              <OMREditorInstructionsTab config={config} onChange={handleConfigUpdate} />
            )}
            {activeTab === 'advanced' && (
              <OMREditorAdvancedTab config={config} onChange={handleConfigUpdate} />
            )}
          </div>
        </div>

        {/* CENTER LIVE A4 CANVAS PREVIEW (Heart of OMR Creator) */}
        <div
          className={`flex-1 flex flex-col bg-[#eef1f6] overflow-hidden ${
            mobilePreviewOpen ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Canvas Top Bar: Zoom Controls */}
          <div className="bg-white/80 backdrop-blur-xs border-b border-slate-300 px-3 sm:px-4 py-2 flex items-center justify-between text-xs text-slate-700">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="font-extrabold text-slate-900 flex items-center gap-1.5 shrink-0">
                <FileText className="w-4 h-4 text-[#1E1B4B]" />
                <span className="text-[11px] sm:text-xs font-bold">Live Preview</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white">B&amp;W print-ready</span>
              </span>
              <span className="text-[10px] text-slate-500 hidden sm:inline">
                • A4 (210 × 297 mm) • {layoutSummary.columnsCount} Col{layoutSummary.columnsCount > 1 ? 's' : ''} • {layoutSummary.totalPages} {layoutSummary.totalPages > 1 ? 'Pages' : 'Page'}
              </span>
            </div>

            {/* Zoom tool buttons */}
            <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5 sm:p-1 border border-slate-300 shrink-0">
              <button
                type="button"
                aria-label="Zoom out preview"
                onClick={() => setZoomLevel((prev) => Math.max(0.2, Number((prev - 0.05).toFixed(2))))}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded text-slate-700 cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <span className="px-1.5 font-mono font-bold text-[11px] min-w-[38px] text-center">
                {Math.round(zoomLevel * 100)}%
              </span>

              <button
                type="button"
                aria-label="Zoom in preview"
                onClick={() => setZoomLevel((prev) => Math.min(1.5, Number((prev + 0.05).toFixed(2))))}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded text-slate-700 cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setZoomLevel(calculateFitScale('width'))}
                className="min-h-[44px] px-2 py-0.5 text-[10px] font-bold text-[#1E1B4B] bg-white hover:bg-indigo-50 border border-slate-200 rounded cursor-pointer shadow-2xs whitespace-nowrap"
                title="Fit sheet width horizontally to screen without scrolling"
              >
                Fit Width
              </button>

              <button
                type="button"
                onClick={() => setZoomLevel(calculateFitScale('page'))}
                className="min-h-[44px] px-1.5 sm:px-2 py-0.5 text-[10px] font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded cursor-pointer shadow-2xs whitespace-nowrap hidden xs:inline"
                title="Fit whole A4 sheet on screen"
              >
                Full Page
              </button>
            </div>
          </div>

          {/* Canvas Scroll Area */}
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-auto p-2 sm:p-8 flex flex-col items-center justify-start gap-8"
          >
            <div
              className="origin-top transition-transform duration-150 bg-white shadow-[0_2px_18px_rgba(15,23,42,0.18)] [filter:grayscale(1)]"
              style={{ colorScheme: 'light' }}
            >
              <OMRSheetRenderer config={config} scale={zoomLevel} />
            </div>
          </div>

          {/* Mobile Bottom Sticky Bar for easy action */}
          <div className="lg:hidden p-3 pb-20 bg-white border-t border-slate-200 flex gap-2">
            <button
              type="button"
              onClick={() => setMobilePreviewOpen(false)}
              className="flex-1 py-2.5 bg-slate-100 text-slate-800 rounded-xl font-bold text-xs"
            >
              Customize
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex-1 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Download PDF</span>
            </button>
          </div>

        </div>

      </div>
      </div>

      {/* Helpful Step-by-Step Guide, Printing Tips, Real Presets & FAQs (Mobile + Desktop, Hidden in Print) */}
      <CreatorHelpfulGuide
        onNavigate={onNavigate}
        onApplyPresetTemplate={handleApplyPresetTemplate}
      />

    </div>
  );
};
