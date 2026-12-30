-- OMRWallah hero banner carousel — Banner Management table
-- Ritik ko Supabase SQL Editor me chalana hai (Pax live DB nahi badalta).
-- Jab tak ye nahi chalta, homepage par default local banner chalte rahenge
-- aur Admin > Banner Management me error + default banner dikhenge.
--
-- Suraksha:
--   * Public (anon) sirf enabled + schedule ke andar wale banner padh sakta hai.
--   * Likhna (insert/update/delete) sirf profiles.role = 'admin' wale user ko.
--   * CTA URL par check: internal route ya https:// hi chalega.

begin;

create table if not exists public.hero_banners (
  id text primary key,
  eyebrow text not null default 'OMRWALLAH',
  heading text not null check (char_length(heading) between 1 and 80),
  description text not null default '' check (char_length(description) <= 160),
  cta_label text not null default 'Open' check (char_length(cta_label) <= 32),
  cta_url text not null check (
    cta_url ~ '^https://' or cta_url ~ '^[a-z0-9][a-z0-9\-/]*$'
  ),
  gradient text not null default 'linear-gradient(125deg,#112b5b,#194ead 110%)',
  image_url text check (image_url is null or image_url ~ '^https://' or image_url ~ '^/(images|pdfs)/'),
  enabled boolean not null default true,
  sort_order integer not null default 999,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.hero_banners enable row level security;

drop policy if exists hero_banners_public_read on public.hero_banners;
create policy hero_banners_public_read
  on public.hero_banners
  for select
  to anon, authenticated
  using (
    enabled = true
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at >= now())
  );

drop policy if exists hero_banners_admin_read on public.hero_banners;
create policy hero_banners_admin_read
  on public.hero_banners
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

drop policy if exists hero_banners_admin_write on public.hero_banners;
create policy hero_banners_admin_write
  on public.hero_banners
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- Default 8 banner seed (admin baad me badal sakta hai)
insert into public.hero_banners (id, eyebrow, heading, description, cta_label, cta_url, gradient, enabled, sort_order)
values
  ('omr-practice', 'EXAM PRACTICE', 'Practice Karo. Confidence Badhao.', 'OMR, CBT aur PYQ — ek hi jagah.', 'Start Practice', 'practice', 'linear-gradient(125deg,#112b5b,#194ead 110%)', true, 1),
  ('cbt-demo', 'CBT PRACTICE', 'Real Exam Jaisa Experience', 'Timer, palette aur instant result ke saath CBT demo try karo.', 'Try Free Demo', 'cbt', 'linear-gradient(125deg,#0b3b5e,#1273b8 110%)', true, 2),
  ('pyq-library', 'PREVIOUS YEAR PAPERS', 'Purane Papers. Behtar Taiyari.', 'Asal PYQ papers PDF + OMR + CBT mode me practice karo.', 'Explore PYQ', 'pyq', 'linear-gradient(125deg,#173a7d,#2b6fe0 110%)', true, 3),
  ('free-omr-pdf', 'FREE OMR PDF', 'Download. Print. Practice.', 'Har exam ki prebuilt A4 OMR sheet free download karo.', 'Download Free', 'omr-sheet-pdf', 'linear-gradient(125deg,#0e4d64,#0e7fa8 110%)', true, 4),
  ('test-pass', 'TEST PASS', '6 Mahine Ki Taiyari ₹149 Se', 'Saare live papers unlock karo, ek hi pass me.', 'Explore Test Pass', 'test-pass', 'linear-gradient(125deg,#4a2c82,#7a4fd0 110%)', true, 5),
  ('local-pdf', 'LOCAL PDF PRACTICE', 'Apna Question Paper Upload Karo', 'Apne paper ke saath digital OMR par timed practice karo.', 'Start Free', 'pyq/local-practice', 'linear-gradient(125deg,#123f6e,#1d7ac2 110%)', true, 6),
  ('exam-planner', 'EXAM PLANNER', 'Smart Planning. Better Preparation.', 'Roz kya padhna hai aur dohrai kab karni hai — plan banao.', 'Explore Planners', 'exam-planner', 'linear-gradient(125deg,#0c4a4a,#0f8a7d 110%)', true, 7),
  ('mock-tests', 'MOCK TESTS', 'Test Your Exam Preparation', 'Full-length mock test dekar apni taiyari jaancho.', 'Start Mock Test', 'mock-tests', 'linear-gradient(125deg,#5b2a12,#b05a1e 110%)', true, 8)
on conflict (id) do nothing;

commit;

-- Verification (chalane ke baad):
--   select id, heading, enabled, sort_order from public.hero_banners order by sort_order;
