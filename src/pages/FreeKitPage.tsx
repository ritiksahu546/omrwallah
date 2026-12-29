import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  FileText,
  Gift,
  HelpCircle,
  Layers,
  ListChecks,
  Monitor,
  Printer,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { Breadcrumbs } from '../components/common/Breadcrumbs';
import { trackOMREvent } from '../utils/analytics';

interface FreeKitPageProps {
  onNavigate: (route: string) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export interface FreeKitItem {
  id: string;
  order: string;
  title: string;
  hindiTitle: string;
  pages: number;
  filePath: string;
  fileName: string;
  desc: string;
  keyPoints: string[];
  badge: string;
}

export const FREE_KIT_ITEMS: FreeKitItem[] = [
  {
    id: 'start-yahan-se',
    order: '00',
    title: 'Start Yahan Se',
    hindiTitle: 'शुरुआत यहाँ से — 4 Page',
    pages: 4,
    filePath: '/free-kit/00-start-yahan-se.pdf',
    fileName: '00-start-yahan-se.pdf',
    desc: 'Padhai shuru karne ka 7 din ka tareeka, teeno niyam aur kit ke chaaron hisson ka sahi upyog.',
    keyPoints: [
      '7 Din ka tareeka — pehle hafte bas itna karo',
      'Teeno niyam — chhota target, 1-7-30 dohraai, galti likho',
      'Kit ke 4 hisse aur unka kaam',
    ],
    badge: 'Guide • 4 Page',
  },
  {
    id: 'exam-planner-sample',
    order: '01',
    title: 'Exam Planner Sample',
    hindiTitle: 'पढ़ाई का नक्शा (Sample) — 12 Page',
    pages: 12,
    filePath: '/free-kit/01-exam-planner-sample.pdf',
    fileName: '01-exam-planner-sample.pdf',
    desc: '7 din ka bhara hua aur khali plan, 1-7-30 dohraai tracker, chapter tick-list, mock record aur galti diary.',
    keyPoints: [
      '7-day filled sample plan + blank 7-day planner',
      '1-7-30 Spaced revision tracker (example + blank)',
      'Mock test record + Galti diary (mistake diary)',
    ],
    badge: 'Planner • 12 Page',
  },
  {
    id: 'cdp-mini-sheet',
    order: '02',
    title: 'CDP Mini Sheet',
    hindiTitle: 'बाल विकास व शिक्षाशास्त्र — 10 Page',
    pages: 10,
    filePath: '/free-kit/02-cdp-mini-sheet.pdf',
    fileName: '02-cdp-mini-sheet.pdf',
    desc: '8 bade vicharak ek page par, 25 one-liners, 15 keywords aur 10 practice MCQ javab sahit.',
    keyPoints: [
      'Piaget, Vygotsky, Kohlberg, Gardner, Bloom ke keywords',
      '25 bol-bolkar dohrane wale one-liners',
      '10 original practice MCQ uttar sahit',
    ],
    badge: 'CDP • 10 Page',
  },
  {
    id: 'must-know-topics',
    order: '03',
    title: 'Must Know Topics',
    hindiTitle: 'ज़रूरी Topic सूची — 12 Page',
    pages: 12,
    filePath: '/free-kit/03-must-know-topics.pdf',
    fileName: '03-must-know-topics.pdf',
    desc: 'CDP, Hindi, English, Maths, EVS, Science aur SST ke essential topics ki 3-level tick-suchi.',
    keyPoints: [
      '7 vishayon ki topic-wise tick list',
      '3 star: Padha, Dohraya, Pakka',
      'Apne syllabus ke bache topic jodne ke khali rows',
    ],
    badge: 'Topics • 12 Page',
  },
  {
    id: 'practice-links',
    order: '04',
    title: 'Practice Links',
    hindiTitle: 'अभ्यास यहाँ से — 3 Page',
    pages: 3,
    filePath: '/free-kit/04-practice-links.pdf',
    fileName: '04-practice-links.pdf',
    desc: 'OMRWallah par free OMR practice, blank sheet PDF, templates aur CBT ke authentic direct links.',
    keyPoints: [
      'OMR Sheet PDF (50/100/150/200Q) ke direct links',
      'CTET OMR Sheet aur Online OMR Simulator links',
      'Practice ka sahi tareeka aur time management guidelines',
    ],
    badge: 'Links • 3 Page',
  },
];

export const FREE_KIT_FAQS = [
  {
    question: 'Kya OMRWallah Free Exam Kit sach mein 100% muft hai?',
    answer:
      'Haan, yeh poori Exam Kit bilkul muft hai. Isme shamil sabhi 5 PDFs (Start Yahan Se, Exam Planner Sample, CDP Mini Sheet, Must Know Topics aur Practice Links) ko bina kisi signup, login ya fee ke download aur print kiya ja sakta hai.',
  },
  {
    question: 'In PDFs ko kaise print karein taaki layout sahi aaye?',
    answer:
      'Sabhi PDFs standard A4 paper (210mm × 297mm) ke hisaab se calibrated hain. Printer settings mein "Actual Size" (100% scale) aur Black-and-White (Grayscale) mode chunein taaki text aur tables bilkul saaf print hon.',
  },
  {
    question: 'Yeh Free Exam Kit kin exams ke liye banayi gayi hai?',
    answer:
      'Yeh kit mukhya roop se CTET, UPTET, REET aur MP Police aspirants ke liye taiyar ki gayi hai. Iske study rules, revision tracker aur topic checklists anya competitive exams ke revision mein bhi kaafi madadgar hain.',
  },
  {
    question: 'Kya is muft kit ke baad paid planner lena zaroori hai?',
    answer:
      'Bilkul nahi. Pehle is muft kit ke 5 PDFs download karein aur 7 din ka tareeka follow karke dekhein. Agar yeh naksha aapki padhai mein madad kare, tabhi poore 30/60/90 din ke planner ke baare mein sochein.',
  },
  {
    question: 'Mobile par bina print kiye kaise istemaal karein?',
    answer:
      'Agar turant print nahi nikalwa sakte, toh mobile ya tablet par PDF khol kar apni diary ya notebook mein wahi columns (7 din plan, 1-7-30 dohraai, galti diary) haath se bana lein. Sadhan se zyada roz ki aadat kaam aati hai.',
  },
];

const INTERNAL_PRACTICE_LINKS = [
  {
    title: 'Blank OMR Sheet PDF (25–200 Qs)',
    desc: '50, 100, 150 aur 200 questions ki clean A4 blank OMR sheet PDFs download karein.',
    route: 'blank-omr-sheet-pdf',
    href: 'https://omrwallah.in/blank-omr-sheet-pdf',
    tag: 'Printable PDFs',
    icon: FileText,
  },
  {
    title: 'Online OMR Practice',
    desc: 'Live countdown timer aur instant score report ke saath interactive OMR practice.',
    route: 'practice',
    href: 'https://omrwallah.in/practice',
    tag: 'OMR Simulator',
    icon: Target,
  },
  {
    title: 'CBT Exam Practice',
    desc: 'SSC CGL, MP Police aur TET exams ke liye computer based test mode mein practice. Jin exams ke papers live hain, unme 1 free demo paper free registration ke baad; baaki live papers Test Pass ke saath.',
    route: 'cbt',
    href: 'https://omrwallah.in/cbt',
    tag: 'CBT Practice',
    icon: Monitor,
  },
];

export const FreeKitPage: React.FC<FreeKitPageProps> = ({ onNavigate, showToast }) => {
  const [availability, setAvailability] = useState<Record<string, boolean>>({});
  const hasTrackedViewRef = useRef(false);

  // Probe file availability on mount to guarantee no broken download buttons
  useEffect(() => {
    let cancelled = false;

    const checkFiles = async () => {
      const results: Record<string, boolean> = {};
      await Promise.all(
        FREE_KIT_ITEMS.map(async (item) => {
          try {
            const res = await fetch(item.filePath, { method: 'HEAD' });
            const contentType = (res.headers.get('content-type') || '').toLowerCase();
            results[item.id] = res.ok && (contentType.includes('pdf') || res.status === 200);
          } catch {
            results[item.id] = false;
          }
        })
      );

      if (!cancelled) {
        setAvailability(results);
      }
    };

    void checkFiles();

    return () => {
      cancelled = true;
    };
  }, []);

  // GA4: free_kit_viewed on mount (deduplicated)
  useEffect(() => {
    if (hasTrackedViewRef.current) return;
    hasTrackedViewRef.current = true;
    trackOMREvent('free_kit_viewed', {
      source_page: 'free-kit',
      section_name: 'hero',
    });
  }, []);

  const handleDownload = (item: FreeKitItem) => {
    trackOMREvent('free_kit_downloaded', {
      source_page: 'free-kit',
      file_name: item.fileName,
      template_id: item.id,
      action_type: 'free_kit_pdf',
    });
    showToast?.(`Downloading ${item.title} (${item.pages} Page PDF)`, 'success');
  };

  const handleInternalNav = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-12 sm:space-y-16">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Free Exam Kit' },
          ]}
          onNavigate={onNavigate}
        />

        {/* 1. Hero Section */}
        <header className="ow-card bg-white p-6 sm:p-10 lg:p-12 text-center space-y-5">
          <div className="ow-kicker">
            100% Free Download • CTET • UPTET • REET • MP Police
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.15]">
            Muft Exam Kit — Planner + CDP Sheet + Topics
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            CTET, UPTET, REET aur MP Police ke aspirants ke liye 5 printable A4 PDFs — bina signup, bina kisi shart. Padhai ka naksha, 1-7-30 dohraai, CDP revision aur topic tick-list sab kuch ek jagah.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="#kit-files"
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white text-sm font-bold rounded-xl shadow-xs transition"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>5 PDFs Niche Se Download Karein</span>
            </a>
            <a
              href="#bundle-section"
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 bg-white hover:bg-emerald-50 text-[#0F172A] border border-slate-300 hover:border-emerald-300 text-sm font-bold rounded-xl transition"
            >
              <span>Poora Planner (₹79 / ₹149) Dekhein</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          </div>

          <div className="pt-2 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-500">
            <span className="flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
              Print-Friendly A4 Monochrome
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
              Zero Sign-Up Required
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
              Original OMRWallah Study Material
            </span>
          </div>
        </header>

        {/* 2 & 3. Kit Me Kya Hai + Download Cards (5 PDFs) */}
        <section id="kit-files" className="space-y-6 scroll-mt-20">
          <div className="space-y-1.5 text-center sm:text-left">
            <div className="ow-kicker">5 Free PDFs Inside</div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Kit Mein Kya Hai — Alag-Alag Download Karein
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
              Har PDF ka apna kaam hai. Ek-ek karke download karein aur zaroorat ke hisaab se print nikal lein.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FREE_KIT_ITEMS.map((item) => {
              const isAvailable = availability[item.id] !== false;
              return (
                <article
                  key={item.id}
                  className="ow-card p-6 flex flex-col justify-between hover:border-emerald-300 transition-all group"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#047857] bg-emerald-50 border border-emerald-200/90 px-2.5 py-1 rounded-md tabular-nums">
                        PART {item.order}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                        {item.badge}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-lg font-extrabold text-slate-900 group-hover:text-[#047857] transition-colors">
                        {item.title}
                      </h3>
                      <p className="text-xs font-semibold text-slate-500">{item.hindiTitle}</p>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.desc}</p>

                    <ul className="space-y-2 text-xs text-slate-700 border-t border-slate-100 pt-3">
                      {item.keyPoints.map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-5 border-t border-slate-100 mt-5">
                    {isAvailable ? (
                      <a
                        href={item.filePath}
                        download={item.fileName}
                        onClick={() => handleDownload(item)}
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold rounded-xl transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Download PDF ({item.pages} Page)</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        aria-disabled="true"
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-slate-200 text-slate-500 border border-slate-300 text-xs font-bold rounded-xl cursor-not-allowed"
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Jald Aa Raha Hai</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 4. Bundle Prachar Section (Basic ₹79 / Complete Bundle ₹149) */}
        <section
          id="bundle-section"
          className="ow-card p-6 sm:p-10 bg-gradient-to-br from-amber-50/40 via-white to-emerald-50/30 border border-amber-200/90 space-y-6 scroll-mt-20"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-amber-100 pb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#D97706]">
                <Sparkles className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                <span>Poora Planner Chahiye?</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
                Poora Padhai Ka Naksha — Basic ₹79 / Complete Bundle ₹149
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
                Free kit se shuru karein. Agar naksha kaam kare, toh poore 30/60/90 din ka system aur 30 page ki CDP sheet ke liye Exam Planner dekhein.
              </p>
            </div>
            <a
              href="https://omrwallah.in/exam-planner"
              onClick={(e) => handleInternalNav(e, 'exam-planner')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold rounded-xl transition shrink-0 self-start sm:self-center"
            >
              <span>Exam Planner Dekhein</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Basic ₹79 Summary */}
            <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">Basic Planner</h3>
                  <p className="text-xs text-slate-500 font-semibold">47 Pages • A4 Printable PDF</p>
                </div>
                <div className="text-2xl font-extrabold text-slate-900 tabular-nums">₹79</div>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
                  <span>30 din study plan</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
                  <span>Revision tracker (1-7-30 din)</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
                  <span>20 mock test record pages + Galti diary</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
                  <span>Last-7-day revision plan</span>
                </li>
              </ul>
            </div>

            {/* Complete Bundle ₹149 Summary */}
            <div className="p-5 rounded-xl bg-white border-2 border-amber-400 space-y-3 relative shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-extrabold text-slate-900">Complete Bundle</h3>
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-[#F59E0B] text-slate-900">
                      Zyada Faydemand
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-semibold">
                    Planner 97 Pages + CDP Sheet 30 Pages (2 PDFs)
                  </p>
                </div>
                <div className="text-2xl font-extrabold text-slate-900 tabular-nums">₹149</div>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                  <span><strong>Basic ki sabhi cheezein shamil</strong> (30 din plan, Revision tracker)</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                  <span>60 aur 90 din study plans + PYQ tracker</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                  <span>40 mock record pages + Last-15-day plan + Exam-day checklist</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
                  <span>CDP One-Liner Sheet PDF (100 one-liners + glossary + 50 MCQ)</span>
                </li>
              </ul>
            </div>
          </div>

          <p className="text-xs text-slate-500 text-center">
            * Exam Planner checkout live hai —{' '}
            <a
              href="/exam-planner"
              onClick={(e) => handleInternalNav(e, 'exam-planner')}
              className="font-bold text-[#047857] underline decoration-emerald-300 underline-offset-2 hover:decoration-[#047857]"
            >
              Exam Planner page
            </a>{' '}
            par Basic ₹79 / Complete ₹149 kharidkar payment ke baad direct PDF download milta hai.
          </p>
        </section>

        {/* 5. FAQ Section (matches seoConfig.ts verbatim) */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857]" aria-hidden="true" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Aksar Puche Jaane Wale Sawal (FAQ)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FREE_KIT_FAQS.map((faq) => (
              <div key={faq.question} className="ow-card p-5 space-y-2">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.question}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 6. Honest Note */}
        <section className="ow-card bg-emerald-50/60 border border-emerald-200 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-white border border-emerald-200 flex items-center justify-center text-[#047857] shrink-0">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#047857]">
              Zaroori aur Imaandar Baat
            </h2>
            <p className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed">
              Ye kit padhai ko vyavasthit karne ka sadhan hai, safalta ki guarantee nahi. Mehnat aapki, naksha hamara.
            </p>
          </div>
        </section>

        {/* 7. Internal Links to Free Practice Tools */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Saath Mein Free Practice Tools Bhi Dekhein
            </h2>
            <p className="text-sm text-slate-600">
              Is free kit ke sath OMRWallah ke regular practice tools se apni exam-day speed aur accuracy badhayein.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {INTERNAL_PRACTICE_LINKS.map((link) => {
              const Icon = link.icon;
              return (
                <a
                  key={link.route}
                  href={link.href}
                  onClick={(e) => handleInternalNav(e, link.route)}
                  className="ow-card p-5 flex flex-col justify-between gap-3 hover:border-emerald-300 transition-colors group"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#047857]">
                        <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        {link.tag}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 group-hover:text-[#047857] transition-colors">
                      {link.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{link.desc}</p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#047857]">
                    <span>Abhi Practice Karein</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
