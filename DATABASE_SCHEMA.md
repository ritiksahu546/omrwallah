# OMRWallah V23 — Scalable Database Schema

**Source of Truth:** `firebase-blueprint.json`, `firestore.rules`, `firestore.indexes.json`  
**Deployment Status:** Prepared locally in Phase 1 — **NOT deployed to production Firestore**.

---

## 1. Preserved Production Collections (Backward Compatible)
All existing live collections remain intact with zero breaking field renames:

| Collection | Purpose | Phase 1 Additive Fields |
|---|---|---|
| `users` | Student/user profiles keyed by Firebase Auth UID | Optional `organizationId` (inactive in Phase 1) |
| `omr_sheets` | User-created printable A4 OMR configurations | Optional `organizationId` (inactive in Phase 1) |
| `test_results` | Evaluated digital OMR scorecards | Additive `attemptId`, `markingCorrect`, `markingWrong`, `sectionPerformance[].startQ/endQ` |

---

## 2. Core V23 Platform Collections

| Collection | Primary Key | Key Fields | Lifecycle / Immutability |
|---|---|---|---|
| `admins` | Firebase Auth `uid` | `uid`, `email`, `displayName`, `role: "super_admin"`, `active: boolean`, `createdAt` | Created via Firebase Console / Admin SDK only; never self-assigned |
| `categories` | `cat-*` | `name`, `hindiName`, `slug`, `description`, `icon`, `displayOrder`, `seoTitle`, `metaDescription`, `status` | `published` readable publicly; `draft`/`archived` super_admin only |
| `exams` | `exam-*` | `name`, `hindiName`, `englishName`, `shortName`, `slug`, `categoryId`, `description`, `icon`, `featuredImage`, `supportedModes[]`, `subjects[]`, `defaultDurationMinutes`, `defaultMarkingCorrect`, `defaultMarkingWrong`, `seoTitle`, `metaDescription`, `displayOrder`, `status` | Dynamic CMS catalog; 6 categories & 27 exams seeded in isolated dev adapter only |
| `papers` | `paper-*` | `examId`, `categoryId`, `organizationId?`, `title`, `year`, `shift`, `mode` (`omr`/`cbt`/`mock`), `paperType`, `pdfUrl`, `totalQuestions`, `durationMinutes`, `markingCorrect`, `markingWrong`, `activeVersionId`, `status` | Phase 2–4 PYQ & Mock papers (0 seeded in Phase 1) |
| `paperVersions` | `pv-*` | `paperId`, `versionNumber`, `snapshot`, `status`, `publishedAt`, `publishedBy` | **Immutable** once `status == 'published'` |
| `paperQuestions` | `pq-*` | `paperId`, `questionId`, `questionOrder`, `sectionName`, `status` | Ordered mapping between papers and Question Bank items |
| `questions` | `q-*` | `examIds[]`, `subject`, `topic`, `difficulty`, `language`, `stemEn`, `stemHi`, `optionsEn[]`, `optionsHi[]`, `correctOption`, `explanationEn`, `explanationHi`, `status` | Phase 3 Central Bilingual Question Bank |
| `questionVersions` | `qv-*` | `questionId`, `versionNumber`, `snapshot`, `status`, `createdAt` | **Immutable** once `status == 'published'` |
| `answerKeys` | `paperId` | `paperId`, `answers` (map), `isPublic`, `status`, `updatedAt` | Protected until published for student evaluation |
| `attempts` | `att_*` | `userId`, `paperId`, `organizationId?`, `mode`, `status` (`in_progress`/`completed`), `startedAt`, `deadlineAt`, `submittedAt`, `answers`, `reviewFlags` | Owner-only; cannot reopen once `status == 'completed'` |
| `results` | `res_*` | `attemptId`, `userId`, `paperId`, `score`, `maxScore`, `correct`, `wrong`, `unattempted`, `accuracy`, `sectionPerformance[]`, `createdAt` | Owner-only evaluated results |
| `bookmarks` | `bm_*` | `userId`, `entityType`, `entityId`, `note`, `createdAt` | Owner-only revision bookmarks |
| `auditLogs` | `log_*` | `actorUid`, `actorEmail`, `action`, `entityType`, `entityId`, `summary`, `timestamp` | Append-only immutable admin audit trail |
| `settings` | `platform` | `siteTitle`, `tagline`, `defaultSeoTitle`, `defaultMetaDescription`, `canonicalBaseUrl`, `supportEmail`, `announcementBanner`, `announcementEnabled` | Public read for `platform` doc; super_admin write only |

---

## 3. Future Multi-Tenant & Monetization Collections (Documented & Locked — Inactive)
- **Institute Platform (Phase 5):** `organizations`, `memberships`, `batches`, `assignments`
- **Monetization (Phase 6):** `plans`, `subscriptions`

---

## 4. Composite Indexes (`firestore.indexes.json`)
Prepared 11 composite indexes covering:
- `categories`: `(status ASC, displayOrder ASC)`
- `exams`: `(categoryId ASC, status ASC, displayOrder ASC)` and `(status ASC, displayOrder ASC)`
- `papers`: `(examId ASC, status ASC, year DESC)` and `(mode ASC, status ASC, updatedAt DESC)`
- `paperQuestions`: `(paperId ASC, questionOrder ASC)`
- `questions`: `(subject ASC, difficulty ASC, status ASC)`
- `attempts`: `(userId ASC, status ASC, startedAt DESC)`
- `results`: `(userId ASC, createdAt DESC)`
- `bookmarks`: `(userId ASC, entityType ASC, createdAt DESC)`
- `auditLogs`: `(entityType ASC, timestamp DESC)`
