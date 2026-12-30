import React, { useState } from 'react';
import {
  GraduationCap,
  ArrowRight,
  AlertCircle,
  FileSpreadsheet,
  FileDown,
  Clock,
  Sparkles,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import {
  MobileChip,
  MobileInfoStrip,
  MobileListRow,
  MobilePrototypePage,
  MobileSearchInput,
  MobileSectionTitle,
} from '../../components/common/MobilePrototype';

interface ExamHubPageProps {
  onNavigate: (route: string) => void;
}

export const ExamHubPage: React.FC<ExamHubPageProps> = ({ onNavigate }) => {
  const [mobileSearch, setMobileSearch] = useState('');
  const [mobileCategory, setMobileCategory] = useState<'all' | 'teaching' | 'government'>('all');
  const exams = [
    {
      id: 'neet',
      route: 'neet-omr-sheet',
      path: 'neet-omr-sheet',
      title: 'NEET OMR Sheet',
      fullTitle: 'NEET OMR Sheet Format & Practice Guide',
      desc: '180 compulsory questions (Physics 45, Chemistry 45, Biology 90) in 180 minutes (+4/-1, offline OMR mode), plus legacy 200Q mock templates.',
      questions: '180 Questions',
      tag: 'Medical Entrance',
    },
    {
      id: 'jee',
      route: 'jee-omr-sheet',
      path: 'jee-omr-sheet',
      title: 'JEE OMR Sheet',
      fullTitle: 'JEE OMR Sheet Practice Guide',
      desc: 'Offline paper mock practice sheets for coaching test series (official NTA JEE Main Paper 1 is 75 compulsory questions in CBT mode).',
      questions: '75 / 90 Questions',
      tag: 'Engineering Entrance',
    },
    {
      id: 'ssc',
      route: 'ssc-omr-sheet',
      path: 'ssc-omr-sheet',
      title: 'SSC OMR Sheet',
      fullTitle: 'SSC CGL / CHSL 100Q OMR Practice Guide',
      desc: '100 questions 4-column format across Reasoning, General Awareness, Quantitative Aptitude, and English for State PSCs and offline SSC mocks.',
      questions: '100 Questions',
      tag: 'Government Exams',
    },
    {
      id: 'cuet',
      route: 'cuet-omr-sheet',
      path: 'cuet-omr-sheet',
      title: 'CUET OMR Sheet',
      fullTitle: 'CUET (UG) 50Q OMR Practice Guide',
      desc: '50-question offline practice format matching the 50 compulsory questions per paper structure (official NTA CUET UG is CBT mode, 60 mins, +5/-1).',
      questions: '50 Questions / Paper',
      tag: 'University Admissions',
    },
    {
      id: 'ctet',
      route: 'ctet-omr-sheet',
      path: 'ctet-omr-sheet',
      title: 'CTET OMR Sheet',
      fullTitle: 'CTET 150Q OMR Sheet Practice Guide',
      desc: '150 questions format for Paper 1 and Paper 2 teacher eligibility mock assessments.',
      questions: '150 Questions',
      tag: 'Teaching Eligibility',
    },
    {
      id: 'reet',
      route: 'reet-omr-sheet',
      path: 'reet-omr-sheet',
      title: 'REET OMR Sheet',
      fullTitle: 'REET Level 1 & 2 OMR Sheet Guide',
      desc: '150 questions (150 mins, no negative marking) with 5-option (A–E) practice template and published REET 2024 PYQ papers.',
      questions: '150 Questions',
      tag: 'Teaching Eligibility',
    },
    {
      id: 'uptet',
      route: 'uptet-omr-sheet',
      path: 'uptet-omr-sheet',
      title: 'UPTET OMR Sheet',
      fullTitle: 'UPTET Paper 1 & 2 OMR Sheet Guide',
      desc: '150 questions (150 marks, 150 mins, A–D bubbles) with blank PDF download and published UPTET 2021 PYQ papers.',
      questions: '150 Questions',
      tag: 'Teaching Eligibility',
    },
    {
       id: 'mptet-varg-2',
       route: 'mptet-varg-2-omr-sheet',
       path: 'mptet-varg-2-omr-sheet',
       title: 'MPTET Varg 2 OMR Sheet',
       fullTitle: 'MPTET Varg 2 OMR Sheet & Practice Guide',
       desc: 'Unofficial blank A4 OMR PDFs (150Q & 100Q) and editable Creator template for MP Middle School Teacher mock tests. Verify exact count in official MPESB notice.',
       questions: 'Blank / Custom PDF',
       tag: 'Teaching Eligibility',
     },
     {
       id: 'mptet-varg-3',
       route: 'mptet-varg-3-omr-sheet',
       path: 'mptet-varg-3-omr-sheet',
       title: 'MPTET Varg 3 OMR Sheet',
       fullTitle: 'MPTET Varg 3 OMR Sheet & Practice Guide',
       desc: 'Free printable blank A4 OMR sheets (25Q, 50Q, 150Q) and online timed practice for MP Primary Teacher mocks. Verify exact rules in official MPESB notice.',
       questions: 'Blank / Custom PDF',
       tag: 'Teaching Eligibility',
     },
     {
       id: 'sainik-school',
       route: 'sainik-school-omr-sheet',
       path: 'sainik-school-omr-sheet',
       title: 'Sainik School OMR Sheet',
       fullTitle: 'Sainik School (AISSEE) Blank OMR Practice Sheets',
       desc: 'Unofficial printable blank A4 sheets (50Q, 100Q, 150Q) and custom Creator counts for students, parents, and schools. Check latest AISSEE bulletin for exact format.',
       questions: 'Blank / Custom PDF',
       tag: 'School Entrance',
     },
     {
       id: 'upsc',
       route: 'upsc-omr-sheet',
       path: 'upsc-omr-sheet',
       title: 'UPSC OMR Sheet',
       fullTitle: 'UPSC Prelims OMR Sheet (GS I & CSAT)',
       desc: 'Unofficial 100Q GS Paper I (4-col A–D, 120 mins, 1/3rd negative ref.) and 80Q CSAT Paper II templates with black ballpoint pen practice tips.',
       questions: '100 / 80 Questions',
       tag: 'Civil Services',
     },
     {
       id: 'mppsc',
       route: 'mppsc-omr-sheet',
       path: 'mppsc-omr-sheet',
       title: 'MPPSC OMR Sheet',
       fullTitle: 'MPPSC Prelims 100Q OMR Practice Guide',
       desc: 'Unofficial 100-question 4-column A–D monochrome A4 sheet for MPPSC Prelims Paper I & Paper II mock tests (120 mins, GS I no negative ref.).',
       questions: '100 Questions',
       tag: 'State PSC',
     },
     {
       id: 'navodaya',
       route: 'navodaya-omr-sheet',
       path: 'navodaya-omr-sheet',
       title: 'Navodaya OMR Sheet',
       fullTitle: 'Navodaya (JNVST) Blank OMR Practice Sheets',
       desc: 'Free printable blank A4 sheets (50Q & 100Q), 2-up paper saver, and calm bubbling tips for students and parents. Check latest NVS prospectus for exact format.',
       questions: 'Blank / Custom PDF',
       tag: 'School Entrance',
     },
  ];

  const relatedTools = [
    {
      title: 'OMR Sheet Generator',
      desc: 'Create custom question layouts, section dividers, and institute branding.',
      route: 'omr-sheet-generator',
      path: 'omr-sheet-generator',
      tag: 'Generator',
    },
    {
      title: 'Free OMR Sheet Templates',
      desc: 'Preview and customize ready-made A4 OMR layouts for NEET, JEE, SSC, PSC, and school exams.',
      route: 'templates',
      path: 'templates',
      tag: 'Templates',
    },
    {
      title: 'OMR Sheet PDF Download',
      desc: 'Download clean, high-resolution blank A4 answer sheets ready for printing.',
      route: 'omr-sheet-pdf',
      path: 'omr-sheet-pdf',
      tag: 'PDF Export',
    },
    {
      title: 'Online OMR Practice',
      desc: 'Interactive timed bubbling simulator with countdown timer and instant evaluation.',
      route: 'practice',
      path: 'practice',
      tag: 'Mock Test',
    },
  ];

  const mobileExams = exams.filter((exam) => {
    const teaching = exam.tag === 'Teaching Eligibility';
    if (mobileCategory === 'teaching' && !teaching) return false;
    if (mobileCategory === 'government' && teaching) return false;
    const query = mobileSearch.trim().toLowerCase();
    return !query || `${exam.title} ${exam.fullTitle} ${exam.tag}`.toLowerCase().includes(query);
  });

  return (
    <>
      <MobilePrototypePage
        routeLabel="/exams"
        title="Exam guides"
        description="Free OMR sheets, available exam papers and practice formats."
        onBack={() => onNavigate('home')}
      >
        <div className="space-y-4">
          <MobileSearchInput value={mobileSearch} onChange={setMobileSearch} placeholder="Search exams..." label="Search exam guides" />
          <div className="flex flex-wrap gap-2.5">
            <MobileChip active={mobileCategory === 'all'} onClick={() => setMobileCategory('all')}>All</MobileChip>
            <MobileChip active={mobileCategory === 'teaching'} onClick={() => setMobileCategory('teaching')}>Teaching</MobileChip>
            <MobileChip active={mobileCategory === 'government'} onClick={() => setMobileCategory('government')}>Government</MobileChip>
          </div>
          <MobileInfoStrip>Guides are practice formats. Always verify the exact pattern in the official exam notice.</MobileInfoStrip>
          <div className="space-y-3">
            {mobileExams.map((exam) => (
              <MobileListRow
                key={exam.id}
                icon={<GraduationCap className="h-5 w-5" />}
                title={exam.title.replace(' OMR Sheet', '')}
                subtitle={`${exam.tag} • ${exam.questions}`}
                onClick={() => onNavigate(exam.route)}
              />
            ))}
            {mobileExams.length === 0 && <MobileInfoStrip>Is search se koi exam guide nahi mila.</MobileInfoStrip>}
          </div>
          <MobileSectionTitle className="pt-3">Practice options</MobileSectionTitle>
          <div className="space-y-3">
            <MobileListRow icon={<FileSpreadsheet className="h-5 w-5" />} title="PYQ papers" subtitle="Browse available papers" onClick={() => onNavigate('pyq')} />
            <MobileListRow icon={<Clock className="h-5 w-5" />} title="CBT tests" subtitle="Computer-based practice" onClick={() => onNavigate('cbt')} />
            <MobileListRow icon={<FileDown className="h-5 w-5" />} title="OMR Sheet PDFs" subtitle="Free printable A4 sheets" onClick={() => onNavigate('omr-sheet-pdf')} />
          </div>
        </div>
      </MobilePrototypePage>
    <div className="hidden bg-[#F8FAFC] min-h-screen py-8 sm:py-12 px-4 sm:px-6 lg:px-8 md:block">
      <div className="max-w-5xl mx-auto space-y-12">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <GraduationCap className="w-3.5 h-3.5" />
            <span>COMPETITIVE EXAM GUIDES &amp; TEMPLATES</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
            Competitive Exam OMR Sheets &amp; Practice Guides
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Free practice guides, mock question layouts, and printable A4 answer sheet formats for major competitive examinations across India. Design your own using the{' '}
            <a
              href="https://omrwallah.in/omr-sheet-generator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-sheet-generator');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              OMR Sheet Generator
            </a>{' '}
            or explore ready-to-use{' '}
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              free OMR sheet templates
            </a>
            .
          </p>
        </div>

        {/* Informational Disclaimer Box */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-900 text-xs sm:text-sm">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Disclaimer:</strong> OMRWallah is an independent educational tool designed for mock test preparation and practice. The templates and guides provided on this website are mock simulation formats for self-study and coaching evaluations. OMRWallah is not affiliated with, endorsed by, or representing NTA, CBSE, UPSC, SSC, or any official examination authority.
          </p>
        </div>

        {/* Exam Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {exams.map((exam) => (
            <div
              key={exam.id}
              className="ow-card-interactive p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold bg-indigo-50 text-[#1E1B4B] px-2.5 py-1 rounded-md border border-indigo-200/80">
                    {exam.tag}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">{exam.questions}</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 hover:text-[#1E1B4B] transition">
                  <a
                    href={`https://omrwallah.in/${exam.path}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        onNavigate(exam.route);
                      }
                    }}
                  >
                    {exam.fullTitle}
                  </a>
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{exam.desc}</p>
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                <a
                  href={`https://omrwallah.in/${exam.path}`}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate(exam.route);
                    }
                  }}
                  className="text-[#1E1B4B] hover:text-[#C2410C] font-bold text-xs flex items-center gap-1.5 transition-colors"
                >
                  <span>{`Read ${exam.title} Guide`}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href="https://omrwallah.in/templates"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('templates');
                    }
                  }}
                  className="text-slate-600 hover:text-slate-900 font-semibold text-xs"
                >
                  Get Sheet PDF
                </a>
              </div>
            </div>
          ))}
        </div>

        {/* RELATED EXAM OMR SHEETS SECTION (Mandatory Requirement) */}
        <section className="ow-card p-6 sm:p-8 space-y-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[#1E1B4B] text-xs font-bold uppercase tracking-wider mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Quick Navigation</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Related Exam OMR Sheets
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Direct access to dedicated exam-specific bubbling patterns, question counts, and marking schemes.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {exams.map((exam) => (
              <a
                key={exam.id}
                href={`https://omrwallah.in/${exam.path}`}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate(exam.route);
                  }
                }}
                className="p-4 bg-slate-50 hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-300 rounded-xl transition group flex flex-col justify-between"
              >
                <div>
                  <span className="text-[10px] font-bold text-[#1E1B4B] bg-indigo-50 border border-indigo-200/70 px-2 py-0.5 rounded-md">
                    {exam.tag}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#1E1B4B] transition-colors mt-2">
                    {exam.title}
                  </h3>
                  <p className="text-xs text-slate-600 line-clamp-2 mt-1">{exam.desc}</p>
                </div>
                <div className="pt-3 mt-3 border-t border-slate-200/60 flex items-center justify-between text-xs font-bold text-[#1E1B4B] group-hover:text-[#C2410C]">
                  <span>View Details</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* General Practice Advice with contextual internal links */}
        <div className="ow-card p-6 sm:p-8 space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Why Competitive Aspirants Need Physical OMR Practice
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            While solving questions on a screen is convenient for concept revision, competitive examinations require physical stamina and precise motor coordination. A slight slip of the pen or darkening the wrong row can cost 5 marks in a negative marking scheme (+4 / -1). Practicing with print-ready A4 sheets from our{' '}
            <a
              href="https://omrwallah.in/omr-sheet-pdf"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-sheet-pdf');
                }
              }}
              className="text-[#1E1B4B] font-semibold hover:underline"
            >
              OMR sheet PDF download
            </a>{' '}
            builds muscle memory and minimizes exam-day nervousness. You can also evaluate your speed with{' '}
            <a
              href="https://omrwallah.in/practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('practice');
                }
              }}
              className="text-[#1E1B4B] font-semibold hover:underline"
            >
              online OMR practice
            </a>{' '}
            before printing physical sheets.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('creator');
                }
              }}
              className="px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition inline-block text-center"
            >
              Generate Custom Exam Sheet
            </a>
            <a
              href="https://omrwallah.in/practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('practice');
                }
              }}
              className="px-6 py-3 bg-indigo-50 hover:bg-indigo-100 text-[#1E1B4B] border border-indigo-200 font-bold text-sm rounded-xl transition inline-block text-center"
            >
              Online Mock Practice
            </a>
          </div>
        </div>

        {/* Related OMR Tools Section */}
        <RelatedToolsSection
          title="Related OMR Tools"
          subtitle="Generate custom sheets, export blank A4 formats, and practice bubbling online."
          links={relatedTools}
          onNavigate={onNavigate}
        />
      </div>
    </div>
    </>
  );
};

