import React from 'react';
import { Sparkles } from 'lucide-react';

interface FooterProps {
  onNavigate: (route: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="bg-gradient-to-b from-[#131136] to-[#0F172A] text-slate-300 border-t border-indigo-900/60 text-sm w-full max-w-full overflow-hidden min-w-0">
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
              aria-label="OMR Wallah Homepage"
              className="inline-flex items-center gap-2.5 group cursor-pointer focus:outline-none"
            >
              <div className="rounded-full p-[1.5px] bg-orange-500/80 shadow-md shrink-0 transition-transform duration-200 group-hover:scale-105">
                <img
                  src="/images/omrwallah-logo.png"
                  alt="OMR Wallah logo"
                  width={42}
                  height={42}
                  loading="lazy"
                  className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-full bg-[#0F172A] block"
                />
              </div>
              <span
                className="font-extrabold text-xl text-white tracking-tight"
                style={{ fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif" }}
              >
                OMR<span className="text-orange-400">Wallah</span>
              </span>
            </a>
            <p className="text-slate-400 text-xs leading-relaxed">
              India&apos;s free online examination &amp; OMR preparation platform. Practice PYQs,
              CBT exams, mock tests, and custom printable A4 OMR sheets — completely free for students.
            </p>
            <div className="pt-0.5">
              <a
                href="mailto:omrwallah@gmail.com"
                className="text-xs font-semibold text-indigo-200 hover:text-orange-300 transition-colors break-all"
                title="Email OMRWallah (opens your email app)"
              >
                omrwallah@gmail.com
              </a>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-orange-200 font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-orange-400" />
              <span>Apni OMR, Apne Rules.</span>
            </div>
          </div>

          {/* OMR Tools */}
          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3.5">OMR Tools</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a
                  href="https://omrwallah.in/omr-sheet-generator"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-generator');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  OMR Sheet Generator
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/omr-sheet-maker"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-maker');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  OMR Sheet Maker
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/omr-sheet-pdf"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-pdf');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  OMR Sheet PDF Download
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/online-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('online-omr-sheet');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Online OMR Sheet
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/creator"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('creator');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Visual Sheet Designer
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/templates"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('templates');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Template Gallery
                </a>
              </li>
            </ul>
          </div>

          {/* Solutions & Practice */}
          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3.5">Practice &amp; Use Cases</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a
                  href="https://omrwallah.in/pyq"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('pyq');
                    }
                  }}
                  className="hover:text-white transition-colors cursor-pointer text-left font-semibold text-orange-300 block"
                >
                  OMR PYQ Library (Free) →
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/cbt"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('cbt');
                    }
                  }}
                  className="hover:text-white transition-colors cursor-pointer text-left font-semibold text-indigo-200 block"
                >
                  Online CBT Practice (Free) →
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/mock-tests"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('mock-tests');
                    }
                  }}
                  className="hover:text-white transition-colors cursor-pointer text-left font-semibold text-indigo-200 block"
                >
                  Mock Tests &amp; Daily Practice (Free) →
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/mock-tests/custom"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('mock-tests/custom');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Custom Mock Test Builder
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/pyq/local-practice"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('pyq/local-practice');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Local PDF OMR Practice
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/practice"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('practice');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Online OMR Practice
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/omr-sheet-for-coaching"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-for-coaching');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  For Coaching Institutes
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/omr-sheet-for-schools"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-for-schools');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  For Schools &amp; Teachers
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/omr-practice"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-practice');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  OMR Practice Drills
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/pricing"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('pricing');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  100% Free Platform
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
                  href="https://omrwallah.in/omr-exams"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-exams');
                    }
                  }}
                  className="hover:text-white transition-colors cursor-pointer text-left font-semibold text-indigo-200 block"
                >
                  All Exam Guides Hub →
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/neet-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('neet-omr-sheet');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  NEET OMR Sheet Guide
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/jee-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('jee-omr-sheet');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  JEE OMR Sheet Guide
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/ssc-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('ssc-omr-sheet');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  SSC 100Q OMR Guide
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/cuet-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('cuet-omr-sheet');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  CUET 50Q OMR Guide
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/ctet-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('ctet-omr-sheet');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  CTET 150Q OMR Guide
                </a>
              </li>
            </ul>
          </div>

          {/* Resources, Company & Legal */}
          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3.5">Company &amp; Legal</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a
                  href="https://omrwallah.in/about"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('about');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  About Us
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/contact"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('contact');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Contact Us
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/privacy-policy"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('privacy-policy');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/terms"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('terms');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Terms &amp; Conditions
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/copyright-policy"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('copyright-policy');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Copyright &amp; Content Removal
                </a>
              </li>
              <li>
                <a
                  href="https://forms.gle/DjjUcoDuq32gVnqQ8"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-orange-300 hover:text-orange-200 font-semibold transition-colors cursor-pointer text-left block"
                >
                  Give Feedback
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/blog"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('blog');
                    }
                  }}
                  className="hover:text-white transition-colors cursor-pointer text-left font-semibold text-indigo-200 block"
                >
                  OMR Knowledge Hub →
                </a>
              </li>
              <li>
                <a
                  href="https://omrwallah.in/faq"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('faq');
                    }
                  }}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer text-left block"
                >
                  Help Center &amp; FAQs
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400 text-center md:text-left">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4">
            <p className="text-slate-400">{`© ${new Date().getFullYear()} OMRWallah (omrwallah.in). All rights reserved.`}</p>
            <a
              href="mailto:omrwallah@gmail.com"
              className="text-slate-300 hover:text-orange-300 font-semibold transition-colors"
            >
              omrwallah@gmail.com
            </a>
          </div>
          <nav
            aria-label="Legal and policy navigation"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-300"
          >
            <a
              href="https://omrwallah.in/about"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('about');
                }
              }}
              className="hover:text-orange-300 transition-colors cursor-pointer"
            >
              About Us
            </a>
            <a
              href="https://omrwallah.in/contact"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('contact');
                }
              }}
              className="hover:text-orange-300 transition-colors cursor-pointer"
            >
              Contact Us
            </a>
            <a
              href="https://omrwallah.in/privacy-policy"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('privacy-policy');
                }
              }}
              className="hover:text-orange-300 transition-colors cursor-pointer"
            >
              Privacy Policy
            </a>
            <a
              href="https://omrwallah.in/terms"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('terms');
                }
              }}
              className="hover:text-orange-300 transition-colors cursor-pointer"
            >
              Terms &amp; Conditions
            </a>
            <a
              href="https://omrwallah.in/copyright-policy"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('copyright-policy');
                }
              }}
              className="hover:text-orange-300 transition-colors cursor-pointer"
            >
              Copyright Policy
            </a>
            <a
              href="https://forms.gle/DjjUcoDuq32gVnqQ8"
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-300 hover:text-orange-200 transition-colors cursor-pointer"
            >
              Give Feedback
            </a>
          </nav>
        </div>

        <p className="mt-5 pt-4 border-t border-white/5 text-[11px] text-slate-400 text-center leading-relaxed">
          Independent Educational Platform Disclaimer: OMRWallah is not affiliated with, endorsed
          by, or connected to CBSE, NTA, SSC, UPSC, IBPS, RRB, or any government body or official
          examination authority.
        </p>
      </div>
    </footer>
  );
};
