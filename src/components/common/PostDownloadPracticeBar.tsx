import React, { useEffect, useState } from 'react';
import { ArrowRight, FileUp, Play, X } from 'lucide-react';
import {
  PDF_DOWNLOADED_EVENT,
  PostDownloadRecommendation,
} from '../../utils/postDownloadBanner';
import { PracticeLaunchConfig } from '../../types/omr';
import { trackOMREvent } from '../../utils/analytics';
import { testPassPriceLabel } from '../../lib/testPassOffer';
import { isAndroidApp } from '../../utils/appContext';

interface PostDownloadPracticeBarProps {
  currentRoute: string;
  onStartPractice: (preset: PracticeLaunchConfig) => void;
  onNavigate: (route: string) => void;
}

/** Routes that already render an inline post-download banner or are active exam/editor modes. */
// Sirf active practice me chhupao. Home / PDF pages par bhi dikhega —
// wahi sabse zyada download hote hain (inline banner static download par
// hai, ye bar generated/template download par aata hai, double nahi hota).
const SUPPRESSED_ROUTES = new Set(['practice']);

export const PostDownloadPracticeBar: React.FC<PostDownloadPracticeBarProps> = ({
  currentRoute,
  onStartPractice,
  onNavigate,
}) => {
  const [rec, setRec] = useState<PostDownloadRecommendation | null>(null);

  useEffect(() => {
    const handleDownloaded = (event: Event) => {
      const customEvent = event as CustomEvent<PostDownloadRecommendation>;
      if (customEvent.detail && customEvent.detail.questionsCount > 0) {
        setRec(customEvent.detail);
      }
    };
    window.addEventListener(PDF_DOWNLOADED_EVENT, handleDownloaded);
    return () => window.removeEventListener(PDF_DOWNLOADED_EVENT, handleDownloaded);
  }, []);

  // Funnel step 1: post-download card dikha = sample_viewed (har download par ek baar).
  useEffect(() => {
    if (rec) {
      trackOMREvent('sample_viewed', {
        source: 'post_download',
        source_page: rec.sourcePage,
        item_id: 'test_pass',
        item_name: 'Test Pass',
        exam_type: rec.examType,
        question_count: rec.questionsCount,
      });
    }
  }, [rec]);

  // Automatically clear when navigating into an active practice view or local PDF practice
  useEffect(() => {
    if (
      currentRoute === 'practice' ||
      currentRoute === 'pyq/local-practice' ||
      currentRoute.startsWith('cbt/') ||
      currentRoute.startsWith('mock-tests/')
    ) {
      setRec(null);
    }
  }, [currentRoute]);

  if (isAndroidApp() || !rec || SUPPRESSED_ROUTES.has(currentRoute)) {
    return null;
  }

  const handlePracticeClick = () => {
    trackOMREvent('post_download_practice_clicked', {
      template_id: rec.id,
      exam_type: rec.examType,
      question_count: rec.questionsCount,
      options_count: rec.optionsCount,
      duration_minutes: rec.durationMinutes,
      source_page: rec.sourcePage,
      target_route: 'practice',
    });
    const preset: PracticeLaunchConfig = {
      id: rec.id,
      name: rec.name,
      questionsCount: rec.questionsCount,
      durationMinutes: rec.durationMinutes,
      optionsCount: rec.optionsCount,
      sections: rec.sections,
      examType: rec.examType,
    };
    setRec(null);
    onStartPractice(preset);
  };

  const handleUploadClick = () => {
    trackOMREvent('local_practice_cta_clicked', {
      source: 'post_download_bar',
      source_page: rec.sourcePage,
      question_count: rec.questionsCount,
      target_route: 'pyq/local-practice',
    });
    setRec(null);
    onNavigate('pyq/local-practice');
  };

  const handleTestPassClick = () => {
    trackOMREvent('product_cta_clicked', {
      source: 'post_download',
      source_page: rec.sourcePage,
      item_id: 'test_pass',
      item_name: 'Test Pass',
      question_count: rec.questionsCount,
      target_route: 'test-pass',
    });
    trackOMREvent('test_pass_cta_clicked', {
      source: 'post_download',
      source_page: rec.sourcePage,
      question_count: rec.questionsCount,
      target_route: 'test-pass',
    });
    setRec(null);
    onNavigate('test-pass');
  };

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Practice online recommendation after PDF download"
      className="no-print fixed bottom-[68px] md:bottom-4 inset-x-3 md:inset-x-auto md:right-4 md:w-[420px] z-40 rounded-2xl bg-white border border-emerald-300 shadow-lg p-3.5 sm:p-4 text-slate-900"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-emerald-900 leading-snug">
            Your OMR sheet is ready! ({rec.questionsCount}Q)
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
            Ab isi format me online practice karein — bina print kiye, timer, digital OMR bubbles aur instant scorecard ke saath.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRec(null)}
          aria-label="Dismiss practice suggestion"
          className="p-1.5 -mr-1 -mt-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handlePracticeClick}
          className="flex-1 min-w-[160px] min-h-[40px] px-3.5 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
        >
          <Play className="w-3.5 h-3.5 shrink-0" />
          <span>{`Start free practice (${rec.questionsCount}Q) →`}</span>
        </button>
        <a
          href="/pyq/local-practice"
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              handleUploadClick();
            }
          }}
          className="flex-1 min-w-[160px] min-h-[40px] px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-[#047857] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <FileUp className="w-3.5 h-3.5 shrink-0" />
          <span>Upload Your Own Paper</span>
        </a>
        <a
          href="/test-pass"
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              handleTestPassClick();
            }
          }}
          className="flex-1 min-w-[160px] max-w-full min-h-[40px] px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <span>Test Pass {testPassPriceLabel('teaching')} se — Live PYQ Papers</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </a>
      </div>
    </aside>
  );
};
