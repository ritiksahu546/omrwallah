# OMRWallah Supabase Phase 2 — Checklist (29 Dec 2026)

Ritik ka faisla: pehle Supabase shift, phir AdSense dobara apply.
**Deploy gate:** production `main` par push/merge/deploy nahi, jab tak Ritik
na bole. Ye checklist sirf `supabase-shift` branch + **testing project**
(`meypapzdnrcadkdusimg`) ke liye hai. Keys chat me kabhi nahi — Ritik khud
Supabase/Vercel dashboard me dalega.

Phase 2B me bana: `scripts/testSupabaseRls.ts` (RLS live test harness),
`scripts/verifySupabaseShift.ts` ke badhe hue static checks, aur ye file
(hardening.sql ka local static review). **Koi live SQL is review me nahi
chala, hardening.sql badla nahi gaya.**

## Exact order — isse ulta-pulta mat karo

### Step 0 — Local static check (bina secret)

```powershell
cd C:\Users\RITIK\omrwallah-supabase
git branch --show-current        # supabase-shift hona chahiye
git status --short               # changed files aankh se dekho
npx tsx scripts/verifySupabaseShift.ts
```

- Hard check sab PASS hone chahiye. Wiring (AuthContext / catalog /
  payments dual-write / client questions wrapper) adhoori ho to
  `PENDING` lines aayengi — wo FAIL nahi hai, lekin Phase 2 poora
  kehne se pehle `npx tsx scripts/verifySupabaseShift.ts --strict-wiring`
  bhi PASS hona chahiye (PENDING = FAIL us mode me).
- `npx tsc --noEmit` wiring poori hone par chalao.

### Step 1 — Preflight P1–P6 (Supabase dashboard → SQL editor, read-only)

Pehle dashboard me confirm karo ki project ref `meypapzdnrcadkdusimg`
(testing) hi khula hai. Phir `supabase/hardening.sql` ke header wali
queries **ek-ek karke** chalao aur output milao:

| # | Query (header se) | Kya milana hai |
|---|---|---|
| P1 | `information_schema.columns` (public) | 7 tables ke columns hardening ke A1 assumption se exact milein. Ek bhi column missing/extra-type alag ho to **ruk jao**, SQL aage mat chalao. |
| P2 | `pg_policies` (public + storage) | Public ki purani policies hardening drop karke dobara banayega — koi zaroori admin policy ho to pehle note karo. Storage ki **saari** policies dekho, sirf `paid-pdfs` naam wali nahi (Risk R4). |
| P3 | `role_table_grants` (anon/authenticated/public) | Draft grants ki list note karo; column-level grants isme nahi dikhte, isliye P9 bhi chalao (Risk R1). |
| P4 | `information_schema.triggers` (auth + public) | `auth.users` par pehle se profile-banane wala trigger ho to hardening ka section 5 dohra ho jayega — pehle decide karo kaunsa rahega (A6). |
| P5 | `storage.buckets` | `paid-pdfs` bucket hai aur `public = false` hai. Public nikla to purane public URL band hone ke liye taiyaar raho. |
| P6 | exams / papers / questions counts | Exams 11 expected. Papers/questions khaali hain ya migration ho chuka hai — jo hai note karo, baad ke counts isi se milenge. |

#### Extra preflight P7–P10 (static review se nikle, read-only)

Hardening ke P1–P6 kuch cheezein check nahi karte jo apply/migration ko
tod sakti hain. Ye bhi chalao:

```sql
-- P7: public functions + unke execute grants (purane overload bache to leak)
select p.proname, pg_get_function_identity_arguments(p.oid) as args, p.prosecdef
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' order by 1, 2;
select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public' and grantee in ('anon','authenticated','public');

-- P8: constraints + indexes (migration/dual-write ke upsert unique maangte hain)
select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as def
from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2;
select tablename, indexname, indexdef from pg_indexes where schemaname = 'public';

-- P9: column-level grants + views + sequences
select table_name, column_name, grantee, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and grantee in ('anon','authenticated','public');
select table_name from information_schema.views where table_schema = 'public';
select sequence_name from information_schema.sequences where sequence_schema = 'public';

-- P10: column types / nullability / defaults (P1 ye nahi dikhata)
select table_name, column_name, data_type, numeric_precision, numeric_scale,
       is_nullable, column_default
from information_schema.columns
where table_schema = 'public' order by 1, ordinal_position;
```

P7–P10 me khaas ye dekho:

- **Unique constraints:** `exams.slug`, `papers.slug`,
  `questions(paper_id, q_no)`, `orders.razorpay_payment_id` par unique
  hai ya nahi. Hardening ye banata nahi; na ho to migration aur
  `grantTestPassEntitlement` ka `on_conflict` upsert fail hoga (R2).
- **Purane functions/views:** hardening sirf apne exact signature wale
  functions revoke karta hai. Draft ka koi aur overload (jaise bina
  argument wala `has_active_pass()`) ya koi aur view bacha ho to wo
  client ko khula reh sakta hai (R3).
- **Column grants:** `papers.pdf_path` ya `questions.correct_key` par
  pehle se column grant ho to hardening ka table-level `revoke all`
  use **nahi** hatata (R1) — V4 me pakda jayega, lekin apply se pehle
  pata ho to behtar.
- **Profiles constraints:** `email` unique hai kya, `display_name`
  NOT NULL hai kya, `role` par check constraint kin values ko allow
  karta hai (`student`/`admin` assumption) (R5).
- **Results ke numeric types:** `score`/`total_marks` integer hue to
  decimal negative marking round ho jayegi (R6).

**Gate:** koi assumption mismatch mile to yahin ruk jao. Hardening SQL
badalna pade to pehle review, phir chalana — seedha dashboard me
edit karke mat chalao, file aur live state alag ho jayenge.

### Step 2 — Hardening SQL chalana (Ritik, dashboard me)

1. Supabase dashboard → testing project → **SQL editor** → New query.
2. `supabase/hardening.sql` ki **poori file ek baar me** paste karke Run.
   Section-section karke mat chalao: file ek transaction hai
   (`begin`…`commit`), beech me rukna matlab aadhi policies gayab.
3. Error aaye to poora error text note karo (usme key nahi hoti) aur
   ruk jao. Transaction rollback hua ya nahi, V1 se confirm karo —
   aadha apply hua maan kar dobara andhadhundh mat chalao.
4. SQL editor multi-statement script ko kaise chalata hai, ye pehle run
   par hi confirm hoga (R10). Isiliye pehla run testing me hi hai.

### Step 3 — Verification V1–V4 (SQL editor, read-only, turant baad)

`hardening.sql` ke footer wali queries order me chalao:

| # | Kya | Expected |
|---|---|---|
| V1 | `pg_policies` public | Exactly 8 policies (section 10 wali), zyada ek bhi nahi |
| V2 | storage policies + bucket | `paid-pdfs` mention wali policy 0; bucket `public = false`. Saath me storage ki **saari** policies dobara dekho — koi blanket policy (`qual = true` type) paid-pdfs ko cover to nahi kar rahi (R4) |
| V3 | `papers_public` reloptions | `security_invoker=true`, `security_barrier=true` |
| V4 | column privileges | 0 rows. Ek bhi row aayi to R1 wala leak hai — aage mat badho |

Extra V6 (P7/P9 dobara): public functions ke execute grants me
`get_paper_pdf_path_for_server` sirf `service_role` ko ho, aur koi
purana overload/view anon/authenticated ko khula na ho.
RPC call par `PGRST202` (function nahi mila) aaye to schema cache
reload ka wait karo; phir bhi aaye to SQL editor me
`notify pgrst, 'reload schema';` (R11).

**V5 abhi nahi** — wo API test hai, data + test users ke baad Step 6 me
harness se hoga.

### Step 4 — Keys (Ritik khud, chat me kabhi nahi)

1. Supabase dashboard → Settings → API se **anon/publishable key** aur
   **service-role/secret key** khud copy karo. Pehle confirm karo ki
   project naye `sb_publishable_`/`sb_secret_` keys par hai ya purane
   JWT anon/service_role par — harness dono pehchanta hai, lekin
   wiring ke header usi hisaab se verify karna (R12).
2. Vercel → Project → Settings → Environment Variables me khud dalo:
   `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (bina `VITE_`
   prefix ke — service key browser bundle me kabhi nahi).
   Pehle **Preview** scope me dalo; production me tabhi jab cutover ka
   faisla ho. `VITE_BACKEND` production me `firebase` hi rahega jab
   tak Ritik na bole.
3. Env badalne ke baad redeploy lagta hai — wo bhi Ritik ke bolne par hi.

### Step 5 — Migration (dry-run pehle, hamesha)

```powershell
# FIREBASE_SERVICE_ACCOUNT_JSON shell me set karke (chat me nahi)
npx tsx scripts/migrateFirestoreToSupabase.ts            # dry-run
# counts milao: published papers, demo count, questions, garble flags
# phir SUPABASE_SERVICE_ROLE_KEY shell me set karke:
npx tsx scripts/migrateFirestoreToSupabase.ts --apply
```

- Apply ke baad counts Firestore se dobara milao. Hindi garble flag
  wale paper alag se dekho, fake text kabhi nahi.
- Ek sample paper ka `marking` jsonb aur ek question ke `options`
  shape aankh se dekho (R7) — scoring usi par chalegi.
- Dhyan rahe: migration `pdf_path = null` rakhta hai. PDF private
  bucket me alag se upload honge, path bucket-relative hona chahiye
  (`paid-pdfs/` prefix ya poora URL nahi) (R8). Tab tak PDF delivery
  test adhoora rahega, questions/scoring test chal sakta hai.

### Step 6 — Test users + RLS harness (= V5)

1. Supabase dashboard → Authentication → Users me 4 test users banao:
   free, teaching, all_govt, expired. Email confirm ho jaye iska
   dhyan rakho (confirm off ho ya user confirmed mark ho). Password
   Ritik ke paas rahenge, chat me nahi.
2. Entitlements SQL editor me seed karo (**sirf testing project**,
   `<...-uuid>` Auth → Users se lo; free ko kuch nahi):

```sql
insert into public.entitlements (user_id, pass_type, starts_at, expires_at) values
  ('<teaching-uuid>', 'teaching', now() - interval '1 day',   now() + interval '180 days'),
  ('<all-govt-uuid>', 'all_govt', now() - interval '1 day',   now() + interval '180 days'),
  ('<expired-uuid>',  'all_govt', now() - interval '180 days', now() - interval '1 day');
-- profiles me chaaro ka role 'student' confirm karo:
select id, email, role from public.profiles;
```

3. Harness chalao (PowerShell, values apne shell me; yahan sirf naam):

```powershell
$env:SUPABASE_ANON_KEY = "<anon key — sirf is shell me>"
$env:RLS_TEST_FREE_EMAIL = "<free test email>";       $env:RLS_TEST_FREE_PASSWORD = "<password>"
$env:RLS_TEST_TEACHING_EMAIL = "<teaching email>";    $env:RLS_TEST_TEACHING_PASSWORD = "<password>"
$env:RLS_TEST_ALL_GOVT_EMAIL = "<all govt email>";    $env:RLS_TEST_ALL_GOVT_PASSWORD = "<password>"
$env:RLS_TEST_EXPIRED_EMAIL = "<expired email>";      $env:RLS_TEST_EXPIRED_PASSWORD = "<password>"
npx tsx scripts/testSupabaseRls.ts
```

Harness kya check karta hai: demo questions sabko, teaching paper sirf
teaching+all_govt ko, all-govt paper sirf all_govt ko (teaching pass
all-govt **nahi** kholta), expired/free/anon ko paid band;
`correct_key`/`pdf_path` direct table aur RPC payload dono me kabhi
nahi; `get_paper_pdf_path_for_server` client se band; role escalation
PATCH band; orders/entitlements/results INSERT band; `paid-pdfs`
bucket list band; apni rows ke alawa kuch nahi dikhta.
Paper ids catalog se auto-discover hote hain; pakka karna ho to
`RLS_TEST_DEMO_PAPER_ID` / `RLS_TEST_TEACHING_PAPER_ID` /
`RLS_TEST_ALL_GOVT_PAPER_ID` set karo.

**Exit code ka matlab:**

- `0` — sab PASS. Tabhi aage badho.
- `1` — security FAIL. Ruk jao, production flag bilkul nahi. Escalation
  wala check fail hua ho to test user ka role/entitlement server-side
  se turant saaf karo (harness output me likha aayega).
- `2` — NOT RUN / adhoora (env missing, user sign-in nahi, paper data
  nahi). **Ye PASS nahi hai.** Wajah theek karke dobara chalao.

Harness service-role key istemal nahi karta aur testing project ke
alawa kahin chalne se mana karta hai
(`RLS_TEST_ALLOW_NON_TESTING_PROJECT=1` bina).

### Step 7 — Wiring poori + cutover gate

1. `npx tsx scripts/verifySupabaseShift.ts --strict-wiring` PASS.
2. `npx tsc --noEmit` + build PASS, changed files ki list dekho.
3. Flag OFF (`VITE_BACKEND=firebase`) par site pehle jaisi — signed-out
   fresh profile me homepage, catalog, demo, free PDF.
4. Flag ON sirf Preview/testing me: signed-out homepage, demo dono
   mode, paid lock, free PDF, sitemap, GA4 `G-BRCKWGNR3M`; phir test
   users se login karke paid paper + PDF signed URL (5 min expiry).
5. Payment dual-write ka ek test order (verify + webhook dono raaste),
   entitlement ek hi bane (idempotent).
6. Sab pass + **Ritik ka bolna** → production `VITE_BACKEND=supabase`,
   signed-out verify dobara, phir AdSense resubmit.

---

## Hardening SQL static review — risks

Review local padh kar hua hai, SQL execute nahi hua. Severity ke hisaab
se; "kab pakda jayega" matlab upar ke kis step me ye dikhega.

### Apply se pehle decide karo (Critical/High)

- **R1. Column-level grants table revoke se nahi hatte.** Section 9 ka
  `revoke all on table … from anon, authenticated` sirf table ACL
  hatata hai; pehle se diya gaya `grant select (pdf_path)` ya
  `grant select (correct_key)` column ACL me bacha rahega. Pakda
  jayega: P9 (pehle) aur V4 (baad me, 0 rows zaroori). Mile to
  explicit column revoke hardening me jodna padega.
- **R2. Unique constraints hardening banata nahi.** Migration ke
  `on_conflict=slug` / `paper_id,q_no` aur entitlement ke
  `on_conflict=razorpay_payment_id` ko unique index chahiye. Na ho to
  upsert `42P10` se fail hoga — data aadha import hua lag sakta hai.
  Pakda jayega: P8.
- **R3. Purane function overloads / views bache reh sakte hain.**
  Hardening sirf apne 9 functions ke exact signature revoke karta hai
  aur `questions_public`/`papers_public` views drop karta hai. Draft
  ka koi aur function/view (alag argument type wala overload bhi)
  client ko khula reh sakta hai, aur `create or replace` return type
  badalne par fail bhi ho sakta hai (poora transaction rollback —
  surakshit, lekin apply atka). Pakda jayega: P7, V6.
- **R4. Storage blanket policy drop nahi hogi.** Section 1 sirf wo
  storage policies drop karta hai jinke text me `paid-pdfs` aata hai.
  `bucket_id in (...)` ya `true` wali blanket policy paid-pdfs ko bhi
  cover kare to bucket client ko khula rahega, aur V2 ka
  naam-wala check use nahi pakdega. Isiliye P2/V2 me storage ki
  saari policies aankh se dekhna likha hai; harness ki bucket-list
  check bhi ise pakdegi (bucket me object ho tab).
- **R5. Profiles ke constraints assumption par hain.** Signup trigger
  `email = ''` (coalesce) aur `display_name = null` bhej sakta hai.
  `email` unique hua to dusra bina-email user signup par fail hoga;
  `display_name` NOT NULL hua to har signup fail; `role` check
  constraint me `student` na hua to bhi. Pakda jayega: P8 + P10.
  Saath me: email badalne par `profiles.email` sync karne wala koi
  trigger nahi hai — purana email reh jayega.
- **R6. Results ke column types.** `score_paper` numeric score insert
  karta hai; `results.score`/`total_marks` integer hue to decimal
  marking chup-chaap round hogi. Pakda jayega: P10.
- **R7. Marking/options shape assumption.** `marking` jsonb ke key
  naam (A4) ya `options` ka `{key,en,hi}` shape asal data se alag
  hua to scoring chup-chaap default (1 mark, 0 negative) par chali
  jayegi ya options khaali aayenge — error nahi aayega. Migration ke
  baad sample paper aankh se milana Step 5 me likha hai.
- **R8. `pdf_path` ka format aur null.** Migration `pdf_path = null`
  rakhta hai; bucket upload ke baad path bucket-relative hona chahiye.
  Poora URL ya `paid-pdfs/` prefix wala path signed URL tod dega.
  PDF delivery tab tak test nahi ho sakti jab tak upload na ho.

### Design faisle — Ritik ko pata hona chahiye (High/Medium)

- **R9. Blank submit se answer key.** `score_paper` post-submit review
  me `correct_key` + explanations deta hai. Pass wala user bina attempt
  kiye blank submit karke har paid paper ki poori key le sakta hai;
  demo paper ki key to guest ko bhi milti hai. Ye design hai, bug
  nahi — lekin faisla jaan-bujh kar ho. Rate limit / attempt cap bhi
  nahi hai: signed-in user `results` rows spam kar sakta hai, aur
  baar-baar score karke key oracle bana sakta hai.
- **R10. SQL editor me transaction.** File `begin`…`commit` hai.
  Supabase SQL editor poori script ek saath chalaye to theek; agar wo
  statement tod kar chalata hai ya apna transaction lapet-ta hai to
  vyavhaar alag ho sakta hai. Pehla run testing me, error par V1 se
  rollback confirm karo (Step 2).
- **R11. Schema cache.** DDL ke baad PostgREST ko naye RPC dikhne me
  der ho sakti hai (`PGRST202`). `notify pgrst, 'reload schema';`
  Step 3 me diya hai.
- **R12. Naye vs purane API keys.** Project `sb_publishable_` /
  `sb_secret_` par hai ya JWT anon/service_role par — header vyavhaar
  aur role mapping usi se tay hoga. Harness service key ko pehchan kar
  ruk jata hai, lekin wiring ke header asal key type se verify karo
  (Step 4).
- **R13. Inactive exam ke papers khule hain.** `can_access_paper` /
  `get_paper_questions` / PDF RPC `exams.is_active` check nahi karte,
  aur `papers_public` exam join hi nahi karta. Exam inactive karne
  par uske published demo/paid papers direct id se khulte rahenge aur
  catalog me dikhenge. Band karna ho to hardening badalna padega.
- **R14. `image_path` client ko jata hai.** Question image ka path
  RPC payload me hai. Images public jagah par hain to theek; agar wo
  `paid-pdfs` bucket ke andar hain to path leak hoga (bucket private
  hai, isliye seedha download phir bhi nahi hoga).
- **R15. Admin browser se kuch nahi kar payega.** Koi client-side
  admin policy nahi hai (A7) — admin panel ka har write server
  (service role) se jana hoga. Phase 2 wiring me admin UI seedha
  Supabase table likhne ki koshish kare to fail hoga, ye expected hai.
- **R16. Table-level SELECT orders/entitlements/results par.**
  Authenticated ko apni row ke **saare** columns dikhte hain. In
  tables me baad me koi internal column (note, signature, raw payload)
  joda to wo user ko dikhega. Column grant par jaana behtar hoga.
- **R17. `can_access_paper` / `has_active_pass` anon ko granted.**
  Jawab sirf apne pass/demo status ka hai, isliye leak chhota hai —
  lekin paper id guess karke demo/published hone ka oracle banta hai.

### Chhote / baad me theek ho sakne wale (Medium/Low)

- **R18. Constraints NOT VALID + NULL.** Section 11 ke check
  constraints purani rows scan nahi karte aur NULL par pass ho jate
  hain (`correct_key = null` chalega, scoring use galat manegi).
  Import ke baad `validate constraint` chalana baki rahega; usi naam
  ka purana constraint ho to naya chup-chaap skip ho jayega.
- **R19. Index lock + timeout.** Index `concurrently` nahi bante;
  transaction ke andar table lock lagega, `lock_timeout = 5s` aur
  `statement_timeout = 60s` bade data par apply rok sakte hain.
  Testing (khaali tables) me masla nahi; production-size data par
  dobara chalane se pehle sochna.
- **R20. `alter default privileges`** sirf usi role ke banaye objects
  par lagta hai jo SQL editor me chal raha hai (aam taur par
  `postgres`). Migration kisi aur role se objects banaye to default
  band-grant lagu nahi hoga.
- **R21. Migration ke do chup-chaap faisle.** (a) Answer key na mile
  ya pehchani na jaye to `correctKeyOf` use `ALL` (bonus, poore
  marks) bana deta hai — missing key wala sawal sabko free marks
  dega, flag nahi hoga. (b) Hindi garble check sirf paper title par
  hai, question `text_hi` par nahi. Dono migration report me aankh
  se milane layak hain.
- **R22. Mode ki asangati.** Papers ka mode `both` ho sakta hai,
  `score_paper` sirf `omr`/`cbt` leta hai, results constraint `quick`
  bhi allow karta hai. Paper ka mode scoring me enforce nahi hota,
  `duration_minutes` bhi server par enforce nahi hota,
  `question_count` stale ho sakta hai (score asal rows se banta hai,
  catalog purana count dikhayega).
- **R23. Duplicate `q_no`** par koi rok nahi (unique na ho to) —
  scoring dono rows gin lega, answers map ek hi key use karega.
- **R24. `pgcrypto` extension** banta hai lekin istemal kahin nahi
  hota; public schema me extension Supabase linter ko khal sakta hai.
  Hatana ho to alag review me.
- **R25. Bucket insert** sirf `public = false` pakka karta hai; file
  size limit / mime type purane bucket ke hi rahenge.

## Kya nahi hua hai (saaf shabdon me)

- Hardening SQL kisi Postgres par execute karke verify **nahi** hua —
  pehla run testing project me hi hoga (Step 2).
- RLS harness asal keys/users ke bina chalaya gaya hai sirf NOT RUN
  raaste par; asal matrix Step 6 me pehli baar chalegi.
- Wiring files (AuthContext/catalog/payments) is kaam me chhui nahi
  gayi; unke checks PENDING se hard tabhi banenge jab wiring aayegi.
- Kuch bhi commit/push/deploy nahi hua.
