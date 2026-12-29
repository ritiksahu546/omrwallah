-- ============================================================================
-- OMRWallah stabilization migration (payment/webhook hardening)
-- ============================================================================
-- RITIK: ye file Pax ne sirf banayi hai, chalayi NAHI hai.
-- Chalane se pehle:
--   1. Supabase dashboard se database ka backup lo (Database > Backups,
--      ya pg_dump). Bina backup ke mat chalao.
--   2. Neeche diye preflight duplicate-check SELECT pehle alag se chalao.
--      Agar koi duplicate row dikhe to pehle use manually saaf karo,
--      warna unique index creation fail hoga (data kharab nahi hoga,
--      transaction rollback ho jayega).
--   3. Fir poori file Supabase SQL Editor me ek baar chalao.
-- File idempotent hai: dobara chalane par error nahi aana chahiye.
--
-- Assumed existing schema (hardening.sql jaisa):
--   orders(id, user_id, product, amount_paise, razorpay_order_id,
--          razorpay_payment_id, status, created_at, paid_at)
--   entitlements(id, user_id, pass_type, order_id, starts_at, expires_at,
--                created_at)
--
-- Preflight (pehle alag se chalao, teeno ka result khaali hona chahiye):
--   select razorpay_payment_id, count(*) from public.orders
--    where razorpay_payment_id is not null
--    group by 1 having count(*) > 1;
--   select razorpay_order_id, count(*) from public.orders
--    where razorpay_order_id is not null
--    group by 1 having count(*) > 1;
--   select order_id, count(*) from public.entitlements
--    where order_id is not null
--    group by 1 having count(*) > 1;
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Orders: currency + refund tracking columns (webhook refund handler ke
--    liye; abhi webhook sirf status flip karta hai taaki ye migration chalne
--    se pehle bhi na toote — columns aane ke baad refund amount/id bhi
--    likha ja sakega).
-- ----------------------------------------------------------------------------
alter table public.orders
  add column if not exists currency text not null default 'INR',
  add column if not exists refund_amount_paise bigint not null default 0,
  add column if not exists razorpay_refund_id text,
  add column if not exists refunded_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

comment on column public.orders.currency is
  'Payment currency (Razorpay entity se; abhi hamesha INR).';
comment on column public.orders.refund_amount_paise is
  'Total refunded amount in paise (0 = koi refund nahi).';
comment on column public.orders.razorpay_refund_id is
  'Sabse recent Razorpay refund id (rfnd_...), agar refund hua ho.';
comment on column public.orders.refunded_at is
  'Refund webhook se status flip hone ka samay.';

-- Refund amount kabhi negative / amount se zyada na ho (naye rows par turant
-- lagu; purane rows scan nahi honge — NOT VALID).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_refund_amount_chk'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_refund_amount_chk
      check (refund_amount_paise >= 0 and refund_amount_paise <= amount_paise)
      not valid;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. Unique indexes (partial: NULL wale manual/guest rows block na hon).
--    Ek Razorpay payment/order se ek hi order row, ek order se ek hi
--    entitlement — duplicate webhook/verify retry par dusri grant nahi.
--    Note: dual-write ka upsert on_conflict=razorpay_payment_id tabhi
--    chalega jab is par unique index/constraint arbiter ke roop me mile;
--    agar PostgREST kabhi "no unique or exclusion constraint matching
--    ON CONFLICT" de to partial ki jagah full unique index banana hoga.
-- ----------------------------------------------------------------------------
create unique index if not exists orders_razorpay_payment_id_uidx
  on public.orders (razorpay_payment_id)
  where razorpay_payment_id is not null;

create unique index if not exists orders_razorpay_order_id_uidx
  on public.orders (razorpay_order_id)
  where razorpay_order_id is not null;

create unique index if not exists entitlements_order_id_uidx
  on public.entitlements (order_id)
  where order_id is not null;

-- ----------------------------------------------------------------------------
-- 3. Webhook events log: har Razorpay event ek baar process ho (event_id
--    unique), duplicate delivery idempotent rahe, aur refund/failed ka
--    audit trail rahe. Sirf service role likhega/padhega — RLS on hai aur
--    client (anon/authenticated) ke liye koi policy nahi hai.
-- ----------------------------------------------------------------------------
create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Table pehle se aadhi bani ho to bhi columns pure ho jayein.
alter table public.webhook_events
  add column if not exists event_id text,
  add column if not exists event_type text,
  add column if not exists payload jsonb not null default '{}'::jsonb,
  add column if not exists processed_at timestamptz,
  add column if not exists created_at timestamptz not null default now();

create unique index if not exists webhook_events_event_id_uidx
  on public.webhook_events (event_id)
  where event_id is not null;

create index if not exists webhook_events_type_created_idx
  on public.webhook_events (event_type, created_at desc);

alter table public.webhook_events enable row level security;

-- Koi client policy nahi: anon/authenticated ko kuch nahi milega.
revoke all on table public.webhook_events from public, anon, authenticated;
grant select, insert, update on table public.webhook_events to service_role;

comment on table public.webhook_events is
  'Razorpay webhook deliveries (server/service-role only). event_id unique = duplicate delivery idempotent.';

commit;

-- ============================================================================
-- Chalane ke baad verify (SQL Editor me):
--   select indexname from pg_indexes
--    where schemaname = 'public'
--      and indexname in ('orders_razorpay_payment_id_uidx',
--                        'orders_razorpay_order_id_uidx',
--                        'entitlements_order_id_uidx',
--                        'webhook_events_event_id_uidx');
--   select relrowsecurity from pg_class
--    where oid = 'public.webhook_events'::regclass;  -- true aana chahiye
-- ============================================================================
