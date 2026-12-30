import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { DEFAULT_HERO_BANNERS, HeroBanner, activeHeroBanners } from '../../data/heroBanners';
import { loadHeroBanners } from '../../services/heroBannerService';
import { trackOMREvent } from '../../utils/analytics';

interface MobileHeroCarouselProps {
  onNavigate: (route: string) => void;
  /** Live count line per banner id (homepage catalog se), optional. */
  liveLineFor?: (bannerId: string) => string | null;
}

const AUTOPLAY_MS = 5000;

/**
 * Mobile homepage hero banner carousel.
 * - 5 sec autoplay, infinite loop, touch swipe, dots, pause/play
 * - interaction / page-hidden / reduced-motion par autoplay band
 * - sab slide ek height (min-h fixed), layout shift nahi
 * - H1 sirf pehli slide par (SEO stable), baki heading div
 * - GA4 hero_banner_view (har banner ek baar per mount), click, swipe
 */
export const MobileHeroCarousel: React.FC<MobileHeroCarouselProps> = ({ onNavigate, liveLineFor }) => {
  const [banners, setBanners] = useState<HeroBanner[]>(() => activeHeroBanners(DEFAULT_HERO_BANNERS));
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const viewedRef = useRef<Set<string>>(new Set());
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

  const count = banners.length;
  const current = banners[Math.min(index, Math.max(0, count - 1))];

  const goTo = useCallback(
    (next: number) => {
      if (!count) return;
      setIndex(((next % count) + count) % count);
    },
    [count]
  );

  // Autoplay
  useEffect(() => {
    if (count <= 1 || paused || userPaused || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setIndex((i) => (i + 1) % count);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [count, paused, userPaused, reducedMotion, index]);

  // Page hidden par pause
  useEffect(() => {
    const onVis = () => setPaused(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Impression (duplicate roko)
  useEffect(() => {
    if (!current) return;
    if (viewedRef.current.has(current.id)) return;
    viewedRef.current.add(current.id);
    trackOMREvent('hero_banner_view', {
      banner_id: current.id,
      banner_title: current.heading,
      banner_position: index + 1,
      banner_destination: current.ctaUrl,
    });
  }, [current, index]);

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
      aria-label="Featured"
      aria-roledescription="carousel"
      className="relative overflow-hidden rounded-[16px] text-white"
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
              className="relative flex min-h-[186px] w-full shrink-0 items-center overflow-hidden p-[17px] max-[350px]:p-[13px]"
              style={{ background: banner.gradient }}
            >
              {banner.imageUrl && (
                <img
                  src={banner.imageUrl}
                  alt=""
                  aria-hidden="true"
                  loading={i === 0 ? 'eager' : 'lazy'}
                  className="absolute inset-0 h-full w-full object-cover opacity-35"
                />
              )}
              <div className="relative z-[1] max-w-[78%]">
                <span className="text-[10px] font-[650] leading-none tracking-[1px] text-[#b5d4ff]">
                  {banner.eyebrow}
                </span>
                <HeadingTag className="my-[6px] text-[23px] font-[780] leading-[1.2] tracking-[-0.8px] max-[350px]:text-[21px]">
                  {banner.heading}
                </HeadingTag>
                <p className="m-0 line-clamp-2 text-[11px] leading-snug text-[#dceaff]">
                  {banner.description}
                  {liveLine ? ` ${liveLine}` : ''}
                </p>
                <button
                  type="button"
                  tabIndex={i === index ? 0 : -1}
                  onClick={() => handleCta(banner, i + 1)}
                  className="mt-[12px] flex min-h-[39px] cursor-pointer items-center gap-[8px] rounded-[9px] bg-white px-[12px] py-[10px] text-[12px] font-bold leading-none text-[#1546a6] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {banner.ctaLabel}
                  <ArrowRight className="h-[15px] w-[15px]" aria-hidden="true" />
                </button>
              </div>
              {/* Halki OMR sheet graphic */}
              <div
                aria-hidden="true"
                className="absolute right-[13px] top-[30px] h-[120px] w-[87px] rotate-[11deg] rounded-[7px] bg-[#f1f6ff] p-[10px] opacity-[0.96] shadow-[5px_6px_14px_rgba(7,24,45,0.47)] max-[350px]:right-[6px] max-[350px]:w-[70px] max-[350px]:opacity-75"
              >
                <div className="h-[7px] w-[52%] rounded-[2px] bg-[#2659b0]" />
                <div className="my-[9px] grid grid-cols-4 gap-[4px]">
                  {Array.from({ length: 8 }).map((_, k) => (
                    <span key={k} className="h-[4px] rounded-[2px] bg-[#baccec]" />
                  ))}
                </div>
                {[1, 3, 0, 2].map((filled, row) => (
                  <div key={row} className="mt-[6px] flex justify-between gap-[6px]">
                    {[0, 1, 2, 3].map((col) => (
                      <b
                        key={col}
                        className={`h-[10px] w-[10px] rounded-full border ${
                          col === filled ? 'border-[#2860c6] bg-[#2860c6]' : 'border-[#8eaddd]'
                        }`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>

      {/* Dots + pause/play */}
      <div className="absolute bottom-[10px] left-[17px] z-[2] flex items-center gap-[6px]">
        {banners.map((banner, i) => (
          <button
            key={banner.id}
            type="button"
            aria-label={`Banner ${i + 1}: ${banner.heading}`}
            aria-current={i === index}
            onClick={() => {
              goTo(i);
              pauseTemporarily();
            }}
            className={`h-[7px] rounded-full transition-all ${
              i === index ? 'w-[20px] bg-white' : 'w-[7px] bg-white/50'
            }`}
          />
        ))}
      </div>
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
