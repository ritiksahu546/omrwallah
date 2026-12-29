# OMRWallah Supabase Shift — Phase 1 (29 Dec 2026)

Ritik ka faisla: pehle Supabase shift, phir AdSense dobara apply.
**Deploy gate:** production (`main`) par kuch nahi jayega jab tak Ritik na bole.
Ye branch (`supabase-shift`) flag ke peeche hai — merge ho bhi jaye to
`VITE_BACKEND=firebase` (default) par site bilkul pehle jaisi chalegi.

## Kya ban gaya

| Hissa | File | Haal |
|---|---|---|
| Browser client (auth + RLS read + scoring RPC) | `src/lib/supabase.ts` | Flag off = band |
| Server helper (token verify, entitlement, PDF path) | `api/_lib/supabaseServer.ts` | Key na ho to fail-closed |
| RLS hardening + scoring RPC | `supabase/hardening.sql` | Testing project me chalana baki |
| Multi any-of `accepted_keys` + score_paper patch | `supabase/accepted-keys.sql` | Hardening ke baad, migration `--apply` se pehle chalao |
| Firestore → Supabase migration | `scripts/migrateFirestoreToSupabase.ts` | Default dry-run |
| Static checks | `scripts/verifySupabaseShift.ts` | Bina secret chalta hai |

Supabase testing project: `meypapzdnrcadkdusimg` (Mumbai) — 7 tables,
11 exams seeded, private `paid-pdfs` bucket, email auth on, Google off
(OAuth client Ritik ka baki).

## Suraksha ke faisle

- `correct_key` client ko kabhi nahi: questions par client grant hi nahi,
  sirf `get_paper_questions` RPC (demo sabko, paid par active pass).
- Scoring server par `score_paper` RPC se; bonus `ALL` = poore marks.
- `pdf_path` public nahi: column grant se excluded, signed URL sirf
  server entitlement check ke baad (5 min).
- Orders/entitlements sirf service-role likhega; payment id par idempotent.
- Profiles role client se badal nahi sakta (grant + trigger).

## Bina ruke agle kadam (order me)

1. **Hardening SQL** testing project me chalao (pehle header ki preflight
   queries P1–P6, baad me verification V1–V5). SQL Postgres par execute
   karke verify nahi hua hai — pehla run testing me hi ho.
2. **Migration dry-run** (FIREBASE_SERVICE_ACCOUNT_JSON shell me):
   counts milao — published papers, demo count, questions.
3. **Migration --apply** (SUPABASE_SERVICE_ROLE_KEY shell me), phir count
   dobara milao. Hindi garble flag wale paper alag se dekho, fake mat karo.
4. **Test users**: free / Teaching / All Govt / expired — RLS direct API
   se test karo (non-demo questions/PDF free ko nahi milna chahiye).
5. **Auth wiring**: AuthContext me Supabase-first (flag on par), Firebase
   fallback. Google OAuth client Ritik banayega.
6. **Catalog wiring**: `api/public/catalog.ts` Supabase read path flag ke
   peeche, snapshot fallback waisa hi.
7. **Payment dual-write**: verify/webhook me Supabase entitlement
   (`grantTestPassEntitlement`) Firebase ke saath-saath, phir cutover.
8. **Purane guest buyers** ka claim flow (Order+Payment ID → account).
9. Sab test pass + Ritik ka bolna → `VITE_BACKEND=supabase` production me,
   signed-out verify (homepage, free PDF, demo dono mode, lock, sitemap,
   GA4 G-BRCKWGNR3M), phir AdSense resubmit.

## Ritik ke hisse ke kaam (keys kabhi chat me nahi)

- Vercel env: `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
  (Supabase dashboard → Settings → API se khud dalna).
- Google Cloud OAuth client (callback:
  `https://meypapzdnrcadkdusimg.supabase.co/auth/v1/callback`).
- Production flag on karne ka final bolna.
