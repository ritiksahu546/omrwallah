import React from 'react';
import { ArrowRight, BookOpen, Check, Download, PenLine } from 'lucide-react';
import { HeroBanner } from '../../data/heroBanners';
import { getTestPassPrice } from '../../lib/testPassOffer';
import { isAndroidApp } from '../../utils/appContext';
import { BannerArt } from '../common/RealisticArt';

/**
 * Homepage hero slide designs — Ritik ke approved preview
 * (all-banners-preview) ka same-to-same port.
 * Design banner id se lagta hai; text (eyebrow/heading/description/CTA)
 * banner data se aata hai taaki admin DB banner bhi wahi design paaye.
 * Unknown id par generic blue design chalta hai.
 * Mobile slide 196px, desktop 340px — dots carousel me slide ke neeche hain.
 */

interface HeroBannerSlideProps {
  banner: HeroBanner;
  desktop?: boolean;
  liveLine?: string | null;
  /** Pehli slide par hi h1 (SEO stable). */
  isFirst?: boolean;
  isActive?: boolean;
  /** Photo sirf active + padosi slide par load ho. */
  loadImage?: boolean;
  /** Desktop redesign slider (276px) ke liye chhota roop — sirf offer slide. */
  compact?: boolean;
  onCta: () => void;
}

/** 'Bubble bharo. Score turant.' -> do line, preview jaisa. */
function headingLines(heading: string): string[] {
  const parts = heading
    .split(/(?<=\.)\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts : [heading];
}

const CtaButton: React.FC<{
  label: string;
  desktop: boolean;
  compact?: boolean;
  isActive: boolean;
  onCta: () => void;
  className: string;
  download?: boolean;
}> = ({ label, desktop, compact, isActive, onCta, className, download }) => (
  <button
    type="button"
    tabIndex={isActive ? 0 : -1}
    onClick={(e) => { e.stopPropagation(); onCta(); }}
    className={`inline-flex cursor-pointer items-center gap-[6px] whitespace-nowrap rounded-full font-extrabold leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-current ${
      compact ? 'px-[20px] py-[11px] text-[14px]' : desktop ? 'px-[24px] py-[14px] text-[15px]' : 'px-[15px] py-[8px] text-[12.5px]'
    } ${className}`}
  >
    {label}
    {download ? (
      <Download className={desktop ? 'h-[16px] w-[16px]' : 'h-[14px] w-[14px]'} aria-hidden="true" />
    ) : (
      <ArrowRight className={desktop ? 'h-[16px] w-[16px]' : 'h-[14px] w-[14px]'} aria-hidden="true" />
    )}
  </button>
);

const Pill: React.FC<{ desktop: boolean; className: string; children: React.ReactNode }> = ({
  desktop,
  className,
  children,
}) => (
  <span
    className={`inline-block rounded-full font-black uppercase tracking-[1.4px] ${
      desktop ? 'px-[12px] py-[6px] text-[11px]' : 'px-[9px] py-[4px] text-[9px]'
    } ${className}`}
  >
    {children}
  </span>
);

interface ContentProps {
  banner: HeroBanner;
  desktop: boolean;
  isFirst: boolean;
  isActive: boolean;
  onCta: () => void;
  pillClassName: string;
  pillText?: string;
  descClassName: string;
  ctaClassName: string;
  maxWidthClassName?: string;
  downloadCta?: boolean;
  children?: React.ReactNode;
}

/** Photo/art wale slides ka common left content (preview .content). */
const SlideContent: React.FC<ContentProps> = ({
  banner,
  desktop,
  isFirst,
  isActive,
  onCta,
  pillClassName,
  pillText,
  descClassName,
  ctaClassName,
  maxWidthClassName,
  downloadCta,
  children,
}) => {
  const HeadingTag = isFirst ? 'h1' : 'div';
  return (
    <div
      className={`relative z-[2] ${maxWidthClassName || (desktop ? 'max-w-[62%]' : 'max-w-[66%]')} ${
        desktop ? 'py-[44px] pl-[84px] pr-[64px]' : 'px-[18px] py-[16px]'
      }`}
    >
      <Pill desktop={desktop} className={pillClassName}>
        {pillText || banner.eyebrow}
      </Pill>
      <HeadingTag
        className={`mb-0 font-black leading-[1.08] ${
          desktop
            ? 'mt-[12px] text-[40px] tracking-[-1px]'
            : 'mt-[7px] text-[21px] tracking-[-0.5px]'
        }`}
      >
        {headingLines(banner.heading).map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </HeadingTag>
      {desktop && !compact && banner.description ? (
        <p className={`mb-0 mt-[12px] text-[17px] font-semibold ${descClassName}`}>
          {banner.description}
        </p>
      ) : null}
      {children}
      <div className={desktop ? 'mt-[24px]' : 'mt-[11px]'}>
        <CtaButton
          label={banner.ctaLabel}
          desktop={desktop}
          isActive={isActive}
          onCta={onCta}
          className={ctaClassName}
          download={downloadCta}
        />
      </div>
    </div>
  );
};


/* ---------------- 1 · Handwritten Notes (notebook page) ---------------- */

const NotesSlide: React.FC<HeroBannerSlideProps> = ({ banner, desktop, isFirst, isActive, loadImage, onCta }) => {
  const HeadingTag = isFirst ? 'h1' : 'div';
  return (
    <div
      className="relative h-full overflow-hidden text-[#172554]"
      style={{
        background:
          'linear-gradient(90deg,transparent 0 38px,#f3b8c6 38px 40px,transparent 40px),repeating-linear-gradient(#fffdf4 0 31px,#dbe7f7 31px 32px)',
      }}
    >
      <style>{`
        @font-face{font-family:'Kalam Notes';src:url('/fonts/kalam-regular.woff2') format('woff2');font-weight:400;font-display:swap}
        @font-face{font-family:'Kalam Notes';src:url('/fonts/kalam-bold.woff2') format('woff2');font-weight:700;font-display:swap}
      `}</style>
      {/* Spiral binding */}
      <div
        aria-hidden="true"
        className={`absolute bottom-0 top-0 flex flex-col justify-evenly ${desktop ? 'left-[14px]' : 'left-[7px]'}`}
      >
        {Array.from({ length: desktop ? 7 : 5 }).map((_, i) => (
          <i
            key={i}
            className={`block rounded-[50%] border-[#33456b] bg-[#fffdf4] ${
              desktop ? 'h-[15px] w-[30px] border-[3.5px]' : 'h-[10px] w-[20px] border-[3px]'
            }`}
          />
        ))}
      </div>

      {/* Notes cover + asal page, tedhe rakhe hue */}
      {loadImage ? (
        <div aria-hidden="true" className={`absolute ${desktop ? 'right-[64px] top-[26px] h-[292px] w-[360px]' : 'right-[8px] top-[14px] h-[168px] w-[132px] max-[350px]:w-[112px]'}`}>
          <img
            src="/images/notes/notes-cover.webp"
            alt=""
            width={620}
            height={877}
            loading={isFirst ? 'eager' : 'lazy'}
            fetchPriority={isFirst ? 'high' : 'low'}
            decoding="async"
            className={`absolute left-0 top-0 -rotate-[5deg] rounded-[8px] border border-[#e7ddc8] shadow-[0_16px_38px_rgba(15,30,58,0.25)] ${desktop ? 'w-[196px]' : 'w-[82px] max-[350px]:w-[70px]'}`}
          />
          <img
            src={banner.imageUrl || '/images/notes/notes-page.webp'}
            alt=""
            width={620}
            height={877}
            loading={isFirst ? 'eager' : 'lazy'}
            fetchPriority={isFirst ? 'high' : 'low'}
            decoding="async"
            className={`absolute right-0 rotate-[5deg] rounded-[8px] border border-[#e7ddc8] shadow-[0_16px_38px_rgba(15,30,58,0.25)] ${desktop ? 'top-[22px] w-[196px]' : 'top-[16px] w-[82px] max-[350px]:w-[70px]'}`}
          />
          <span
            className={`absolute z-[2] -rotate-[4deg] rounded-[6px] bg-[#facc15] font-bold text-[#422006] shadow-[0_6px_16px_rgba(15,30,58,0.19)] ${
              desktop ? 'bottom-[8px] left-[34%] px-[16px] py-[5px] text-[18px]' : 'bottom-0 left-[12%] px-[8px] py-[2px] text-[10px]'
            }`}
            style={{ fontFamily: "'Kalam Notes', cursive" }}
          >
            असली page ऐसा दिखेगा
          </span>
        </div>
      ) : null}

      <div className={`relative z-[2] ${desktop ? 'max-w-[58%] py-[26px] pl-[84px] pr-[24px]' : 'max-w-[68%] py-[10px] pl-[44px] pr-[8px] max-[350px]:pl-[38px]'}`}>
        <span
          className={`inline-flex items-center gap-[6px] rounded-full bg-[#7c3aed] font-extrabold uppercase tracking-[0.6px] text-white ${
            desktop ? 'px-[14px] py-[6px] text-[12px]' : 'px-[9px] py-[4px] text-[8.5px]'
          }`}
        >
          <PenLine className={desktop ? 'h-[14px] w-[14px]' : 'h-[11px] w-[11px]'} aria-hidden="true" />
          {banner.eyebrow}
        </span>
        <HeadingTag
          className={`mb-0 font-bold leading-[1.1] ${desktop ? 'mt-[10px] text-[46px]' : 'mt-[5px] text-[22px] max-[350px]:text-[20px]'}`}
          style={{ fontFamily: "'Kalam Notes', cursive" }}
        >
          हाथ की लिखाई वाले <span className="text-[#7c3aed]">Notes</span>
          <span className="block text-[#e11d63]">CTET · MP TET</span>
        </HeadingTag>
        <ul className={`grid font-bold text-[#24365e] ${desktop ? 'mt-[10px] max-w-[560px] grid-cols-2 gap-x-[24px] gap-y-[6px] text-[15px]' : 'mt-[4px] gap-[2px] text-[10px] max-[350px]:text-[9.5px]'}`}>
          {(desktop
            ? ['शुद्ध हिंदी + English अलग PDF', 'Basic to Advance', 'हर अध्याय के बाद MCQ + हल', 'समझने के लिए उदाहरण']
            : ['हिंदी + English अलग PDF', 'अध्याय MCQ + हल']
          ).map((tick) => (
            <li key={tick} className="flex items-baseline gap-[5px]">
              <Check className={`shrink-0 translate-y-[2px] text-[#0d9488] ${desktop ? 'h-[16px] w-[16px]' : 'h-[11px] w-[11px]'}`} strokeWidth={3.5} aria-hidden="true" />
              <span>{tick}</span>
            </li>
          ))}
        </ul>
        <div className={`flex items-center ${desktop ? 'mt-[18px] gap-[16px]' : 'mt-[7px] gap-[8px]'}`}>
          <button
            type="button"
            tabIndex={isActive ? 0 : -1}
            onClick={(e) => { e.stopPropagation(); onCta(); }}
            className={`inline-flex cursor-pointer items-center gap-[6px] whitespace-nowrap rounded-full bg-[#e11d63] font-extrabold leading-none text-white transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d63] ${
              desktop ? 'px-[24px] py-[14px] text-[15px]' : 'px-[13px] py-[8px] text-[11.5px]'
            }`}
          >
            <BookOpen className={desktop ? 'h-[16px] w-[16px]' : 'h-[13px] w-[13px]'} aria-hidden="true" />
            {banner.ctaLabel}
          </button>
          {!isAndroidApp() && (
          <div className={`font-black leading-none text-[#0f1e3a] ${desktop ? 'text-[30px]' : 'text-[19px]'}`}>
            ₹149
            <small className={`mt-[3px] block font-bold text-[#64748b] ${desktop ? 'text-[12px]' : 'text-[8.5px]'}`}>एक बार · One time</small>
          </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------- 2 · New Year Offer (OMR sheet) ---------------- */

const OfferSlide: React.FC<HeroBannerSlideProps> = ({ banner, desktop, compact, isFirst, isActive, onCta }) => {
  const HeadingTag = isFirst ? 'h1' : 'div';
  const teaching = getTestPassPrice('teaching');
  const allGovt = getTestPassPrice('all-govt');
  const rows = [
    { opt: 'A', name: 'Teaching Pass', meta: 'CTET · MP TET · REET', price: teaching, hot: false },
    { opt: 'B', name: 'All Govt Pass', meta: 'Sabhi exam · sabse zyada chuna', price: allGovt, hot: true },
  ];
  return (
    <div className="flex h-full bg-white text-[#14213a]">
      {/* Timing marks wali patti */}
      <div
        aria-hidden="true"
        className={`shrink-0 border-r border-dashed border-[#c9d4e4] ${desktop ? 'w-[26px]' : 'w-[14px]'}`}
        style={{
          backgroundImage: desktop
            ? 'repeating-linear-gradient(to bottom,#14213a 0 14px,transparent 14px 34px)'
            : 'repeating-linear-gradient(to bottom,#14213a 0 9px,transparent 9px 21px)',
          backgroundSize: desktop ? '14px 100%' : '8px 100%',
          backgroundRepeat: 'repeat-y',
          backgroundPosition: desktop ? '6px 10px' : '3px 5px',
        }}
      />
      <div className={`relative min-w-0 flex-1 ${compact ? 'pb-[38px] pl-[34px] pr-[30px] pt-[12px] max-[1100px]:pl-[20px] max-[1100px]:pr-[16px]' : desktop ? 'py-[18px] pl-[50px] pr-[44px]' : 'py-[10px] pl-[14px] pr-[12px] max-[350px]:pl-[10px] max-[350px]:pr-[8px]'}`}>
        {/* Muda hua kona, kata 2026 */}
        <div
          aria-hidden="true"
          className="absolute right-0 top-0"
          style={{
            borderTop: `${compact ? 44 : desktop ? 64 : 30}px solid #dfe6ef`,
            borderLeft: `${compact ? 44 : desktop ? 64 : 30}px solid #f3f6fb`,
            filter: 'drop-shadow(-3px 3px 4px rgba(20,33,58,.18))',
          }}
        >
          <b
            className="absolute font-bold text-[#8a97a8] line-through"
            style={{
              top: compact ? -40 : desktop ? -58 : -27,
              right: desktop ? 5 : 2,
              fontSize: compact ? 9 : desktop ? 11 : 8,
              transform: 'rotate(45deg)',
            }}
          >
            2026
          </b>
        </div>
        <div className="flex gap-[6px]">
          <div>
            <div
              className={`whitespace-nowrap font-black uppercase text-[#c62828] ${
                compact ? 'text-[11px] tracking-[2px]' : desktop ? 'text-[12px] tracking-[2.2px]' : 'text-[8.5px] tracking-[1.5px]'
              }`}
            >
              {banner.eyebrow}
            </div>
            <HeadingTag
              className={`mb-0 whitespace-nowrap font-black leading-[1.08] ${
                compact ? 'mt-[4px] text-[30px] tracking-[-0.8px] max-[1100px]:text-[24px]' : desktop ? 'mt-[6px] text-[40px] tracking-[-1px]' : 'mt-[4px] text-[25px] tracking-[-0.5px] max-[350px]:text-[21px]'
              }`}
            >
              <span className="relative inline-block px-[3px]">
                2027
                <span
                  aria-hidden="true"
                  className="absolute rounded-[50%]"
                  style={{
                    left: desktop ? -7 : -5,
                    right: desktop ? -9 : -6,
                    top: -3,
                    height: '108%',
                    border: `${desktop ? 3.5 : 2.6}px solid #c62828`,
                    transform: 'rotate(-3deg)',
                  }}
                />
              </span>{' '}
              ka sahi
              <br />
              jawab bharo.
            </HeadingTag>
            {desktop && banner.description ? (
              <div className="mt-[7px] text-[15px] font-semibold text-[#4c5d76]">{banner.description}</div>
            ) : null}
          </div>
          <div className={`ml-auto text-center ${compact ? 'pr-[40px] max-[1100px]:pr-[34px]' : desktop ? 'pr-[56px]' : 'pr-[24px]'}`} aria-hidden="true">
            <small
              className={`block font-black tracking-[1.1px] text-[#8a97a8] ${
                desktop ? 'mb-[5px] text-[9px]' : 'mb-[3px] text-[7px]'
              }`}
            >
              ROLL NO.
            </small>
            <div className="flex gap-[2.5px]">
              {['2', '0', '2', '7'].map((digit, i) => (
                <i
                  key={digit + i}
                  className={`grid place-items-center rounded-[3px] border-[#14213a] font-black not-italic ${
                    compact
                      ? 'h-[28px] w-[24px] border-2 text-[15px] max-[1100px]:h-[24px] max-[1100px]:w-[20px] max-[1100px]:text-[13px]'
                      : desktop
                        ? 'h-[36px] w-[30px] border-2 text-[19px]'
                        : 'h-[22px] w-[18px] border-[1.6px] text-[12.5px]'
                  } ${i === 3 ? 'bg-[#14213a] text-white' : 'bg-white'}`}
                >
                  {digit}
                </i>
              ))}
            </div>
          </div>
        </div>
        <div className={`grid grid-cols-2 ${compact ? 'mt-[10px] gap-[12px] max-[1100px]:gap-[8px]' : desktop ? 'mt-[16px] max-w-[880px] gap-[16px]' : 'mt-[7px] gap-[8px]'}`}>
          {rows.map((row) => (
            <div
              key={row.opt}
              className={`flex min-w-0 items-center rounded-[12px] border-[1.8px] bg-white ${
                compact ? 'gap-[10px] rounded-[14px] px-[14px] py-[7px] max-[1100px]:gap-[5px] max-[1100px]:px-[8px]' : desktop ? 'gap-[14px] rounded-[14px] px-[18px] py-[10px]' : 'gap-[6px] px-[8px] py-[7px] max-[350px]:gap-[4px] max-[350px]:px-[6px]'
              } ${row.hot ? 'border-[#c62828] shadow-[3px_3px_0_#14213a]' : 'border-[#14213a]'}`}
            >
              <div
                aria-hidden="true"
                className={`grid shrink-0 place-items-center rounded-full border-2 font-black ${
                  compact ? 'h-[30px] w-[30px] text-[14px] max-[1100px]:h-[22px] max-[1100px]:w-[22px] max-[1100px]:text-[11px]' : desktop ? 'h-[34px] w-[34px] text-[16px]' : 'h-[21px] w-[21px] text-[11px]'
                } ${row.hot ? 'border-[#c62828] bg-[#c62828] text-white' : 'border-[#14213a]'}`}
              >
                {row.opt}
              </div>
              <div className="min-w-0">
                <div className={`font-black leading-[1.08] ${compact ? 'text-[16px] max-[1100px]:text-[13px]' : desktop ? 'text-[18px]' : 'text-[12.5px] max-[350px]:text-[11px]'}`}>
                  {row.name}
                </div>
                {desktop ? <div className={`font-semibold text-[#5b6b82] ${compact ? 'text-[11px] max-[1100px]:hidden' : 'text-[12px]'}`}>{row.meta}</div> : null}
              </div>
              <div
                className={`ml-auto flex shrink-0 -rotate-[4deg] flex-col items-center justify-center rounded-full text-white ${
                  compact ? 'h-[62px] w-[62px] max-[1100px]:h-[46px] max-[1100px]:w-[46px]' : desktop ? 'h-[80px] w-[80px]' : 'h-[52px] w-[52px] max-[350px]:h-[44px] max-[350px]:w-[44px]'
                } ${row.hot ? 'bg-[#c62828]' : 'bg-[#14213a]'}`}
                style={{
                  boxShadow: row.hot
                    ? 'inset 0 0 0 3px #fff,inset 0 0 0 5px #c62828'
                    : 'inset 0 0 0 3px #fff,inset 0 0 0 5px #14213a',
                }}
              >
                <s className={`font-bold text-[#ffb3ab] ${compact ? 'text-[12px] max-[1100px]:text-[9px]' : desktop ? 'text-[14px]' : 'text-[9.5px]'}`}>
                  ₹{row.price.regularPriceRupees}
                </s>
                <b className={`font-black leading-none ${compact ? 'text-[24px] max-[1100px]:text-[17px]' : desktop ? 'text-[28px]' : 'text-[18px]'}`}>
                  ₹{row.price.priceRupees}
                </b>
              </div>
            </div>
          ))}
        </div>
        <div className={`flex items-center ${compact ? 'mt-[10px] gap-[12px]' : desktop ? 'mt-[14px] gap-[16px]' : 'mt-[7px] gap-[9px]'}`}>
          <CtaButton
            label={banner.ctaLabel}
            desktop={desktop}
            compact={compact}
            isActive={!!isActive}
            onCta={onCta}
            className="bg-[#0b5ed7] text-white"
          />
          <div className={`font-bold leading-[1.3] text-[#4c5d76] ${compact ? 'text-[13px]' : desktop ? 'text-[14px]' : 'text-[10px]'}`}>
            Sirf <b className="text-[#c62828]">3 din</b> — 3 Jan ke baad price wapas ₹149 / ₹299
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 3 · OMR Practice (green board + photo) ---------------- */

const OmrSlide: React.FC<HeroBannerSlideProps> = (props) => {
  const { banner, desktop, liveLine, loadImage } = props;
  const pillText = liveLine ? `● ${liveLine.replace(/\.$/, '')}` : `● ${banner.eyebrow}`;
  return (
    <div className="relative h-full bg-[#0c4a34] text-white">
      {banner.imageUrl && loadImage ? (
        <img
          src={banner.imageUrl}
          alt={banner.imageAlt || ''}
          loading={props.isFirst ? 'eager' : 'lazy'}
          fetchPriority={props.isFirst ? 'high' : 'low'}
          decoding="async"
          className={`absolute right-0 top-0 h-full object-cover opacity-[0.92] ${desktop ? 'w-[36%]' : 'w-[38%]'}`}
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: 'linear-gradient(90deg,#0c4a34 52%,rgba(12,74,52,.25) 78%,transparent)' }}
      />
      <SlideContent
        {...props}
        desktop={!!desktop}
        isFirst={!!props.isFirst}
        isActive={!!props.isActive}
        pillClassName="bg-[#ffd54d] text-[#4a3200]"
        pillText={pillText}
        descClassName="text-[#bfe6d4]"
        ctaClassName="bg-white text-[#0c4a34]"
      >
        <div className={`flex ${desktop ? 'mt-[16px] gap-[8px]' : 'mt-[9px] gap-[5px]'}`} aria-hidden="true">
          {['A', 'B', 'C', 'D'].map((letter) => (
            <i
              key={letter}
              className={`grid place-items-center rounded-full border-2 font-extrabold not-italic ${
                desktop ? 'h-[26px] w-[26px] text-[12px]' : 'h-[17px] w-[17px] text-[9px]'
              } ${letter === 'B' ? 'border-[#ffd54d] bg-[#ffd54d] text-[#4a3200]' : 'border-[#9fd8bd] text-[#dff5ea]'}`}
            >
              {letter}
            </i>
          ))}
        </div>
      </SlideContent>
    </div>
  );
};

/* ---------------- 3 · CBT (dark exam screen) ---------------- */

const CbtSlide: React.FC<HeroBannerSlideProps> = (props) => {
  const { desktop } = props;
  return (
    <div className="relative h-full bg-[#0b1226] text-white">
      <SlideContent
        {...props}
        desktop={!!desktop}
        isFirst={!!props.isFirst}
        isActive={!!props.isActive}
        pillClassName="bg-[#7dd3fc] text-[#082f49]"
        descClassName="text-[#a9bde8]"
        ctaClassName="bg-[#7dd3fc] text-[#0b1226]"
        maxWidthClassName="max-w-[60%]"
      />
      <div
        aria-hidden="true"
        className={`absolute top-1/2 -translate-y-1/2 rotate-[2deg] border-[1.5px] border-[#2c3d6e] bg-[#131e3d] shadow-[0_16px_34px_rgba(0,0,0,0.45)] ${
          desktop
            ? 'right-[74px] w-[330px] rounded-[18px] p-[20px]'
            : 'right-[14px] w-[128px] rounded-[12px] p-[9px] max-[350px]:right-[8px] max-[350px]:w-[108px]'
        }`}
      >
        <div className={`flex items-center justify-between font-black text-[#7dd3fc] ${desktop ? 'text-[20px]' : 'text-[12px]'}`}>
          ⏱
          <span className="rounded-[6px] bg-[#1e2c52] px-[7px] py-[2px] tabular-nums text-white">01:59:42</span>
        </div>
        <div className={`rounded-full bg-[#2c3d6e] ${desktop ? 'mt-[14px] h-[10px]' : 'mt-[8px] h-[6px]'}`} />
        <div className={`w-[62%] rounded-full bg-[#2c3d6e] ${desktop ? 'mt-[14px] h-[10px]' : 'mt-[8px] h-[6px]'}`} />
        <div className={`grid grid-cols-6 ${desktop ? 'mt-[16px] gap-[7px]' : 'mt-[9px] gap-[4px]'}`}>
          {Array.from({ length: 18 }, (_, i) => (
            <i
              key={i}
              className={`grid aspect-square place-items-center font-extrabold not-italic ${
                desktop ? 'rounded-[8px] text-[12px]' : 'rounded-[5px] text-[8px]'
              } ${i < 7 ? 'bg-[#22c55e] text-white' : i === 7 ? 'bg-[#f59e0b] text-white' : 'bg-[#22325e] text-[#a9bde8]'}`}
            >
              {i + 1}
            </i>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ---------------- 4 · PYQ (cream archive + photo) ---------------- */

const PyqSlide: React.FC<HeroBannerSlideProps> = (props) => {
  const { banner, desktop, loadImage } = props;
  return (
    <div className="relative h-full bg-[#f7ead2] text-[#4a2f14]">
      {banner.imageUrl && loadImage ? (
        <img
          src={banner.imageUrl}
          alt={banner.imageAlt || ''}
          loading={props.isFirst ? 'eager' : 'lazy'}
          fetchPriority={props.isFirst ? 'high' : 'low'}
          decoding="async"
          className={`absolute right-0 top-0 h-full object-cover opacity-[0.95] ${desktop ? 'w-[36%]' : 'w-[38%]'}`}
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: 'linear-gradient(90deg,#f7ead2 54%,rgba(247,234,210,.2) 80%,transparent)' }}
      />
      <SlideContent
        {...props}
        desktop={!!desktop}
        isFirst={!!props.isFirst}
        isActive={!!props.isActive}
        pillClassName="bg-[#b45309] text-white"
        descClassName="text-[#7a5a33]"
        ctaClassName="bg-[#b45309] text-white"
      >
        <div className={`flex ${desktop ? 'mt-[16px] gap-[9px]' : 'mt-[9px] gap-[6px]'}`} aria-hidden="true">
          {['2023', '2024', '2025'].map((year, i) => (
            <i
              key={year}
              className={`rounded-[6px] border-2 border-[#b45309] font-black not-italic text-[#b45309] ${
                desktop ? 'px-[10px] py-[4px] text-[14px]' : 'px-[6px] py-[2px] text-[10px]'
              } ${i === 1 ? 'rotate-[2deg]' : '-rotate-[3deg]'}`}
            >
              {year}
            </i>
          ))}
        </div>
      </SlideContent>
    </div>
  );
};

/* ---------------- 5 · Free PDF (red download sheet) ---------------- */

const PdfSlide: React.FC<HeroBannerSlideProps> = (props) => {
  const { desktop } = props;
  return (
    <div className="relative h-full bg-[#fff1f0] text-[#571b16]">
      <SlideContent
        {...props}
        desktop={!!desktop}
        isFirst={!!props.isFirst}
        isActive={!!props.isActive}
        pillClassName="bg-[#d92d20] text-white"
        descClassName="text-[#8a4a43]"
        ctaClassName="bg-[#d92d20] text-white"
        downloadCta
      />
      <div
        aria-hidden="true"
        className={`absolute top-1/2 -translate-y-1/2 rotate-[4deg] bg-white shadow-[0_16px_32px_rgba(87,27,22,0.25)] ${
          desktop
            ? 'right-[120px] h-[246px] w-[190px] rounded-[12px] p-[20px]'
            : 'right-[26px] h-[118px] w-[92px] rounded-[8px] p-[10px] max-[350px]:right-[14px]'
        }`}
      >
        <div className={`rounded-full bg-[#f3c6c1] ${desktop ? 'mb-[13px] h-[10px]' : 'mb-[7px] h-[6px]'}`} />
        <div className={`w-[60%] rounded-full bg-[#f3c6c1] ${desktop ? 'mb-[13px] h-[10px]' : 'mb-[7px] h-[6px]'}`} />
        {[0, 1, 2].map((row) => (
          <div key={row} className={`flex ${desktop ? 'mt-[16px] gap-[8px]' : 'mt-[9px] gap-[5px]'}`}>
            {[0, 1, 2, 3].map((col) => (
              <i
                key={col}
                className={`rounded-full border-[1.8px] ${
                  desktop ? 'h-[22px] w-[22px]' : 'h-[13px] w-[13px]'
                } ${col === row ? 'border-[#d92d20] bg-[#d92d20]' : 'border-[#e8a49e]'}`}
              />
            ))}
          </div>
        ))}
        <span
          className={`absolute left-0 rounded-r-[6px] bg-[#d92d20] font-black text-white ${
            desktop ? 'bottom-[30px] px-[14px] py-[6px] text-[22px]' : 'bottom-[16px] px-[9px] py-[3px] text-[13px]'
          }`}
        >
          PDF
        </span>
      </div>
      <div
        aria-hidden="true"
        className={`absolute grid place-items-center rounded-full bg-[#d92d20] font-black text-white shadow-[0_8px_18px_rgba(217,45,32,0.4)] ${
          desktop
            ? 'bottom-[44px] right-[310px] h-[56px] w-[56px] text-[27px]'
            : 'bottom-[18px] right-[118px] h-[34px] w-[34px] text-[17px] max-[350px]:right-[100px]'
        }`}
      >
        ↓
      </div>
    </div>
  );
};

/* ---------------- 6 · Test Pass (black-gold pass card) ---------------- */

const PassSlide: React.FC<HeroBannerSlideProps> = (props) => {
  const { desktop } = props;
  const price = getTestPassPrice('teaching');
  return (
    <div className="relative h-full overflow-hidden bg-[#17130a] text-white">
      <div
        aria-hidden="true"
        className="absolute -right-[70px] -top-[130px] h-[340px] w-[340px] rounded-full"
        style={{ background: 'radial-gradient(circle,rgba(245,197,66,.35),transparent 65%)' }}
      />
      <SlideContent
        {...props}
        desktop={!!desktop}
        isFirst={!!props.isFirst}
        isActive={!!props.isActive}
        pillClassName="bg-[#f5c542] text-[#2a1e02]"
        descClassName="text-[#d8c9a3]"
        ctaClassName="bg-[#f5c542] text-[#2a1e02]"
        maxWidthClassName="max-w-[58%]"
      >
        <div className={`whitespace-nowrap font-extrabold ${desktop ? 'mt-[16px] text-[20px]' : 'mt-[9px] text-[13px]'}`}>
          {price.isOffer ? <s className="mr-[6px] text-[#a08c5a]">₹{price.regularPriceRupees}</s> : null}
          ₹{price.priceRupees} se shuru
          {price.isOffer && desktop ? <span className="ml-[6px] text-[#f5c542]">· New Year Offer</span> : null}
        </div>
      </SlideContent>
      <div
        aria-hidden="true"
        className={`absolute top-1/2 -translate-y-1/2 -rotate-[5deg] text-[#2a1e02] shadow-[0_18px_36px_rgba(0,0,0,0.5)] ${
          desktop
            ? 'right-[74px] w-[340px] rounded-[20px] p-[24px]'
            : 'right-[16px] w-[132px] rounded-[13px] p-[11px] max-[350px]:right-[8px] max-[350px]:w-[112px]'
        }`}
        style={{ background: 'linear-gradient(135deg,#f5c542,#b8860b)' }}
      >
        <small className={`font-black tracking-[1.6px] ${desktop ? 'text-[12px]' : 'text-[8px]'}`}>
          OMRWALLAH · TEST PASS
        </small>
        <div className={`rounded-[4px] bg-[#2a1e02] ${desktop ? 'my-[14px] h-[34px] w-[48px]' : 'my-[7px] h-[19px] w-[26px]'}`} />
        <b className={`block ${desktop ? 'text-[26px]' : 'text-[14px]'}`}>All Govt Pass</b>
        <span className={`font-bold ${desktop ? 'text-[16px]' : 'text-[10px]'}`}>6 Months · Sabhi Exam</span>
      </div>
    </div>
  );
};

/* ---------------- 7 · Exam Planner (teal calendar) ---------------- */

const PlannerSlide: React.FC<HeroBannerSlideProps> = (props) => {
  const { desktop } = props;
  return (
    <div className="relative h-full bg-[#e6f6f4] text-[#083f3a]">
      <SlideContent
        {...props}
        desktop={!!desktop}
        isFirst={!!props.isFirst}
        isActive={!!props.isActive}
        pillClassName="bg-[#0f766e] text-white"
        descClassName="text-[#3f6f6a]"
        ctaClassName="bg-[#0f766e] text-white"
        maxWidthClassName="max-w-[60%]"
      >
        <div
          className={`whitespace-nowrap font-extrabold leading-[1.7] text-[#0f766e] ${
            desktop ? 'mt-[16px] text-[16px]' : 'mt-[9px] text-[10.5px]'
          }`}
        >
          ✓ Aaj ka target&nbsp;&nbsp;✓ Revision 1-7-30
        </div>
      </SlideContent>
      <div
        aria-hidden="true"
        className={`absolute top-1/2 -translate-y-1/2 bg-white shadow-[0_16px_32px_rgba(8,63,58,0.22)] ${
          desktop
            ? 'right-[80px] w-[320px] rounded-[18px] p-[22px]'
            : 'right-[18px] w-[124px] rounded-[13px] p-[10px] max-[350px]:right-[8px] max-[350px]:w-[108px]'
        }`}
      >
        <div className={`flex justify-between font-black text-[#0f766e] ${desktop ? 'text-[18px]' : 'text-[11px]'}`}>
          <span>JANUARY</span>
          <span>2027</span>
        </div>
        <div className={`grid grid-cols-7 ${desktop ? 'mt-[14px] gap-[6px]' : 'mt-[7px] gap-[3px]'}`}>
          {Array.from({ length: 28 }, (_, i) => (
            <i
              key={i}
              className={`grid aspect-square place-items-center font-extrabold not-italic ${
                desktop ? 'rounded-[7px] text-[12px]' : 'rounded-[4px] text-[7.5px]'
              } ${
                i < 9
                  ? 'bg-[#0f766e] text-white'
                  : i === 9
                    ? 'bg-[#f59e0b] text-white shadow-[0_0_0_2px_#fde68a]'
                    : 'bg-[#d9efec] text-[#4d7a74]'
              }`}
            >
              {i < 9 ? '✓' : i + 1}
            </i>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ---------------- Generic (admin ka unknown id) ---------------- */

const GenericSlide: React.FC<HeroBannerSlideProps> = (props) => {
  const { banner, desktop, liveLine, loadImage } = props;
  const bg = banner.gradient.includes('gradient')
    ? banner.gradient.match(/#[0-9a-f]{6}/i)?.[0] || '#173f8f'
    : banner.gradient;
  return (
    <div className="relative flex h-full items-center overflow-hidden text-white" style={{ background: bg }}>
      {banner.imageUrl && loadImage ? (
        <div className="absolute right-0 top-0 h-full w-[36%]">
          <img
            src={banner.imageUrl}
            alt={banner.imageAlt || ''}
            loading={props.isFirst ? 'eager' : 'lazy'}
          fetchPriority={props.isFirst ? 'high' : 'low'}
            decoding="async"
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 shadow-[inset_36px_0_36px_-18px_rgba(23,63,143,0.65)]" />
        </div>
      ) : null}
      <SlideContent
        {...props}
        desktop={!!desktop}
        isFirst={!!props.isFirst}
        isActive={!!props.isActive}
        pillClassName="border border-white/25 bg-white/[0.14] text-white"
        pillText={liveLine ? liveLine.replace(/\.$/, '') : banner.eyebrow}
        descClassName="text-[#c7d7f5]"
        ctaClassName="bg-white text-[#1748b5]"
        maxWidthClassName="max-w-[60%]"
      />
      {!banner.imageUrl ? (
        <BannerArt
          bannerId={banner.id}
          ctaUrl={banner.ctaUrl}
          className={
            desktop
              ? 'absolute right-[74px] top-1/2 h-[262px] w-[262px] -translate-y-1/2 rotate-[3deg] drop-shadow-[0_16px_28px_rgba(10,25,60,0.35)]'
              : 'absolute right-[12px] top-1/2 h-[118px] w-[118px] -translate-y-1/2 rotate-[3deg] drop-shadow-[0_10px_16px_rgba(10,25,60,0.35)] max-[350px]:right-[2px] max-[350px]:h-[96px] max-[350px]:w-[96px]'
          }
        />
      ) : null}
    </div>
  );
};

/* ---------------- Kids Worksheets (poori banner image) ---------------- */

const KidsSlide: React.FC<HeroBannerSlideProps> = ({ banner, loadImage, isFirst }) => (
  <div className="relative h-full overflow-hidden bg-[#eaf3ff]">
    {loadImage ? (
      <img
        src={banner.imageUrl}
        alt={banner.imageAlt || banner.heading}
        loading={isFirst ? 'eager' : 'lazy'}
        fetchPriority={isFirst ? 'high' : 'low'}
        decoding="async"
        className="h-full w-full object-cover"
      />
    ) : null}
  </div>
);

export const HeroBannerSlide: React.FC<HeroBannerSlideProps> = (props) => {
  const { banner, desktop } = props;
  // Android app me offer/pass/planner slide ki jagah neutral free-demo slide
  // (price/buy CTA app me nahi dikhega; click carousel pyq par le jata hai).
  if (
    isAndroidApp() &&
    (banner.id === 'new-year-offer' || banner.id === 'test-pass' || banner.id === 'exam-planner')
  ) {
    const neutral: HeroBanner = {
      ...banner,
      id: 'pyq-library',
      eyebrow: 'PYQ + CBT',
      heading: 'Free demo paper. Practice shuru karo.',
      description: 'Har live exam ka demo paper app me hi try karo — OMR aur CBT dono mode.',
      ctaLabel: 'Demo dekho',
      ctaUrl: 'pyq',
      gradient: '#173f8f',
      imageUrl: undefined,
    };
    return (
      <article
        aria-hidden={!props.isActive}
        onClick={() => { if (props.isActive) props.onCta(); }}
        className={`relative w-full shrink-0 cursor-pointer overflow-hidden ${props.compact ? 'h-full min-h-[276px]' : desktop ? 'h-[340px]' : 'h-[196px]'}`}
      >
        <GenericSlide {...props} banner={neutral} />
      </article>
    );
  }
  const body = (() => {
    switch (banner.id) {
      case 'handwritten-notes':
        return <NotesSlide {...props} />;
      case 'new-year-offer':
        return <OfferSlide {...props} />;
      case 'omr-practice':
        return <OmrSlide {...props} />;
      case 'cbt-demo':
        return <CbtSlide {...props} />;
      case 'pyq-library':
        return <PyqSlide {...props} />;
      case 'free-omr-pdf':
        return <PdfSlide {...props} />;
      case 'test-pass':
        return <PassSlide {...props} />;
      case 'exam-planner':
        return <PlannerSlide {...props} />;
      case 'kids-worksheets':
        return <KidsSlide {...props} />;
      default:
        return <GenericSlide {...props} />;
    }
  })();
  return (
    <article
      aria-hidden={!props.isActive}
      onClick={() => {
        if (props.isActive) props.onCta();
      }}
      className={`relative w-full shrink-0 cursor-pointer overflow-hidden ${props.compact ? 'h-full min-h-[276px]' : desktop ? 'h-[340px]' : 'h-[196px]'}`}
    >
      {body}
    </article>
  );
};
