-- Aggregate counts only. A public login screen can increment through the
-- server's dedicated write-only secret; neither users nor anon can read data.
create schema sc_login_ingest_private;
revoke all on schema sc_login_ingest_private from public,anon,authenticated;
grant usage on schema sc_login_ingest_private to anon;

create table sc_login_ingest_private.login_metric_config (
  singleton boolean primary key default true check(singleton),
  key_hash bytea check(key_hash is null or octet_length(key_hash)=32),
  started_on date not null default (now() at time zone 'America/Fortaleza')::date
);
insert into sc_login_ingest_private.login_metric_config(singleton) values(true);
create table sc_login_ingest_private.daily_login_views (
  visit_date date primary key,
  views bigint not null check(views>=0)
);
alter table sc_login_ingest_private.login_metric_config enable row level security;
alter table sc_login_ingest_private.daily_login_views enable row level security;
revoke all on sc_login_ingest_private.login_metric_config,sc_login_ingest_private.daily_login_views from public,anon,authenticated;

create function sc_login_ingest_private.record_visit(p_key text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null or p_key is null or length(p_key)<>64 or not exists(
    select 1 from sc_login_ingest_private.login_metric_config
    where key_hash=pg_catalog.sha256(pg_catalog.convert_to(p_key,'UTF8'))
  ) then raise exception 'Access denied' using errcode='42501'; end if;
  insert into sc_login_ingest_private.daily_login_views(visit_date,views)
  values((now() at time zone 'America/Fortaleza')::date,1)
  on conflict(visit_date) do update set views=sc_login_ingest_private.daily_login_views.views+1;
  return true;
end
$$;
revoke all on function sc_login_ingest_private.record_visit(text) from public,anon,authenticated;
grant execute on function sc_login_ingest_private.record_visit(text) to anon;
create function public.sc_record_login_visit(p_key text)
returns boolean language sql security invoker set search_path='' as $$
  select sc_login_ingest_private.record_visit(p_key)
$$;
revoke all on function public.sc_record_login_visit(text) from public,anon,authenticated;
grant execute on function public.sc_record_login_visit(text) to anon;

create function sc_admin_private.login_stats(p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  today date:=(now() at time zone 'America/Fortaleza')::date;
  started date;
  start_day date;
  answer jsonb;
begin
  if sc_admin_private.access_state()<>'granted' then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if p_days is null or p_days not in (7,30,90) then
    raise exception 'Invalid period' using errcode='22023';
  end if;
  select started_on into strict started from sc_login_ingest_private.login_metric_config;
  start_day:=greatest(started,today-p_days+1);
  select jsonb_build_object(
    'since',started,
    'total',coalesce(sum(v.views),0),
    'today',coalesce(sum(v.views) filter(where v.visit_date=today),0),
    'period',coalesce(sum(v.views) filter(where v.visit_date between start_day and today),0),
    'series',(select coalesce(jsonb_agg(jsonb_build_object('date',d.report_day,'visits',coalesce(l.views,0)) order by d.report_day),'[]'::jsonb)
      from (select start_day+i as report_day from generate_series(0,today-start_day) i) d
      left join sc_login_ingest_private.daily_login_views l on l.visit_date=d.report_day)
  ) into answer from sc_login_ingest_private.daily_login_views v;
  return answer;
end
$$;
revoke all on function sc_admin_private.login_stats(integer) from public,anon,authenticated;
grant execute on function sc_admin_private.login_stats(integer) to authenticated;

-- Extend the original response, so old clients work during deployment.
create or replace function public.sc_admin_stats(p_days integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select sc_admin_private.stats(p_days) || jsonb_build_object('login_visits',sc_admin_private.login_stats(p_days))
$$;
revoke all on function public.sc_admin_stats(integer) from public,anon,authenticated;
grant execute on function public.sc_admin_stats(integer) to authenticated;
notify pgrst,'reload schema';
