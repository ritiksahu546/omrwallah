import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Calculator,
  ListChecks,
  KeyRound,
  BarChart3,
  Hash,
  Grid3x3,
  Download,
  Printer,
  Plus,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { ToolHubShell, ToolFaqItem } from '../../components/platform/ToolHubShell';
import {
  PLATFORM_HUBS,
  TEACHER_TOOLS_LIST,
  PDF_TOOLS_LIST,
  STUDENT_TOOLS_LIST,
} from '../../data/platformCatalog';
import { recordRecentTool } from '../../utils/localProgressStore';
import { trackEvent } from '../../utils/analytics';
import {
  MathProblemItem,
  McqPaperItem,
  exportAnswerKeyGridPdf,
  exportBlankAnswerSheetPdf,
  exportMathWorksheetPdf,
  exportMcqPaperPdf,
  exportQuestionNumberingPdf,
  exportWorksheetPdf,
} from '../../utils/teacherPdfGenerator';

export const TEACHER_TOOLS_FAQS: ToolFaqItem[] = [
  {
    q: 'Are generated worksheets and MCQ papers free to print and share?',
    a: 'Yes. All worksheets, answer keys, and blank answer sheets are generated cleanly in A4 PDF format directly in your browser with zero login or subscription.',
  },
  {
    q: 'Does the teacher marks calculator store student names or scores online?',
    a: 'No. Everything you enter stays purely inside your current browser session and is never uploaded to Firebase or any server.',
  },
  {
    q: 'Can I include an answer key with auto-generated maths worksheets and MCQ papers?',
    a: 'Yes. Toggle "Include Answer Key page" to append a clean answer key automatically at the end of your A4 PDF download.',
  },
  {
    q: 'What blank answer sheet layouts are supported?',
    a: 'Choose ruled lines (with optional margin line), square graph grid, or dot-matrix layout with adjustable spacing before downloading the A4 PDF.',
  },
];

type TeacherToolId =
  | 'printable-worksheet'
  | 'math-worksheet'
  | 'mcq-paper'
  | 'answer-key'
  | 'marks-calc'
  | 'question-numbering'
  | 'blank-answer-sheet';

const TOOL_ICONS: Record<TeacherToolId, React.ElementType> = {
  'printable-worksheet': FileText,
  'math-worksheet': Calculator,
  'mcq-paper': ListChecks,
  'answer-key': KeyRound,
  'marks-calc': BarChart3,
  'question-numbering': Hash,
  'blank-answer-sheet': Grid3x3,
};

function generateMathProblems(
  op: 'add' | 'sub' | 'mul' | 'div' | 'mixed',
  count: number,
  difficulty: 'easy' | 'medium' | 'hard'
): MathProblemItem[] {
  const max = difficulty === 'easy' ? 20 : difficulty === 'medium' ? 60 : 150;
  const items: MathProblemItem[] = [];
  for (let i = 0; i < count; i++) {
    const mode =
      op === 'mixed'
        ? (['add', 'sub', 'mul', 'div'] as const)[Math.floor(Math.random() * 4)]
        : op;
    if (mode === 'add') {
      const a = 2 + Math.floor(Math.random() * max);
      const b = 2 + Math.floor(Math.random() * max);
      items.push({ prompt: `${a} + ${b}`, answer: String(a + b) });
    } else if (mode === 'sub') {
      const a = 10 + Math.floor(Math.random() * max);
      const b = 1 + Math.floor(Math.random() * (a - 1));
      items.push({ prompt: `${a} − ${b}`, answer: String(a - b) });
    } else if (mode === 'mul') {
      const lim = difficulty === 'easy' ? 10 : difficulty === 'medium' ? 15 : 25;
      const a = 2 + Math.floor(Math.random() * lim);
      const b = 2 + Math.floor(Math.random() * 12);
      items.push({ prompt: `${a} × ${b}`, answer: String(a * b) });
    } else {
      const b = 2 + Math.floor(Math.random() * (difficulty === 'easy' ? 9 : 12));
      const q = 2 + Math.floor(Math.random() * (difficulty === 'easy' ? 10 : 20));
      items.push({ prompt: `${b * q} ÷ ${b}`, answer: String(q) });
    }
  }
  return items;
}

const DEFAULT_MCQS: McqPaperItem[] = [
  {
    question: 'Which organ system pumps oxygen-rich blood throughout the human body?',
    options: ['Respiratory system', 'Circulatory system', 'Digestive system', 'Skeletal system'],
    correct: 'B',
    marks: 1,
  },
  {
    question: 'What is the value of 15% of 200?',
    options: ['20', '25', '30', '35'],
    correct: 'C',
    marks: 1,
  },
  {
    question: 'Which planet is known for its prominent ring system?',
    options: ['Mars', 'Venus', 'Saturn', 'Mercury'],
    correct: 'C',
    marks: 1,
  },
];

interface TeacherToolsHubProps {
  onNavigate: (route: string) => void;
  routeSearch?: string;
}

export const TeacherToolsHub: React.FC<TeacherToolsHubProps> = ({ onNavigate, routeSearch }) => {
  const initialTool = (() => {
    const t = new URLSearchParams(routeSearch || '').get('tool');
    return (TEACHER_TOOLS_LIST.some((x) => x.id === t) ? t : 'printable-worksheet') as TeacherToolId;
  })();

  const [activeTool, setActiveTool] = useState<TeacherToolId>(initialTool);
  const workspaceRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const param = new URLSearchParams(routeSearch || '').get('tool');
    if (param && TEACHER_TOOLS_LIST.some((x) => x.id === param)) {
      setActiveTool(param as TeacherToolId);
    }
  }, [routeSearch]);

  const selectTool = (id: TeacherToolId) => {
    setActiveTool(id);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/teacher-tools?tool=${id}`);
    }
    requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };
  const [schoolName, setSchoolName] = useState('Model Public School');
  const [examTitle, setExamTitle] = useState('Unit Practice Worksheet');
  const [subject, setSubject] = useState('Mathematics');
  const [className, setClassName] = useState('Class 7');
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [totalMarks, setTotalMarks] = useState('20');
  const [duration, setDuration] = useState('45 mins');
  const [instructions, setInstructions] = useState('Answer all questions neatly in the space provided.');

  // Printable worksheet state
  const [wsPromptsText, setWsPromptsText] = useState(
    'Define photosynthesis and write its balanced word equation.\nSolve: 3x + 7 = 22.\nExplain two ways to conserve clean drinking water.\nConvert 3.5 km into metres and centimetres.'
  );
  const [wsLines, setWsLines] = useState(3);

  // Math worksheet state
  const [mathOp, setMathOp] = useState<'add' | 'sub' | 'mul' | 'div' | 'mixed'>('mixed');
  const [mathCount, setMathCount] = useState(18);
  const [mathDiff, setMathDiff] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [mathCols, setMathCols] = useState<2 | 3>(3);
  const [mathKey, setMathKey] = useState(true);
  const [mathProblems, setMathProblems] = useState<MathProblemItem[]>(() =>
    generateMathProblems('mixed', 18, 'medium')
  );

  // MCQ paper state
  const [mcqs, setMcqs] = useState<McqPaperItem[]>(DEFAULT_MCQS);
  const [mcqIncludeKey, setMcqIncludeKey] = useState(true);

  // Answer key state
  const [keyRaw, setKeyRaw] = useState('A, B, C, D, A, C, B, D, A, B, D, C, A, B, C');

  // Class marks calc state
  const [marksRaw, setMarksRaw] = useState('78, 84, 65, 92, 44, 58, 71, 88, 36, 62');
  const [maxPossible, setMaxPossible] = useState(100);
  const [passMark, setPassMark] = useState(35);

  // Question numbering state
  const [sections, setSections] = useState([
    { name: 'Section A — Objective', count: 10, marksEach: 1 },
    { name: 'Section B — Short Answer', count: 6, marksEach: 3 },
    { name: 'Section C — Long Answer', count: 2, marksEach: 5 },
  ]);

  // Blank answer sheet state
  const [sheetStyle, setSheetStyle] = useState<'lined' | 'grid' | 'dot'>('lined');
  const [sheetSpacing, setSheetSpacing] = useState(8);
  const [showMargin, setShowMargin] = useState(true);

  useEffect(() => {
    const meta = TEACHER_TOOLS_LIST.find((t) => t.id === activeTool);
    if (meta) {
      recordRecentTool(meta.id, meta.title, meta.route, 'teacher');
      trackEvent('tool_started', { tool_category: 'teacher', tool_name: meta.id });
    }
  }, [activeTool]);

  const parsedKeyEntries = useMemo(() => {
    return keyRaw
      .split(/[\s,;]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .map((ans, idx) => ({ q: idx + 1, ans: ans.slice(0, 8) }));
  }, [keyRaw]);

  const marksStats = useMemo(() => {
    const nums = marksRaw
      .split(/[\s,;\n]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0);
    if (nums.length === 0) return null;
    const sorted = [...nums].sort((a, b) => a - b);
    const sum = nums.reduce((a, b) => a + b, 0);
    const avg = sum / nums.length;
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    const passed = nums.filter((n) => n >= passMark).length;
    return {
      count: nums.length,
      avg,
      median,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      passed,
      passPct: (passed / nums.length) * 100,
      avgPct: maxPossible > 0 ? (avg / maxPossible) * 100 : 0,
    };
  }, [marksRaw, maxPossible, passMark]);

  const activeMeta = TEACHER_TOOLS_LIST.find((t) => t.id === activeTool) || TEACHER_TOOLS_LIST[0];

  const handleDownloadPdf = async () => {
    if (activeTool === 'printable-worksheet') {
      const prompts = wsPromptsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await exportWorksheetPdf({
        schoolName,
        examTitle,
        subject,
        className,
        date: examDate,
        totalMarks,
        duration,
        instructions,
        prompts,
        answerLinesPerItem: wsLines,
        showStudentInfo: true,
      });
    } else if (activeTool === 'math-worksheet') {
      await exportMathWorksheetPdf(
        { schoolName, examTitle, subject, className, date: examDate, totalMarks, duration },
        mathProblems,
        mathKey,
        mathCols
      );
    } else if (activeTool === 'mcq-paper') {
      await exportMcqPaperPdf(
        {
          schoolName,
          examTitle,
          subject,
          className,
          date: examDate,
          totalMarks,
          duration,
          instructions,
        },
        mcqs,
        mcqIncludeKey
      );
    } else if (activeTool === 'answer-key') {
      await exportAnswerKeyGridPdf(examTitle, subject, parsedKeyEntries);
    } else if (activeTool === 'question-numbering') {
      await exportQuestionNumberingPdf(examTitle, sections);
    } else if (activeTool === 'blank-answer-sheet') {
      await exportBlankAnswerSheetPdf(examTitle, sheetStyle, sheetSpacing, showMargin);
    }
    trackEvent('worksheet_downloaded', { tool_category: 'teacher', tool_name: activeTool });
  };

  return (
    <ToolHubShell
      hub={PLATFORM_HUBS.teacher}
      h1="Free Teacher Tools — Printable Worksheets, MCQ Papers & Answer Keys"
      subtitle="Create classroom-ready A4 worksheets, auto-generated mathematics practice sets, MCQ question papers, answer keys, marks statistics, and blank ruled/grid sheets — 100% free in your browser."
      instructions={[
        'Choose one of the 7 classroom utilities from the selector strip above.',
        'Customize your school heading, subject, class, questions, or layout settings.',
        'Review the live A4 preview panel right on the page.',
        'Download a crisp A4 PDF or print directly from your browser.',
      ]}
      faqs={TEACHER_TOOLS_FAQS}
      relatedLinks={[
        PDF_TOOLS_LIST[0],
        STUDENT_TOOLS_LIST[2],
        STUDENT_TOOLS_LIST[10],
        {
          id: 'free-resources',
          title: 'Free Educational Resources',
          shortDesc: 'OMR sheets, tables, planners & printables.',
          route: 'free-resources',
          category: 'resources',
        },
      ]}
      onNavigate={onNavigate}
      mobileTools={TEACHER_TOOLS_LIST}
      activeToolId={activeTool}
      onSelectMobileTool={(id) => selectTool(id as TeacherToolId)}
    >
      <div className="space-y-6">
        {/* Tool Bar */}
        <div className="hidden grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 md:grid">
          {TEACHER_TOOLS_LIST.map((tool) => {
            const Icon = TOOL_ICONS[tool.id as TeacherToolId];
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectTool(tool.id as TeacherToolId)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 min-h-[72px] ${
                  active
                    ? 'bg-indigo-900 text-white border-indigo-900 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-indigo-800'}`} />
                <span className="text-[11px] sm:text-xs font-bold leading-tight">{tool.title}</span>
              </button>
            );
          })}
        </div>

        {/* Workspace */}
        <div ref={workspaceRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start scroll-mt-20">
          {/* Controls */}
          <div className="lg:col-span-5 ow-card p-5 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-lg font-extrabold text-slate-900">{activeMeta.title}</h2>
              <p className="text-xs text-slate-600 mt-0.5">{activeMeta.shortDesc}</p>
            </div>

            {activeTool !== 'marks-calc' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                  School / Institute Name
                  <input
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="School / Institute Name"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                  />
                </label>
                <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                  Worksheet / Paper Title
                  <input
                    type="text"
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    placeholder="Worksheet / Paper Title"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                  />
                </label>
                <label className="text-xs font-bold text-slate-700">
                  Subject
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                  />
                </label>
                <label className="text-xs font-bold text-slate-700">
                  Class
                  <input
                    type="text"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="Class"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                  />
                </label>
                <label className="text-xs font-bold text-slate-700">
                  Exam Date
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                  />
                </label>
                <label className="text-xs font-bold text-slate-700">
                  Total Marks
                  <input
                    type="text"
                    value={totalMarks}
                    onChange={(e) => setTotalMarks(e.target.value)}
                    placeholder="Total Marks"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                  />
                </label>
              </div>
            )}

            {activeTool === 'printable-worksheet' && (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700">
                  Instructions
                  <input
                    type="text"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Questions (one per line)
                  <textarea
                    rows={5}
                    value={wsPromptsText}
                    onChange={(e) => setWsPromptsText(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Answer lines per question: {wsLines}
                  <input
                    type="range"
                    min={1}
                    max={8}
                    value={wsLines}
                    onChange={(e) => setWsLines(Number(e.target.value))}
                    className="w-full accent-indigo-900"
                  />
                </label>
              </div>
            )}

            {activeTool === 'math-worksheet' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-bold text-slate-700">
                    Operation
                    <select
                      value={mathOp}
                      onChange={(e) => {
                        const op = e.target.value as typeof mathOp;
                        setMathOp(op);
                        setMathProblems(generateMathProblems(op, mathCount, mathDiff));
                      }}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-normal"
                    >
                      <option value="mixed">Mixed (+ − × ÷)</option>
                      <option value="add">Addition</option>
                      <option value="sub">Subtraction</option>
                      <option value="mul">Multiplication</option>
                      <option value="div">Division</option>
                    </select>
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Difficulty
                    <select
                      value={mathDiff}
                      onChange={(e) => {
                        const d = e.target.value as typeof mathDiff;
                        setMathDiff(d);
                        setMathProblems(generateMathProblems(mathOp, mathCount, d));
                      }}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-normal"
                    >
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-bold text-slate-700">
                    Questions ({mathCount})
                    <input
                      type="range"
                      min={6}
                      max={40}
                      value={mathCount}
                      onChange={(e) => {
                        const c = Number(e.target.value);
                        setMathCount(c);
                        setMathProblems(generateMathProblems(mathOp, c, mathDiff));
                      }}
                      className="w-full accent-indigo-900"
                    />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Columns
                    <select
                      value={mathCols}
                      onChange={(e) => setMathCols(Number(e.target.value) as 2 | 3)}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-normal"
                    >
                      <option value={2}>2 Columns</option>
                      <option value={3}>3 Columns</option>
                    </select>
                  </label>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mathKey}
                      onChange={(e) => setMathKey(e.target.checked)}
                      className="accent-indigo-900"
                    />
                    Include Answer Key Page
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMathProblems(generateMathProblems(mathOp, mathCount, mathDiff));
                      trackEvent('worksheet_generated', {
                        tool_category: 'teacher',
                        tool_name: 'math-worksheet',
                      });
                    }}
                    className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Regenerate
                  </button>
                </div>
              </div>
            )}

            {activeTool === 'mcq-paper' && (
              <div className="space-y-3">
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {mcqs.map((q, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                        <span>Question {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => setMcqs((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-600 cursor-pointer"
                          aria-label="Remove MCQ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={q.question}
                        onChange={(e) =>
                          setMcqs((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, question: e.target.value } : it))
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['A', 'B', 'C', 'D'] as const).map((lbl, oi) => (
                          <input
                            key={lbl}
                            type="text"
                            value={q.options[oi]}
                            onChange={(e) =>
                              setMcqs((prev) =>
                                prev.map((it, i) => {
                                  if (i !== idx) return it;
                                  const nextOpts = [...it.options] as [string, string, string, string];
                                  nextOpts[oi] = e.target.value;
                                  return { ...it, options: nextOpts };
                                })
                              )
                            }
                            placeholder={`Option ${lbl}`}
                            className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-3 text-xs">
                        <label className="flex items-center gap-1 font-semibold">
                          Key:
                          <select
                            value={q.correct}
                            onChange={(e) =>
                              setMcqs((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, correct: e.target.value as 'A' | 'B' | 'C' | 'D' } : it
                                )
                              )
                            }
                            className="px-2 py-1 rounded border border-slate-300 bg-white"
                          >
                            <option value="A">A</option>
                            <option value="B">B</option>
                            <option value="C">C</option>
                            <option value="D">D</option>
                          </select>
                        </label>
                        <label className="flex items-center gap-1 font-semibold">
                          Marks:
                          <input
                            type="number"
                            min={1}
                            value={q.marks}
                            onChange={(e) =>
                              setMcqs((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, marks: Math.max(1, Number(e.target.value) || 1) } : it
                                )
                              )
                            }
                            className="w-14 px-2 py-1 rounded border border-slate-300 bg-white"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setMcqs((prev) => [
                        ...prev,
                        {
                          question: 'Enter your question prompt here',
                          options: ['Option A', 'Option B', 'Option C', 'Option D'],
                          correct: 'A',
                          marks: 1,
                        },
                      ])
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Question
                  </button>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mcqIncludeKey}
                      onChange={(e) => setMcqIncludeKey(e.target.checked)}
                      className="accent-indigo-900"
                    />
                    Include Answer Key
                  </label>
                </div>
              </div>
            )}

            {activeTool === 'answer-key' && (
              <label className="block text-xs font-bold text-slate-700">
                Answers separated by comma, space, or newline
                <textarea
                  rows={5}
                  value={keyRaw}
                  onChange={(e) => setKeyRaw(e.target.value)}
                  placeholder="A, B, C, D, A..."
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono font-normal"
                />
              </label>
            )}

            {activeTool === 'marks-calc' && (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700">
                  Enter student scores (comma, space, or newline separated)
                  <textarea
                    rows={5}
                    value={marksRaw}
                    onChange={(e) => setMarksRaw(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono font-normal"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-bold text-slate-700">
                    Maximum Marks
                    <input
                      type="number"
                      min={1}
                      value={maxPossible}
                      onChange={(e) => setMaxPossible(Math.max(1, Number(e.target.value) || 100))}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                    />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Passing Marks
                    <input
                      type="number"
                      min={0}
                      value={passMark}
                      onChange={(e) => setPassMark(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"
                    />
                  </label>
                </div>
              </div>
            )}

            {activeTool === 'question-numbering' && (
              <div className="space-y-2.5">
                {sections.map((sec, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-12 gap-2 items-end">
                    <label className="col-span-6 text-[11px] font-bold text-slate-600">
                      Section Name
                      <input
                        type="text"
                        value={sec.name}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, name: e.target.value } : s))
                          )
                        }
                        className="mt-1 w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-normal"
                      />
                    </label>
                    <label className="col-span-3 text-[11px] font-bold text-slate-600">
                      Questions
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={sec.count}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, count: Math.max(1, Number(e.target.value) || 1) } : s))
                          )
                        }
                        className="mt-1 w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-normal"
                      />
                    </label>
                    <label className="col-span-3 text-[11px] font-bold text-slate-600">
                      Marks Each
                      <input
                        type="number"
                        min={1}
                        value={sec.marksEach}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, marksEach: Math.max(1, Number(e.target.value) || 1) } : s))
                          )
                        }
                        className="mt-1 w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-normal"
                      />
                    </label>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setSections((prev) => [
                      ...prev,
                      { name: `Section ${String.fromCharCode(65 + prev.length)}`, count: 5, marksEach: 2 },
                    ])
                  }
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Section
                </button>
              </div>
            )}

            {activeTool === 'blank-answer-sheet' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {(['lined', 'grid', 'dot'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSheetStyle(st)}
                      className={`py-2 rounded-lg border text-xs font-bold capitalize cursor-pointer ${
                        sheetStyle === st
                          ? 'bg-indigo-900 text-white border-indigo-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <label className="block text-xs font-bold text-slate-700">
                  Line / Grid Spacing ({sheetSpacing} mm)
                  <input
                    type="range"
                    min={5}
                    max={14}
                    value={sheetSpacing}
                    onChange={(e) => setSheetSpacing(Number(e.target.value))}
                    className="w-full accent-indigo-900"
                  />
                </label>
                {sheetStyle === 'lined' && (
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showMargin}
                      onChange={(e) => setShowMargin(e.target.checked)}
                      className="accent-indigo-900"
                    />
                    Show left pink margin rule
                  </label>
                )}
              </div>
            )}

            {activeTool !== 'marks-calc' && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf()}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
                >
                  <Download className="w-4 h-4" />
                  Download A4 PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[44px]"
                >
                  <Printer className="w-4 h-4" />
                  Print
                </button>
              </div>
            )}
          </div>

          {/* Live A4 Preview / Stats Panel */}
          <div className="lg:col-span-7 ow-card p-5 sm:p-7 bg-white">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
              {activeTool === 'marks-calc' ? 'Class Summary Statistics' : 'Live A4 Preview'}
            </div>

            {activeTool === 'marks-calc' ? (
              marksStats ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    ['Students', String(marksStats.count)],
                    ['Average Score', `${marksStats.avg.toFixed(1)} (${marksStats.avgPct.toFixed(1)}%)`],
                    ['Median', marksStats.median.toFixed(1)],
                    ['Highest', String(marksStats.max)],
                    ['Lowest', String(marksStats.min)],
                    ['Pass Rate', `${marksStats.passPct.toFixed(1)}% (${marksStats.passed}/${marksStats.count})`],
                  ].map(([lbl, val]) => (
                    <div key={lbl} className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-100">
                      <div className="text-xs font-bold text-indigo-800">{lbl}</div>
                      <div className="text-xl font-extrabold text-slate-900 font-mono mt-1">{val}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Enter numeric scores to compute statistics.</p>
              )
            ) : (
              <div className="rounded-xl border border-slate-300 p-5 sm:p-6 bg-white shadow-inner space-y-4">
                <div className="border-2 border-indigo-950 p-3 text-center space-y-0.5">
                  <div className="text-base font-extrabold text-indigo-950">{schoolName}</div>
                  <div className="text-sm font-bold text-slate-800">{examTitle}</div>
                  <div className="text-xs text-slate-500">
                    {subject} • {className} • {examDate} • Max Marks: {totalMarks} • {duration}
                  </div>
                </div>

                {activeTool === 'printable-worksheet' && (
                  <div className="space-y-4">
                    <p className="text-xs italic text-slate-600">{instructions}</p>
                    {wsPromptsText
                      .split('\n')
                      .filter((s) => s.trim())
                      .map((p, idx) => (
                        <div key={idx} className="space-y-2">
                          <div className="text-sm font-medium text-slate-900">
                            {idx + 1}. {p}
                          </div>
                          {Array.from({ length: wsLines }).map((_, l) => (
                            <div key={l} className="border-b border-slate-300 h-4" />
                          ))}
                        </div>
                      ))}
                  </div>
                )}

                {activeTool === 'math-worksheet' && (
                  <div className={`grid gap-2.5 ${mathCols === 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
                    {mathProblems.map((p, i) => (
                      <div key={i} className="p-2.5 rounded border border-slate-200 text-xs sm:text-sm font-mono">
                        <strong>{i + 1}.</strong> {p.prompt} = ____
                      </div>
                    ))}
                  </div>
                )}

                {activeTool === 'mcq-paper' && (
                  <div className="space-y-3.5">
                    {mcqs.map((q, idx) => (
                      <div key={idx} className="text-xs sm:text-sm space-y-1">
                        <div className="font-bold text-slate-900">
                          Q{idx + 1}. {q.question}{' '}
                          <span className="text-slate-500 font-normal">[{q.marks}m]</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1 pl-4 text-slate-700">
                          <span>(A) {q.options[0]}</span>
                          <span>(B) {q.options[1]}</span>
                          <span>(C) {q.options[2]}</span>
                          <span>(D) {q.options[3]}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTool === 'answer-key' && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {parsedKeyEntries.map((e) => (
                      <div key={e.q} className="border border-slate-300 px-2.5 py-1.5 flex justify-between text-xs font-mono">
                        <span className="text-slate-500 font-bold">{e.q}.</span>
                        <span className="text-indigo-950 font-extrabold">{e.ans}</span>
                      </div>
                    ))}
                  </div>
                )}

                {activeTool === 'question-numbering' && (
                  <div className="space-y-3">
                    {sections.map((sec, sIdx) => (
                      <div key={sIdx} className="space-y-1.5">
                        <div className="bg-slate-100 px-3 py-1.5 text-xs font-bold text-indigo-950">
                          {sec.name} ({sec.count} × {sec.marksEach} marks)
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {Array.from({ length: Math.min(sec.count, 12) }).map((_, qi) => (
                            <div key={qi} className="border border-slate-300 px-2 py-1 text-[11px] flex justify-between">
                              <span className="font-bold">Q{qi + 1}</span>
                              <span className="text-slate-400">/{sec.marksEach}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTool === 'blank-answer-sheet' && (
                  <div
                    className="h-72 rounded border border-slate-300 relative overflow-hidden"
                    style={
                      sheetStyle === 'lined'
                        ? {
                            backgroundImage: `repeating-linear-gradient(to bottom, transparent, transparent ${sheetSpacing * 3 - 1}px, #CBD5E1 ${sheetSpacing * 3}px)`,
                          }
                        : sheetStyle === 'grid'
                          ? {
                              backgroundImage: `linear-gradient(to right, #E2E8F0 1px, transparent 1px), linear-gradient(to bottom, #E2E8F0 1px, transparent 1px)`,
                              backgroundSize: `${sheetSpacing * 3}px ${sheetSpacing * 3}px`,
                            }
                          : {
                              backgroundImage: 'radial-gradient(#94A3B8 1.2px, transparent 1.2px)',
                              backgroundSize: `${sheetSpacing * 3}px ${sheetSpacing * 3}px`,
                            }
                    }
                  >
                    {sheetStyle === 'lined' && showMargin && (
                      <div className="absolute top-0 bottom-0 left-10 border-l border-pink-400" />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolHubShell>
  );
};
