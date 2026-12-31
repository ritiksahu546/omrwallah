import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { DEFAULT_HERO_BANNERS, HeroBanner, activeHeroBanners } from '../../data/heroBanners';
import { loadHeroBanners } from '../../services/heroBannerService';
import { trackOMREvent } from '../../utils/analytics';
import { BannerArt } from '../common/RealisticArt';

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
 * - 7 sec autoplay, infinite loop, touch swipe, dots, pause/play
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
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  // Homepage par mobile + desktop dono carousel mount hote hain, ek
  // CSS se chhupa rehta hai. Chhupa wala event/autoplay nahi bhejega.
  const [isVisible, setIsVisible] = useState(false);
  const viewedAutoplayRef = useRef<Set<string>>(new Set());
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
      setIsVisible(rect.width > 0 && rect.height > 0 && el.offsetParent !== null);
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

  // Impression: autoplay aur asli (manual) view alag event me.
  // Autoplay har banner ek baar per mount (spam nahi), manual har baar.
  useEffect(() => {
    if (!current || !isVisible) return;
    const source = lastChangeRef.current;
    if (source === 'autoplay') {
      if (viewedAutoplayRef.current.has(current.id)) return;
      viewedAutoplayRef.current.add(current.id);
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
  }, [current, index, isVisible]);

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
    if (/^https:\/\//i.test(banner.ctaUrl)) {
      window.open(banner.ctaUrl, '_blank', 'noopener,noreferrer');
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
      className={`relative overflow-hidden text-white ${desktop ? 'rounded-[20px] shadow-[0_10px_28px_rgba(23,72,181,0.20)]' : 'rounded-[16px] shadow-[0_8px_20px_rgba(23,72,181,0.22)]'}`}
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
        className="flex transition-transform duration-500 ease-out"
        style={{
          transform: `translateX(-${index * 100}%)`,
          transitionDuration: reducedMotion ? '0ms' : undefined,
        }}
      >
        {banners.map((banner, i) => {
          const liveLine = liveLineFor?.(banner.id);
          const HeadingTag = i === 0 ? 'h1' : 'div';
          return (
            <article
              key={banner.id}
              aria-hidden={i !== index}
              className={desktop ? "relative flex h-[340px] w-full shrink-0 items-center overflow-hidden pl-[84px] pr-[56px] pb-[52px] pt-[44px]" : "relative flex h-[196px] w-full shrink-0 items-center overflow-hidden px-[20px] pb-[42px] pt-[16px] max-[350px]:px-[14px]"}
              style={{ background: banner.gradient.includes('gradient') ? (banner.gradient.match(/#[0-9a-f]{6}/i)?.[0] || '#173f8f') : banner.gradient }}
            >
              {banner.imageUrl &&
                (i === index ||
                  i === (index + 1) % banners.length ||
                  i === (index - 1 + banners.length) % banners.length) && (
                <div
                  className="absolute right-0 top-0 h-full w-[36%]"
                >
                  <img
                    src={banner.imageUrl}
                    alt={banner.imageAlt || ''}
                    aria-hidden={banner.imageAlt ? undefined : 'true'}
                    loading={i === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    width={1200}
                    height={571}
                    className="h-full w-full object-cover"
                  />
                  {/* Text taraf halki neeli parat, photo saaf dikhe aur text padha jaye */}
                  <div className="pointer-events-none absolute inset-0 shadow-[inset_36px_0_36px_-18px_rgba(23,63,143,0.65)]" />
                </div>
              )}
              <div className={"relative z-[1] max-w-[60%]"}>
                <span className="inline-block rounded-full border border-white/25 bg-white/[0.14] px-[10px] py-[5px] text-[10.5px] font-bold uppercase leading-none tracking-[0.06em] text-white">
                  {liveLine ? liveLine.replace(/\.$/, '').toUpperCase() : banner.eyebrow}
                </span>
                <HeadingTag className={desktop ? "mb-0 mt-[14px] whitespace-nowrap text-[clamp(28px,3vw,36px)] font-extrabold leading-[1.15] tracking-[-0.8px]" : "mb-0 mt-[8px] text-[20px] font-extrabold leading-[1.22] tracking-[-0.4px]"}>
                  {banner.heading}
                </HeadingTag>
                <p className={desktop ? "mb-0 mt-[12px] line-clamp-1 text-[16px] font-medium text-[#c7d7f5]" : "sr-only"}>
                  {banner.description}
                  {liveLine ? ` ${liveLine}` : ''}
                </p>
                <button
                  type="button"
                  tabIndex={i === index ? 0 : -1}
                  onClick={() => handleCta(banner, i + 1)}
                  className={desktop ? "mt-[22px] flex min-h-[48px] cursor-pointer items-center gap-[8px] rounded-full bg-white px-[24px] py-[14px] text-[15px] font-bold leading-none text-[#1748b5] shadow-[0_4px_14px_rgba(16,24,40,0.20)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white" : "mt-[12px] flex min-h-[40px] cursor-pointer items-center gap-[6px] rounded-[10px] bg-white px-[16px] py-[10px] text-[13.5px] font-bold leading-none text-[#1748b5] shadow-[0_2px_6px_rgba(16,24,40,0.18)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"}
                >
                  {banner.ctaLabel}
                  <ArrowRight className="h-[15px] w-[15px]" aria-hidden="true" />
                </button>
              </div>
              {!banner.imageUrl && (
              <BannerArt
                bannerId={banner.id}
                ctaUrl={banner.ctaUrl}
                className={desktop ? "absolute right-[64px] top-1/2 h-[262px] w-[262px] -translate-y-1/2 rotate-[3deg] drop-shadow-[0_16px_28px_rgba(10,25,60,0.35)]" : "absolute right-[12px] top-1/2 h-[118px] w-[118px] -translate-y-1/2 rotate-[3deg] drop-shadow-[0_10px_16px_rgba(10,25,60,0.35)] max-[350px]:right-[2px] max-[350px]:h-[96px] max-[350px]:w-[96px]"}
              />)}
            </article>
          );
        })}
      </div>

      {/* Dots + pause/play */}
      <div className={desktop ? "absolute bottom-[20px] left-[84px] z-[2] flex items-center gap-[2px]" : "absolute bottom-[12px] left-[20px] z-[2] flex items-center gap-[3px] max-[350px]:left-[14px]"}>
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
              i === index ? 'w-[20px] bg-white' : 'w-[7px] bg-white/50'
            }`}
          />
        ))}
      </div>
      {desktop && count > 1 && (
        <>
          <button
            type="button"
            aria-label="Pichhla banner"
            onClick={() => { trackOMREvent('hero_banner_swipe', { action_type: 'arrow_prev', banner_position: ((index - 1 + count) % count) + 1 }); goTo(index - 1); pauseTemporarily(); }}
            className="absolute left-[16px] top-1/2 z-[2] grid h-[44px] w-[44px] -translate-y-1/2 place-items-center rounded-full bg-white/[0.16] text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronLeft className="h-[20px] w-[20px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Agla banner"
            onClick={() => { trackOMREvent('hero_banner_swipe', { action_type: 'arrow_next', banner_position: ((index + 1) % count) + 1 }); goTo(index + 1); pauseTemporarily(); }}
            className="absolute right-[16px] top-1/2 z-[2] grid h-[44px] w-[44px] -translate-y-1/2 place-items-center rounded-full bg-white/[0.16] text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronRight className="h-[20px] w-[20px]" aria-hidden="true" />
          </button>
        </>
      )}
      {count > 1 && (
        <button
          type="button"
          aria-label={userPaused ? 'Banner autoplay chalao' : 'Banner autoplay roko'}
          onClick={() => setUserPaused((p) => !p)}
          className="absolute bottom-[6px] right-[10px] z-[2] grid h-[28px] w-[28px] place-items-center rounded-full bg-white/20 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {userPaused ? <Play className="h-[14px] w-[14px]" /> : <Pause className="h-[14px] w-[14px]" />}
        </button>
      )}
    </section>
  );
};
