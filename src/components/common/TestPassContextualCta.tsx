import { isTestPassOfferActive } from '../../lib/testPassOffer';
import React, { useEffect, useRef } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { trackOMREvent } from '../../utils/analytics';
import { isAndroidApp } from '../../utils/appContext';

interface TestPassContextualCtaProps {
  /** Exam ya page ka naam, jaise 'CTET' ya 'OMR Sheet PDF' */
  examName: string;
  /** Sahi plan label — Teaching exams ₹149, baaki All Govt ₹299 */
  planLabel: string;
  /** GA4 source, jaise 'ctet_guide' */
  source: string;
  onNavigate: (route: string) => void;
}

/**
 * Contextual internal link to /test-pass for high-traffic SEO pages.
 * Sirf live-paper exams par lagta hai; copy honest hai — Key-Only
 * papers me question text nahi milta, ye pehle se saaf likha hai.
 */
export const TestPassContextualCta: React.FC<TestPassContextualCtaProps> = ({
  examName,
  planLabel: rawPlanLabel,
  source,
  onNavigate,
}) => {
  if (isAndroidApp()) return null;
  // Call site regular price likhte hain; offer window me yahi label badal jata hai.
  const sectionRef = useRef<HTMLElement | null>(null);
  const sampleViewedRef = useRef(false);
  // Funnel step 1: card asal me screen par aaye tabhi sample_viewed (ek baar).
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || sampleViewedRef.current) return;
    const fire = () => {
      if (sampleViewedRef.current) return;
      sampleViewedRef.current = true;
      trackOMREvent('sample_viewed', { source, item_id: 'test_pass', item_name: 'Test Pass' });
    };
    if (typeof IntersectionObserver === 'undefined') { fire(); return; }
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((entry) => entry.isIntersecting)) { fire(); observer.disconnect(); } },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [source]);
  const planLabel = isTestPassOfferActive()
    ? rawPlanLabel
        .replace('₹149', '₹99, offer 1–3 Jan (regular ₹149)')
        .replace('₹299', '₹199, offer 1–3 Jan (regular ₹299)')
    : rawPlanLabel;
  return (
  <section
    ref={sectionRef}
    aria-label={`${examName} Test Pass`}
    className="ow-card bg-amber-50/70 border-amber-200/80 p-6 sm:p-8 space-y-3"
  >
    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
      <Sparkles className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
      {examName} PYQ Papers — Digital OMR + CBT Practice
    </h2>
    <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
      Blank sheet ke saath-saath {examName} ke live previous year papers bhi OMRWallah par
      hain. Ek demo paper free registration ke baad free hai, baaki live papers Test Pass
      ({planLabel}, 6 months, one-time payment) se unlock hote hain — PDF + Digital OMR +
      CBT ke saath. Saaf baat: Key-Only papers me Answer Key + OMR Sheet milti hai,
      question text shamil nahi hota — kharidne se pehle paper card ka label dekhein.
    </p>
    <a
      href="/test-pass"
      onClick={(e) => {
        trackOMREvent('test_pass_cta_clicked', { source });
        trackOMREvent('product_cta_clicked', { source, item_id: 'test_pass', item_name: 'Test Pass', target_route: 'test-pass' });
        if (!e.ctrlKey && !e.metaKey && e.button === 0) {
          e.preventDefault();
          onNavigate('test-pass');
        }
      }}
      className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm rounded-xl transition shadow-xs"
    >
      Test Pass Dekhein — {planLabel}
      <ArrowRight className="w-4 h-4" aria-hidden="true" />
    </a>
  </section>
  );
};
