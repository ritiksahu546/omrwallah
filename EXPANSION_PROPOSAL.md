# OMRWallah — Educational Platform Expansion Proposal

## Vision & Scope
Expand **OMRWallah** (`https://omrwallah.in`) incrementally from an OMR & competitive exam practice platform into a comprehensive, **100% free, browser-first educational platform** for students, children, teachers, and exam aspirants—without rebuilding from scratch, changing Firestore/Storage rules, or introducing extra cloud database usage.

## Non-Negotiable Principles
- **Preserve Existing Value:** All existing OMR creator/template/PDF/practice tools, PYQ library, CBT simulator, mock tests, SEO routes, canonicals, `robots.txt` (`OAI-SearchBot`), `llms.txt`, and GA4 (`G-BRCKWGNR3M`) remain intact.
- **Zero Extra Cloud Costs:** All 64 new features operate locally in the browser (`localStorage` + Canvas + lazy `pdf-lib`/`pdfjs-dist`/`jspdf`) with zero additional Firestore or Firebase Storage usage.
- **No Mandatory Login:** Every new tool, game, daily activity, and printable resource is open without signing in.
- **Child Privacy First:** `/kids-games` excludes PII, registration, chat, multiplayer, leaderboards, ads, and GA4 tracking.

## 8 New Hubs (64 Total Features)
1. **Student Tools (`/student-tools`) — 14 tools:** Percentage, Marks, Negative Marking, Exam Score, CGPA to Percentage, Grade, Attendance, Age, persistent Study Timer, Pomodoro Timer, Study Timetable Generator, Exam Countdown, Unit Converter, Scientific Calculator.
2. **Kids Learning Games (`/kids-games`) — 12 games:** Addition, Subtraction, Multiplication, Division, Number Matching, Alphabet Matching, Shape Recognition, Colour Recognition, Memory Matching, Number Counting, Missing Number, English Spelling.
3. **Brain Games (`/brain-games`) — 10 games:** Solvable 9×9 Sudoku, Memory Card, Number Series, Mental Maths Challenge, Logical Reasoning Puzzle, Word Scramble, Pattern Recognition, solvable 3×3/4×4 Sliding Puzzle, Odd One Out, Quick Calculation Challenge.
4. **PDF Tools (`/pdf-tools`) — 7 tools:** Merge, Split, Rotate Pages, Reorder Pages, Delete Pages, Image to PDF, PDF to Image.
5. **Image Tools (`/image-tools`) — 8 tools:** Exam Photo Resizer, Signature Resizer, Image Compressor (target KB), Image Cropper, JPG to PNG, PNG to JPG, WebP Converter, Image Dimensions Calculator.
6. **Teacher Tools (`/teacher-tools`) — 7 tools:** Printable Worksheet Generator, Mathematics Worksheet Generator, MCQ Question Paper Generator, Answer Key Generator, Marks Calculation Tool, Question Numbering Generator, Blank Answer Sheet Generator.
7. **Daily Learning (`/daily-learning`) — 6 features:** Daily Maths Challenge, Daily Logical Reasoning Quiz, Word of the Day, Vocabulary Practice, Static Curriculum GK Quiz, Daily Brain Puzzle.
8. **Free Resources (`/free-resources`) — Searchable Hub:** Printable OMR sheets, maths worksheets, blank answer sheets, study planners, multiplication tables 1–20 PDFs, printable activities, exam guides, and practice materials.
