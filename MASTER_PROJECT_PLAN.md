# OMRWallah V23 — Master Project Plan

**Platform:** OMRWallah (`https://omrwallah.in/`)  
**Official Tagline:** *Practice Today. Perform Better Tomorrow.*  
**Launch Policy:** 100% Free Student Exam Preparation Platform  
**Architecture Baseline:** Extended directly from OMRWallah V22 (React + TypeScript + Vite + Tailwind CSS + Firebase Auth/Firestore/Storage + Vercel Static Prerendering)

---

## 1. Strategic Vision
Transform OMRWallah from a focused OMR sheet creator & practice utility into a scalable Indian competitive examination preparation platform while preserving every working SEO asset, static printable PDF, OMR creator tool, and digital practice capability.

### Non-Negotiable Guardrails
- **Zero Production Disruption:** Development, seeding, and verification run inside an isolated local test/dev adapter. Production Vercel hosting, production Firestore (`omrwallah` / `ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40`), production Firestore/Storage rules, and production GA4 (`G-BRCKWGNR3M`) remain untouched until explicit owner approval.
- **100% Free Student Access:** Zero paywalls, upgrade modals, Razorpay/checkout buttons, or ads during initial launch.
- **Zero Fabricated Content:** Never invent previous-year question papers, answer keys, student counts, or fake rankings.
- **Strict Phased Delivery:** Execute one phase at a time and pause for explicit owner sign-off between phases.

---

## 2. Multi-Phase Roadmap

### Phase 1 — Foundation, Bug Fixes, Scanner Retirement & Super Admin CMS (COMPLETE — Awaiting Owner Sign-Off)
1. Codebase audit (`EXISTING_CODE_AUDIT.md`) and rollback checkpoint (`_archive/v22_checkpoint/`).
2. Complete Physical OMR Scanner archival (`_archive/scanner_v22/`) and removal from active UI, routes (`/scan` returns clean `410` retired notice), camera permissions, and GA4 events.
3. Root-cause bug fixes across Online OMR Practice, Results Scorecard recalculation, wall-clock deadline persistence, duplicate submission prevention, zero-answer inline confirmation, configurable marking schemes, and OMR Creator PDF regression testing.
4. Disable student premium locks/popups and align `/pricing` with the 100% Free Student Platform policy.
5. Secure Super Admin Foundation (`/admin/*`) backed by Firebase Auth + verified `admins/{uid}` (`super_admin`) authorization and an isolated local test/dev storage adapter.
6. Dynamic Categories & Exams CRUD seeded locally with 6 Categories and 27 Exams (Teaching, SSC, Railway, Medical & Engineering, State Government, Other).
7. Scalable V23 Firestore schema (`firebase-blueprint.json`), hardened `firestore.rules`, `storage.rules`, and `firestore.indexes.json` (prepared locally, NOT deployed).
8. Green-and-White V23 Design System (`#166534`, `#16A34A`, `#14532D`) applied to all new Phase 1 interfaces.
9. Full verification suite and 12-document engineering documentation package.

### Phase 2 — Previous Year Papers (PYQ Library) & OMR PYQ Mode (Pending Approval)
- Live Firestore connection (after owner approves and deploys V23 rules & indexes).
- Super Admin PYQ Paper Builder (`/admin/papers/new`, `/admin/papers/:id/edit`): upload official question paper PDFs to Firebase Storage, configure answer keys, section ranges, duration, and marking scheme, draft/review/publish with immutable `paperVersions`.
- Student Exam Hub & Dynamic Category/Exam Pages powered by published `categories`, `exams`, and `papers`.
- Split-view **OMR PYQ Practice Mode**: view official PDF side-by-side (or mobile tab switcher) with interactive digital OMR sheet, persistent deadline timer, and instant scorecard evaluation.

### Phase 3 — Central Question Bank, Bulk Importer & CBT Exam Engine (Pending Approval)
- Bilingual (English + Hindi) Central Question Bank (`questions`, `questionVersions`) with subject, topic, difficulty, year, and verified explanations.
- Validated CSV / JSON Bulk Importer (`/admin/import`) with dry-run preview and duplicate detection.
- NTA / SSC / RRB-style **CBT Exam Interface**: question palette states (Answered, Not Answered, Marked for Review, Answered & Marked), language toggle, section switcher, calculator/zoom accessibility, and persistent wall-clock timer.

### Phase 4 — Mock Test Builder & Student Performance Dashboard (Pending Approval)
- Assemble full-length and sectional Mock Tests from the Question Bank.
- Enhanced Student Performance Dashboard: accuracy trends, subject-wise weak-area analysis, bookmarks (`bookmarks`), revision queue, and PDF scorecard archive.

### Phase 5 — Multi-Tenant Institute Platform (Architecture Prepared, Currently Inactive)
- Activate `organizations`, `memberships`, `batches`, `assignments`, `institute_admin`, and `teacher` roles.
- Institute-scoped private OMR sheets, batches, assigned tests, and batch performance reports without leaking data across organizations.

### Phase 6 — Optional Sustainable Monetization (Architecture Prepared, Currently Inactive)
- Keep core student practice permanently accessible; optionally activate institute SaaS plans (`plans`, `subscriptions`) via server-verified payment webhooks only when explicitly approved by the owner.
