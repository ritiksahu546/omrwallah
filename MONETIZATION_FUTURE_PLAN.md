# OMRWallah V23 — Future Monetization Plan

**Current Status:** **INACTIVE (Phase 6)** — `PLATFORM_CONFIG.monetizationEnabled = false`, `PLATFORM_CONFIG.studentFreeLaunchMode = true`.

---

## 1. Launch Policy (Non-Negotiable for Phase 1–4)
- **100% Free for Students:** Every student feature — OMR Sheet Creator, Vector PDF export, Printable Exam Templates, Online OMR Practice, Answer Keys, Digital Scorecards, PDF Score Reports, and upcoming PYQ & CBT practice — is completely free with zero feature locks.
- **No Friction UI:** Zero upgrade popups (`ProUpgradeModal` disabled and detached), zero Razorpay/Stripe buttons, zero checkout flows, zero paid tiers on `/pricing`, and zero intrusive ad scripts.
- **SEO Preservation:** `/pricing` remains live and indexed (`index, follow`) clearly communicating OMRWallah's 100% Free Student Platform commitment so existing search rankings and inbound links are preserved.

## 2. Prepared Future Architecture (Phase 6 — Owner Approval Required)
When OMRWallah scales to coaching institutes and schools in Phase 5–6:
- **Student Core Remains Free:** Core exam preparation remains accessible to students.
- **Optional Institute SaaS Plans:** Coaching institutes and schools needing branded multi-batch portals, bulk teacher seats, private test series, and white-label reports can subscribe via `plans` and `subscriptions` collections.
- **Server-Verified Billing Only:** Payment gateway integrations (e.g., Razorpay/Stripe) will NEVER be trusted from client-side callbacks; `subscriptions` and entitlement fields (`plan`, `subscriptionStatus`, `subscriptionExpiry`) remain immutable to client writes in `firestore.rules` and may only be updated by verified server-side webhook handlers.
