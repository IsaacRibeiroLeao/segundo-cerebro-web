-- Only authorized Second Brain administrators with a live MFA session may
-- retrieve the minimal contact and subscription lifecycle data. No user IDs,
-- card data, checkout URLs, notes, or other applications' accounts are returned.
create function sc_admin_private.subscription_details(p_filter text, p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  answer jsonb;
  page_size constant integer := 20;
begin
  if sc_admin_private.access_state() is distinct from 'granted' then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if p_filter is null or p_filter not in ('all','follow_up','pending','authorized','active','paused','cancelled','failed','creating')
    or p_page is null or p_page<1 or p_page>50000 then
    raise exception 'Invalid filter or page' using errcode='22023';
  end if;

  with latest as (
    select distinct on(s.user_id)
      s.user_id,s.reference,s.status,s.created_at,s.provider_updated_at,
      s.provider_id is not null as checkout_created,
      count(*) over(partition by s.user_id) as attempts,
      u.email
    from public.sc_subscriptions s
    join auth.users u on u.id=s.user_id
    where u.deleted_at is null and not u.is_anonymous
    order by s.user_id,s.created_at desc,s.reference desc
  ),
  combined as (
    select l.*,
      p.paid_until,
      coalesce(p.paid_until>now(),false) as active,
      c.status as payment_status,
      c.provider_updated_at as payment_updated_at
    from latest l
    left join lateral (
      select max(sp.paid_until) as paid_until from public.sc_subscription_payments sp
      where sp.user_id=l.user_id and sp.status='approved'
    ) p on true
    left join lateral (
      select sp.status,sp.provider_updated_at from public.sc_subscription_payments sp
      where sp.reference=l.reference and sp.user_id=l.user_id
      order by sp.provider_updated_at desc,sp.invoice_id desc limit 1
    ) c on true
  ),
  stages as (
    select c.*,
      case
        when c.active then 'active'
        when c.status='creating' then 'preparing'
        when c.status='creation_failed' then 'failed'
        when c.status='pending' and c.checkout_created then 'waiting_method'
        when c.status='pending' then 'preparing'
        when c.status='paused' then 'paused'
        when c.status='cancelled' then 'cancelled'
        when c.status='authorized' and c.payment_status is null then 'awaiting_payment'
        when c.status='authorized' and c.payment_status in ('pending','in_process','authorized','in_mediation') then 'payment_pending'
        when c.status='authorized' and c.payment_status='approved' then 'expired'
        when c.status='authorized' then 'payment_problem'
        else 'unknown'
      end as stage
    from combined c
  ),
  filtered as (
    select * from stages s
    where p_filter='all'
      or (p_filter='follow_up' and not s.active and s.status in ('creating','creation_failed','pending','authorized'))
      or (p_filter='pending' and not s.active and s.status='pending')
      or (p_filter='authorized' and not s.active and s.status='authorized')
      or (p_filter='active' and s.active)
      or (p_filter='paused' and not s.active and s.status='paused')
      or (p_filter='cancelled' and not s.active and s.status='cancelled')
      or (p_filter='failed' and not s.active and s.status='creation_failed')
      or (p_filter='creating' and not s.active and s.status='creating')
  ),
  paged as (
    select * from filtered
    order by created_at desc,user_id
    limit page_size offset (p_page-1)*page_size
  )
  select jsonb_build_object(
    'as_of',now(),
    'filter',p_filter,
    'page',p_page,
    'page_size',page_size,
    'total',(select count(*) from filtered),
    'rows',coalesce((
      select jsonb_agg(jsonb_build_object(
        'email',r.email,
        'stage',r.stage,
        'subscription_status',r.status,
        'pro_active',r.active,
        'attempts',r.attempts,
        'initiated_at',r.created_at,
        'subscription_updated_at',r.provider_updated_at,
        'payment_status',r.payment_status,
        'payment_updated_at',r.payment_updated_at,
        'paid_until',r.paid_until
      ) order by r.created_at desc,r.user_id) from paged r
    ),'[]'::jsonb)
  ) into answer;
  return answer;
end
$$;
revoke all on function sc_admin_private.subscription_details(text,integer) from public,anon,authenticated;
grant execute on function sc_admin_private.subscription_details(text,integer) to authenticated;

create function public.sc_admin_subscription_details(p_filter text,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select sc_admin_private.subscription_details(p_filter,p_page)
$$;
revoke all on function public.sc_admin_subscription_details(text,integer) from public,anon,authenticated;
grant execute on function public.sc_admin_subscription_details(text,integer) to authenticated;
notify pgrst,'reload schema';
