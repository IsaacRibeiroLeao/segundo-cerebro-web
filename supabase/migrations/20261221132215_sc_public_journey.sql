-- Privacy-preserving, aggregate journey events. The existing server-side
-- write-only login metric key authorizes these bounded increments only.
create table sc_login_ingest_private.journey_config (
  singleton boolean primary key default true check(singleton),
  started_at timestamptz not null default now()
);
insert into sc_login_ingest_private.journey_config(singleton) values(true);
create table sc_login_ingest_private.daily_journey_events (
  event_date date not null,
  event_name text not null check(event_name in ('landing_view','demo_open','demo_result','signup_open','signup_submit')),
  events bigint not null check(events>=0),
  primary key(event_date,event_name)
);
alter table sc_login_ingest_private.journey_config enable row level security;
alter table sc_login_ingest_private.daily_journey_events enable row level security;
revoke all on sc_login_ingest_private.journey_config,sc_login_ingest_private.daily_journey_events from public,anon,authenticated;

create function sc_login_ingest_private.record_journey(p_key text,p_event text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null or p_key is null or length(p_key)<>64 or not exists(
    select 1 from sc_login_ingest_private.login_metric_config
    where key_hash=pg_catalog.sha256(pg_catalog.convert_to(p_key,'UTF8'))
  ) then raise exception 'Access denied' using errcode='42501'; end if;
  if p_event is null or p_event not in ('landing_view','demo_open','demo_result','signup_open','signup_submit')
  then raise exception 'Invalid event' using errcode='22023'; end if;
  insert into sc_login_ingest_private.daily_journey_events(event_date,event_name,events)
  values((now() at time zone 'America/Fortaleza')::date,p_event,1)
  on conflict(event_date,event_name) do update set events=sc_login_ingest_private.daily_journey_events.events+1;
  return true;
end
$$;
revoke all on function sc_login_ingest_private.record_journey(text,text) from public,anon,authenticated;
grant execute on function sc_login_ingest_private.record_journey(text,text) to anon;

create function public.sc_record_journey_event(p_key text,p_event text)
returns boolean language sql security invoker set search_path='' as $$
  select sc_login_ingest_private.record_journey(p_key,p_event)
$$;
revoke all on function public.sc_record_journey_event(text,text) from public,anon,authenticated;
grant execute on function public.sc_record_journey_event(text,text) to anon;

-- Only the existing allowlisted administrator with verified, live MFA reads
-- aggregate counts. No visitor identity, IP, device, email or note contents.
create function sc_admin_private.journey_stats(p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  today date := (now() at time zone 'America/Fortaleza')::date;
  began timestamptz;
  start_day date;
  start_at timestamptz;
  answer jsonb;
begin
  if sc_admin_private.access_state() is distinct from 'granted'
    then raise exception 'Access denied' using errcode='42501'; end if;
  if p_days is null or p_days not in (7,30,90)
    then raise exception 'Invalid period' using errcode='22023'; end if;
  select started_at into strict began from sc_login_ingest_private.journey_config;
  start_day := greatest((began at time zone 'America/Fortaleza')::date,today-p_days+1);
  start_at := greatest(began,(start_day::timestamp at time zone 'America/Fortaleza'));
  with first_notes as (
    select n.user_id,min(n.created_at) first_at
    from public.sc_notas n join auth.users u on u.id=n.user_id
    where u.deleted_at is null and not u.is_anonymous
    group by n.user_id
  )
  select jsonb_build_object(
    'since',(began at time zone 'America/Fortaleza')::date,
    'start',start_day,
    'landing_view',coalesce(sum(e.events) filter(where event_name='landing_view'),0),
    'demo_open',coalesce(sum(e.events) filter(where event_name='demo_open'),0),
    'demo_result',coalesce(sum(e.events) filter(where event_name='demo_result'),0),
    'signup_open',coalesce(sum(e.events) filter(where event_name='signup_open'),0),
    'signup_submit',coalesce(sum(e.events) filter(where event_name='signup_submit'),0),
    'registered',(select count(*) from sc_admin_private.accounts a join auth.users u on u.id=a.user_id
      where not a.legacy and u.deleted_at is null and not u.is_anonymous and a.registered_at between start_at and now()),
    'first_note',(select count(*) from first_notes where first_at between start_at and now())
  ) into answer
  from sc_login_ingest_private.daily_journey_events e
  where e.event_date between start_day and today;
  return answer;
end
$$;
revoke all on function sc_admin_private.journey_stats(integer) from public,anon,authenticated;
grant execute on function sc_admin_private.journey_stats(integer) to authenticated;

-- Keep the existing aggregate and login statistics response intact.
create or replace function public.sc_admin_stats(p_days integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select sc_admin_private.stats(p_days)
    || jsonb_build_object('login_visits',sc_admin_private.login_stats(p_days),'journey',sc_admin_private.journey_stats(p_days))
$$;
revoke all on function public.sc_admin_stats(integer) from public,anon,authenticated;
grant execute on function public.sc_admin_stats(integer) to authenticated;
notify pgrst,'reload schema';
