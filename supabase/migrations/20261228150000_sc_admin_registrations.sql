-- Match the account population and paid access rules of sc_admin_private.stats.
create function sc_admin_private.registrations(p_search text, p_page integer, p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  result jsonb;
  today date := (now() at time zone 'America/Fortaleza')::date;
begin
  if sc_admin_private.access_state() is distinct from 'granted' then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if p_search is null or length(p_search)>254 or p_page is null or p_page not between 1 and 50000
    or p_days is null or p_days not in (0,7,30,90) then
    raise exception 'Invalid search' using errcode='22023';
  end if;

  with app_ids as (
    select user_id from sc_admin_private.accounts
    union select user_id from public.sc_subscriptions
    union select user_id from public.sc_notas
    union select user_id from public.sc_perfil
  ), accounts as (
    select u.id, u.email,
      left(coalesce(nullif(trim(p.nome),''),nullif(trim(u.raw_user_meta_data->>'full_name'),'')),120) as name,
      coalesce(a.registered_at,u.created_at) as registered_at
    from app_ids i join auth.users u on u.id=i.user_id
    left join sc_admin_private.accounts a on a.user_id=i.user_id
    left join public.sc_perfil p on p.user_id=i.user_id
    where u.deleted_at is null and not u.is_anonymous
  ), filtered as (
    select * from accounts
    where (p_days=0 or (registered_at at time zone 'America/Fortaleza')::date between today-p_days+1 and today)
      and (p_search='' or strpos(lower(name),lower(p_search))>0 or strpos(lower(email),lower(p_search))>0)
  ), page_rows as (
    select * from filtered order by registered_at desc,id limit 20 offset (p_page-1)*20
  )
  select jsonb_build_object(
    'total',(select count(*) from filtered),
    'rows',coalesce(jsonb_agg(jsonb_build_object(
      'name',r.name, 'email',r.email, 'registered_at',r.registered_at,
      'notes',(select count(*) from public.sc_notas n where n.user_id=r.id),
      'pro',exists(select 1 from public.sc_subscription_payments s
        where s.user_id=r.id and s.status='approved' and s.paid_until>now())
    ) order by r.registered_at desc,r.id),'[]'::jsonb)
  ) into result from page_rows r;
  return result;
end;
$$;
revoke all on function sc_admin_private.registrations(text,integer,integer) from public,anon,authenticated;
grant execute on function sc_admin_private.registrations(text,integer,integer) to authenticated;

create function public.sc_admin_registrations(p_search text,p_page integer,p_days integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select sc_admin_private.registrations(p_search,p_page,p_days)
$$;
revoke all on function public.sc_admin_registrations(text,integer,integer) from public,anon,authenticated;
grant execute on function public.sc_admin_registrations(text,integer,integer) to authenticated;
notify pgrst,'reload schema';
