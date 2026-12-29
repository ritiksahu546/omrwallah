-- ============================================================================
-- OMRWallah — Supabase security hardening (2026-12-29)
-- Project (testing): meypapzdnrcadkdusimg
-- Status: REVIEW / APPLY MANUALLY IN TESTING FIRST. Nothing in this file has
--         been executed by the author. No deploy/push is implied.
-- ============================================================================
--
-- PURPOSE
--   Fix the known flaws in the draft in omrwallah-supabase-schema-plan.md:
--   1. questions RLS policy would return correct_key (+ explanations) to the
--      client before an attempt.
--   2. papers_public view had no security_invoker / security_barrier, and the
--      papers table policy + default grants could expose pdf_path directly.
--   3. profiles UPDATE policy let a user change their own role to 'admin'.
--   4. results could be inserted by the client with a fabricated score.
--   5. has_active_pass ignored starts_at and refunded orders, had no fixed
--      search_path, and did not normalise 'all-govt' vs 'all_govt'.
--
-- EXISTING-SCHEMA ASSUMPTIONS (verify with the preflight queries below)
--   A1. Tables exist exactly as in plan section 7:
--       profiles(id,email,display_name,role,created_at)
--       exams(id,slug,name_en,name_hi,category,is_active,sort_order)
--       papers(id,exam_id,slug,title_en,title_hi,year,mode,is_demo,
--              is_published,question_count,duration_minutes,marking,
--              pdf_path,source_note,created_at,updated_at)
--       questions(id,paper_id,q_no,text_en,text_hi,options,correct_key,
--                 explanation_en,explanation_hi,image_path)
--       orders(id,user_id,product,amount_paise,razorpay_order_id,
--              razorpay_payment_id,status,created_at,paid_at)
--       entitlements(id,user_id,pass_type,order_id,starts_at,expires_at,
--                    created_at)
--       results(id,user_id,paper_id,mode,answers,score,total_marks,correct,
--               wrong,skipped,options_count,time_taken_seconds,created_at)
--       papers_public view exists with the plan's column list.
--       Private storage bucket 'paid-pdfs' exists. 11 exams seeded;
--       papers/questions currently empty.
--   A2. exams.category is 'teaching' or 'all-govt' (hyphen);
--       entitlements.pass_type is 'teaching' or 'all_govt' (underscore).
--       This file normalises both, so either spelling works.
--   A3. questions.correct_key is 'A'..'F' or 'ALL' (bonus = full marks
--       whether attempted or not). options is a jsonb array like
--       [{"key":"A","en":"...","hi":"..."}, ...]. The RPC below re-builds
--       each option from key/en/hi ONLY, so a stray is_correct flag inside
--       options can never reach the client. If options later need extra
--       fields (e.g. option images), extend the RPC whitelist deliberately.
--   A4. papers.marking is a jsonb object. Recognised keys (first numeric
--       wins): marks per question = marks_per_question | correct_marks |
--       correct | per_question (default 1); negative magnitude =
--       negative_marks | negative | wrong_marks | wrong (default 0,
--       sign ignored). Confirm the real marking shape at import time.
--   A5. PostgreSQL 15+ (security_invoker views) — true for current Supabase.
--   A6. No trigger on auth.users creates profiles yet, and no other view /
--       function depends on papers_public. If a profile-creation trigger
--       already exists, remove section 5's trigger creation before running
--       (two insert triggers can break sign-up); the backfill is safe either
--       way. Check with preflight query P4.
--   A7. Admin work happens server-side with the service-role key (Vercel API
--       / Edge Function). No client-side admin policies are granted here;
--       a browser holding an 'admin' profile still cannot write papers,
--       questions, orders or entitlements.
--   A8. Guest demo practice is allowed (plan open-decision 1, recommended
--       option): demo questions + scoring work signed-out; a result row is
--       saved only for a signed-in user.
--
-- SAFETY / IDEMPOTENCY
--   * Single transaction: any error rolls everything back.
--   * No table, column or data is dropped. The only drops are: RLS policies
--     on the 7 tables + storage policies mentioning 'paid-pdfs' (all
--     recreated in their hardened form below — this guarantees no leftover
--     permissive draft policy survives under an unexpected name), the
--     papers_public / questions_public views (recreated / replaced by RPC),
--     and this file's own triggers (recreated). Re-running the file is safe.
--   * FORCE ROW LEVEL SECURITY is deliberately NOT used: security-definer
--     RPCs and the sign-up trigger run as the table owner and must be able
--     to work; service_role bypasses RLS by design and stays server-only.
--
-- PREFLIGHT (run read-only first, eyeball the output)
--   P1 columns:  select table_name, column_name, data_type
--                from information_schema.columns
--                where table_schema='public' order by 1, ordinal_position;
--   P2 policies: select schemaname, tablename, policyname, cmd, qual
--                from pg_policies where schemaname in ('public','storage');
--   P3 grants:   select table_name, grantee, privilege_type
--                from information_schema.role_table_grants
--                where table_schema='public' and grantee in ('anon','authenticated','public');
--   P4 triggers: select trigger_name, event_object_schema, event_object_table
--                from information_schema.triggers
--                where event_object_schema in ('auth','public');
--   P5 bucket:   select id, public from storage.buckets;
--   P6 counts:   select (select count(*) from public.exams) exams,
--                       (select count(*) from public.papers) papers,
--                       (select count(*) from public.questions) questions;
-- ============================================================================

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Remove every existing policy on the 7 tables (recreated hardened in
--    section 10) and any storage policy that mentions the paid bucket
--    (intended end state: NO client policy on paid-pdfs at all).
-- ----------------------------------------------------------------------------
do $$
declare pol record;
begin
  for pol in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles','exams','papers','questions',
                        'orders','entitlements','results')
  loop
    execute format('drop policy %I on public.%I', pol.policyname, pol.tablename);
  end loop;

  for pol in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (coalesce(qual, '') ilike '%paid-pdfs%'
           or coalesce(with_check, '') ilike '%paid-pdfs%')
  loop
    execute format('drop policy %I on storage.objects', pol.policyname);
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 2. RLS on everywhere (default deny until section 10 adds narrow policies).
-- ----------------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.exams        enable row level security;
alter table public.papers       enable row level security;
alter table public.questions    enable row level security;
alter table public.orders       enable row level security;
alter table public.entitlements enable row level security;
alter table public.results      enable row level security;

-- ----------------------------------------------------------------------------
-- 3. Entitlement helpers.
--    has_active_pass: caller's own pass for an exam category. Active means
--    starts_at <= now() < expires_at AND (no order linked OR order still
--    'paid', so a refund that flips orders.status cuts access immediately).
--    all_govt covers teaching; teaching covers only teaching.
-- ----------------------------------------------------------------------------
create or replace function public.has_active_pass(p_category text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.entitlements e
    left join public.orders o on o.id = e.order_id
    where e.user_id = auth.uid()
      and e.starts_at <= now()
      and e.expires_at > now()
      and (e.order_id is null or o.status = 'paid')
      and (
        replace(lower(e.pass_type), '-', '_') = 'all_govt'
        or (replace(lower(e.pass_type), '-', '_') = 'teaching'
            and replace(lower(coalesce(p_category, '')), '-', '_') = 'teaching')
      )
  );
$$;

-- Can the caller open this paper's questions/PDF? Published AND (demo OR pass).
create or replace function public.can_access_paper(p_paper_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.papers p
    join public.exams ex on ex.id = p.exam_id
    where p.id = p_paper_id
      and p.is_published
      and (p.is_demo or public.has_active_pass(ex.category))
  );
$$;

-- Internal: first numeric value among jsonb keys (marking config parsing).
-- Not granted to any client role; only called inside definer RPCs.
create or replace function public._omr_jsonb_numeric(
  p_obj jsonb, p_keys text[], p_default numeric
)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  k text;
  v text;
begin
  if p_obj is null or jsonb_typeof(p_obj) <> 'object' then
    return p_default;
  end if;
  foreach k in array p_keys loop
    v := p_obj ->> k;
    if v is not null and v ~ '^-?[0-9]+(\.[0-9]+)?$' then
      return v::numeric;
    end if;
  end loop;
  return p_default;
end $$;

-- ----------------------------------------------------------------------------
-- 4. papers_public: catalog metadata only. security_invoker = the caller's
--    RLS + column grants apply (pdf_path is never granted, section 9), so the
--    view cannot be used to escape the table rules; security_barrier stops
--    leaky user functions from seeing rows before the WHERE filter.
--    questions_public is intentionally NOT recreated: a view would pass the
--    raw options jsonb through; get_paper_questions() (section 6) whitelists
--    option fields instead. Dropping it removes any earlier leaky version.
-- ----------------------------------------------------------------------------
drop view if exists public.questions_public;
drop view if exists public.papers_public;

create view public.papers_public
with (security_invoker = true, security_barrier = true)
as
select id, exam_id, slug, title_en, title_hi, year, mode,
       is_demo, is_published, question_count, duration_minutes, marking,
       source_note, created_at, updated_at
from public.papers
where is_published;

comment on view public.papers_public is
  'Public catalog metadata. Never add pdf_path here.';
comment on column public.papers.pdf_path is
  'Private storage path in bucket paid-pdfs. Never grant SELECT on this column to anon/authenticated; server resolves it via get_paper_pdf_path_for_server().';
comment on column public.questions.correct_key is
  'Answer key (A-F or ALL=bonus). Never grant SELECT to anon/authenticated; revealed only inside score_paper() review after submit.';

-- ----------------------------------------------------------------------------
-- 5. Profiles: creation by sign-up trigger (role always 'student'), backfill
--    for existing auth users, and a guard trigger so role/email/id cannot be
--    changed by client roles even if grants are loosened later by mistake.
--    (Column grants in section 9 already limit client UPDATE to display_name;
--    this trigger is defence in depth. service_role / postgres may change
--    role — that is how Ritik's admin profile is set, server-side only.)
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'display_name',
             new.raw_user_meta_data ->> 'full_name'),
    'student'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists omr_on_auth_user_created on auth.users;
create trigger omr_on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, email, display_name, role)
select u.id, coalesce(u.email, ''),
       coalesce(u.raw_user_meta_data ->> 'display_name',
                u.raw_user_meta_data ->> 'full_name'),
       'student'
from auth.users u
on conflict (id) do nothing;

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.email is distinct from old.email
     or new.role is distinct from old.role then
    raise exception 'profiles id/email/role are server-managed'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists omr_protect_profile_fields on public.profiles;
create trigger omr_protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- papers.updated_at maintenance (admin writes via service role).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists omr_papers_set_updated_at on public.papers;
create trigger omr_papers_set_updated_at
  before update on public.papers
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. get_paper_questions: the ONLY client path to question content.
--    Returns no correct_key, no explanations; options rebuilt from
--    key/en/hi only. Demo paper: anyone (guest included). Paid paper:
--    active pass for the exam category required, else 42501 so the UI can
--    show the lock/paywall instead of an empty paper.
-- ----------------------------------------------------------------------------
create or replace function public.get_paper_questions(p_paper_id uuid)
returns table (
  q_no integer,
  text_en text,
  text_hi text,
  options jsonb,
  image_path text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.papers p
    where p.id = p_paper_id and p.is_published
  ) then
    raise exception 'paper_not_found_or_unpublished' using errcode = 'P0002';
  end if;

  if not public.can_access_paper(p_paper_id) then
    raise exception 'pass_required' using errcode = '42501';
  end if;

  return query
  select
    q.q_no,
    q.text_en,
    q.text_hi,
    coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'key', upper(opt ->> 'key'),
                 'en',  opt ->> 'en',
                 'hi',  opt ->> 'hi'
               ) order by ord)
      from jsonb_array_elements(
             case when jsonb_typeof(q.options) = 'array'
                  then q.options else '[]'::jsonb end
           ) with ordinality as o(opt, ord)
      where opt ->> 'key' is not null
    ), '[]'::jsonb),
    q.image_path
  from public.questions q
  where q.paper_id = p_paper_id
  order by q.q_no;
end $$;

-- ----------------------------------------------------------------------------
-- 7. score_paper: server-side scoring. Client sends answers only:
--      p_answers = {"1":"A","2":"C", ...}   (q_no -> chosen key A-F)
--    Bonus questions (correct_key='ALL') award full marks attempted or not,
--    count in bonus_count (not in correct/wrong/skipped). Score is NOT
--    floored at zero (negative marking can take it below zero; floor in UI
--    only if the exam's official rule says so). Total uses the actual
--    question rows, not papers.question_count (which can go stale).
--    correct_key + explanations are revealed only in this post-submit
--    review payload. A result row is saved only when signed in and
--    p_save is true; guests get the score without persistence.
--    Unknown q_no keys in p_answers are ignored; malformed values raise.
-- ----------------------------------------------------------------------------
create or replace function public.score_paper(
  p_paper_id uuid,
  p_answers jsonb,
  p_mode text default 'cbt',
  p_time_taken_seconds integer default null,
  p_save boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_marking jsonb;
  v_marks_per numeric;
  v_negative numeric;
  v_total_q integer := 0;
  v_correct integer := 0;
  v_wrong integer := 0;
  v_skipped integer := 0;
  v_bonus integer := 0;
  v_score numeric := 0;
  v_review jsonb := '[]'::jsonb;
  v_normalised jsonb := '{}'::jsonb;
  v_options_count integer;
  v_result_id uuid;
  q record;
  v_your text;
  v_awarded numeric;
  v_status text;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'answers_must_be_object' using errcode = '22023';
  end if;
  if p_mode not in ('omr', 'cbt') then
    raise exception 'invalid_mode' using errcode = '22023';
  end if;
  if p_time_taken_seconds is not null and p_time_taken_seconds < 0 then
    raise exception 'invalid_time_taken' using errcode = '22023';
  end if;

  select p.marking into v_marking
  from public.papers p
  where p.id = p_paper_id and p.is_published;
  if not found then
    raise exception 'paper_not_found_or_unpublished' using errcode = 'P0002';
  end if;
  if not public.can_access_paper(p_paper_id) then
    raise exception 'pass_required' using errcode = '42501';
  end if;

  v_marks_per := public._omr_jsonb_numeric(
    v_marking,
    array['marks_per_question','correct_marks','correct','per_question'],
    1);
  v_negative := abs(public._omr_jsonb_numeric(
    v_marking,
    array['negative_marks','negative','wrong_marks','wrong'],
    0));
  if v_marks_per <= 0 then
    raise exception 'invalid_marking_config' using errcode = '22023';
  end if;

  for q in
    select qq.q_no, qq.correct_key,
           qq.explanation_en, qq.explanation_hi
    from public.questions qq
    where qq.paper_id = p_paper_id
    order by qq.q_no
  loop
    v_total_q := v_total_q + 1;
    v_your := upper(trim(coalesce(p_answers ->> q.q_no::text, '')));
    if v_your = '' then
      v_your := null;
    elsif v_your !~ '^[A-F]$' then
      raise exception 'invalid_answer_for_q_%', q.q_no using errcode = '22023';
    end if;
    if v_your is not null then
      v_normalised := v_normalised || jsonb_build_object(q.q_no::text, v_your);
    end if;

    if upper(q.correct_key) = 'ALL' then
      v_bonus := v_bonus + 1;
      v_awarded := v_marks_per;
      v_status := 'bonus';
    elsif v_your is null then
      v_skipped := v_skipped + 1;
      v_awarded := 0;
      v_status := 'skipped';
    elsif v_your = upper(q.correct_key) then
      v_correct := v_correct + 1;
      v_awarded := v_marks_per;
      v_status := 'correct';
    else
      v_wrong := v_wrong + 1;
      v_awarded := -v_negative;
      v_status := 'wrong';
    end if;
    v_score := v_score + v_awarded;

    v_review := v_review || jsonb_build_object(
      'q_no', q.q_no,
      'your_key', v_your,
      'correct_key', upper(q.correct_key),
      'status', v_status,
      'marks_awarded', v_awarded,
      'explanation_en', q.explanation_en,
      'explanation_hi', q.explanation_hi
    );
  end loop;

  if v_total_q = 0 then
    raise exception 'paper_has_no_questions' using errcode = 'P0002';
  end if;

  select max(jsonb_array_length(qq.options)) into v_options_count
  from public.questions qq
  where qq.paper_id = p_paper_id
    and jsonb_typeof(qq.options) = 'array';
  if v_options_count is not null
     and (v_options_count < 2 or v_options_count > 6) then
    v_options_count := null;
  end if;

  if auth.uid() is not null and coalesce(p_save, true) then
    insert into public.results (
      user_id, paper_id, mode, answers, score, total_marks,
      correct, wrong, skipped, options_count, time_taken_seconds
    ) values (
      auth.uid(), p_paper_id, p_mode, v_normalised, v_score,
      v_total_q * v_marks_per, v_correct, v_wrong, v_skipped,
      v_options_count, p_time_taken_seconds
    )
    returning id into v_result_id;
  end if;

  return jsonb_build_object(
    'paper_id', p_paper_id,
    'score', v_score,
    'total_marks', v_total_q * v_marks_per,
    'marks_per_question', v_marks_per,
    'negative_marks', v_negative,
    'total_questions', v_total_q,
    'correct', v_correct,
    'wrong', v_wrong,
    'skipped', v_skipped,
    'bonus_count', v_bonus,
    'saved', v_result_id is not null,
    'result_id', v_result_id,
    'review', v_review
  );
end $$;

-- ----------------------------------------------------------------------------
-- 8. PDF delivery (server-only). The browser NEVER receives pdf_path.
--    Flow: Vercel API / Edge Function (service-role key, server env only)
--    authenticates the user, calls this RPC with that user's id, and only
--    on a non-null path creates a short-lived signed URL:
--      supabase.storage.from('paid-pdfs').createSignedUrl(path, 300)
--    (5 minutes; 600 max). Demo paper PDFs are free (p_user_id may be
--    null); paid papers need an active pass for the category or an admin
--    profile. EXECUTE is granted to service_role only (section 9), so a
--    browser cannot call this even with a valid user token.
--    Storage side: bucket stays private and storage.objects gets NO
--    anon/authenticated policy for paid-pdfs (section 1 removed any), so
--    direct object reads/listing with the anon key fail; the signed URL
--    token is the only client path and it expires.
-- ----------------------------------------------------------------------------
create or replace function public.get_paper_pdf_path_for_server(
  p_user_id uuid,
  p_paper_id uuid
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.pdf_path
  from public.papers p
  join public.exams ex on ex.id = p.exam_id
  where p.id = p_paper_id
    and p.is_published
    and p.pdf_path is not null
    and (
      p.is_demo
      or exists (
        select 1 from public.profiles pr
        where pr.id = p_user_id and pr.role = 'admin'
      )
      or exists (
        select 1
        from public.entitlements e
        left join public.orders o on o.id = e.order_id
        where e.user_id = p_user_id
          and e.starts_at <= now()
          and e.expires_at > now()
          and (e.order_id is null or o.status = 'paid')
          and (
            replace(lower(e.pass_type), '-', '_') = 'all_govt'
            or (replace(lower(e.pass_type), '-', '_') = 'teaching'
                and replace(lower(ex.category), '-', '_') = 'teaching')
          )
      )
    )
  limit 1;
$$;

-- Ensure the bucket exists and is private (no-op if already correct).
insert into storage.buckets (id, name, public)
values ('paid-pdfs', 'paid-pdfs', false)
on conflict (id) do update set public = false;

-- ----------------------------------------------------------------------------
-- 9. Grants: start from zero for client roles, then add back the minimum.
--    * questions: NO direct client grant at all (RPC only) — correct_key,
--      explanations and raw options are unreachable from the browser.
--    * papers: column-level SELECT excluding pdf_path, so even a direct
--      table query cannot read the path (select * will fail on purpose;
--      the frontend must use papers_public or explicit columns).
--    * profiles: own-row SELECT + UPDATE(display_name) only. No INSERT /
--      DELETE (sign-up trigger creates the row).
--    * orders / entitlements / results: SELECT own rows only. Writes are
--      service-role (payment verify/webhook) or score_paper() (results).
--    * exams: public SELECT (RLS limits to active).
-- ----------------------------------------------------------------------------
revoke all on table
  public.profiles, public.exams, public.papers, public.questions,
  public.orders, public.entitlements, public.results, public.papers_public
from public, anon, authenticated;

grant all on table
  public.profiles, public.exams, public.papers, public.questions,
  public.orders, public.entitlements, public.results, public.papers_public
to service_role;

grant usage on schema public to anon, authenticated, service_role;

grant select on table public.exams to anon, authenticated;

grant select (
  id, exam_id, slug, title_en, title_hi, year, mode, is_demo, is_published,
  question_count, duration_minutes, marking, source_note,
  created_at, updated_at
) on table public.papers to anon, authenticated;

grant select on table public.papers_public to anon, authenticated;

grant select (id, email, display_name, role, created_at)
  on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;

grant select on table public.orders       to authenticated;
grant select on table public.entitlements to authenticated;
grant select on table public.results      to authenticated;

-- Function EXECUTE: revoke the Postgres default (PUBLIC) everywhere first.
revoke all on function public.has_active_pass(text)
  from public, anon, authenticated;
revoke all on function public.can_access_paper(uuid)
  from public, anon, authenticated;
revoke all on function public.get_paper_questions(uuid)
  from public, anon, authenticated;
revoke all on function public.score_paper(uuid, jsonb, text, integer, boolean)
  from public, anon, authenticated;
revoke all on function public.get_paper_pdf_path_for_server(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public._omr_jsonb_numeric(jsonb, text[], numeric)
  from public, anon, authenticated;
revoke all on function public.handle_new_user()
  from public, anon, authenticated;
revoke all on function public.protect_profile_fields()
  from public, anon, authenticated;
revoke all on function public.set_updated_at()
  from public, anon, authenticated;

grant execute on function public.has_active_pass(text)
  to anon, authenticated, service_role;
grant execute on function public.can_access_paper(uuid)
  to anon, authenticated, service_role;
grant execute on function public.get_paper_questions(uuid)
  to anon, authenticated, service_role;
grant execute on function public.score_paper(uuid, jsonb, text, integer, boolean)
  to anon, authenticated, service_role;
-- Server-only: deliberately NOT granted to anon/authenticated.
grant execute on function public.get_paper_pdf_path_for_server(uuid, uuid)
  to service_role;

-- Future objects created by this role in public start closed; every new
-- table/function must be granted explicitly after review.
alter default privileges in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges in schema public
  revoke all on sequences from public, anon, authenticated;
alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10. RLS policies (the only client-visible rows). No client INSERT/UPDATE/
--     DELETE policy exists on exams/papers/questions/orders/entitlements/
--     results — those writes are service-role or definer-RPC only.
--     The questions policy is defence in depth: clients have no table grant
--     today, but if one is ever added by mistake the rows are still limited
--     to demo/entitled papers (correct_key would still need a column grant,
--     which must never be given).
-- ----------------------------------------------------------------------------
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (auth.uid() = id);

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy exams_select_active on public.exams
  for select to anon, authenticated
  using (is_active);

create policy papers_select_published on public.papers
  for select to anon, authenticated
  using (is_published);

create policy questions_select_accessible on public.questions
  for select to anon, authenticated
  using (
    exists (
      select 1
      from public.papers p
      join public.exams ex on ex.id = p.exam_id
      where p.id = questions.paper_id
        and p.is_published
        and (p.is_demo or public.has_active_pass(ex.category))
    )
  );

create policy orders_select_own on public.orders
  for select to authenticated
  using (auth.uid() = user_id);

create policy entitlements_select_own on public.entitlements
  for select to authenticated
  using (auth.uid() = user_id);

create policy results_select_own on public.results
  for select to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 11. Indexes for the access paths above + data-shape constraints.
--     Constraints are added NOT VALID (enforced for new/updated rows
--     immediately, no scan of existing rows, so this file cannot fail on
--     legacy data). After import + cleanup, validate each one, e.g.:
--       alter table public.questions validate constraint questions_correct_key_chk;
-- ----------------------------------------------------------------------------
create index if not exists papers_exam_published_idx
  on public.papers (exam_id, is_published, is_demo);
create index if not exists questions_paper_qno_idx
  on public.questions (paper_id, q_no);
create index if not exists entitlements_user_expiry_idx
  on public.entitlements (user_id, pass_type, expires_at);
create index if not exists orders_user_created_idx
  on public.orders (user_id, created_at desc);
create index if not exists results_user_created_idx
  on public.results (user_id, created_at desc);

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conname = 'questions_correct_key_chk'
                   and conrelid = 'public.questions'::regclass) then
    alter table public.questions
      add constraint questions_correct_key_chk
      check (correct_key in ('A','B','C','D','E','F','ALL')) not valid;
  end if;

  if not exists (select 1 from pg_constraint
                 where conname = 'questions_options_array_chk'
                   and conrelid = 'public.questions'::regclass) then
    alter table public.questions
      add constraint questions_options_array_chk
      check (jsonb_typeof(options) = 'array') not valid;
  end if;

  if not exists (select 1 from pg_constraint
                 where conname = 'entitlements_window_chk'
                   and conrelid = 'public.entitlements'::regclass) then
    alter table public.entitlements
      add constraint entitlements_window_chk
      check (expires_at > starts_at) not valid;
  end if;

  if not exists (select 1 from pg_constraint
                 where conname = 'papers_counts_chk'
                   and conrelid = 'public.papers'::regclass) then
    alter table public.papers
      add constraint papers_counts_chk
      check (question_count >= 0
             and (duration_minutes is null or duration_minutes > 0))
      not valid;
  end if;

  if not exists (select 1 from pg_constraint
                 where conname = 'results_mode_chk'
                   and conrelid = 'public.results'::regclass) then
    alter table public.results
      add constraint results_mode_chk
      check (mode in ('omr','cbt','quick')) not valid;
  end if;
end $$;

commit;

-- ============================================================================
-- POST-APPLY VERIFICATION (read-only; run after commit, then API tests)
--   V1 policies:  select tablename, policyname, cmd, roles from pg_policies
--                 where schemaname='public' order by 1,2;
--                 -- expect exactly the 8 policies from section 10
--   V2 storage:   select policyname from pg_policies
--                 where schemaname='storage'
--                   and (qual ilike '%paid-pdfs%' or with_check ilike '%paid-pdfs%');
--                 -- expect 0 rows; select id, public from storage.buckets
--                 -- where id='paid-pdfs';  -- public = false
--   V3 view:      select reloptions from pg_class
--                 where relname='papers_public';
--                 -- expect security_invoker=true, security_barrier=true
--   V4 column grants (must return 0 rows):
--                 select * from information_schema.column_privileges
--                 where table_schema='public'
--                   and grantee in ('anon','authenticated','public')
--                   and ((table_name='papers' and column_name='pdf_path')
--                     or (table_name='questions'
--                         and column_name in ('correct_key',
--                             'explanation_en','explanation_hi')));
--   V5 API tests with anon key + test users (free / teaching / all_govt /
--      expired / refunded): direct select correct_key / pdf_path must fail;
--      demo questions+score work signed-out; paid paper raises pass_required
--      for free/expired/refunded and works for the right pass; teaching pass
--      must NOT open an all-govt paper; profile role update must fail;
--      results insert must fail; signed URL works, then expires.
-- ============================================================================
