
create schema if not exists sc_billing_private;
revoke all on schema sc_billing_private from public, anon, authenticated;
create table sc_billing_private.backend_key (id boolean primary key default true check(id), digest bytea not null);
create table public.sc_subscriptions (
  reference uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_id text unique,
  status text not null default 'creating' check(status in ('creating','creation_failed','pending','authorized','paused','cancelled')),
  checkout_url text,
  provider_updated_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index sc_subscription_one_open on public.sc_subscriptions(user_id) where status in ('creating','pending','authorized','paused');
create index sc_subscriptions_user on public.sc_subscriptions(user_id);
create table public.sc_subscription_payments (
  invoice_id text primary key,
  payment_id text unique,
  reference uuid not null references public.sc_subscriptions(reference) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null,
  paid_until timestamptz not null,
  provider_updated_at timestamptz not null
);
create index sc_payments_user on public.sc_subscription_payments(user_id,paid_until);
create table public.sc_billing_usage (
  user_id uuid references auth.users(id) on delete cascade,
  month date not null,
  questions int not null default 0 check(questions>=0),
  analyses int not null default 0 check(analyses>=0),
  voice_seconds int not null default 0 check(voice_seconds>=0),
  primary key(user_id, month)
);
alter table public.sc_subscriptions enable row level security;
alter table public.sc_subscription_payments enable row level security;
alter table public.sc_billing_usage enable row level security;
revoke all on public.sc_subscriptions, public.sc_subscription_payments, public.sc_billing_usage from public, anon, authenticated;
grant select on public.sc_subscriptions, public.sc_subscription_payments, public.sc_billing_usage to authenticated;
grant select,insert,update,delete on public.sc_subscriptions,public.sc_subscription_payments,public.sc_billing_usage to service_role;
create policy sc_subscriptions_read_own on public.sc_subscriptions for select to authenticated using ((select auth.uid())=user_id);
create policy sc_payments_read_own on public.sc_subscription_payments for select to authenticated using ((select auth.uid())=user_id);
create policy sc_usage_read_own on public.sc_billing_usage for select to authenticated using ((select auth.uid())=user_id);

create or replace function public.sc_billing_status() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'pro', coalesce((select max(paid_until)>now() from public.sc_subscription_payments where user_id=auth.uid() and status='approved'),false),
    'paid_until', (select max(paid_until) from public.sc_subscription_payments where user_id=auth.uid() and status='approved'),
    'subscription', (select jsonb_build_object('status',status,'checkout_url',checkout_url) from public.sc_subscriptions where user_id=auth.uid() order by created_at desc limit 1),
    'usage', coalesce((select jsonb_build_object('questions',questions,'analyses',analyses,'voice_seconds',voice_seconds) from public.sc_billing_usage where user_id=auth.uid() and month=date_trunc('month',now() at time zone 'America/Fortaleza')::date),jsonb_build_object('questions',0,'analyses',0,'voice_seconds',0))
  )
$$;
revoke all on function public.sc_billing_status() from public,anon;
grant execute on function public.sc_billing_status() to authenticated;

create or replace function public.sc_billing_consume(p_user uuid,p_kind text,p_units int) returns boolean
language plpgsql security invoker set search_path='' as $$
declare
  is_pro boolean;
  m date:=date_trunc('month',now() at time zone 'America/Fortaleza')::date;
  allowed int;
  counter text;
  changed int;
begin
  if p_units<1 or p_units>1800 then return false; end if;
  select exists(select 1 from public.sc_subscription_payments where user_id=p_user and status='approved' and paid_until>now()) into is_pro;
  case p_kind
    when 'question' then allowed:=case when is_pro then 200 else 10 end; counter:='questions';
    when 'advanced' then allowed:=case when is_pro then 200 else 0 end; counter:='questions';
    when 'analysis' then allowed:=case when is_pro then 100 else 5 end; counter:='analyses';
    when 'voice' then allowed:=case when is_pro then 1800 else 0 end; counter:='voice_seconds';
    else return false;
  end case;
  if p_units>allowed then return false; end if;
  insert into public.sc_billing_usage(user_id,month) values (p_user,m) on conflict do nothing;
  execute format('update public.sc_billing_usage set %1$I=%1$I+$1 where user_id=$2 and month=$3 and %1$I+$1<=$4',counter)
    using p_units,p_user,m,allowed;
  get diagnostics changed=row_count;
  return changed=1;
end $$;
revoke all on function public.sc_billing_consume(uuid,text,int) from public,anon,authenticated;
grant execute on function public.sc_billing_consume(uuid,text,int) to service_role;

create or replace function sc_billing_private.backend(p_key text,p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s public.sc_subscriptions%rowtype;
  uid uuid;
  ref uuid;
begin
  if p_key is null or length(p_key)<>64 or not exists(select 1 from sc_billing_private.backend_key where digest=extensions.digest(p_key,'sha256')) then
    raise exception 'Unauthorized' using errcode='42501';
  end if;
  case p_action
    when 'reserve' then
      uid:=(p_data->>'user_id')::uuid;
      perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
      select * into s from public.sc_subscriptions where user_id=uid and status in ('creating','pending','authorized','paused') limit 1;
      if found then return to_jsonb(s)||jsonb_build_object('created',false); end if;
      insert into public.sc_subscriptions(user_id) values(uid) returning * into s;
      return to_jsonb(s)||jsonb_build_object('created',true);
    when 'current' then
      select * into s from public.sc_subscriptions where user_id=(p_data->>'user_id')::uuid and status in ('creating','pending','authorized','paused') limit 1;
      return case when found then to_jsonb(s) else null end;
    when 'failed' then
      update public.sc_subscriptions set status='creation_failed' where reference=(p_data->>'reference')::uuid and status='creating';
      return '{}'::jsonb;
    when 'sync' then
      ref:=(p_data->>'reference')::uuid;
      update public.sc_subscriptions set provider_id=p_data->>'provider_id',
        status=p_data->>'status',
        checkout_url=coalesce(p_data->>'checkout_url',checkout_url),
        provider_updated_at=(p_data->>'updated_at')::timestamptz
      where reference=ref and (provider_id is null or provider_id=p_data->>'provider_id')
        and (provider_updated_at is null or provider_updated_at<=(p_data->>'updated_at')::timestamptz)
      returning * into s;
      if not found then
        select * into s from public.sc_subscriptions where reference=ref and provider_id=p_data->>'provider_id';
      end if;
      return case when found then to_jsonb(s) else null end;
    when 'invoice' then
      select * into s from public.sc_subscriptions where provider_id=p_data->>'provider_id';
      if not found then return null; end if;
      insert into public.sc_subscription_payments(invoice_id,payment_id,reference,user_id,status,paid_until,provider_updated_at)
      values(p_data->>'invoice_id',p_data->>'payment_id',s.reference,s.user_id,p_data->>'status',(p_data->>'debit_date')::timestamptz+interval '1 month',(p_data->>'updated_at')::timestamptz)
      on conflict(invoice_id) do update set payment_id=excluded.payment_id,status=excluded.status,paid_until=excluded.paid_until,provider_updated_at=excluded.provider_updated_at
        where sc_subscription_payments.reference=excluded.reference and sc_subscription_payments.provider_updated_at<=excluded.provider_updated_at;
      return jsonb_build_object('stored',true);
    when 'payment_lookup' then
      return (select jsonb_build_object('invoice_id',invoice_id) from public.sc_subscription_payments where payment_id=p_data->>'payment_id');
    else raise exception 'Invalid operation';
  end case;
end $$;
revoke all on function sc_billing_private.backend(text,text,jsonb) from public,anon,authenticated;
grant usage on schema sc_billing_private to anon;
grant execute on function sc_billing_private.backend(text,text,jsonb) to anon;
create or replace function public.sc_billing_backend(p_key text,p_action text,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select sc_billing_private.backend(p_key,p_action,p_data)
$$;
revoke all on function public.sc_billing_backend(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.sc_billing_backend(text,text,jsonb) to anon;
notify pgrst,'reload schema';
