import React from 'react';
import { Sparkles } from 'lucide-react';

interface FooterProps {
  onNavigate: (route: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="bg-[#064E3B] text-emerald-100 border-t border-emerald-800/90 text-sm w-full max-w-full overflow-hidden min-w-0">
      <div className="ow-container py-12 sm:py-16">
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
            <p className="text-emerald-200/90 text-xs leading-relaxed">
              India&apos;s free online examination &amp; OMR preparation platform. Practice PYQs,
              CBT exams, mock tests, and custom printable A4 OMR sheets — completely free for students.
            </p>
            <div className="pt-0.5">
              <a
                href="mailto:omrwallah@gmail.com"
                className="text-xs font-semibold text-emerald-200 hover:text-white transition-colors break-all"
                title="Email OMRWallah (opens your email app)"
              >
                omrwallah@gmail.com
              </a>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-800/80 border border-emerald-700/80 text-xs text-emerald-100 font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              <span>Apni OMR, Apne Rules.</span>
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-300 font-semibold hover:text-white transition-colors cursor-pointer text-left block"
                >
                  PYQ Library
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
                  className="text-emerald-300 font-semibold hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-300 font-semibold hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Custom Mock Test Builder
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-300 font-semibold hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-300 font-semibold hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-300 font-semibold hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  100% Free Platform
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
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
                  className="text-emerald-200/90 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Contact Us
                </a>
              </li>
              <li>
                <a
                  href="https://forms.gle/DjjUcoDuq32gVnqQ8"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-300 hover:text-white font-semibold transition-colors cursor-pointer text-left block"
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
              className="text-emerald-200/90 hover:text-white transition-colors font-semibold cursor-pointer"
            >
              {item.label}
            </a>
          ))}
        </div>

        <div className="mt-8 pt-6 border-t border-emerald-800/80 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-emerald-200/80 text-center md:text-left">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4">
            <p className="text-emerald-200/80">{`© ${new Date().getFullYear()} OMRWallah (omrwallah.in). All rights reserved.`}</p>
            <a
              href="mailto:omrwallah@gmail.com"
              className="text-emerald-200 hover:text-white font-semibold transition-colors"
            >
              omrwallah@gmail.com
            </a>
          </div>
          <nav
            aria-label="Legal and policy navigation"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-emerald-200/90"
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
          </nav>
        </div>

        <p className="mt-5 pt-4 border-t border-emerald-800/50 text-[11px] text-emerald-300/70 text-center leading-relaxed">
          Independent Educational Platform Disclaimer: OMRWallah is not affiliated with, endorsed
          by, or connected to CBSE, NTA, SSC, UPSC, IBPS, RRB, or any government body or official
          examination authority.
        </p>
      </div>
    </footer>
  );
};
