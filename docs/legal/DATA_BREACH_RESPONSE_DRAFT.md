# OMRWallah — Data Breach Readiness & Incident Response Plan (Internal Draft)

> **STATUS: INTERNAL DRAFT — PENDING OWNER & QUALIFIED LEGAL REVIEW.**
> This document is an internal operational readiness draft prepared for OMRWallah platform governance. It does **not** constitute legal advice and is **not** a representation of completed regulatory certification or full statutory compliance.

---

## 1. Purpose & Scope

This internal draft outlines the step-by-step response workflow for OMRWallah in the event of a suspected or confirmed **Personal Data Breach** (unauthorized access, acquisition, disclosure, alteration, accidental loss, or destruction of personal data) affecting systems used by OMRWallah:

- **Hosting & Edge Delivery:** Vercel (static frontend assets and HTTPS delivery)
- **Authentication:** Firebase Authentication (user accounts, email addresses, UIDs)
- **Cloud Database:** Cloud Firestore (optional signed-in user profiles, saved OMR configurations, practice test results, DPDP age/parental consent metadata)
- **Analytics:** Google Analytics 4 (aggregate usage telemetry with Consent Mode v2; disabled for Under-18 users)
- **Admin Portal & Operational Credentials:** Super Admin authentication, environment secrets, and isolated/production database access

> Note: Student Local PDF Practice files and local-only OMR sheets remain in the user's browser memory/storage and are not transmitted to OMRWallah servers.

---

## 2. Incident Ownership & Official Contact

- **Primary Incident Coordinator:** Platform Owner / Super Admin
- **Official Privacy & Grievance Contact:** `omrwallah@gmail.com`
- **Public Grievance SLA (IT Rules Reference):** Complaints acknowledged within **24 hours** and resolved within **15 days** where applicable.

---

## 3. Response Workflow

### Phase A — Detection & Initial Triage (Target: 0–4 Hours)
1. **Detection Sources:** Firebase Console anomaly alerts, unauthorized admin login notices, Vercel deployment/access anomalies, user reports sent to `omrwallah@gmail.com`, or security disclosures.
2. **Initial Logging:** Open an internal incident log recording:
   - Discovery timestamp (IST & UTC)
   - Reporter / detection source
   - Suspected affected systems (Firebase Auth, Firestore collections, Admin session, Vercel, third-party integration)
3. **Preserve Evidence:** Do not wipe audit logs or Firebase/Vercel access logs before exporting or snapshotting relevant timestamps and actor IDs.

### Phase B — Containment & Access Revocation (Target: Immediate / 0–6 Hours)
1. **Revoke Compromised Credentials:** Immediately revoke compromised Firebase Auth refresh tokens, rotate any affected API/service credentials, and enforce password reset / MFA verification on Admin accounts.
2. **Lock Down Access Rules:** Verify and tighten Firestore Security Rules if misconfiguration or unauthorized read/write access is suspected.
3. **Isolate Affected Components:** Disable affected admin features or roll back compromised deployments via Vercel if frontend code injection or supply-chain compromise is suspected.

### Phase C — Impact Assessment & Severity Classification (Target: 6–24 Hours)
Determine and document:
1. **Nature of Breach:** Confidentiality (unauthorized read/exfiltration), Integrity (unauthorized modification), or Availability (deletion/ransom).
2. **Categories of Data Affected:**
   - Account identifiers (email, display name, Firebase UID)
   - Practice history / saved OMR sheets / scorecards
   - Whether any **Under-18 / Minor** user profiles or guardian contact details are affected (elevated sensitivity under the Digital Personal Data Protection Act, 2023).
3. **Estimated Count of Affected Users** and timeframe of exposure.
4. **Root Cause & Residual Risk:** Whether unauthorized access has been completely stopped.

### Phase D — Notification to Affected Users
Where a personal data breach is confirmed:
1. Prepare a plain-language notice (English and Hindi where practical) for affected signed-in users via their registered email address (and guardian email if applicable for under-18 accounts).
2. Include in the notice:
   - What happened (clear factual summary and approximate date/time)
   - What categories of personal data were affected (and what was *not* affected, e.g., passwords are managed by Firebase Auth / Google OAuth and OMRWallah does not collect payment card details)
   - Steps OMRWallah has taken to contain and remediate the incident
   - Recommended protective steps for the user (e.g., changing password, reviewing account activity, using self-service account deletion if desired)
   - Direct contact details (`omrwallah@gmail.com`) for follow-up questions.

### Phase E — Notification to the Data Protection Board of India & Statutory Authorities
1. **Data Protection Board of India (DPDP Act, 2023):**
   - Under Section 8(6) of the Digital Personal Data Protection Act, 2023 (and rules notified thereunder), in the event of a personal data breach, the Data Fiduciary is required to intimate the **Data Protection Board of India** and each affected Data Principal in such form and manner as prescribed by applicable rules.
   - Upon owner and qualified legal counsel confirmation, submit the required breach intimation to the Data Protection Board of India with factual incident details, affected data categories, containment actions, and user notification status.
2. **CERT-In Coordination (Where Applicable):**
   - Consult qualified legal counsel regarding applicable CERT-In cyber-incident reporting directions (including statutory reporting windows such as 6 hours for covered cyber security incidents) and maintain synchronized server/system logs as advised by counsel.

### Phase F — Post-Incident Remediation & Review (Target: Within 7–15 Days)
1. Deploy permanent technical fixes (rule hardening, dependency patches, auth hardening).
2. Record root cause, lessons learned, and corrective actions in the internal incident register.
3. Review and update this draft plan with qualified legal counsel whenever Indian DPDP Rules or platform architecture changes.

---

## 4. Preventive Readiness Checklist (Internal)

- [ ] Keep Firebase Admin / Super Admin access restricted to verified owner accounts with strong authentication.
- [ ] Review Firestore Security Rules before any production rules deployment.
- [ ] Keep student accounts minimal (no government IDs, no payment data, no unnecessary PII).
- [ ] Ensure GA4 remains disabled for users identifying as Under 18.
- [ ] Maintain working self-service local data clear and signed-in account deletion workflows.
- [ ] Monitor `omrwallah@gmail.com` daily to meet the 24-hour acknowledgement and 15-day resolution grievance timelines.
