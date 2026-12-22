-- Conversion diagnostics without visitor identity, email, content or raw errors.
-- Keep all previous aggregates and the existing secret/MFA authorization.
alter table sc_login_ingest_private.journey_config
  add column detail_started_at timestamptz not null default now();
alter table sc_login_ingest_private.daily_journey_events
  drop constraint daily_journey_events_event_name_check;
alter table sc_login_ingest_private.daily_journey_events
  add constraint daily_journey_events_event_name_check check(event_name in ('landing_view','demo_open','demo_result','signup_open','signup_submit','signup_attempt','signup_email_invalid','signup_password_invalid','signup_provider_error','signup_confirmation_pending','signup_back','google_signup_start','google_login_start','google_auth_failed'));

create or replace function sc_login_ingest_private.record_journey(p_key text,p_event text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null or p_key is null or length(p_key)<>64 or not exists(
    select 1 from sc_login_ingest_private.login_metric_config
    where key_hash=pg_catalog.sha256(pg_catalog.convert_to(p_key,'UTF8'))
  ) then raise exception 'Access denied' using errcode='42501'; end if;
  if p_event is null or p_event not in ('landing_view','demo_open','demo_result','signup_open','signup_submit','signup_attempt','signup_email_invalid','signup_password_invalid','signup_provider_error','signup_confirmation_pending','signup_back','google_signup_start','google_login_start','google_auth_failed')
  then raise exception 'Invalid event' using errcode='22023'; end if;
  insert into sc_login_ingest_private.daily_journey_events(event_date,event_name,events)
  values((now() at time zone 'America/Fortaleza')::date,p_event,1)
  on conflict(event_date,event_name) do update set events=sc_login_ingest_private.daily_journey_events.events+1;
  return true;
end
$$;
revoke all on function sc_login_ingest_private.record_journey(text,text) from public,anon,authenticated;
grant execute on function sc_login_ingest_private.record_journey(text,text) to anon;

create or replace function sc_admin_private.journey_stats(p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  today date := (now() at time zone 'America/Fortaleza')::date;
  began timestamptz;
  details_began timestamptz;
  start_day date;
  start_at timestamptz;
  answer jsonb;
begin
  if sc_admin_private.access_state() is distinct from 'granted'
    then raise exception 'Access denied' using errcode='42501'; end if;
  if p_days is null or p_days not in (7,30,90)
    then raise exception 'Invalid period' using errcode='22023'; end if;
  select started_at,detail_started_at into strict began,details_began from sc_login_ingest_private.journey_config;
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
    'first_note',(select count(*) from first_notes where first_at between start_at and now()),
    'detail',jsonb_build_object(
      'since',(details_began at time zone 'America/Fortaleza')::date,
      'signup_attempt',coalesce(sum(e.events) filter(where event_name='signup_attempt'),0),
      'signup_email_invalid',coalesce(sum(e.events) filter(where event_name='signup_email_invalid'),0),
      'signup_password_invalid',coalesce(sum(e.events) filter(where event_name='signup_password_invalid'),0),
      'signup_provider_error',coalesce(sum(e.events) filter(where event_name='signup_provider_error'),0),
      'signup_confirmation_pending',coalesce(sum(e.events) filter(where event_name='signup_confirmation_pending'),0),
      'signup_back',coalesce(sum(e.events) filter(where event_name='signup_back'),0),
      'google_signup_start',coalesce(sum(e.events) filter(where event_name='google_signup_start'),0),
      'google_login_start',coalesce(sum(e.events) filter(where event_name='google_login_start'),0),
      'google_auth_failed',coalesce(sum(e.events) filter(where event_name='google_auth_failed'),0),
      'terms_accepted',(select count(*) from sc_admin_private.accounts a join auth.users u on u.id=a.user_id
        where not a.legacy and u.deleted_at is null and not u.is_anonymous and a.registered_at between start_at and now()
        and exists(select 1 from sc_legal_private.acceptances ac join sc_legal_private.release r on r.singleton and r.version=ac.version
          where ac.user_id=a.user_id and ac.accepted_at<=now()))
    )
  ) into answer
  from sc_login_ingest_private.daily_journey_events e
  where e.event_date between start_day and today;
  return answer;
end
$$;
revoke all on function sc_admin_private.journey_stats(integer) from public,anon,authenticated;
grant execute on function sc_admin_private.journey_stats(integer) to authenticated;


notify pgrst,'reload schema';
