import { testPassPriceTextLabel } from '../../lib/testPassOffer';
import React, { useMemo, useState } from 'react';
import { ArrowRight, Play, Sparkles, X } from 'lucide-react';
import { trackOMREvent } from '../../utils/analytics';
import { findFreeDemoManifestPaper } from '../../utils/manifestPaper';
import { getRequiredPassPlanClient } from '../../utils/testPassAccess';
import { isAndroidApp } from '../../utils/appContext';

interface ResultNextStepsCardProps {
  /** Exam ka naam, jaise 'CTET' */
  examName: string;
  /** Manifest me demo dhundhne ke liye; na ho to PYQ hub link jata hai */
  examSlug?: string;
  /** Abhi wala paper slug — demo me wahi dobara na dikhe */
  excludeSlug?: string;
  /** Result kis mode ka hai — demo dusre mode ka pehle dikhta hai */
  mode?: 'pyq' | 'cbt' | 'omr';
  source: string;
  onNavigate: (route: string) => void;
}

/**
 * Result ke baad ka conversion card: pehle usi exam ka FREE demo paper
 * (practice), fir Test Pass. Student ko tang nahi karta — band karne ka
 * option hai, popup nahi hai, scorecard ke neeche inline hai.
 */
export const ResultNextStepsCard: React.FC<ResultNextStepsCardProps> = ({
  examName,
  examSlug,
  excludeSlug,
  mode = 'omr',
  source,
  onNavigate,
}) => {
  const [dismissed, setDismissed] = useState(false);
  const demo = useMemo(
    () =>
      examSlug
        ? findFreeDemoManifestPaper(examSlug, mode === 'cbt' ? 'pyq' : 'cbt', excludeSlug)
        : null,
    [examSlug, mode, excludeSlug]
  );
  const planLabel =
    getRequiredPassPlanClient({ examSlug: examSlug || '' }) === 'teaching'
      ? `Teaching Pass ${testPassPriceTextLabel('teaching')}`
      : `All Govt Pass ${testPassPriceTextLabel('all-govt')}`;

  if (dismissed) return null;

  const demoRoute = demo ? demo.routeKey : 'pyq';
  const demoHref = demo ? demo.path : '/pyq';

  return (
    <section
      aria-label="Agla practice step"
      className="ow-card border-emerald-200 bg-emerald-50/60 p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
            {examName} ki practice jaari rakhein — pehle free demo
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
            {demo
              ? `Ek free demo paper bina payment ke milega (free registration ke baad): ${demo.title}`
              : 'Previous year papers ka ek demo paper free registration ke baad bina payment ke milega.'}{' '}
            {!isAndroidApp() && <>Pasand aaye to baaki live papers {planLabel} (6 months, one-time) se khulte hain.</>}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Ye sujhav band karein"
          className="p-1.5 -mr-1 -mt-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a
          href={demoHref}
          onClick={(e) => {
            trackOMREvent('free_demo_cta_clicked', {
              source,
              exam_slug: examSlug,
              paper_slug: demo?.slug,
              target_route: demoRoute,
            });
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              onNavigate(demoRoute);
            }
          }}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-bold transition-colors"
        >
          <Play className="w-3.5 h-3.5 shrink-0" />
          Free demo paper practice karein
        </a>
        {!isAndroidApp() && (
        <a
          href="/test-pass"
          onClick={(e) => {
            trackOMREvent('test_pass_cta_clicked', {
              source,
              exam_slug: examSlug,
              target_route: 'test-pass',
            });
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              onNavigate('test-pass');
            }
          }}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 text-xs sm:text-sm font-bold transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          Test Pass dekhein — {planLabel}
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </a>
        )}
      </div>
    </section>
  );
};
