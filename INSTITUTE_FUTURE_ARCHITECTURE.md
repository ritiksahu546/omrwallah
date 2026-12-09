# OMRWallah V23 — Future Multi-Tenant Institute Architecture

**Current Status:** **INACTIVE (Phase 5)** — Architectural scaffolding and schema prepared only. No institute UI, tenant onboarding, or B2B billing is exposed in Phase 1 (`PLATFORM_CONFIG.instituteModuleEnabled = false`).

---

## 1. Multi-Tenant Isolation Strategy
When activated in Phase 5, every coaching institute, school, or academy operates inside a logical tenant boundary identified by `organizationId`:
- **Public OMRWallah Content:** `organizationId` is `null` or omitted — accessible to all students for free.
- **Private Institute Content:** Custom OMR sheets (`omr_sheets`), private question papers (`papers`), student batches (`batches`), scheduled test assignments (`assignments`), and batch attempts (`attempts`) carry `organizationId: "<orgId>"`.

## 2. Role Hierarchy (Prepared)
1. `super_admin` — Global OMRWallah platform governance (Active in Phase 1 via `admins/{uid}`).
2. `institute_admin` — Manages a single institute's branding, teachers, batches, private papers, and batch analytics (Inactive — Phase 5).
3. `teacher` — Creates/assigns tests and reviews batch student performance within assigned batches (Inactive — Phase 5).
4. `student` — Attempts public free tests plus assigned batch tests when enrolled via `memberships` (Active in Phase 1).

## 3. Reserved Collections (Currently Locked to `super_admin`)
- `organizations/{orgId}`: Institute name, slug, branding logo, verified owner UID, status.
- `memberships/{membershipId}`: Links `{ organizationId, userId, role, batchIds[], status }`.
- `batches/{batchId}`: Institute class/batch metadata (`NEET Dropper 2027`, `CTET Dec Batch`, etc.).
- `assignments/{assignmentId}`: Maps a `paperId` to a `batchId` with open/close schedule windows.

## 4. Security Guarantee
Until Phase 5 is explicitly approved and implemented, `firestore.rules` restricts all reads and writes on `organizations`, `memberships`, `batches`, and `assignments` to `isSuperAdmin()`, preventing any premature or unverified tenant exposure.
