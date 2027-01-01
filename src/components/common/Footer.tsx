import React from 'react';
import { Sparkles } from 'lucide-react';
import { trackOMREvent } from '../../utils/analytics';
import { isAndroidApp } from '../../utils/appContext';
import { getTestPassPrice } from '../../lib/testPassOffer';

interface FooterProps {
  onNavigate: (route: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="ow-cv-footer w-full min-w-0 max-w-full overflow-hidden border-t border-emerald-800/90 bg-[#064E3B] text-sm text-white md:border-[#1d3a6e] md:bg-[#112b58] md:text-[12px] md:text-white md:[font-family:Inter,'Segoe_UI',Arial,sans-serif]">
      {/* Desktop footer — redesign file jaisa; mobile footer neeche wala hi hai */}
      <div className="mx-auto hidden w-[calc(100%-36px)] py-[26px] min-[1001px]:w-[min(1320px,calc(100%-56px))] md:block">
        <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] gap-[25px]">
          <div>
            <a
              href="/"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('home');
                }
              }}
              aria-label="OMRWallah Homepage"
              className="flex items-center gap-[10px] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2"
            >
              <span
                className="grid h-[38px] w-[38px] grid-cols-[repeat(3,4px)] grid-rows-[repeat(3,4px)] place-content-center gap-[3px] rounded-[10px] bg-[#235ee8] shadow-[0_3px_6px_rgba(37,92,228,0.15)]"
                aria-hidden="true"
              >
                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                  <i
                    key={i}
                    className={`block rounded-full border-[1.4px] border-white ${[1, 4, 8].includes(i) ? 'bg-white' : ''}`}
                  />
                ))}
              </span>
              <span className="text-[20px] font-extrabold leading-[1.1] tracking-[-0.7px] text-white">
                OMR<span className="text-[#87b0ff]">Wallah</span>
              </span>
            </a>
            <p className="mb-0 mt-[10px] max-w-[310px] text-white/85">
              Free OMR sheets, digital practice and previous year exam preparation tools.
            </p>
          </div>
          {[
            {
              heading: 'Practice',
              links: [
                ['Online OMR', 'practice'],
                ['CBT Tests', 'cbt'],
                ['Previous Year Papers', 'pyq'],
                ['Mock Tests', 'mock-tests'],
              ],
            },
            {
              heading: 'Resources',
              links: [
                ['OMR Sheet PDFs', 'omr-sheet-pdf'],
                ['OMR Creator', 'creator'],
                ['Student tools', 'student-tools'],
                ['Handwritten Notes', 'notes'],
                ['Test Pass', 'test-pass'],
                ['Knowledge Hub / Blog', 'blog'],
              ],
            },
            {
              heading: 'Support',
              links: [
                ['About Us', 'about'],
                ['Help Center', 'faq'],
                ['Contact', 'contact'],
                ['Privacy Policy', 'privacy-policy'],
                ['Terms', 'terms'],
                ['Copyright Policy', 'copyright-policy'],
                ['Refund policy', 'refund'],
              ],
            },
          ].map((col) => (
            <div key={col.heading}>
              <h3 className="mb-2 mt-0 text-[13px] font-bold text-white">{col.heading}</h3>
              {col.links.map(([label, route]) => (
                <a
                  key={route}
                  href={`/${route}`}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      if (route === 'test-pass') {
                        trackOMREvent('test_pass_cta_clicked', { source: 'footer' });
                      }
                      onNavigate(route);
                    }
                  }}
                  className="my-[3px] flex min-h-[32px] items-center text-white/90 hover:text-white hover:underline focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2"
                >
                  {label}
                </a>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap justify-between gap-3 border-t border-white/15 pt-[13px]">
          <span>{`© ${new Date().getFullYear()} OMRWallah`}</span>
          <a href="mailto:omrwallah@gmail.com" className="text-white/90 hover:text-white hover:underline">
            omrwallah@gmail.com
          </a>
        </div>
      </div>
      <div className="ow-container py-12 sm:py-16 md:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 sm:gap-10">
          {/* Brand Col */}
          <div className="sm:col-span-2 lg:col-span-1 space-y-4">
            <a
              href="/"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('home');
                }
              }}
              aria-label="OMRWallah Homepage"
              className="inline-flex items-center gap-2.5 group cursor-pointer focus:outline-none"
            >
              <div className="rounded-full p-[1.5px] bg-emerald-500 shadow-md shrink-0 transition-transform duration-200 group-hover:scale-105">
                <img
                  src="/images/omrwallah-logo.png"
                  alt="OMRWallah logo"
                  width={42}
                  height={42}
                  loading="lazy"
                  decoding="async"
                  className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-full bg-[#064E3B] block"
                />
              </div>
              <span
                className="font-extrabold text-xl text-white tracking-tight"
                style={{ fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif" }}
              >
                OMR<span className="text-emerald-300">Wallah</span>
              </span>
            </a>
            <p className="text-white/85 text-xs leading-relaxed">
              India&apos;s online examination &amp; OMR preparation platform. Free tools and
              printable A4 OMR sheets for everyone, 1 free demo paper in exams whose papers are
              live after free registration, and the remaining live PYQ/CBT papers with the Test Pass.
            </p>
            <div className="pt-0.5">
              <a
                href="mailto:omrwallah@gmail.com"
                className="text-xs font-semibold text-white/90 hover:text-white transition-colors break-all"
                title="Email OMRWallah (opens your email app)"
              >
                omrwallah@gmail.com
              </a>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-800/80 border border-emerald-700/80 text-xs text-emerald-100 font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              <span>Apni OMR, Apne Rules.</span>
            </div>
            <div className="pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/90 mb-2">
                Follow OMRWallah
              </p>
              <nav aria-label="Official OMRWallah social media links" className="flex items-center gap-2.5">
                <a
                  href="https://www.instagram.com/omrwallah/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow OMRWallah on Instagram"
                  title="OMRWallah on Instagram"
                  className="w-10 h-10 rounded-xl bg-emerald-800/80 hover:bg-emerald-700 border border-emerald-700/80 text-white hover:bg-white/10 inline-flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-300"
                >
                  <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                </a>
                <a
                  href="https://www.youtube.com/@omrwallah"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Subscribe to OMRWallah on YouTube"
                  title="OMRWallah on YouTube"
                  className="w-10 h-10 rounded-xl bg-emerald-800/80 hover:bg-emerald-700 border border-emerald-700/80 text-white hover:bg-white/10 inline-flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-300"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81ZM9.55 15.57V8.43L15.82 12l-6.27 3.57Z" />
                  </svg>
                </a>
                <a
                  href="https://in.pinterest.com/omrwallah/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow OMRWallah on Pinterest"
                  title="OMRWallah on Pinterest"
                  className="w-10 h-10 rounded-xl bg-emerald-800/80 hover:bg-emerald-700 border border-emerald-700/80 text-white hover:bg-white/10 inline-flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-300"
                >
                  <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C6.48 2 2 6.48 2 12c0 4.24 2.65 7.86 6.39 9.29-.09-.78-.17-1.98.04-2.83.18-.77 1.18-5.01 1.18-5.01s-.3-.6-.3-1.49c0-1.4.81-2.44 1.82-2.44.86 0 1.27.64 1.27 1.41 0 .86-.55 2.15-.83 3.34-.24 1 .5 1.81 1.48 1.81 1.78 0 3.14-1.87 3.14-4.58 0-2.39-1.72-4.07-4.18-4.07-2.85 0-4.52 2.14-4.52 4.35 0 .86.33 1.78.75 2.28.08.1.09.19.07.29-.08.31-.25 1-.28 1.14-.04.18-.15.22-.34.13-1.25-.58-2.03-2.41-2.03-3.87 0-3.15 2.29-6.05 6.6-6.05 3.47 0 6.16 2.47 6.16 5.77 0 3.44-2.17 6.21-5.18 6.21-1.01 0-1.96-.53-2.29-1.15l-.62 2.38c-.23.87-.83 1.96-1.24 2.63.93.29 1.92.44 2.95.44 5.52 0 10-4.48 10-10S17.52 2 12 2Z" />
                  </svg>
                </a>
              </nav>
            </div>
          </div>

          {/* OMR Tools (Canonical primary URLs with consistent sitelink anchor text) */}
          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3.5">OMR Tools</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a
                  href="/creator"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('creator');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  OMR Creator
                </a>
              </li>
              <li>
                <a
                  href="/omr-sheet-pdf"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-pdf');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  OMR Sheet PDF
                </a>
              </li>
              <li>
                <a
                  href="/online-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('online-omr-sheet');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Online OMR Sheet
                </a>
              </li>
              <li>
                <a
                  href="/templates"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('templates');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  OMR Templates
                </a>
              </li>
              <li>
                <a
                  href="/omr-sheet-maker"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-maker');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  OMR Sheet Maker
                </a>
              </li>
              <li>
                <a
                  href="/practice"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('practice');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Online OMR Practice
                </a>
              </li>
            </ul>
          </div>

          {/* Exam Practice & Solutions */}
          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3.5">Exam Practice</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a
                  href="/pyq"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('pyq');
                    }
                  }}
                  className="text-white font-semibold hover:text-white transition-colors cursor-pointer text-left block"
                >
                  PYQ Library
                </a>
              </li>
              <li>
                <a
                  href="/test-pass"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      trackOMREvent('test_pass_cta_clicked', { source: 'footer' });
                      onNavigate('test-pass');
                    }
                  }}
                  className="text-amber-300 font-semibold hover:text-white transition-colors cursor-pointer text-left block"
                >
                  {isAndroidApp() ? 'Test Pass' : `Test Pass (₹${getTestPassPrice('teaching').priceRupees}/₹${getTestPassPrice('all-govt').priceRupees})`}
                </a>
              </li>
              <li>
                <a
                  href="/cbt"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('cbt');
                    }
                  }}
                  className="text-white font-semibold hover:text-white transition-colors cursor-pointer text-left block"
                >
                  CBT Practice
                </a>
              </li>
              <li>
                <a
                  href="/mock-tests"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('mock-tests');
                    }
                  }}
                  className="text-white font-semibold hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Mock Tests
                </a>
              </li>
              <li>
                <a
                  href="/mock-tests/custom"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('mock-tests/custom');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Create Your Own Test
                </a>
              </li>
              <li>
                <a
                  href="/pyq/local-practice"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('pyq/local-practice');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Local PDF OMR Practice
                </a>
              </li>
              <li>
                <a
                  href="/omr-sheet-for-coaching"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-for-coaching');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  For Coaching Institutes
                </a>
              </li>
              <li>
                <a
                  href="/omr-sheet-for-schools"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-for-schools');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  For Schools &amp; Teachers
                </a>
              </li>
            </ul>
          </div>

          {/* Exam Guides */}
          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3.5">Exam Guides</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a
                  href="/ctet-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('ctet-omr-sheet');
                    }
                  }}
                  className="text-white font-semibold hover:text-white transition-colors cursor-pointer text-left block"
                >
                  CTET OMR Sheet
                </a>
              </li>
              <li>
                <a
                  href="/neet-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('neet-omr-sheet');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  NEET OMR Sheet
                </a>
              </li>
              <li>
                <a
                  href="/jee-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('jee-omr-sheet');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  JEE OMR Sheet
                </a>
              </li>
              <li>
                <a
                  href="/ssc-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('ssc-omr-sheet');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  SSC OMR Sheet
                </a>
              </li>
              <li>
                <a
                  href="/cuet-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('cuet-omr-sheet');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  CUET OMR Sheet
                </a>
              </li>
              <li>
                <a
                  href="/omr-exams"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-exams');
                    }
                  }}
                  className="text-white font-semibold hover:text-white transition-colors cursor-pointer text-left block"
                >
                  All Exam Guides
                </a>
              </li>
            </ul>
          </div>

          {/* Resources & Help */}
          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3.5">Resources &amp; Support</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a
                  href="/blog"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('blog');
                    }
                  }}
                  className="text-white font-semibold hover:text-white transition-colors cursor-pointer text-left block"
                >
                  OMR Knowledge Hub
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('faq');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Help Center &amp; FAQs
                </a>
              </li>
              <li>
                <a
                  href="/pricing"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('pricing');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Free Tools & Test Pass
                </a>
              </li>
              <li>
                <a
                  href="/about"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('about');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  About OMRWallah
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('contact');
                    }
                  }}
                  className="text-white/85 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Contact Us
                </a>
              </li>
              <li>
                <a
                  href="https://forms.gle/DjjUcoDuq32gVnqQ8"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white hover:underline font-semibold transition-colors cursor-pointer text-left block"
                >
                  Give Feedback
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Free Educational Tools & Games Links */}
        <div className="mt-10 pt-6 border-t border-emerald-800/80 flex flex-wrap items-center justify-center md:justify-start gap-x-5 gap-y-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-emerald-300 mr-1">
            Free Tools &amp; Games:
          </span>
          {[
            { label: 'Student Tools', route: 'student-tools', href: '/student-tools' },
            { label: 'Kids Learning Games', route: 'kids-games', href: '/kids-games' },
            { label: 'Brain Games', route: 'brain-games', href: '/brain-games' },
            { label: 'PDF Tools', route: 'pdf-tools', href: '/pdf-tools' },
            { label: 'Image Tools', route: 'image-tools', href: '/image-tools' },
            { label: 'Teacher Tools', route: 'teacher-tools', href: '/teacher-tools' },
            { label: 'Daily Learning', route: 'daily-learning', href: '/daily-learning' },
            { label: 'Free Resources', route: 'free-resources', href: '/free-resources' },
          ].map((item) => (
            <a
              key={item.route}
              href={item.href}
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate(item.route);
                }
              }}
              className="text-white/85 hover:text-white transition-colors font-semibold cursor-pointer"
            >
              {item.label}
            </a>
          ))}
        </div>

        <div className="mt-8 pt-6 border-t border-emerald-800/80 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-white/80 text-center md:text-left">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4">
            <p className="text-white/80">{`© ${new Date().getFullYear()} OMRWallah (omrwallah.in). All rights reserved.`}</p>
            <a
              href="mailto:omrwallah@gmail.com"
              className="text-white/90 hover:text-white font-semibold transition-colors"
            >
              omrwallah@gmail.com
            </a>
          </div>
          <nav
            aria-label="Legal and policy navigation"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-white/85"
          >
            <a
              href="/privacy-policy"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('privacy-policy');
                }
              }}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('terms');
                }
              }}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Terms &amp; Conditions
            </a>
            <a
              href="/copyright-policy"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('copyright-policy');
                }
              }}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Copyright Policy
            </a>
            <a
              href="/refund"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('refund');
                }
              }}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Refund Policy
            </a>
          </nav>
        </div>

        <p className="mt-5 pt-4 border-t border-emerald-800/50 text-[11px] text-white/70 text-center leading-relaxed">
          Independent Educational Platform Disclaimer: OMRWallah is not affiliated with, endorsed
          by, or connected to CBSE, NTA, SSC, UPSC, IBPS, RRB, or any government body or official
          examination authority.
        </p>
      </div>
    </footer>
  );
};
