import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import {
  DEFAULT_HERO_BANNERS,
  HANDWRITTEN_NOTES_BANNER_ID,
  HeroBanner,
  activeHeroBanners,
} from '../../data/heroBanners';
import { loadHeroBanners } from '../../services/heroBannerService';
import { trackOMREvent } from '../../utils/analytics';
import { HeroBannerSlide } from './HeroBannerSlide';

interface MobileHeroCarouselProps {
  onNavigate: (route: string) => void;
  /** Live count line per banner id (homepage catalog se), optional. */
  liveLineFor?: (bannerId: string) => string | null;
  /** Desktop homepage par bada preview layout. */
  desktop?: boolean;
}

const AUTOPLAY_MS = 7000;

/**
 * Mobile homepage hero banner carousel.
 * - 8 unique slide design (HeroBannerSlide, id ke hisaab se),
 *   Handwritten Notes slide hamesha pehli guarantee, New Year Offer
 *   1-3 Jan window me dusri (activeHeroBanners)
 * - 7 sec autoplay, infinite loop, touch swipe, dots (slide ke neeche), pause/play
 * - interaction / page-hidden / reduced-motion par autoplay band
 * - sab slide ek height (min-h fixed), layout shift nahi
 * - H1 sirf pehli slide par (SEO stable), baki heading div
 * - GA4: hero_banner_view sirf pehli + manual (swipe/dot/arrow) view par,
 *   autoplay wali view alag hero_banner_autoplay_view — dono ghule nahi
 */
export const MobileHeroCarousel: React.FC<MobileHeroCarouselProps> = ({ onNavigate, liveLineFor, desktop = false }) => {
  const [banners, setBanners] = useState<HeroBanner[]>(() => activeHeroBanners(DEFAULT_HERO_BANNERS));
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [notesSampleOpen, setNotesSampleOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  // Homepage par mobile + desktop dono carousel mount hote hain, ek
  // CSS se chhupa rehta hai. Chhupa wala event/autoplay nahi bhejega.
  const [isVisible, setIsVisible] = useState(false);
  // Ek banner ka view ek mount me sirf ek baar — initial, autoplay ya
  // manual, jo pehle ho. Pehle manual dobara-dobara aur banners reload
  // (naya object) par initial fir se gin jata tha: 625 view / 24 user.
  const viewedRef = useRef<Set<string>>(new Set());
  const lastChangeRef = useRef<'initial' | 'autoplay' | 'manual'>('initial');
  const resumeTimer = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    loadHeroBanners()
      .then((loaded) => {
        if (alive && loaded.length) {
          setBanners(loaded);
          setIndex(0);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!notesSampleOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotesSampleOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [notesSampleOpen]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const check = () => {
      const rect = el.getBoundingClientRect();
      // Sirf DOM me hona kaafi nahi: screen par dikhna chahiye, warna
      // neeche scroll karne par bhi autoplay + view chalte rehte the.
      const inViewport = rect.bottom > 0 && rect.top < window.innerHeight;
      setIsVisible(rect.width > 0 && rect.height > 0 && el.offsetParent !== null && inViewport);
    };
    check();
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(check) : null;
    observer?.observe(el);
    window.addEventListener('resize', check);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', check);
    };
  }, []);

  const count = banners.length;
  const current = banners[Math.min(index, Math.max(0, count - 1))];

  const goTo = useCallback(
    (next: number, source: 'autoplay' | 'manual' = 'manual') => {
      if (!count) return;
      lastChangeRef.current = source;
      setIndex(((next % count) + count) % count);
    },
    [count]
  );

  // Autoplay
  useEffect(() => {
    if (!isVisible || count <= 1 || paused || userPaused || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      lastChangeRef.current = 'autoplay';
      setIndex((i) => (i + 1) % count);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [isVisible, count, paused, userPaused, reducedMotion, index]);

  // Page hidden par pause
  useEffect(() => {
    const onVis = () => setPaused(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Impression: autoplay aur asli (manual) view alag event me, lekin
  // har banner per mount sirf ek baar — dobara usi slide par aane ya
  // banners list reload hone se view dobara nahi gina jayega.
  const currentId = current?.id;
  useEffect(() => {
    if (!current || !currentId || !isVisible) return;
    if (viewedRef.current.has(currentId)) return;
    viewedRef.current.add(currentId);
    const source = lastChangeRef.current;
    if (source === 'autoplay') {
      trackOMREvent('hero_banner_autoplay_view', {
        banner_id: current.id,
        banner_title: current.heading,
        banner_position: index + 1,
        banner_destination: current.ctaUrl,
        action_type: 'autoplay',
        banner_surface: desktop ? 'desktop' : 'mobile',
      });
      return;
    }
    trackOMREvent('hero_banner_view', {
      banner_id: current.id,
      banner_title: current.heading,
      banner_position: index + 1,
      banner_destination: current.ctaUrl,
      action_type: source,
      banner_surface: desktop ? 'desktop' : 'mobile',
    });
    // current object nahi, currentId: banners reload par naya object
    // aane se wahi banner dobara view nahi gina jayega.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, index, isVisible]);

  const pauseTemporarily = () => {
    setPaused(true);
    if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setPaused(false), 8000);
  };

  const handleSwipe = (deltaX: number) => {
    if (Math.abs(deltaX) < 40) return;
    const direction = deltaX < 0 ? 1 : -1;
    const next = ((index + direction) % count + count) % count;
    goTo(next);
    pauseTemporarily();
    const target = banners[next];
    if (target) {
      trackOMREvent('hero_banner_swipe', {
        banner_id: target.id,
        banner_title: target.heading,
        banner_position: next + 1,
        banner_destination: target.ctaUrl,
        action_type: 'swipe',
      });
    }
  };

  const handleCta = (banner: HeroBanner, position: number) => {
    trackOMREvent('hero_banner_click', {
      banner_id: banner.id,
      banner_title: banner.heading,
      banner_position: position,
      banner_destination: banner.ctaUrl,
    });
    if (banner.id === HANDWRITTEN_NOTES_BANNER_ID) {
      // Notes checkout abhi live nahi — Sample asal notes page kholta hai,
      // nakli payment/route nahi.
      trackOMREvent('sample_viewed', {
        source: desktop ? 'desktop_hero_banner' : 'mobile_hero_banner',
        item_id: 'handwritten_notes',
        item_name: 'Handwritten Notes Sample',
      });
      trackOMREvent('product_cta_clicked', {
        source: desktop ? 'desktop_hero_banner' : 'mobile_hero_banner',
        item_id: 'handwritten_notes',
        item_name: 'Handwritten Notes',
        target_route: 'notes-sample',
      });
      setNotesSampleOpen(true);
      pauseTemporarily();
      return;
    }
    if (/^https:\/\//i.test(banner.ctaUrl)) {
      if (/^\/(?!\/)/.test(banner.ctaUrl) || banner.ctaUrl.startsWith('https://omrwallah.in/')) {
        window.open(banner.ctaUrl, '_blank', 'noopener,noreferrer');
      }
    } else {
      onNavigate(banner.ctaUrl);
    }
  };

  if (!current) return null;

  return (
    <section
      ref={rootRef}
      aria-label="Featured"
      aria-roledescription="carousel"
      className="relative"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        handleSwipe(e.changedTouches[0].clientX - touchStartX.current);
        touchStartX.current = null;
      }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        className={`relative overflow-hidden ${desktop ? 'rounded-[20px] shadow-[0_10px_28px_rgba(20,33,58,0.22)]' : 'rounded-[16px] shadow-[0_10px_26px_rgba(20,33,58,0.22)]'}`}
      >
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{
            transform: `translateX(-${index * 100}%)`,
            transitionDuration: reducedMotion ? '0ms' : undefined,
          }}
        >
          {banners.map((banner, i) => (
            <HeroBannerSlide
              key={banner.id}
              banner={banner}
              desktop={desktop}
              liveLine={liveLineFor?.(banner.id)}
              isFirst={i === 0}
              isActive={i === index}
              loadImage={
                i === index ||
                i === (index + 1) % banners.length ||
                i === (index - 1 + banners.length) % banners.length
              }
              onCta={() => handleCta(banner, i + 1)}
            />
          ))}
        </div>
        {desktop && count > 1 && (
          <>
            <button
              type="button"
              aria-label="Pichhla banner"
              onClick={() => { trackOMREvent('hero_banner_swipe', { action_type: 'arrow_prev', banner_position: ((index - 1 + count) % count) + 1 }); goTo(index - 1); pauseTemporarily(); }}
              className="absolute left-[16px] top-1/2 z-[2] grid h-[44px] w-[44px] -translate-y-1/2 place-items-center rounded-full bg-[#14213a]/[0.28] text-white backdrop-blur-[2px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0b5ed7]"
            >
              <ChevronLeft className="h-[20px] w-[20px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Agla banner"
              onClick={() => { trackOMREvent('hero_banner_swipe', { action_type: 'arrow_next', banner_position: ((index + 1) % count) + 1 }); goTo(index + 1); pauseTemporarily(); }}
              className="absolute right-[16px] top-1/2 z-[2] grid h-[44px] w-[44px] -translate-y-1/2 place-items-center rounded-full bg-[#14213a]/[0.28] text-white backdrop-blur-[2px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0b5ed7]"
            >
              <ChevronRight className="h-[20px] w-[20px]" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {/* Dots + pause/play — slide ke neeche, preview jaisa, CTA se overlap nahi */}
      <div className={`flex items-center gap-[6px] ${desktop ? 'mt-[14px] pl-[4px]' : 'mt-[10px] pl-[2px]'}`}>
        {banners.map((banner, i) => (
          <button
            key={banner.id}
            type="button"
            aria-label={`Banner ${i + 1}: ${banner.heading}`}
            aria-current={i === index}
            onClick={() => {
              if (i !== index) {
                trackOMREvent('hero_banner_swipe', {
                  banner_id: banner.id,
                  banner_title: banner.heading,
                  banner_position: i + 1,
                  banner_destination: banner.ctaUrl,
                  action_type: 'dot',
                });
              }
              goTo(i);
              pauseTemporarily();
            }}
            className={`h-[7px] rounded-full transition-all ${
              i === index ? 'w-[20px] bg-[#0b5ed7]' : 'w-[7px] bg-[#aebdd2]'
            }`}
          />
        ))}
        {count > 1 && (
          <button
            type="button"
            aria-label={userPaused ? 'Banner autoplay chalao' : 'Banner autoplay roko'}
            onClick={() => setUserPaused((p) => !p)}
            className="ml-[2px] grid h-[24px] w-[24px] place-items-center rounded-full text-[#5b6b82] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0b5ed7]"
          >
            {userPaused ? <Play className="h-[13px] w-[13px]" /> : <Pause className="h-[13px] w-[13px]" />}
          </button>
        )}
      </div>

      {notesSampleOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Handwritten Notes sample page"
          className="fixed inset-0 z-[80] grid place-items-center bg-[#0f1e3a]/80 p-4"
          onClick={() => setNotesSampleOpen(false)}
        >
          <div className="relative max-h-full" onClick={(e) => e.stopPropagation()}>
            <img
              src="/images/notes/notes-page.webp"
              alt="CTET Handwritten Notes ka asal sample page"
              width={620}
              height={877}
              className="max-h-[86vh] w-auto rounded-[10px] shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setNotesSampleOpen(false)}
              aria-label="Sample band karein"
              className="absolute -right-2 -top-2 grid h-10 w-10 place-items-center rounded-full bg-white text-[#0f1e3a] shadow-lg transition-transform active:scale-[0.95] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="mt-3 text-center text-[13.5px] font-bold text-white">
              असली sample page · पूरे Notes जल्द आ रहे हैं
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
