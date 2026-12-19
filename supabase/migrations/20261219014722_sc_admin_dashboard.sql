-- Read-only, aggregate administration for Second Brain. The Auth project is
-- shared: never treat all auth.users as Second Brain registrations.
create schema sc_admin_private;
revoke all on schema sc_admin_private from public, anon, authenticated;
grant usage on schema sc_admin_private to authenticated;

create table sc_admin_private.administrators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
-- Deliberately empty. Provision an individually verified UUID via the database
-- owner only; no email, user-editable metadata, client API or default admin.
create table sc_admin_private.accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  registered_at timestamptz not null default now(),
  legacy boolean not null default false
);
alter table sc_admin_private.administrators enable row level security;
alter table sc_admin_private.accounts enable row level security;
revoke all on sc_admin_private.administrators, sc_admin_private.accounts from public, anon, authenticated;
create index sc_admin_accounts_registered_at on sc_admin_private.accounts(registered_at);

-- Backfill only users who already have a Second Brain footprint. The old
-- signup flow had no app-specific timestamp, so Auth creation is an estimate.
insert into sc_admin_private.accounts(user_id,registered_at,legacy)
select u.id,u.created_at,true
from auth.users u
join (
  select user_id from public.sc_perfil union
  select user_id from public.sc_notas union
  select user_id from public.sc_conexoes union
  select user_id from public.sc_grifos union
  select user_id from public.sc_leitura union
  select user_id from public.sc_nota_refs union
  select user_id from public.sc_reflexoes union
  select user_id from public.sc_revisoes union
  select user_id from public.sc_billing_usage union
  select user_id from public.sc_subscription_payments union
  select user_id from public.sc_subscriptions
) a on a.user_id=u.id
where u.deleted_at is null and not u.is_anonymous
on conflict (user_id) do nothing;

-- JWT claims are verified by the Data API. Check the current Auth session too,
-- so a signed-out/revoked/banned account cannot rely on an old JWT.
create function sc_admin_private.live_session()
returns uuid language sql stable security definer set search_path = '' as $$
  select s.id from auth.sessions s
  join auth.users u on u.id=s.user_id
  where s.user_id=auth.uid()
    and s.id=case
      when coalesce(auth.jwt()->>'session_id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (auth.jwt()->>'session_id')::uuid else null end
    and (s.not_after is null or s.not_after>now())
    and u.deleted_at is null and not u.is_anonymous
    and (u.banned_until is null or u.banned_until<=now())
$$;
revoke all on function sc_admin_private.live_session() from public, anon, authenticated;

-- Enrollment is not admin access. A signed-in visitor can register only their
-- own UUID, exactly once, with server time. No client-supplied identity/time.
create function sc_admin_private.register_account()
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if sc_admin_private.live_session() is null then
    raise exception 'Access denied' using errcode='42501';
  end if;
  insert into sc_admin_private.accounts(user_id) values(auth.uid())
  on conflict (user_id) do nothing;
  return true;
end
$$;
revoke all on function sc_admin_private.register_account() from public, anon, authenticated;
grant execute on function sc_admin_private.register_account() to authenticated;

create function sc_admin_private.access_state()
returns text language plpgsql stable security definer set search_path = '' as $$
declare sid uuid;
begin
  sid:=sc_admin_private.live_session();
  if sid is null or not exists (
    select 1 from sc_admin_private.administrators a where a.user_id=auth.uid()
  ) then return 'denied'; end if;
  -- Both the signed JWT and the live Auth session must be at AAL2.
  -- Require a currently verified TOTP factor, not user-editable metadata.
  if coalesce(auth.jwt()->>'aal','')<>'aal2'
    or not exists(select 1 from auth.sessions s where s.id=sid and s.aal::text='aal2')
    or not exists(select 1 from auth.mfa_factors f
       where f.user_id=auth.uid() and f.status::text='verified' and f.factor_type::text='totp')
  then return 'mfa_required'; end if;
  return 'granted';
end
$$;
revoke all on function sc_admin_private.access_state() from public, anon, authenticated;
grant execute on function sc_admin_private.access_state() to authenticated;

-- Return strictly aggregate data; no emails, UUIDs, note contents, provider IDs,
-- payment URLs or other applications' users. There is no write/billing action.
create function sc_admin_private.stats(p_days integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date:=(now() at time zone 'America/Fortaleza')::date;
  start_day date;
  result jsonb;
begin
  if sc_admin_private.access_state()<>'granted' then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if p_days is null or p_days not in (7,30,90) then
    raise exception 'Invalid period' using errcode='22023';
  end if;
  start_day:=today-p_days+1;

  with app_ids as (
    select user_id from sc_admin_private.accounts
    union select user_id from public.sc_subscriptions
    union select user_id from public.sc_notas
    union select user_id from public.sc_perfil
  ),
  accounts as (
    select u.id,
      (coalesce(a.registered_at,u.created_at) at time zone 'America/Fortaleza')::date as registered,
      coalesce(a.legacy,true) as legacy
    from app_ids i join auth.users u on u.id=i.user_id
    left join sc_admin_private.accounts a on a.user_id=u.id
    where u.deleted_at is null and not u.is_anonymous
  ),
  paid as (
    select p.user_id,
      bool_or(p.paid_until>now()) as active,
      (min(p.provider_updated_at) at time zone 'America/Fortaleza')::date as first_approved
    from public.sc_subscription_payments p join accounts a on a.id=p.user_id
    where p.status='approved' group by p.user_id
  ),
  latest as (
    select distinct on (s.user_id) s.user_id,s.status
    from public.sc_subscriptions s join accounts a on a.id=s.user_id
    order by s.user_id,s.created_at desc,s.reference desc
  ),
  checkout as (
    select distinct s.user_id from public.sc_subscriptions s
    join accounts a on a.id=s.user_id where s.status<>'creation_failed'
  ),
  member_summary as (
    select a.id,a.registered,a.legacy,coalesce(p.active,false) pro,
      p.first_approved,l.status,(c.user_id is not null) started,
      exists(select 1 from public.sc_notas n where n.user_id=a.id) has_notes
    from accounts a left join paid p on p.user_id=a.id
    left join latest l on l.user_id=a.id
    left join checkout c on c.user_id=a.id
  ),
  daily_accounts as (
    select registered as report_day,count(*) n from member_summary
    where registered between start_day and today group by registered
  ),
  daily_approved as (
    select first_approved as report_day,count(*) n from member_summary
    where first_approved between start_day and today group by first_approved
  ),
  series as (
    select jsonb_agg(jsonb_build_object(
      'date',d.report_day,'registrations',coalesce(a.n,0),'first_approved',coalesce(p.n,0)
    ) order by d.report_day) value
    from (select start_day+i as report_day from generate_series(0,p_days-1) i) d
    left join daily_accounts a on a.report_day=d.report_day
    left join daily_approved p on p.report_day=d.report_day
  )
  select jsonb_build_object(
    'as_of',now(),'today',today,'days',p_days,
    'total_users',count(*),
    'new_today',count(*) filter(where registered=today),
    'new_period',count(*) filter(where registered between start_day and today),
    'legacy_users',count(*) filter(where legacy),
    'users_with_notes',count(*) filter(where has_notes),
    'pro_active',count(*) filter(where pro),
    'renewing',count(*) filter(where pro and status='authorized'),
    'started',count(*) filter(where started),
    'pending',count(*) filter(where not pro and status in ('creating','pending','authorized')),
    'paused',count(*) filter(where not pro and status='paused'),
    'cancelled',count(*) filter(where not pro and status='cancelled'),
    'failed',count(*) filter(where not pro and status='creation_failed'),
    'first_approved_period',count(*) filter(where first_approved between start_day and today),
    'series',(select value from series)
  ) into result from member_summary;
  return result;
end
$$;
revoke all on function sc_admin_private.stats(integer) from public, anon, authenticated;
grant execute on function sc_admin_private.stats(integer) to authenticated;

-- Expose INVOKER wrappers only; the private definer functions repeat all checks.
create function public.sc_register_account()
returns boolean language sql security invoker set search_path = '' as $$
  select sc_admin_private.register_account()
$$;
create function public.sc_admin_access()
returns text language sql stable security invoker set search_path = '' as $$
  select sc_admin_private.access_state()
$$;
create function public.sc_admin_stats(p_days integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select sc_admin_private.stats(p_days)
$$;
revoke all on function public.sc_register_account(), public.sc_admin_access(), public.sc_admin_stats(integer) from public, anon, authenticated;
grant execute on function public.sc_register_account(), public.sc_admin_access(), public.sc_admin_stats(integer) to authenticated;

notify pgrst,'reload schema';
