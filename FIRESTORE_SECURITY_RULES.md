# OMRWallah V23 — Firestore & Storage Security Rules

**Files Updated Locally:** `firestore.rules`, `storage.rules`, `firestore.indexes.json`  
**Production Deployment Status:** **NOT DEPLOYED** (Phase 1 guardrails strictly prohibit modifying live production rules until explicit owner approval).

---

## 1. Security Model Summary (Plain Language)
- **Default Deny Everything:** Any unknown collection or storage path is automatically rejected (`allow read, write: if false`).
- **Real Super Admin Verification (`isSuperAdmin()`):** Checks server-side in Firestore rules that `admins/{request.auth.uid}` exists AND has `role == 'super_admin'` AND `active == true`. A regular user can NEVER create or modify their own `admins/{uid}` document or promote themselves via `users/{uid}`.
- **Student Data Privacy:** `users`, private `omr_sheets`, `test_results`, `attempts`, `results`, and `bookmarks` can only be accessed by the signed-in owner (or `super_admin` where audited). Cross-student reads and writes are blocked.
- **No Reopening Completed Attempts:** On `attempts/{attemptId}`, once `existing().status == 'completed'`, updates are blocked at the database rule layer so submitted exams cannot be tampered with or reopened.
- **Published-Only Public Catalog:** Visitors can only read `categories`, `exams`, `papers`, `paperVersions`, `paperQuestions`, and `questions` where `status == 'published'`. All `draft` and `archived` items are invisible to non-admins.
- **Immutable History & Audit Trail:**
  - Published `paperVersions` and `questionVersions` cannot be overwritten or deleted once published.
  - `auditLogs` are append-only (`create` and `read` for `super_admin`; `update` and `delete` permanently denied).
- **Protected Future Modules:** `organizations`, `memberships`, `batches`, `assignments`, `plans`, and `subscriptions` are locked strictly to `isSuperAdmin()` while inactive in Phase 1.
- **Storage Upload Guards (`storage.rules`):**
  - Existing `/users/{userId}/**` stays owner-scoped (max 10 MB per upload).
  - `/cms/exam-media/{fileName}` allows only Super Admin uploads of PNG/JPEG/WebP/SVG images up to 5 MB.
  - `/cms/paper-pdfs/{examSlug}/{fileName}` allows only Super Admin uploads of `application/pdf` up to 25 MB.

---

## 2. Pre-Deployment Verification Checklist (For Owner Approval Before Phase 2)
1. Review `firestore.rules` and `storage.rules` diffs against `_archive/v22_checkpoint/firestore.rules` and `_archive/v22_checkpoint/storage.rules`.
2. Verify in Firebase Console that the owner's UID document exists at `admins/{ownerUid}` with `{ role: "super_admin", active: true }`.
3. Optionally test rules in Firebase Local Emulator Suite (status currently `NOT VERIFIED` in this AI Studio environment — see `TEST_REPORT.md`).
4. Only after explicit owner approval, deploy `firestore.rules`, `firestore.indexes.json`, and `storage.rules` to the target Firebase project.
