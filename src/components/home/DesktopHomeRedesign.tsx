import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  History,
  ListChecks,
  MonitorCheck,
  Pause,
  PenLine,
  PenTool,
  Play,
  Upload,
  X,
} from 'lucide-react';
import { trackOMREvent } from '../../utils/analytics';
import { isAndroidApp } from '../../utils/appContext';
import { isTestPassOfferActive, testPassPriceLabel } from '../../lib/testPassOffer';
import { NEW_YEAR_OFFER_BANNER } from '../../data/heroBanners';
import { HeroBannerSlide } from './HeroBannerSlide';
import type { PracticeLaunchConfig } from '../../types/omr';

/**
 * Desktop homepage — OMRWallah-Desktop-Redesign.html same-to-same
 * (text, hover, column, size file jaisa hi). Mobile homepage alag hai,
 * ye sirf md se upar dikhta hai.
 */

interface DesktopHomeRedesignProps {
  pyqCount: number;
  cbtCount: number;
  pdfCount: number;
  onNavigate: (route: string, section: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
}

const CARD =
  'rounded-[15px] border border-[#dfe6ef] bg-white shadow-[0_2px_8px_rgba(25,45,80,0.045)]';
const BTN =
  'inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] font-[650] text-[#15233e] transition-[border-color,background-color] duration-150 hover:border-[#9eb8f4] hover:bg-[#f9fbff] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2';
/* Primary alag poora class hai: BTN ke bg-white se takraav nahi, warna button safed dikhta tha */
const BTN_PRIMARY =
  'inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-[15px] py-[10px] font-[650] text-white transition-[border-color,background-color] duration-150 hover:border-[#1647bf] hover:bg-[#1647bf] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2';
const ICO =
  'grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[12px] bg-[#eaf0ff] text-[#235ee8]';
const ICON_CLS = 'h-5 w-5 stroke-[1.8]';
const ICON_SM = 'h-4 w-4 stroke-[1.8]';
const LINK =
  'inline-flex items-center gap-[6px] font-[650] text-[#235ee8] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2';

const EXAM_LIST: Array<[string, string, string, string | null]> = [
  ['CTET', 'CT', 'Teaching', 'ctet-omr-sheet'],
  ['MP TET Varg 2', 'V2', 'Teaching', 'mptet-varg-2-omr-sheet'],
  ['MP TET Varg 3', 'V3', 'Teaching', 'mptet-varg-3-omr-sheet'],
  ['NEET', 'NE', 'Entrance', 'neet-omr-sheet'],
  ['UPSC', 'UP', 'Government', 'upsc-omr-sheet'],
  ['MPPSC', 'MP', 'Government', 'mppsc-omr-sheet'],
  ['SSC', 'SS', 'Government', 'ssc-omr-sheet'],
  ['Railway', 'RR', 'Government', null],
  ['REET', 'RE', 'Teaching', 'reet-omr-sheet'],
  ['UPTET', 'UT', 'Teaching', 'uptet-omr-sheet'],
  ['JEE', 'JE', 'Entrance', 'jee-omr-sheet'],
  ['UPPSC', 'UPP', 'Government', null],
  ['Banking', 'BK', 'Government', null],
  ['MP Police', 'PL', 'Government', null],
];

export const DesktopHomeRedesign: React.FC<DesktopHomeRedesignProps> = ({
  pyqCount,
  cbtCount,
  pdfCount,
  onNavigate,
  onStartPractice,
}) => {
  const [slide, setSlide] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hovering, setHovering] = useState(false);
  const [showAllExams, setShowAllExams] = useState(false);
  const [previewQ, setPreviewQ] = useState<number | null>(null);
  const inApp = isAndroidApp();

  const slides = [
    {
      cls: 'notes',
      eyebrow: 'नया · HANDWRITTEN NOTES',
      title: 'हाथ की लिखाई वाले Notes',
      desc: 'CTET · MP TET — शुद्ध हिंदी + शुद्ध English अलग PDF, Basic to Advance, हर अध्याय के बाद MCQ + हल।',
      cta: 'मुफ़्त Sample देखें',
      route: 'notes',
      score: inApp ? 'Sample' : '₹149',
      scoreLabel: 'CTET / MP TET Notes',
    },
    {
      cls: '',
      eyebrow: inApp ? 'PYQ + CBT' : isTestPassOfferActive() ? 'NEW YEAR OFFER · TEST PASS' : 'TEST PASS',
      title: inApp ? 'Free demo paper.\nPractice shuru karo.' : isTestPassOfferActive() ? 'Offer Test Pass.\nSab paper khule.' : 'Test Pass.\nSab paper khule.',
      desc: inApp ? 'Har live exam ka demo paper app me hi try karo — OMR aur CBT dono mode.' : `Teaching ${testPassPriceLabel('teaching')} · All Govt ${testPassPriceLabel('all-govt')} — 6 mahine, ek payment, auto-renewal nahi.`,
      cta: inApp ? 'Demo dekho' : isTestPassOfferActive() ? 'Offer dekho' : 'Pass dekho',
      route: inApp ? 'pyq' : 'test-pass',
      score: inApp ? 'Free' : testPassPriceLabel('teaching'),
      scoreLabel: inApp ? 'Demo papers' : isTestPassOfferActive() ? 'Teaching Pass · All Govt bhi offer me' : 'Teaching Pass · 6 mahine',
    },
    {
      cls: '',
      eyebrow: 'FREE PRINTABLE SHEETS',
      title: 'Print. Practice.\nImprove.',
      desc: 'Choose a ready-to-print A4 answer sheet or create your own.',
      cta: 'Browse free PDFs',
      route: 'omr-sheet-pdf',
      score: 'A4',
      scoreLabel: 'Print-ready format',
    },
    {
      cls: '',
      eyebrow: 'PYQ + CBT',
      title: 'PYQ + CBT practice.\nMore confidence.',
      desc: 'Purane paper OMR aur CBT, dono mode me lagao — result turant.',
      cta: 'Browse PYQ papers',
      route: 'pyq',
      score: pyqCount + cbtCount > 0 ? String(pyqCount + cbtCount) : '…',
      scoreLabel: 'PYQ + CBT papers live',
    },
    // Android app me Kids paid slide nahi (app me kharidari band hai).
    ...(inApp
      ? []
      : [
          {
            cls: 'kids',
            eyebrow: 'KIDS WORKSHEETS',
            title: '1500 Worksheets',
            desc: 'Hindi, English, Maths, Coloring — bachcho ke liye.',
            cta: 'Abhi Dekho',
            route: 'kids-worksheets',
            score: '₹199',
            scoreLabel: 'Kids Worksheets',
          },
        ]),
  ];
  const s = slides[slide];
  const isNotes = s.cls === 'notes';
  // Mobile wala New Year banner design laptop par bhi (slide 2, offer window me).
  const isOffer = !inApp && slide === 1 && isTestPassOfferActive();
  const isKids = s.cls === 'kids';

  useEffect(() => {
    if (!auto || hovering) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setSlide((v) => (v + 1) % slides.length);
    }, 8500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, hovering]);

  const go = (route: string, section: string) => (e: React.MouseEvent) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route, section);
    }
  };

  const shortcuts = [
    {
      route: 'notes',
      icon: <PenLine className="h-6 w-6 stroke-[1.8]" aria-hidden="true" />,
      title: 'Handwritten Notes',
      desc: inApp ? 'CTET · MP TET' : 'CTET · MP TET · ₹149',
      cta: 'Free sample',
      color: 'bg-[#fff2dd] text-[#a66618]',
    },
    {
      route: 'omr-sheet-pdf',
      icon: <FileText className="h-6 w-6 stroke-[1.8]" aria-hidden="true" />,
      title: 'Free OMR PDFs',
      desc: 'Exam-wise & blank A4 sheets',
      cta: 'Download now',
      color: '',
    },
    {
      route: 'practice',
      icon: <ListChecks className="h-6 w-6 stroke-[1.8]" aria-hidden="true" />,
      title: 'OMR Practice',
      desc: 'Fill bubbles, check your answers',
      cta: 'Start practice',
      color: '',
    },
    {
      route: 'cbt',
      icon: <MonitorCheck className="h-6 w-6 stroke-[1.8]" aria-hidden="true" />,
      title: 'CBT Practice',
      desc: cbtCount > 0 ? `${cbtCount} CBT tests` : 'Tests load ho rahe hain…',
      cta: 'Try free demo',
      color: 'bg-[#e5f6f0] text-[#087e69]',
    },
    {
      route: 'pyq',
      icon: <BookOpen className="h-6 w-6 stroke-[1.8]" aria-hidden="true" />,
      title: 'Previous Year Papers',
      desc: pyqCount > 0 ? `${pyqCount} OMR PYQ papers` : 'Papers load ho rahe hain…',
      cta: 'Browse papers',
      color: 'bg-[#fff2dd] text-[#a66618]',
    },
  ];

  const stats: Array<[number | null, string]> = [
    [pyqCount + cbtCount > 0 ? pyqCount + cbtCount : null, 'Total OMR + CBT'],
    [pyqCount > 0 ? pyqCount : null, 'OMR PYQs'],
    [cbtCount > 0 ? cbtCount : null, 'CBT tests'],
    [pdfCount > 0 ? pdfCount : null, 'OMR sheet PDFs'],
  ];

  const utils = [
    { route: 'creator', icon: <PenTool className={ICON_CLS} aria-hidden="true" />, title: 'Create OMR', desc: 'Customize 5–200 questions' },
    { route: 'blank-omr-sheet-pdf', icon: <Download className={ICON_CLS} aria-hidden="true" />, title: 'Blank OMR PDFs', desc: 'Free A4 downloads' },
    { route: 'pyq/local-practice', icon: <Upload className={ICON_CLS} aria-hidden="true" />, title: 'Upload your own PDF', desc: 'Practice with your question paper' },
    { route: 'exam-planner', icon: <Calendar className={ICON_CLS} aria-hidden="true" />, title: 'Exam Planner', desc: 'Plan and revise your studies' },
  ];

  const miniPaper = (n: number) => {
    const rows = Math.min(25, Math.ceil(n / 2));
    return (
      <div
        aria-hidden="true"
        className="aspect-[210/297] w-[102px] overflow-hidden border border-[#c9d3e2] bg-white px-[7px] py-[8px] text-[#15233e] shadow-[0_2px_8px_rgba(25,45,80,0.08)] max-[1000px]:w-[86px]"
      >
        <div className="border-b border-[#b5c2d6] pb-[3px] text-center text-[5px] font-extrabold tracking-[0.04em]">
          OMR ANSWER SHEET
        </div>
        <div className="mt-[4px] grid grid-cols-4 gap-[3px]">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className="block h-[3px] rounded-full bg-[#dce3ec]" />
          ))}
        </div>
        <div className="mt-[5px] grid grid-cols-2 gap-[6px]">
          {[0, 1].map((c) => (
            <div key={c}>
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="flex items-center gap-[2px] py-[0.5px] text-[4px] leading-none text-[#66758c]">
                  <span className="w-[7px] text-right">{i + 1 + c * rows}</span>
                  {[0, 1, 2, 3].map((b) => (
                    <i key={b} className="block h-[4px] w-[4px] rounded-full border border-[#a3b7d5]" />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-[4px] border-t border-[#adb6c2] pt-[2px] text-center text-[4px] text-[#66758c]">
          A4 • SAMPLE PREVIEW
        </div>
      </div>
    );
  };

  const pdfCard = (q: number) => (
    <article key={q} className={`${CARD} grid min-h-[216px] grid-cols-[138px_1fr] overflow-hidden max-[1200px]:grid-cols-[122px_1fr] max-[1000px]:grid-cols-[110px_1fr]`}>
      <div className="grid place-items-center border-r border-[#dfe6ef] bg-[#f6f8fc] p-[15px] max-[1000px]:p-[10px]">
        {miniPaper(q)}
      </div>
      <div className="flex flex-col gap-[9px] p-[17px] max-[1000px]:p-[12px]">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-[5px] whitespace-nowrap rounded-[6px] bg-[#f1f4f8] px-2 py-1 text-[11px] font-bold text-[#53647c]">
            {q} QUESTIONS
          </span>
          <span className="inline-flex items-center gap-[5px] whitespace-nowrap rounded-[6px] bg-[#e6f5ed] px-2 py-1 text-[11px] font-bold text-[#187448]">
            FREE
          </span>
        </div>
        <h3 className="m-0 text-[17px] font-bold leading-[1.35] tracking-[-0.22px] max-[1000px]:text-[15px]">
          {q} Questions Blank OMR Sheet
        </h3>
        <p className="m-0 text-[12px] text-[#66758c]">A4 black-and-white · 4 options · printable</p>
        <div className="mt-auto flex gap-[7px] max-[1000px]:flex-wrap">
          <a
            href={`/pdfs/omr-sheet-${q}-questions.pdf`}
            download={`omr-sheet-${q}-questions.pdf`}
            onClick={() =>
              trackOMREvent('pdf_downloaded', {
                template_id: `blank-${q}q`,
                exam_type: 'blank',
                question_count: q,
                options_count: 4,
                source_page: 'desktop_home_popular_pdf',
                action_type: 'static_pdf',
              })
            }
            className={`${BTN_PRIMARY} flex-1 max-[1000px]:text-[12px]`}
          >
            <Download className={ICON_SM} aria-hidden="true" />
            Download PDF
          </a>
          <button type="button" onClick={() => setPreviewQ(q)} className={`${BTN} flex-1 max-[1000px]:text-[12px]`}>
            <Eye className={ICON_SM} aria-hidden="true" />
            Preview
          </button>
        </div>
        <div className="flex gap-[7px] max-[1000px]:flex-wrap">
          <button
            type="button"
            onClick={() => {
              if (onStartPractice) {
                onStartPractice({
                  id: `blank-${q}q-practice`,
                  name: `Blank ${q}Q Practice Sheet`,
                  questionsCount: q,
                  durationMinutes: q === 50 ? 45 : 150,
                  optionsCount: 4,
                  examType: 'blank',
                });
              } else {
                onNavigate('practice', 'desktop_home_pdf_practice');
              }
            }}
            className={`${BTN} flex-1 border-[#dfe9ff] bg-[#edf3ff] text-[#1647bf] hover:border-[#9eb8f4] hover:bg-[#f9fbff] max-[1000px]:text-[12px]`}
          >
            <ListChecks className={ICON_SM} aria-hidden="true" />
            Practice online
          </button>
          <a href="/creator" onClick={go('creator', 'desktop_home_pdf_customize')} className={`${BTN} flex-1 max-[1000px]:text-[12px]`}>
            <PenTool className={ICON_SM} aria-hidden="true" />
            Customize
          </a>
        </div>
      </div>
    </article>
  );

  return (
    <div className="hidden bg-[#f3f6fb] text-[14px] leading-[1.5] text-[#15233e] [font-family:Inter,'Segoe_UI',Arial,sans-serif] md:block">
      <div className="mx-auto w-[calc(100%-36px)] pb-[34px] pt-[25px] min-[1001px]:w-[min(1320px,calc(100%-56px))]">
        <p className="sr-only">
          Practice Your Exam Papers with Free OMR Sheets, PYQ Papers and CBT Tests on OMRWallah.
        </p>

        {/* Hero slider + Test Pass */}
        <div className="grid grid-cols-[1.75fr_1fr] gap-4 min-[1001px]:grid-cols-[2.2fr_1fr]">
          <section
            aria-label="Featured"
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
            className={`relative min-h-[276px] overflow-hidden rounded-[18px] ${
              isKids
                ? 'border border-[#dfe6ef] bg-[#eaf3ff]'
                : isOffer
                ? 'border border-[#dfe6ef] bg-white text-[#15233e]'
                : `grid grid-cols-[1.25fr_0.85fr] items-center gap-[18px] px-[34px] py-[30px] max-[1200px]:px-6 max-[1200px]:py-[27px] max-[1000px]:gap-1 ${
                    isNotes
                      ? 'border border-[#eadfbe] bg-[#fffdf3] text-[#15233e]'
                      : 'bg-[linear-gradient(114deg,#112b58_0%,#194991_100%)] text-white'
                  }`
            }`}
          >
            {isKids ? (
              <a
                href="https://kids.omrwallah.in"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Kids Worksheets — 1500 worksheets, kids.omrwallah.in par dekho"
                onClick={() =>
                  trackOMREvent('hero_banner_click', {
                    banner_id: 'kids-worksheets',
                    banner_title: '1500 Worksheets',
                    banner_position: 5,
                    banner_destination: 'https://kids.omrwallah.in',
                  })
                }
                className="absolute inset-0 block"
              >
                <img
                  src="/images/kids-worksheets-banner.webp"
                  alt="1500 Kids Worksheets — Hindi, English, Maths, Coloring, sirf 199 rupaye"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </a>
            ) : isOffer ? (
              <HeroBannerSlide
                banner={NEW_YEAR_OFFER_BANNER}
                desktop
                compact
                isActive
                onCta={() => onNavigate('test-pass', 'desktop_home_hero_offer')}
              />
            ) : (
              <>
            <div className="relative z-[2]">
              <div
                className={`text-[12px] font-[650] tracking-[1px] ${isNotes ? 'text-[#b3541e]' : 'text-[#c4d8ff]'}`}
              >
                {s.eyebrow}
              </div>
              <h1
                className={`m-0 my-3 max-w-[480px] whitespace-pre-line font-bold leading-[1.15] tracking-[-1.15px] ${
                  isNotes
                    ? 'text-[32px] text-[#15233e] [font-family:\'Segoe_Print\',\'Comic_Sans_MS\',cursive]'
                    : 'text-[36px] text-white max-[1200px]:text-[32px] max-[1000px]:text-[30px]'
                }`}
              >
                {s.title}
              </h1>
              <p className={`m-0 max-w-[440px] text-[15px] ${isNotes ? 'text-[#5b5340]' : 'text-[#d7e5ff]'}`}>
                {s.desc}
              </p>
              <a
                href={`/${s.route}`}
                onClick={go(s.route, 'desktop_home_hero')}
                className={`${BTN} mt-[21px] min-h-[44px] border-0 shadow-[0_3px_8px_rgba(16,40,77,0.19)] ${
                  isNotes
                    ? 'bg-[#e84393] text-white shadow-[0_3px_8px_rgba(232,67,147,0.25)] hover:border-0 hover:bg-[#e84393]'
                    : 'bg-white text-[#1745a5] hover:border-0 hover:bg-[#f9fbff]'
                }`}
              >
                {s.cta}
                <ArrowRight className={ICON_SM} aria-hidden="true" />
              </a>
            </div>
            <div aria-hidden="true" className="relative grid min-h-[220px] place-items-center max-[1000px]:origin-center max-[1000px]:scale-[0.84]">
              <div
                className={`relative -left-4 h-[204px] w-[151px] -rotate-[7deg] rounded-[8px] px-3 py-[13px] text-[#15233e] shadow-[0_10px_35px_rgba(9,37,76,0.33)] ${
                  isNotes
                    ? 'w-[175px] border-l-[3px] border-l-[#f2a7a7] bg-[repeating-linear-gradient(#fffdf3,#fffdf3_19px,#dbe7f5_20px)]'
                    : 'bg-white'
                }`}
              >
                <div
                  className={`border-b border-[#b5c2d6] pb-[7px] text-center font-extrabold ${
                    isNotes
                      ? 'text-[11px] text-[#c2185b] [font-family:\'Segoe_Print\',\'Comic_Sans_MS\',cursive]'
                      : 'text-[8px]'
                  }`}
                >
                  {isNotes ? 'CTET CDP Notes ✍' : 'OMR ANSWER SHEET'}
                </div>
                <div className="mt-[10px] h-1 w-[85%] rounded-[4px] bg-[#dce3ec]" />
                <div className="mt-[10px] h-1 w-[65%] rounded-[4px] bg-[#dce3ec]" />
                <div className="mt-[10px] grid grid-cols-4 gap-[6px]">
                  {Array.from({ length: 28 }, (_, i) => (
                    <i
                      key={i}
                      className={`block h-[10px] w-[10px] rounded-full border ${
                        [1, 6, 8, 15, 18, 23, 25].includes(i)
                          ? 'border-[#245de5] bg-[#245de5]'
                          : 'border-[#a3b7d5]'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="absolute bottom-4 right-0 rotate-[3deg] rounded-[12px] bg-white px-[15px] py-3 text-[11px] font-semibold text-[#15233e] shadow-[0_8px_20px_rgba(8,35,71,0.33)]">
                {s.scoreLabel}
                <strong className="block text-[22px] font-bold text-[#087e69]">{s.score}</strong>
              </div>
            </div>
              </>
            )}
            <div className={`absolute bottom-[14px] flex items-center gap-[5px] ${isOffer ? 'left-[60px]' : 'left-[34px] max-[1200px]:left-6'}`}>
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setSlide(i)}
                  className={`h-[7px] rounded-[20px] border-0 p-0 ${
                    slide === i
                      ? `w-[21px] ${isOffer ? 'bg-[#c62828]' : isNotes ? 'bg-[#e84393]' : 'bg-white'}`
                      : `w-[7px] ${isOffer ? 'bg-[#c9d4e4]' : isNotes ? 'bg-[#d8cfae]' : 'bg-[#a7c2ef]/50'}`
                  }`}
                />
              ))}
              <button
                type="button"
                aria-label={auto ? 'Pause slides' : 'Play slides'}
                onClick={() => setAuto((v) => !v)}
                className={`ml-[6px] grid h-[20px] w-[20px] place-items-center rounded-[7px] border-0 text-[10px] ${
                  isOffer ? 'bg-[#eef2f8] text-[#14213a]' : isNotes ? 'bg-[#f3ecd7] text-[#7a6a3f]' : 'bg-white/10 text-white'
                }`}
              >
                {auto ? <Pause className="h-2.5 w-2.5" aria-hidden="true" /> : <Play className="h-2.5 w-2.5" aria-hidden="true" />}
              </button>
            </div>
            <div className="absolute bottom-3 right-[14px] flex gap-[6px]">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => setSlide((v) => (v - 1 + slides.length) % slides.length)}
                className={`grid h-[25px] w-[25px] place-items-center rounded-[7px] border-0 ${
                  isOffer ? 'bg-[#eef2f8] text-[#14213a]' : isNotes ? 'bg-[#f3ecd7] text-[#7a6a3f]' : 'bg-white/10 text-white'
                }`}
              >
                <ChevronLeft className={ICON_SM} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setSlide((v) => (v + 1) % slides.length)}
                className={`grid h-[25px] w-[25px] place-items-center rounded-[7px] border-0 ${
                  isOffer ? 'bg-[#eef2f8] text-[#14213a]' : isNotes ? 'bg-[#f3ecd7] text-[#7a6a3f]' : 'bg-white/10 text-white'
                }`}
              >
                <ChevronRight className={ICON_SM} aria-hidden="true" />
              </button>
            </div>
          </section>

          <section
            aria-label="Test Pass"
            className="relative flex flex-col justify-between gap-[13px] overflow-hidden rounded-[18px] border border-[#e4dfcc] bg-white px-[25px] pb-[21px] pt-6 before:absolute before:left-0 before:right-0 before:top-0 before:h-[6px] before:bg-[#e9b553] before:content-['']"
          >
            <div className="flex items-center gap-3">
              <span className={`${ICO} bg-[#fff2dd] text-[#a66618]`}>
                <Crown className="h-6 w-6 stroke-[1.8]" aria-hidden="true" />
              </span>
              <div>
                <h2 className="m-0 text-[22px] font-bold leading-[1.25] tracking-[-0.55px]">Test Pass</h2>
                <p className="m-0 text-[#66758c]">{inApp ? 'Apna access status dekhein' : '6 months · one-time payment'}</p>
              </div>
            </div>
            {!inApp && (
            <div className="text-[32px] font-extrabold tracking-[-1px]">
              {testPassPriceLabel('teaching')} <small className="text-[12px] font-semibold tracking-normal text-[#66758c]">onwards / 6 months</small>
            </div>
            )}
            <div className="grid gap-[5px] text-[13px] text-[#546477]">
              {[
                'Teaching or All Govt Exam access',
                'New papers during validity',
                'OMR + CBT · no auto-renewal',
              ].map((point) => (
                <span key={point} className="flex items-center gap-[6px]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 stroke-[1.8] text-[#087e69]" aria-hidden="true" />
                  {point}
                </span>
              ))}
            </div>
            <a
              href="/test-pass"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  trackOMREvent('test_pass_cta_clicked', { source: 'desktop_home_pass_promo' });
                  onNavigate('test-pass', 'desktop_home_pass_promo');
                }
              }}
              className={`${BTN_PRIMARY} w-full`}
            >
              <ArrowRight className={ICON_SM} aria-hidden="true" />
              {inApp ? 'Status dekhein' : 'Compare plans'}
            </a>
          </section>
        </div>

        {/* Start your preparation */}
        <section className="mt-7" aria-label="Start your preparation">
          <div className="mb-[14px] flex items-center justify-between gap-3">
            <h2 className="m-0 text-[22px] font-bold leading-[1.25] tracking-[-0.55px]">Start your preparation</h2>
            <a href="/mock-tests" onClick={go('mock-tests', 'desktop_home_mock_link')} className={LINK}>
              <Clock className={ICON_SM} aria-hidden="true" />
              Mock Tests
            </a>
          </div>
          <div className="grid grid-cols-2 gap-[13px] min-[1001px]:grid-cols-5">
            {shortcuts.map((card) => (
              <a
                key={card.title}
                href={`/${card.route}`}
                onClick={go(card.route, 'desktop_home_shortcut')}
                className={`${CARD} relative flex min-h-[112px] items-start gap-3 p-[17px] transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-px hover:border-[#a7bff6] hover:shadow-[0_4px_16px_rgba(31,74,215,0.05)] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2 max-[1200px]:gap-[9px] max-[1200px]:p-[14px]`}
              >
                <span className={`${ICO} ${card.color}`}>{card.icon}</span>
                <span className="min-w-0 flex-1">
                  <h3 className="m-0 text-[17px] font-bold leading-[1.35] tracking-[-0.22px]">{card.title}</h3>
                  <p className="m-0 mt-1 text-[12px] text-[#66758c]">{card.desc}</p>
                  <span className={`${LINK} mt-[7px] text-[12px]`}>
                    {card.cta}
                    <ArrowRight className={ICON_SM} aria-hidden="true" />
                  </span>
                </span>
                <span className="ml-auto text-[#7b8da8] max-[1200px]:hidden">
                  <ChevronRight className={ICON_CLS} aria-hidden="true" />
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Stats */}
        <div className={`${CARD} mt-[22px] grid grid-cols-4 py-[15px]`} aria-label="Live papers count">
          {stats.map(([value, label], i) => (
            <div
              key={label}
              className={`text-center leading-[1.4] ${i < stats.length - 1 ? 'border-r border-[#dfe6ef]' : ''}`}
            >
              {value === null ? (
                <span className="mx-auto block h-[24px] w-[52px] animate-pulse rounded-[6px] bg-[#e3eaf4]" aria-label="Count load ho raha hai" />
              ) : (
                <strong className="text-[24px] font-extrabold tracking-[-0.6px] tabular-nums">{value}</strong>
              )}
              <span className="block text-[12px] text-[#66758c]">{label}</span>
            </div>
          ))}
        </div>

        {/* Popular exams */}
        <section className="mt-7" aria-label="Popular exams">
          <div className="mb-[14px] flex items-center justify-between gap-3">
            <div>
              <h2 className="m-0 text-[22px] font-bold leading-[1.25] tracking-[-0.55px]">Popular exams</h2>
              <p className="m-0 mt-1 text-[#66758c]">Choose your exam to find relevant resources.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllExams((v) => !v)}
              className={`${BTN} min-h-0 px-3 py-2 text-[12px]`}
            >
              {showAllExams ? 'Show fewer' : 'View all exams'}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-3 min-[1201px]:grid-cols-6">
            {EXAM_LIST.slice(0, showAllExams ? EXAM_LIST.length : 6).map(([name, initials, category, slug]) => (
              <a
                key={name}
                href={slug ? `/${slug}` : '/pyq'}
                onClick={go(slug || 'pyq', 'desktop_home_popular_exam')}
                className={`${CARD} flex min-h-[76px] items-center gap-[10px] p-[15px] transition-[border-color] duration-150 hover:border-[#b1c6f7] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2`}
              >
                <span
                  className={`${ICO} h-[38px] w-[38px] rounded-[10px] text-[11px] font-extrabold tracking-[-0.3px] ${
                    category === 'Teaching'
                      ? ''
                      : category === 'Entrance'
                        ? 'bg-[#e5f6f0] text-[#087e69]'
                        : 'bg-[#f0eaff] text-[#6755bb]'
                  }`}
                >
                  {initials}
                </span>
                <span className="min-w-0">
                  <h3 className="m-0 text-[14px] font-bold leading-[1.35]">{name}</h3>
                  <p className="m-0 text-[11px] text-[#66758c]">{category}</p>
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Answer sheets & tools + Your preparation */}
        <section className="mt-7 grid grid-cols-[1.4fr_1fr] gap-4" aria-label="Answer sheets, tools and your preparation">
          <div>
            <div className="mb-[14px] flex items-center justify-between gap-3">
              <h2 className="m-0 text-[22px] font-bold leading-[1.25] tracking-[-0.55px]">Answer sheets &amp; tools</h2>
            </div>
            <div className={`${CARD} grid grid-cols-2 overflow-hidden`}>
              {utils.map((tool, i) => (
                <a
                  key={tool.title}
                  href={`/${tool.route}`}
                  onClick={go(tool.route, 'desktop_home_tools')}
                  className={`flex items-center gap-[10px] p-4 transition-[background-color] duration-150 hover:bg-[#f8faff] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:-outline-offset-2 ${
                    i % 2 === 0 ? 'border-r border-[#dfe6ef]' : ''
                  } ${i < 2 ? 'border-b border-[#dfe6ef]' : ''}`}
                >
                  <span className={`${ICO} h-9 w-9 rounded-[9px]`}>{tool.icon}</span>
                  <span className="min-w-0">
                    <h3 className="m-0 text-[14px] font-bold leading-[1.35]">{tool.title}</h3>
                    <p className="m-0 text-[12px] text-[#66758c]">{tool.desc}</p>
                  </span>
                  <ChevronRight className={`${ICON_CLS} shrink-0 text-[#7b8da8]`} aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-[14px] flex items-center justify-between gap-3">
              <h2 className="m-0 text-[22px] font-bold leading-[1.25] tracking-[-0.55px]">Your preparation</h2>
              <a href="/results" onClick={go('results', 'desktop_home_history')} className={LINK}>
                View history
              </a>
            </div>
            <div className={`${CARD} p-[22px] py-2`}>
              <div className="flex items-center gap-3 border-b border-[#dfe6ef] py-[13px]">
                <span className={`${ICO} h-9 w-9 rounded-[9px]`}>
                  <History className={ICON_CLS} aria-hidden="true" />
                </span>
                <span>
                  <strong className="block">Your practice history</strong>
                  <p className="m-0 text-[#66758c]">Completed tests appear here.</p>
                </span>
              </div>
              <div className="flex items-center gap-3 py-[13px]">
                <span className={`${ICO} h-9 w-9 rounded-[9px] bg-[#f0eaff] text-[#6755bb]`}>
                  <Bookmark className={ICON_CLS} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block">Saved sheets &amp; purchases</strong>
                  <p className="m-0 text-[#66758c]">Access these in your live account.</p>
                </span>
                <a href="/profile" onClick={go('profile', 'desktop_home_profile')} className={`${BTN} min-h-0 px-3 py-2 text-[12px]`}>
                  Profile
                  <ExternalLink className={ICON_SM} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Popular free OMR sheets */}
        <section className="mt-7" aria-label="Popular free OMR sheets">
          <div className="mb-[14px] flex items-center justify-between gap-3">
            <h2 className="m-0 text-[22px] font-bold leading-[1.25] tracking-[-0.55px]">Popular free OMR sheets</h2>
            <a href="/omr-sheet-pdf" onClick={go('omr-sheet-pdf', 'desktop_home_pdf_view_all')} className={LINK}>
              View all PDFs
            </a>
          </div>
          <div className="grid grid-cols-2 gap-[14px]">
            {pdfCard(50)}
            {pdfCard(150)}
          </div>
        </section>
      </div>

      {/* PDF preview modal */}
      {previewQ !== null && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#0f1e3d]/50 p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`${previewQ} Questions Blank OMR Sheet preview`}
          onClick={() => setPreviewQ(null)}
        >
          <div
            className="w-full max-w-[420px] rounded-[15px] bg-white p-[22px] shadow-[0_20px_50px_rgba(9,37,76,0.35)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <h3 className="m-0 text-[17px] font-bold leading-[1.35]">{previewQ} Questions Blank OMR Sheet</h3>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setPreviewQ(null)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border border-[#dfe6ef] bg-white text-[#516078] hover:bg-[#f9fbff]"
              >
                <X className={ICON_SM} aria-hidden="true" />
              </button>
            </div>
            <div className="flex justify-center rounded-[10px] bg-[#f3f6fb] p-5">{miniPaper(previewQ)}</div>
            <p className="mb-0 mt-3 text-[#66758c]">
              Schematic preview only. Download the actual print-ready sheet from the live site.
            </p>
            <div className="mt-4 flex gap-[7px]">
              <a
                href={`/pdfs/omr-sheet-${previewQ}-questions.pdf`}
                download={`omr-sheet-${previewQ}-questions.pdf`}
                onClick={() =>
                  trackOMREvent('pdf_downloaded', {
                    template_id: `blank-${previewQ}q`,
                    exam_type: 'blank',
                    question_count: previewQ,
                    options_count: 4,
                    source_page: 'desktop_home_pdf_preview',
                    action_type: 'static_pdf',
                  })
                }
                className={`${BTN_PRIMARY} flex-1`}
              >
                <Download className={ICON_SM} aria-hidden="true" />
                Open live download
              </a>
              <a
                href="/creator"
                onClick={go('creator', 'desktop_home_pdf_preview_customize')}
                className={`${BTN} flex-1`}
              >
                Customize sample
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
