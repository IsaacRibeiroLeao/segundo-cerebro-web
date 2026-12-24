-- Only retained study records, with no new tracking or content access in the client.
create function sc_admin_private.daily_activity()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  local_now timestamp := now() at time zone 'America/Fortaleza';
  midnight timestamptz := local_now::date::timestamp at time zone 'America/Fortaleza';
  yesterday timestamptz := (local_now::date - 1)::timestamp at time zone 'America/Fortaleza';
  cutoff timestamptz := (local_now - interval '1 day') at time zone 'America/Fortaleza';
  result jsonb;
begin
  if sc_admin_private.access_state() is distinct from 'granted' then
    raise exception 'Access denied' using errcode='42501';
  end if;
  with events as (
    select user_id, created_at as ts, 'note' as kind from public.sc_notas where created_at between yesterday and now()
    union all
    select user_id, lido_em, 'read' from public.sc_leitura where lido_em between yesterday and now()
    union all
    select user_id, criado_em, 'highlight' from public.sc_grifos where criado_em between yesterday and now()
  ), activity as (
    select e.*, extract(hour from ts at time zone 'America/Fortaleza')::int as hour
    from events e join auth.users u on u.id=e.user_id
    where u.deleted_at is null and not u.is_anonymous and (ts>=midnight or ts<=cutoff)
  ), hourly as (
    select hour, count(*) as n from activity where ts>=midnight group by hour
  )
  select jsonb_build_object(
    'date',local_now::date,
    'active',count(distinct user_id) filter(where ts>=midnight),
    'previous',count(distinct user_id) filter(where ts<midnight),
    'notes',count(*) filter(where ts>=midnight and kind='note'),
    'chapters',count(*) filter(where ts>=midnight and kind='read'),
    'highlights',count(*) filter(where ts>=midnight and kind='highlight'),
    'hours',(select jsonb_agg(coalesce(n,0) order by h)
      from generate_series(0,extract(hour from local_now)::int) h left join hourly on hour=h)
  ) into result from activity;
  return result;
end;
$$;
revoke all on function sc_admin_private.daily_activity() from public, anon, authenticated;
grant execute on function sc_admin_private.daily_activity() to authenticated;

create function public.sc_admin_daily_activity()
returns jsonb language sql stable security invoker set search_path='' as $$
  select sc_admin_private.daily_activity()
$$;
revoke all on function public.sc_admin_daily_activity() from public, anon, authenticated;
grant execute on function public.sc_admin_daily_activity() to authenticated;
notify pgrst,'reload schema';
