-- ============================================================================
-- OMRWallah — accepted_keys (multi any-of) patch (2026-12-29)
-- Project (testing): meypapzdnrcadkdusimg
-- Status: REVIEW / APPLY MANUALLY IN TESTING FIRST. Nothing in this file has
--         been executed by the author. No deploy/push is implied.
-- ============================================================================
--
-- KYUN
--   Firestore me multi any-of question hota hai (acceptedAnswers ['A','B'] =
--   A ya B, dono par poore marks). Supabase questions me sirf correct_key
--   tha, isliye migration multi ka sirf pehla option bhej raha tha aur
--   doosra sahi option server scoring me galat padta. Ye file:
--     1. questions.accepted_keys text[] jodti hai (sorted, dedupe, A-F;
--        bonus/dropped par khaali '{}', correct_key='ALL' waisa hi).
--     2. Purani rows backfill karti hai: ALL -> '{}', warna [correct_key].
--        Isse maujooda scoring bilkul nahi badlegi; asli multi list
--        migration --apply re-run se aayegi (upsert idempotent hai).
--     3. Data-shape constraint jodti hai (NOT VALID, hardening.sql jaisa).
--     4. score_paper ko any-of banati hai. Function hardening.sql section 7
--        se poora copy hai, sirf 3 badlav: (a) accepted_keys select,
--        (b) correct check me `v_your = any(accepted_keys)`,
--        (c) post-submit review payload me accepted_keys.
--        get_paper_questions bilkul untouched hai — accepted_keys client ko
--        attempt se pehle kabhi nahi milta (questions par client grant hi
--        nahi hai, hardening.sql section 9; neeche column revoke bhi hai).
--
-- RUN ORDER (order ulta mat karo)
--   1. supabase/hardening.sql        (agar abhi tak nahi chala)
--   2. supabase/accepted-keys.sql    (ye file)
--   3. scripts/migrateFirestoreToSupabase.ts dry-run, counts milao
--   4. wahi script --apply           (accepted_keys bharega)
--   5. Neeche V1-V4 verification + constraint validate
--   WARNING: hardening.sql dobara chalaya to uska section 7 score_paper ko
--   single-key wale version se overwrite kar dega — uske baad ye file
--   dobara chalao. Ye file idempotent hai, dobara chalana safe hai
--   (backfill sirf NULL rows chhoota hai, bhari hui multi list nahi).
--
-- PREFLIGHT (read-only, pehle eyeball karo)
--   P1 column hai ya nahi:
--        select column_name, data_type from information_schema.columns
--        where table_schema='public' and table_name='questions'
--        order by ordinal_position;
--   P2 backfill rokne wali rows (ye 0 hona chahiye, warna SET NOT NULL
--      fail hokar poori file rollback hogi — pehle data theek karo):
--        select count(*) from public.questions
--        where correct_key is null
--           or upper(correct_key) not in ('A','B','C','D','E','F','ALL');
--   P3 counts: select count(*) total,
--                     count(*) filter (where upper(correct_key)='ALL') bonus
--              from public.questions;
-- ============================================================================

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ----------------------------------------------------------------------------
-- 1. Column + backfill. Default jaan-boojh kar nahi: naya insert
--    accepted_keys bhool jaye to NOT NULL par loud fail ho, chup-chaap
--    khaali list na jaye (khaali list sirf bonus/dropped ke liye hai).
-- ----------------------------------------------------------------------------
alter table public.questions
  add column if not exists accepted_keys text[];

comment on column public.questions.accepted_keys is
  'All accepted option keys (sorted A-F, multi any-of). Empty array = bonus/dropped (correct_key=ALL, full marks). correct_key = first accepted key. Never grant SELECT to anon/authenticated; revealed only inside score_paper() review after submit.';

update public.questions
set accepted_keys = case
      when upper(correct_key) = 'ALL' then '{}'::text[]
      else array[upper(correct_key)]
    end
where accepted_keys is null
  and correct_key is not null;

alter table public.questions
  alter column accepted_keys set not null;

-- Defence in depth: questions par client table grant hai hi nahi
-- (hardening.sql section 9), phir bhi column-level revoke taaki galti se
-- grant jud jaye to bhi ye column band rahe.
revoke all (accepted_keys) on table public.questions
  from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Data-shape constraint, NOT VALID (hardening.sql section 11 jaisa):
--    nayi/updated rows par turant lagu, purani rows scan nahi hoti isliye
--    file legacy data par fail nahi hogi. Import ke baad validate karo:
--      alter table public.questions validate constraint questions_accepted_keys_chk;
--    Sorted/dedupe check constraint me nahi hai (subquery allowed nahi);
--    migration hamesha sorted dedupe bhejta hai.
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint
                 where conname = 'questions_accepted_keys_chk'
                   and conrelid = 'public.questions'::regclass) then
    alter table public.questions
      add constraint questions_accepted_keys_chk
      check (
        accepted_keys <@ array['A','B','C','D','E','F']::text[]
        and (
          (upper(correct_key) = 'ALL' and cardinality(accepted_keys) = 0)
          or (upper(correct_key) in ('A','B','C','D','E','F')
              and cardinality(accepted_keys) >= 1
              and accepted_keys[1] = upper(correct_key))
        )
      ) not valid;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. score_paper: hardening.sql section 7 ka poora function, sirf upar
--    bataye 3 badlav ke saath. Bonus (correct_key='ALL') attempted ho ya
--    na ho poore marks; multi me accepted_keys ka koi bhi option sahi.
--    Baaki sab — access check, marking, result save, review — jaisa tha.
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
    select qq.q_no, qq.correct_key, qq.accepted_keys,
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
    elsif v_your = upper(q.correct_key)
       or v_your = any (coalesce(q.accepted_keys, '{}'::text[])) then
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
      'accepted_keys', coalesce(to_jsonb(q.accepted_keys), '[]'::jsonb),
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

-- Function EXECUTE hardening.sql section 9 jaisa dobara pakka karo
-- (create or replace purane grant rakhta hai, ye sirf belt-and-braces hai
-- taaki function kabhi PUBLIC-execute ke saath na reh jaye).
revoke all on function public.score_paper(uuid, jsonb, text, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.score_paper(uuid, jsonb, text, integer, boolean)
  to anon, authenticated, service_role;

commit;

-- ============================================================================
-- POST-APPLY VERIFICATION (read-only; commit ke baad chalao)
--   V1 shape counts (multi migration --apply ke baad hi badhega):
--        select count(*) total,
--               count(*) filter (where cardinality(accepted_keys) > 1) multi,
--               count(*) filter (where upper(correct_key) = 'ALL') bonus,
--               count(*) filter (where accepted_keys is null) nulls
--        from public.questions;
--   V2 constraint todne wali rows (0 hona chahiye), phir validate:
--        select count(*) from public.questions
--        where not (accepted_keys <@ array['A','B','C','D','E','F']::text[])
--           or (upper(correct_key) = 'ALL' and cardinality(accepted_keys) > 0)
--           or (upper(correct_key) <> 'ALL'
--               and (cardinality(accepted_keys) = 0
--                    or accepted_keys[1] <> upper(correct_key)));
--        alter table public.questions
--          validate constraint questions_accepted_keys_chk;
--   V3 column grant band hai (0 rows aana chahiye):
--        select * from information_schema.column_privileges
--        where table_schema='public'
--          and grantee in ('anon','authenticated','public')
--          and table_name='questions'
--          and column_name in ('correct_key','accepted_keys',
--                              'explanation_en','explanation_hi');
--   V4 API test: multi wale paper par doosra accepted option bhejkar
--      score_paper chalao — correct aana chahiye, review me accepted_keys
--      dikhna chahiye; get_paper_questions ke response me correct_key /
--      accepted_keys bilkul nahi aana chahiye; bonus question bina attempt
--      ke bhi poore marks de.
-- ============================================================================
