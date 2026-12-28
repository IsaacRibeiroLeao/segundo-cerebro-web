-- Minimal isolated representation of the existing (shared-project) contracts.
-- No external connections, users, vector extension or production secrets.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
create extension pgcrypto with schema extensions;
create table auth.users (
  id uuid primary key, created_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz, is_anonymous boolean not null default false,
  email_confirmed_at timestamptz, raw_app_meta_data jsonb not null default '{"provider":"email"}'
);
create table auth.identities(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,provider text not null,created_at timestamptz not null default clock_timestamp());
create table auth.sessions(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,created_at timestamptz not null default clock_timestamp());
create schema sc_admin_private;
create table sc_admin_private.accounts (user_id uuid primary key references auth.users(id) on delete cascade,registered_at timestamptz not null default now());
create table public.sc_notas (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, conteudo text not null,
  created_at timestamptz not null default now()
);
alter table public.sc_notas enable row level security;
grant select,insert,update,delete on public.sc_notas to authenticated;
create policy sc_notes_own on public.sc_notas to authenticated
  using(user_id=current_setting('test.uid',true)::uuid) with check(user_id=current_setting('test.uid',true)::uuid);
create table public.sc_subscriptions (
  reference uuid primary key, user_id uuid not null references auth.users(id),billing_cycle text not null,
  amount_cents int not null, launch boolean not null default false,
  check ((billing_cycle='monthly' and (amount_cents=1490 or (launch and amount_cents=990))) or
         (billing_cycle='annual' and amount_cents=14900 and not launch))
);
create table public.sc_subscription_payments (
  invoice_id text primary key,payment_id text unique,reference uuid not null references public.sc_subscriptions(reference),
  user_id uuid not null references auth.users(id),status text not null,paid_until timestamptz not null,
  provider_updated_at timestamptz not null default now(),amount_cents integer not null,launch_approved boolean not null default false
);
create table public.sc_billing_usage (
  user_id uuid not null references auth.users(id),month date not null,questions int not null default 0,
  analyses int not null default 0,voice_seconds int not null default 0, primary key(user_id,month)
);
grant select,insert,update,delete on public.sc_subscriptions,public.sc_subscription_payments,public.sc_billing_usage to service_role;
