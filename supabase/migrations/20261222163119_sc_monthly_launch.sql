-- Each new checkout holds one of ten slots. Failed or abandoned checkouts
-- return their slot only after the provider has closed the checkout.
alter table public.sc_subscriptions
  add column launch boolean not null default false,
  drop constraint sc_subscription_plan_terms,
  add constraint sc_subscription_plan_terms check (
    (billing_cycle='monthly' and (amount_cents=1490 or (launch and amount_cents=990)))
    or (billing_cycle='annual' and not launch and amount_cents=14900)
  );
alter table public.sc_subscription_payments
  add column amount_cents integer,
  add column launch_approved boolean not null default false;
create table sc_billing_private.launch_slots (
  slot smallint primary key check(slot between 1 and 10),
  reference uuid not null unique,
  user_id uuid unique references auth.users(id) on delete set null,
  claimed boolean not null default false
);
alter table sc_billing_private.launch_slots enable row level security;
revoke all on sc_billing_private.launch_slots from public,anon,authenticated;

create or replace function sc_billing_private.backend(p_key text,p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s public.sc_subscriptions%rowtype;
  uid uuid;
  ref uuid;
  cycle text;
  cents integer;
  request_uuid uuid; intro boolean; was_pending boolean; paid integer;
begin
  if p_key is null or length(p_key)<>64 or not exists(select 1 from sc_billing_private.backend_key where digest=extensions.digest(p_key,'sha256')) then
    raise exception 'Unauthorized' using errcode='42501';
  end if;
  case p_action
    when 'offer' then
      uid:=(p_data->>'user_id')::uuid;
      return jsonb_build_object('available',
        (select count(*) from sc_billing_private.launch_slots)<10 and
        not exists(select from sc_billing_private.launch_slots where user_id=uid));
    when 'review_launch' then
      return (select coalesce(jsonb_agg(jsonb_build_object(
          'provider_id',provider_id,'reference',reference,
          'expired',status='pending' and created_at<now()-interval '24 hours'
        )), '[]'::jsonb)
        from public.sc_subscriptions
        where launch and amount_cents=990 and status in ('pending','authorized','paused')
          and provider_id is not null);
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
      intro:=false;
      if cycle='monthly' then
        perform pg_advisory_xact_lock(hashtextextended('sc_monthly_launch',1));
        intro:=(select count(*) from sc_billing_private.launch_slots)<10 and
          not exists(select from sc_billing_private.launch_slots where user_id=uid);
        if intro is distinct from coalesce((p_data->>'launch')::boolean,false) then
          return jsonb_build_object('quote_changed',true);
        end if;
        if intro then cents:=990; end if;
      end if;
      insert into public.sc_subscriptions(user_id,billing_cycle,amount_cents,launch)
        values(uid,cycle,cents,intro) returning * into s;
      if intro then
        insert into sc_billing_private.launch_slots(slot,reference,user_id)
          select i,s.reference,uid from generate_series(1,10) i
          where not exists(select from sc_billing_private.launch_slots where slot=i)
          order by i limit 1;
        if not found then raise exception 'No launch slot'; end if;
      end if;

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
      if found then
        delete from sc_billing_private.launch_slots where reference=(p_data->>'reference')::uuid and not claimed;
      end if;
      return '{}'::jsonb;
    when 'sync' then
      ref:=(p_data->>'reference')::uuid;
      cycle:=coalesce(p_data->>'billing_cycle','monthly');
      cents:=coalesce((p_data->>'amount_cents')::integer,1490);
      -- Match the provider's terms to the immutable reservation before changing status.
      select * into s from public.sc_subscriptions where reference=ref for update;
      if not found then return null; end if;
      was_pending:=s.status in ('pending','creating');
      if s.launch and s.amount_cents=990 and cents=1490 and cycle='monthly' then
        select count(distinct paid_until) into paid from public.sc_subscription_payments
          where reference=ref and launch_approved;
        if paid>=3 and (p_data->>'updated_at')::timestamptz>=s.provider_updated_at then
          update public.sc_subscriptions set amount_cents=1490 where reference=ref returning * into s;
        end if;
      end if;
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
      if s.launch and s.status in ('authorized','paused') then
        update sc_billing_private.launch_slots set claimed=true where reference=ref;
      elsif s.launch and was_pending and s.status='cancelled' then
        delete from sc_billing_private.launch_slots where reference=ref and not claimed;
      end if;
      return case when s.reference is not null then to_jsonb(s) else null end;
    when 'invoice' then
      select * into s from public.sc_subscriptions where provider_id=p_data->>'provider_id' for update;
      if not found then return null; end if;
      cycle:=coalesce(p_data->>'billing_cycle','monthly');
      cents:=coalesce((p_data->>'amount_cents')::integer,1490);
      -- Replays and refunds retain the price of the original invoice.
      if s.billing_cycle<>cycle or (s.amount_cents<>cents and not (
        s.launch and cents=990 and exists(select from public.sc_subscription_payments
          where reference=s.reference and invoice_id=p_data->>'invoice_id' and amount_cents=990)
      )) then
        raise exception 'Invoice terms do not match' using errcode='22023';
      end if;
      insert into public.sc_subscription_payments(invoice_id,payment_id,reference,user_id,status,paid_until,provider_updated_at,amount_cents,launch_approved)
      values(p_data->>'invoice_id',p_data->>'payment_id',s.reference,s.user_id,p_data->>'status',sc_billing_private.period_end((p_data->>'debit_date')::timestamptz,s.billing_cycle),(p_data->>'updated_at')::timestamptz,cents,
        s.launch and cents=990 and p_data->>'status'='approved')
      -- A unique invoice/payment records one coverage period. Replays cannot extend it.
      on conflict(invoice_id) do update set launch_approved=sc_subscription_payments.launch_approved or excluded.launch_approved,
        payment_id=excluded.payment_id,status=excluded.status,provider_updated_at=excluded.provider_updated_at
        where sc_subscription_payments.reference=excluded.reference and
          (sc_subscription_payments.provider_updated_at<excluded.provider_updated_at or
           (sc_subscription_payments.provider_updated_at=excluded.provider_updated_at and sc_subscription_payments.status='approved' and excluded.status<>'approved'));
      if s.launch and cents=990 then
        select count(distinct paid_until) into paid from public.sc_subscription_payments
          where reference=s.reference and launch_approved;
        if paid>0 then update sc_billing_private.launch_slots set claimed=true where reference=s.reference; end if;
        if paid>3 then raise exception 'Too many discounted invoices'; end if;
      end if;
      return jsonb_build_object('stored',true,'restore_price',
        coalesce(paid=3 and s.amount_cents=990 and s.status='authorized',false));

    when 'payment_lookup' then
      return (select jsonb_build_object('invoice_id',invoice_id) from public.sc_subscription_payments where payment_id=p_data->>'payment_id');
    else raise exception 'Invalid operation';
  end case;
end $$;
revoke all on function sc_billing_private.backend(text,text,jsonb) from public,anon,authenticated;
grant usage on schema sc_billing_private to anon;
grant execute on function sc_billing_private.backend(text,text,jsonb) to anon;
create or replace function public.sc_billing_status() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'pro', coalesce((select max(paid_until)>now() from public.sc_subscription_payments where user_id=auth.uid() and status='approved'),false),
    'paid_until', (select max(paid_until) from public.sc_subscription_payments where user_id=auth.uid() and status='approved'),
    'active_cycle', (select s.billing_cycle from public.sc_subscription_payments p join public.sc_subscriptions s on s.reference=p.reference where p.user_id=auth.uid() and p.status='approved' and p.paid_until>now() order by p.paid_until desc,p.invoice_id desc limit 1),
    'subscription', (select jsonb_build_object('reference',reference,'status',status,'checkout_url',checkout_url,'billing_cycle',billing_cycle,'amount_cents',amount_cents,'launch',launch) from public.sc_subscriptions where user_id=auth.uid() order by created_at desc,reference desc limit 1),
    'usage', coalesce((select jsonb_build_object('questions',questions,'analyses',analyses,'voice_seconds',voice_seconds) from public.sc_billing_usage where user_id=auth.uid() and month=date_trunc('month',now() at time zone 'America/Fortaleza')::date),jsonb_build_object('questions',0,'analyses',0,'voice_seconds',0))
  )
$$;
revoke all on function public.sc_billing_status() from public,anon;
grant execute on function public.sc_billing_status() to authenticated;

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
    select distinct on (s.user_id) s.user_id,s.status,s.billing_cycle,s.amount_cents
    from public.sc_subscriptions s join accounts a on a.id=s.user_id
    order by s.user_id,s.created_at desc,s.reference desc
  ),
  checkout as (
    select distinct s.user_id from public.sc_subscriptions s
    join accounts a on a.id=s.user_id where s.status<>'creation_failed'
  ),
  member_summary as (
    select a.id,a.registered,a.legacy,coalesce(p.active,false) pro,
      p.first_approved,l.status,p.active_cycle,l.billing_cycle,l.amount_cents,(c.user_id is not null) started,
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
    'renewing_launch',count(*) filter(where pro and status='authorized' and amount_cents=990),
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
