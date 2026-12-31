import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Bookmark, Brain, Calculator, CalendarDays, FileText, Image as ImageIcon, LayoutGrid, Upload } from 'lucide-react';
import { ToolHubShell } from '../../components/platform/ToolHubShell';
import {
  PLATFORM_HUBS,
  STUDENT_TOOLS_LIST,
  PDF_TOOLS_LIST,
  TEACHER_TOOLS_LIST,
} from '../../data/platformCatalog';
import { recordRecentTool } from '../../utils/localProgressStore';
import {
  AgeCalculator,
  AttendanceCalculator,
  CgpaCalculator,
  ExamScoreCalculator,
  GradeCalculator,
  MarksCalculator,
  NegativeMarkingCalculator,
  PercentageCalculator,
} from '../../components/tools/student/AcademicCalculators';
import {
  ExamCountdownTool,
  PomodoroTimerTool,
  ScientificCalculatorTool,
  StudyTimerTool,
  StudyTimetableGenerator,
  UnitConverterTool,
} from '../../components/tools/student/FocusAndPlanningTools';

interface StudentToolsHubProps {
  onNavigate: (route: string) => void;
  routeSearch?: string;
}


// Redesign file ke bade tool card (desktop hub grid)
const TOOL_HUB_CARDS = [
  { icon: Upload, title: 'Upload PDF Practice', action: 'Apna PDF upload karen', desc: 'Use your own question paper in the live practice portal', route: 'pyq/local-practice' },
  { icon: CalendarDays, title: 'Exam Planner', action: 'Planner kholen', desc: 'See study planner and revision tools', route: 'exam-planner' },
  { icon: FileText, title: 'PDF Tools', action: 'PDF tools kholen', desc: 'Process and organize PDFs', route: 'pdf-tools' },
  { icon: ImageIcon, title: 'Image Tools', action: 'Image tools kholen', desc: 'Image preparation tools', route: 'image-tools' },
  { icon: BookOpen, title: 'Teacher Tools', action: 'Teacher tools kholen', desc: 'Resources for educators', route: 'teacher-tools' },
  { icon: Brain, title: 'Brain Games', action: 'Games khelen', desc: 'Practice concentration and mental skills', route: 'brain-games' },
  { icon: Bookmark, title: 'Saved Sheets', action: 'Saved sheets dekhen', desc: 'Access your stored OMR sheets', route: 'saved' },
  { icon: LayoutGrid, title: 'Student Tools', action: 'Calculators dekhen', desc: 'Explore the full student tool library', route: 'student-tools' },
] as const;

const STUDENT_TOOL_GROUPS = [
  {
    id: 'exam-scores',
    heading: 'Exam Scores',
    toolIds: ['negative-marking', 'exam-score', 'percentage', 'marks', 'cgpa', 'grade', 'attendance', 'age'],
  },
  {
    id: 'study-timers',
    heading: 'Study Timers',
    toolIds: ['study-timer', 'pomodoro', 'countdown', 'timetable'],
  },
  {
    id: 'other',
    heading: 'Other',
    toolIds: ['unit-converter', 'scientific-calc'],
  },
] as const;

export const STUDENT_TOOLS_FAQS = [
  {
    q: 'Are all 14 student calculators and study timers free without login?',
    a: 'Yes. Every calculator, timer, timetable generator, unit converter, and scientific calculator runs directly in your browser with no login, fees, or database usage.',
  },
  {
    q: 'Does the Study Timer or Pomodoro Timer reset if I reload the page?',
    a: 'No. Both timers save their active deadline in browser localStorage so your countdown stays accurate across page reloads on this device.',
  },
  {
    q: 'Can I configure custom negative marking or CGPA formulas?',
    a: 'Yes. The Negative Marking Calculator supports NEET/JEE (+4/−1), CUET (+5/−1), SSC (+2/−0.5), UPSC Prelims (+2/−1/3), Railway / RRB (+1/−1/3), Banking (+1/−0.25), CTET (+1/0), or any custom values. The CGPA converter supports CBSE ×9.5, direct scale, engineering −0.75, and custom formulas.',
  },
  {
    q: 'Is my data sent to any server?',
    a: 'No. All calculations, timetables, countdowns, and timer states remain strictly local inside your browser.',
  },
];

export const StudentToolsHub: React.FC<StudentToolsHubProps> = ({ onNavigate, routeSearch = '' }) => {
  const initialTool = new URLSearchParams(routeSearch).get('tool') || 'negative-marking';
  const [activeTool, setActiveTool] = useState<string>(() =>
    STUDENT_TOOLS_LIST.some((t) => t.id === initialTool) ? initialTool : 'negative-marking'
  );
  const workspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const param = new URLSearchParams(routeSearch).get('tool');
    if (param && STUDENT_TOOLS_LIST.some((t) => t.id === param)) {
      setActiveTool(param);
    }
  }, [routeSearch]);

  useEffect(() => {
    const meta = STUDENT_TOOLS_LIST.find((t) => t.id === activeTool);
    if (meta) {
      recordRecentTool(meta.id, meta.title, meta.route, 'student');
    }
  }, [activeTool]);

  const selectTool = (id: string) => {
    setActiveTool(id);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/student-tools?tool=${id}`);
    }
    requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const renderTool = () => {
    switch (activeTool) {
      case 'percentage':
        return <PercentageCalculator />;
      case 'marks':
        return <MarksCalculator />;
      case 'negative-marking':
        return <NegativeMarkingCalculator />;
      case 'exam-score':
        return <ExamScoreCalculator />;
      case 'cgpa':
        return <CgpaCalculator />;
      case 'grade':
        return <GradeCalculator />;
      case 'attendance':
        return <AttendanceCalculator />;
      case 'age':
        return <AgeCalculator />;
      case 'study-timer':
        return <StudyTimerTool />;
      case 'pomodoro':
        return <PomodoroTimerTool />;
      case 'timetable':
        return <StudyTimetableGenerator />;
      case 'countdown':
        return <ExamCountdownTool />;
      case 'unit-converter':
        return <UnitConverterTool />;
      case 'scientific-calc':
        return <ScientificCalculatorTool />;
      default:
        return <NegativeMarkingCalculator />;
    }
  };

  return (
    <ToolHubShell
      hub={PLATFORM_HUBS.student}
      h1="Student Tools"
      subtitle="All supporting tools in one place. Advanced utilities open on the live website."
      instructions={[
        'Choose any calculator, timer, or planner from the grouped 14-tool grid above.',
        'Pick a preset or customize formulas (marking scheme, CGPA multiplier, or grade limits).',
        'Results update immediately with transparent formulas and validation checks.',
        'Timers and exam countdowns stay saved locally across refreshes.',
      ]}
      faqs={STUDENT_TOOLS_FAQS}
      relatedLinks={[
        PDF_TOOLS_LIST[0],
        PDF_TOOLS_LIST[5],
        TEACHER_TOOLS_LIST[1],
        TEACHER_TOOLS_LIST[4],
      ]}
      onNavigate={onNavigate}
      mobileTools={STUDENT_TOOLS_LIST}
      activeToolId={activeTool}
      onSelectMobileTool={selectTool}
    >
      <div className="space-y-8">
        {/* Redesign file jaise bade tool card — desktop */}
        <div className="hidden grid-cols-3 gap-[13px] md:grid">
          {TOOL_HUB_CARDS.map((tool) => {
            const Icon = tool.icon;
            const isCurrent = tool.route === 'student-tools';
            return (
              <article key={tool.route} className="flex h-full flex-col rounded-[15px] border border-[#dfe6ef] bg-white p-[19px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
                <span className="grid h-[44px] w-[44px] place-items-center rounded-[12px] bg-[#e9f0ff] text-[#235ee8]">
                  <Icon className="h-[22px] w-[22px]" />
                </span>
                <h2 className="mt-3.5 text-[17px] font-extrabold leading-snug text-[#17243e]">{tool.title}</h2>
                <p className="mb-4 mt-1.5 text-[13px] leading-relaxed text-[#5b6b82]">{tool.desc}</p>
                {isCurrent ? (
                  <button
                    type="button"
                    onClick={() => workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    className="mt-auto inline-flex min-h-[44px] items-center justify-center rounded-[9px] border border-[#dfe6ef] bg-white px-4 text-[13px] font-bold text-[#17243e] transition hover:border-[#9eb8f4] hover:bg-[#f4f8ff] cursor-pointer"
                  >
                    {tool.action}
                  </button>
                ) : (
                  <a
                    href={`/${tool.route}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        onNavigate(tool.route);
                      }
                    }}
                    className="mt-auto inline-flex min-h-[44px] items-center justify-center rounded-[9px] border border-[#dfe6ef] bg-white px-4 text-[13px] font-bold text-[#17243e] transition hover:border-[#9eb8f4] hover:bg-[#f4f8ff]"
                  >
                    {tool.action}
                  </a>
                )}
              </article>
            );
          })}
        </div>

        <div className="space-y-6">
        {/* Grouped 14-Tool Selector */}
        <div className="hidden space-y-4 md:block">
          {STUDENT_TOOL_GROUPS.map((group) => {
            const tools = group.toolIds
              .map((id) => STUDENT_TOOLS_LIST.find((t) => t.id === id))
              .filter((t): t is (typeof STUDENT_TOOLS_LIST)[number] => Boolean(t));
            return (
              <section key={group.id} aria-labelledby={`student-group-${group.id}`} className="space-y-2">
                <h2
                  id={`student-group-${group.id}`}
                  className="text-xs font-extrabold uppercase tracking-wider text-slate-600 px-0.5"
                >
                  {group.heading}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {tools.map((tool) => {
                    const active = activeTool === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => selectTool(tool.id)}
                        className={`min-h-[44px] p-2.5 sm:p-3 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-[#235ee8] text-white border-[#235ee8] shadow-xs'
                            : 'bg-white text-[#15233e] border-[#dfe6ef] hover:border-[#9eb8f4] hover:bg-[#f9fbff]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <Calculator className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#c4d8ff]' : 'text-[#235ee8]'}`} />
                          <span className={`text-[10px] font-bold ${active ? 'text-[#d7e5ff]' : 'text-[#66758c]'}`}>
                            {tool.tag}
                          </span>
                        </div>
                        <div className="text-xs font-bold mt-1.5 leading-snug line-clamp-2">
                          {tool.title}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* Active Tool Panel */}
        <div ref={workspaceRef} className="rounded-[15px] border border-[#dfe6ef] bg-white p-[19px] shadow-[0_2px_8px_rgba(25,45,80,0.045)] min-w-0 scroll-mt-20">
          {renderTool()}
        </div>
        </div>
      </div>
    </ToolHubShell>
  );
};
