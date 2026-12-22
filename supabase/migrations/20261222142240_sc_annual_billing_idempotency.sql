-- Add independent annual billing while preserving monthly subscribers and all RLS/ACLs.
-- No existing payment expiration or provider subscription is changed.
alter table public.sc_subscriptions
  add column billing_cycle text not null default 'monthly',
  add column amount_cents integer not null default 1490,
  add constraint sc_subscription_plan_terms check(
    (billing_cycle='monthly' and amount_cents=1490) or
    (billing_cycle='annual' and amount_cents=14900)
  );

-- Idempotency keys are scoped to an account and permanently bound to the accepted checkout.
-- A new key for an already-open checkout points at the same reservation.
create table sc_billing_private.checkout_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_key uuid not null,
  reference uuid not null references public.sc_subscriptions(reference) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,request_key)
);
alter table sc_billing_private.checkout_requests enable row level security;
revoke all on sc_billing_private.checkout_requests from public,anon,authenticated;
create index sc_checkout_requests_reference on sc_billing_private.checkout_requests(reference);

-- Compute calendar periods in the application's timezone from the trusted invoice debit date.
create function sc_billing_private.period_end(p_debit timestamptz,p_cycle text)
returns timestamptz language sql stable strict security invoker set search_path='' as $$
  select ((p_debit at time zone 'America/Fortaleza') +
    case p_cycle when 'monthly' then interval '1 month' when 'annual' then interval '12 months' else null end)
    at time zone 'America/Fortaleza'
$$;
revoke all on function sc_billing_private.period_end(timestamptz,text) from public,anon,authenticated;

create or replace function public.sc_billing_status() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'pro', coalesce((select max(paid_until)>now() from public.sc_subscription_payments where user_id=auth.uid() and status='approved'),false),
    'paid_until', (select max(paid_until) from public.sc_subscription_payments where user_id=auth.uid() and status='approved'),
    'active_cycle', (select s.billing_cycle from public.sc_subscription_payments p join public.sc_subscriptions s on s.reference=p.reference where p.user_id=auth.uid() and p.status='approved' and p.paid_until>now() order by p.paid_until desc,p.invoice_id desc limit 1),
    'subscription', (select jsonb_build_object('reference',reference,'status',status,'checkout_url',checkout_url,'billing_cycle',billing_cycle,'amount_cents',amount_cents) from public.sc_subscriptions where user_id=auth.uid() order by created_at desc,reference desc limit 1),
    'usage', coalesce((select jsonb_build_object('questions',questions,'analyses',analyses,'voice_seconds',voice_seconds) from public.sc_billing_usage where user_id=auth.uid() and month=date_trunc('month',now() at time zone 'America/Fortaleza')::date),jsonb_build_object('questions',0,'analyses',0,'voice_seconds',0))
  )
$$;
revoke all on function public.sc_billing_status() from public,anon;
grant execute on function public.sc_billing_status() to authenticated;

create or replace function sc_billing_private.backend(p_key text,p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s public.sc_subscriptions%rowtype;
  uid uuid;
  ref uuid;
  cycle text;
  cents integer;
  request_uuid uuid;
begin
  if p_key is null or length(p_key)<>64 or not exists(select 1 from sc_billing_private.backend_key where digest=extensions.digest(p_key,'sha256')) then
    raise exception 'Unauthorized' using errcode='42501';
  end if;
  case p_action
    when 'reserve' then
      uid:=(p_data->>'user_id')::uuid;
      cycle:=coalesce(p_data->>'billing_cycle','monthly');
      cents:=case cycle when 'monthly' then 1490 when 'annual' then 14900 else null end;
      if cents is null then raise exception 'Invalid billing cycle' using errcode='22023'; end if;
      request_uuid:=nullif(p_data->>'request_key','')::uuid;
      perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
      if request_uuid is not null then
        select sub.* into s from sc_billing_private.checkout_requests r
        join public.sc_subscriptions sub on sub.reference=r.reference and sub.user_id=r.user_id
        where r.user_id=uid and r.request_key=request_uuid;
        if found then return to_jsonb(s)||jsonb_build_object('created',false); end if;
      end if;
      select * into s from public.sc_subscriptions where user_id=uid and status in ('creating','pending','authorized','paused') limit 1;
      if found then
        if request_uuid is not null and s.billing_cycle=cycle then
          insert into sc_billing_private.checkout_requests(user_id,request_key,reference) values(uid,request_uuid,s.reference);
        end if;
        return to_jsonb(s)||jsonb_build_object('created',false);
      end if;
      if exists(select 1 from public.sc_subscription_payments where user_id=uid and status='approved' and paid_until>now()) then
        return jsonb_build_object('blocked',true);
      end if;
      insert into public.sc_subscriptions(user_id,billing_cycle,amount_cents) values(uid,cycle,cents) returning * into s;
      if request_uuid is not null then
        insert into sc_billing_private.checkout_requests(user_id,request_key,reference) values(uid,request_uuid,s.reference);
      end if;
      return to_jsonb(s)||jsonb_build_object('created',true);
    when 'cancel_target' then
      select * into s from public.sc_subscriptions where user_id=(p_data->>'user_id')::uuid and reference=(p_data->>'reference')::uuid;
      return case when found then to_jsonb(s) else null end;
    when 'current' then
      select * into s from public.sc_subscriptions where user_id=(p_data->>'user_id')::uuid and status in ('creating','pending','authorized','paused') limit 1;
      return case when found then to_jsonb(s) else null end;
    when 'failed' then
      update public.sc_subscriptions set status='creation_failed' where reference=(p_data->>'reference')::uuid and status='creating';
      return '{}'::jsonb;
    when 'sync' then
      ref:=(p_data->>'reference')::uuid;
      cycle:=coalesce(p_data->>'billing_cycle','monthly');
      cents:=coalesce((p_data->>'amount_cents')::integer,1490);
      -- Match the provider's terms to the immutable reservation before changing status.
      select * into s from public.sc_subscriptions where reference=ref;
      if not found then return null; end if;
      if s.billing_cycle<>cycle or s.amount_cents<>cents then
        raise exception 'Subscription terms do not match' using errcode='22023';
      end if;
      if s.provider_id is not null and s.provider_id<>p_data->>'provider_id' then
        raise exception 'Provider identifier mismatch' using errcode='22023';
      end if;
      update public.sc_subscriptions set provider_id=p_data->>'provider_id',
        status=p_data->>'status',
        checkout_url=coalesce(p_data->>'checkout_url',checkout_url),
        provider_updated_at=(p_data->>'updated_at')::timestamptz
      where reference=ref and billing_cycle=cycle and amount_cents=cents and (provider_id is null or provider_id=p_data->>'provider_id')
        and (status<>'cancelled' or p_data->>'status'='cancelled')
        and (provider_updated_at is null or provider_updated_at<(p_data->>'updated_at')::timestamptz
          or (provider_updated_at=(p_data->>'updated_at')::timestamptz and (status=p_data->>'status' or p_data->>'status'='cancelled')))
      returning * into s;
      if not found then
        select * into s from public.sc_subscriptions where reference=ref and provider_id=p_data->>'provider_id';
      end if;
      return case when found then to_jsonb(s) else null end;
    when 'invoice' then
      select * into s from public.sc_subscriptions where provider_id=p_data->>'provider_id';
      if not found then return null; end if;
      cycle:=coalesce(p_data->>'billing_cycle','monthly');
      cents:=coalesce((p_data->>'amount_cents')::integer,1490);
      if s.billing_cycle<>cycle or s.amount_cents<>cents then
        raise exception 'Invoice terms do not match' using errcode='22023';
      end if;
      insert into public.sc_subscription_payments(invoice_id,payment_id,reference,user_id,status,paid_until,provider_updated_at)
      values(p_data->>'invoice_id',p_data->>'payment_id',s.reference,s.user_id,p_data->>'status',sc_billing_private.period_end((p_data->>'debit_date')::timestamptz,s.billing_cycle),(p_data->>'updated_at')::timestamptz)
      -- A unique invoice/payment records one coverage period. Replays cannot extend it.
      on conflict(invoice_id) do update set payment_id=excluded.payment_id,status=excluded.status,provider_updated_at=excluded.provider_updated_at
        where sc_subscription_payments.reference=excluded.reference and
          (sc_subscription_payments.provider_updated_at<excluded.provider_updated_at or
           (sc_subscription_payments.provider_updated_at=excluded.provider_updated_at and sc_subscription_payments.status='approved' and excluded.status<>'approved'));
      return jsonb_build_object('stored',true);
    when 'payment_lookup' then
      return (select jsonb_build_object('invoice_id',invoice_id) from public.sc_subscription_payments where payment_id=p_data->>'payment_id');
    else raise exception 'Invalid operation';
  end case;
end $$;
revoke all on function sc_billing_private.backend(text,text,jsonb) from public,anon,authenticated;
grant usage on schema sc_billing_private to anon;
grant execute on function sc_billing_private.backend(text,text,jsonb) to anon;
create or replace function sc_admin_private.stats(p_days integer)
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
      (min(p.provider_updated_at) at time zone 'America/Fortaleza')::date as first_approved,
      (array_agg(s.billing_cycle order by p.paid_until desc,p.invoice_id desc) filter(where p.paid_until>now()))[1] as active_cycle
    from public.sc_subscription_payments p join accounts a on a.id=p.user_id
    join public.sc_subscriptions s on s.reference=p.reference
    where p.status='approved' group by p.user_id
  ),
  latest as (
    select distinct on (s.user_id) s.user_id,s.status,s.billing_cycle
    from public.sc_subscriptions s join accounts a on a.id=s.user_id
    order by s.user_id,s.created_at desc,s.reference desc
  ),
  checkout as (
    select distinct s.user_id from public.sc_subscriptions s
    join accounts a on a.id=s.user_id where s.status<>'creation_failed'
  ),
  member_summary as (
    select a.id,a.registered,a.legacy,coalesce(p.active,false) pro,
      p.first_approved,l.status,p.active_cycle,l.billing_cycle,(c.user_id is not null) started,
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
    'pro_monthly',count(*) filter(where pro and active_cycle='monthly'),
    'pro_annual',count(*) filter(where pro and active_cycle='annual'),
    'renewing_monthly',count(*) filter(where pro and status='authorized' and billing_cycle='monthly'),
    'renewing_annual',count(*) filter(where pro and status='authorized' and billing_cycle='annual'),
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

-- Only authorized Second Brain administrators with a live MFA session may
-- retrieve the minimal contact and subscription lifecycle data. No user IDs,
-- card data, checkout URLs, notes, or other applications' accounts are returned.
create function sc_admin_private.subscription_details_v2(p_filter text, p_page integer)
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
      s.user_id,s.reference,s.status,s.created_at,s.provider_updated_at,s.billing_cycle,s.amount_cents,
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
        'billing_cycle',r.billing_cycle,
        'amount_cents',r.amount_cents,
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
revoke all on function sc_admin_private.subscription_details_v2(text,integer) from public,anon,authenticated;
grant execute on function sc_admin_private.subscription_details_v2(text,integer) to authenticated;

create function public.sc_admin_subscription_details_v2(p_filter text,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  select sc_admin_private.subscription_details_v2(p_filter,p_page)
$$;
revoke all on function public.sc_admin_subscription_details_v2(text,integer) from public,anon,authenticated;
grant execute on function public.sc_admin_subscription_details_v2(text,integer) to authenticated;
notify pgrst,'reload schema';

-- Fail the migration rather than release a different entitlement calculation.
do $$
begin
  if sc_billing_private.period_end('2026-01-31 12:00:00-03'::timestamptz,'monthly')
       is distinct from '2026-02-28 12:00:00-03'::timestamptz or
     sc_billing_private.period_end('2028-02-29 12:00:00-03'::timestamptz,'annual')
       is distinct from '2029-02-28 12:00:00-03'::timestamptz then
    raise exception 'Invalid billing calendar';
  end if;
  if has_table_privilege('anon','sc_billing_private.checkout_requests','SELECT') or
     has_table_privilege('authenticated','sc_billing_private.checkout_requests','SELECT') or
     has_table_privilege('authenticated','public.sc_subscriptions','INSERT') or
     has_table_privilege('authenticated','public.sc_subscription_payments','INSERT') then
    raise exception 'Unexpected billing grants';
  end if;
end $$;
