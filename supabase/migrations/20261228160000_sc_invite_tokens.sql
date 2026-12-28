-- Invite tokens, independent of subscription pricing. Enable only after review.
-- No global Auth hooks, no pricing/provider schema changes.
begin;
create schema sc_invites_private;
revoke all on schema sc_invites_private from public, anon, authenticated;
grant usage on schema sc_invites_private to service_role;

-- One operational row holds the database-side kill switch and only a key digest.
create table sc_invites_private.sc_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  key_digest bytea check (octet_length(key_digest)=32)
);
insert into sc_invites_private.sc_settings default values;

create table sc_invites_private.sc_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code uuid not null unique default gen_random_uuid()
);

-- Pending clicks and completed referrals share one table. UUIDs of the first
-- three actual INSERTs are retained even across offline upserts/deletions.
create table sc_invites_private.sc_referrals (
  id uuid primary key default gen_random_uuid(),
  inviter uuid not null references auth.users(id) on delete cascade,
  invitee uuid unique references auth.users(id) on delete set null,
  clicked_at timestamptz not null default clock_timestamp(),
  attempt uuid,
  attempted_at timestamptz,
  method text check (method in ('email','google')),
  bound_at timestamptz,
  note_ids uuid[] not null default '{}' check (cardinality(note_ids)<=3),
  notes_ready_at timestamptz,
  notes_released_at timestamptz,
  reward_month date,
  inviter_eligible boolean,
  first_payment_id text unique,
  first_approved_at timestamptz,
  paid_cycle text check (paid_cycle in ('monthly','annual')),
  paid_released_at timestamptz,
  paid_reversed_at timestamptz,
  paid_checked_at timestamptz,
  check (inviter<>invitee),
  check (invitee is null or bound_at is not null),
  check ((reward_month is null)=(inviter_eligible is null))
);
create index sc_invite_referrals_inviter_month on sc_invites_private.sc_referrals(inviter,reward_month) where inviter_eligible;
create index sc_invite_referrals_pending on sc_invites_private.sc_referrals(clicked_at) where bound_at is null;

-- Credits and their allocated debits are a single immutable ledger. One debit
-- can refer to exactly one lot, so FEFO and revocation need no allocation table.
create table sc_invites_private.sc_token_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null unique,
  amount integer not null check (amount between -1800 and 1800 and amount<>0),
  reason text not null check (reason in ('notes','subscription','question','analysis','reversal')),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz,
  credit_id uuid references sc_invites_private.sc_token_ledger(id) on delete cascade,
  check ((amount>0 and credit_id is null and expires_at is not null and reason in ('notes','subscription')) or
         (amount<0 and credit_id is not null and expires_at is null and reason in ('question','analysis','reversal')))
);
create index sc_invite_token_user_expiry on sc_invites_private.sc_token_ledger(user_id,expires_at) where amount>0;
create index sc_invite_token_credit on sc_invites_private.sc_token_ledger(credit_id) where credit_id is not null;

alter table sc_invites_private.sc_settings enable row level security;
alter table sc_invites_private.sc_codes enable row level security;
alter table sc_invites_private.sc_referrals enable row level security;
alter table sc_invites_private.sc_token_ledger enable row level security;
revoke all on all tables in schema sc_invites_private from public, anon, authenticated, service_role;

create function sc_invites_private.sc_enabled() returns boolean
language sql stable set search_path='' as $$
  select enabled from sc_invites_private.sc_settings where singleton
$$;
create function sc_invites_private.sc_user_lock(p_user uuid) returns void
language sql set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended('sc_invite_tokens:'||p_user::text,0))
$$;

create function sc_invites_private.sc_balance(p_user uuid) returns integer
language sql stable set search_path='' as $$
  select coalesce(sum(c.amount+coalesce((select sum(d.amount) from sc_invites_private.sc_token_ledger d where d.credit_id=c.id),0)),0)::integer
  from sc_invites_private.sc_token_ledger c
  where c.user_id=p_user and c.amount>0 and c.expires_at>clock_timestamp()
$$;

create function sc_invites_private.sc_credit(p_user uuid,p_key text,p_amount integer,p_reason text) returns void
language plpgsql set search_path='' as $$
begin
  perform sc_invites_private.sc_user_lock(p_user);
  insert into sc_invites_private.sc_token_ledger(user_id,event_key,amount,reason,expires_at)
  values(p_user,p_key,p_amount,p_reason,clock_timestamp()+interval '90 days')
  on conflict(event_key) do nothing;
end
$$;

-- Shared lock with quota consumption and credit/reversal. Check all required
-- units before writing any debits, and consume earliest-expiring lots first.
create function sc_invites_private.sc_spend(p_user uuid,p_kind text,p_units integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare lot record; remaining integer:=p_units; used integer; spend_id uuid:=gen_random_uuid();
begin
  if p_kind not in ('question','analysis') or p_units<1 or p_units>1800 then return false; end if;
  perform sc_invites_private.sc_user_lock(p_user);
  if sc_invites_private.sc_balance(p_user)<p_units then return false; end if;
  for lot in
    select c.id,c.amount+coalesce((select sum(d.amount) from sc_invites_private.sc_token_ledger d where d.credit_id=c.id),0) as available
    from sc_invites_private.sc_token_ledger c
    where c.user_id=p_user and c.amount>0 and c.expires_at>clock_timestamp()
    order by c.expires_at,c.id
  loop
    used:=least(remaining,lot.available);
    if used>0 then
      insert into sc_invites_private.sc_token_ledger(user_id,event_key,amount,reason,credit_id)
      values(p_user,'spend:'||spend_id::text||':'||lot.id::text,-used,p_kind,lot.id);
      remaining:=remaining-used;
      exit when remaining=0;
    end if;
  end loop;
  -- A lot could expire during this transaction. Roll back rather than undercharge.
  if remaining<>0 then raise exception 'Expired token lot; retry' using errcode='40001'; end if;
  return true;
end
$$;

-- Preserve the original RPC signature, privileges, monthly limits and shared
-- question/advanced counter. Earned balances survive disabling acquisition.
create or replace function public.sc_billing_consume(p_user uuid,p_kind text,p_units integer) returns boolean
language plpgsql set search_path='' as $$
declare
  is_pro boolean;
  m date:=date_trunc('month',now() at time zone 'America/Fortaleza')::date;
  allowed int; counter text; current_usage int; included int; extra int;
begin
  if p_user is null or p_units is null or p_units<1 or p_units>1800 then return false; end if;
  perform sc_invites_private.sc_user_lock(p_user);
  select exists(select 1 from public.sc_subscription_payments where user_id=p_user and status='approved' and paid_until>now()) into is_pro;
  case p_kind
    when 'question' then allowed:=case when is_pro then 200 else 10 end; counter:='questions';
    when 'advanced' then allowed:=case when is_pro then 200 else 0 end; counter:='questions';
    when 'analysis' then allowed:=case when is_pro then 100 else 5 end; counter:='analyses';
    when 'voice' then allowed:=case when is_pro then 1800 else 0 end; counter:='voice_seconds';
    else return false;
  end case;
  if p_kind in ('voice','advanced') and p_units>allowed then return false; end if;
  insert into public.sc_billing_usage(user_id,month) values(p_user,m) on conflict do nothing;
  execute format('select %I from public.sc_billing_usage where user_id=$1 and month=$2 for update',counter)
    into current_usage using p_user,m;
  included:=least(p_units,greatest(0,allowed-current_usage));
  extra:=p_units-included;
  if extra>0 and (p_kind not in ('question','analysis') or not sc_invites_private.sc_spend(p_user,p_kind,extra)) then return false; end if;
  if included>0 then
    execute format('update public.sc_billing_usage set %1$I=%1$I+$1 where user_id=$2 and month=$3',counter) using included,p_user,m;
  end if;
  return true;
end
$$;
revoke all on function public.sc_billing_consume(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.sc_billing_consume(uuid,text,integer) to service_role;

-- Record original successful inserts only; no user-supplied timestamp or note
-- content is stored. Existing write policies and the Android upsert stay intact.
create function sc_invites_private.sc_note_insert() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not sc_invites_private.sc_enabled() or nullif(btrim(new.conteudo),'') is null then return new; end if;
  update sc_invites_private.sc_referrals r
  set note_ids=array_append(r.note_ids,new.id),
      notes_ready_at=case when cardinality(r.note_ids)=2 then clock_timestamp() else r.notes_ready_at end
  where r.invitee=new.user_id and r.bound_at is not null and r.notes_ready_at is null
    and not(new.id=any(r.note_ids))
    and exists(select 1 from auth.users u where u.id=new.user_id and u.email_confirmed_at is not null and u.deleted_at is null and not u.is_anonymous)
    and exists(select 1 from sc_admin_private.accounts a where a.user_id=new.user_id);
  return new;
end
$$;
create trigger sc_invite_note_insert after insert on public.sc_notas
for each row execute function sc_invites_private.sc_note_insert();

-- A referral takes one monthly slot at its first qualifying milestone (notes
-- or a matured payment). Both bonuses can then use that same slot. The next
-- invitee still receives their own note reward when the inviter is capped.
create function sc_invites_private.sc_qualify(p_ref uuid,p_at timestamptz) returns boolean
language plpgsql set search_path='' as $$
declare r sc_invites_private.sc_referrals%rowtype; m date; eligible boolean;
begin
  -- Global reward serialization is deliberate for this small program. Spending
  -- never acquires this lock; grants and reversals acquire user locks afterwards.
  perform pg_advisory_xact_lock(hashtextextended('sc_invite_reward',0));
  select * into strict r from sc_invites_private.sc_referrals where id=p_ref for update;
  if r.inviter_eligible is not null then return r.inviter_eligible; end if;
  m:=date_trunc('month',p_at at time zone 'America/Fortaleza')::date;
  eligible:=(select count(*) from sc_invites_private.sc_referrals where inviter=r.inviter and reward_month=m and inviter_eligible)<10;
  update sc_invites_private.sc_referrals set reward_month=m,inviter_eligible=eligible where id=p_ref;
  return eligible;
end
$$;

create function sc_invites_private.sc_release_notes() returns integer
language plpgsql set search_path='' as $$
declare r sc_invites_private.sc_referrals%rowtype; n integer:=0; eligible boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('sc_invite_reward',0));
  for r in select * from sc_invites_private.sc_referrals where invitee is not null and notes_ready_at is not null and notes_released_at is null order by notes_ready_at,id for update
  loop
    eligible:=sc_invites_private.sc_qualify(r.id,r.notes_ready_at);
    perform sc_invites_private.sc_credit(r.invitee,'notes:invitee:'||r.id,10,'notes');
    if eligible then perform sc_invites_private.sc_credit(r.inviter,'notes:inviter:'||r.id,10,'notes'); end if;
    update sc_invites_private.sc_referrals set notes_released_at=clock_timestamp() where id=r.id;
    n:=n+1;
  end loop;
  return n;
end
$$;

create function sc_invites_private.sc_reverse(p_ref uuid,p_user uuid) returns void
language plpgsql set search_path='' as $$
declare c sc_invites_private.sc_token_ledger%rowtype; unused integer;
begin
  perform sc_invites_private.sc_user_lock(p_user);
  select * into c from sc_invites_private.sc_token_ledger where event_key='paid:'||p_ref and user_id=p_user;
  if not found then return; end if;
  select c.amount+coalesce(sum(amount),0) into unused from sc_invites_private.sc_token_ledger where credit_id=c.id;
  if unused>0 then
    insert into sc_invites_private.sc_token_ledger(user_id,event_key,amount,reason,credit_id)
    values(p_user,'reverse:'||p_ref,-unused,'reversal',c.id) on conflict(event_key) do nothing;
  end if;
end
$$;

-- The caller has fetched the canonical first payment directly from Mercado
-- Pago; match it to our own existing invoice/subscription, never a webhook
-- payload. A refunded first payment permanently disqualifies its paid bonus.
create function sc_invites_private.sc_settle_payment(p_ref uuid,p_payment text,p_approved timestamptz,p_valid boolean) returns boolean
language plpgsql set search_path='' as $$
declare r sc_invites_private.sc_referrals%rowtype; cycle text; local_status text; eligible boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('sc_invite_reward',0));
  select * into r from sc_invites_private.sc_referrals where id=p_ref and invitee is not null for update;
  if not found then return false; end if;
  update sc_invites_private.sc_referrals set paid_checked_at=clock_timestamp() where id=p_ref;
  if p_payment is null or p_approved is null then return false; end if;
  select s.billing_cycle,p.status into cycle,local_status from public.sc_subscription_payments p
    join public.sc_subscriptions s on s.reference=p.reference and s.user_id=p.user_id
    where p.payment_id=p_payment and p.user_id=r.invitee;
  if not found or p_approved<r.bound_at or p_approved>clock_timestamp() then return false; end if;
  if r.first_payment_id is not null and r.first_payment_id<>p_payment then
    -- A late, earlier first payment is an anomaly. Never pay a second time.
    if p_approved<r.first_approved_at then
      perform sc_invites_private.sc_reverse(r.id,r.inviter);
      update sc_invites_private.sc_referrals set paid_reversed_at=coalesce(paid_reversed_at,clock_timestamp()) where id=r.id;
    end if;
    return false;
  end if;
  if r.first_approved_at is not null and r.first_approved_at<>p_approved then
    raise exception 'Approval date changed; reconcile manually' using errcode='22023';
  end if;
  update sc_invites_private.sc_referrals set first_payment_id=p_payment,first_approved_at=p_approved,paid_cycle=cycle where id=r.id;
  if not p_valid then
    perform sc_invites_private.sc_reverse(r.id,r.inviter);
    update sc_invites_private.sc_referrals set paid_reversed_at=coalesce(paid_reversed_at,clock_timestamp()) where id=r.id;
    return false;
  end if;
  if r.paid_reversed_at is not null or r.paid_released_at is not null or local_status<>'approved'
     or p_approved+interval '8 days'>clock_timestamp() then return false; end if;
  if not exists(select 1 from auth.users u join sc_admin_private.accounts a on a.user_id=u.id
                where u.id=r.invitee and u.email_confirmed_at is not null and u.deleted_at is null and not u.is_anonymous) then return false; end if;
  -- Independent of the note milestone.
  eligible:=sc_invites_private.sc_qualify(r.id,least(p_approved+interval '8 days',coalesce(r.notes_ready_at,p_approved+interval '8 days')));
  if eligible then
    perform sc_invites_private.sc_credit(r.inviter,'paid:'||r.id,case when cycle='annual' then 120 else 60 end,'subscription');
  end if;
  update sc_invites_private.sc_referrals set paid_released_at=clock_timestamp() where id=r.id;
  return eligible;
end
$$;

-- Server-only entry point. Dedicated digest, never a service-role key in the
-- web app. No client-supplied identity is trusted by the Next server.
create function sc_invites_private.sc_backend(p_key text,p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid; r sc_invites_private.sc_referrals%rowtype; c uuid; result jsonb; mode text; t uuid;
begin
  if p_key is null or length(p_key)<>64 or not exists(
    select 1 from sc_invites_private.sc_settings where enabled and key_digest=extensions.digest(p_key,'sha256')
  ) then raise exception 'Invites unavailable' using errcode='42501'; end if;
  case p_action
    when 'click' then
      -- A valid first click wins for thirty days; it is a private opaque UUID.
      select * into r from sc_invites_private.sc_referrals where id=(p_data->>'intent')::uuid and bound_at is null and clicked_at+interval '30 days'>clock_timestamp();
      if found then
        select code into c from sc_invites_private.sc_codes where user_id=r.inviter;
        return jsonb_build_object('intent',r.id,'code',c,'expires_at',r.clicked_at+interval '30 days');
      end if;
      select user_id into uid from sc_invites_private.sc_codes where code=(p_data->>'code')::uuid;
      if not found then return null; end if;
      insert into sc_invites_private.sc_referrals(inviter) values(uid) returning * into r;
      return jsonb_build_object('intent',r.id,'code',p_data->>'code','expires_at',r.clicked_at+interval '30 days');
    when 'begin' then
      mode:=p_data->>'method';
      if mode not in ('email','google') then return null; end if;
      update sc_invites_private.sc_referrals set attempt=gen_random_uuid(),attempted_at=clock_timestamp(),method=mode
      where id=(p_data->>'intent')::uuid and bound_at is null and clicked_at+interval '30 days'>clock_timestamp()
      returning * into r;
      return case when found then jsonb_build_object('attempt',r.attempt) else null end;
    when 'bind' then
      uid:=(p_data->>'user_id')::uuid;
      t:=(p_data->>'attempt')::uuid;
      select * into r from sc_invites_private.sc_referrals where id=(p_data->>'intent')::uuid for update;
      if not found or r.attempt is distinct from t or r.inviter=uid or r.clicked_at+interval '30 days'<=clock_timestamp()
        or r.attempted_at is null or r.attempted_at+interval '30 minutes'<=clock_timestamp() then return 'false'::jsonb; end if;
      if r.invitee=uid then return 'true'::jsonb; end if;
      if r.bound_at is not null then return 'false'::jsonb; end if;
      -- Auth creation must follow BOTH the click and this server-mediated
      -- signup attempt. A pre-existing shared-project account is ineligible.
      if not exists(select 1 from auth.users u where u.id=uid and u.created_at>=r.attempted_at and u.created_at>r.clicked_at
          and u.deleted_at is null and not u.is_anonymous and u.raw_app_meta_data->>'provider'=r.method)
        or exists(select 1 from sc_admin_private.accounts where user_id=uid) then return 'false'::jsonb; end if;
      if r.method='google' and (
        (select count(*) from auth.identities where user_id=uid)<>1 or
        not exists(select 1 from auth.identities where user_id=uid and provider='google' and created_at>=r.attempted_at) or
        (select count(*) from auth.sessions where user_id=uid)<>1 or
        not exists(select 1 from auth.sessions where user_id=uid and created_at>=r.attempted_at)
      ) then return 'false'::jsonb; end if;
      begin
        update sc_invites_private.sc_referrals set invitee=uid,bound_at=clock_timestamp() where id=r.id;
      exception when unique_violation then return 'false'::jsonb;
      end;
      return 'true'::jsonb;
    when 'profile' then
      uid:=(p_data->>'user_id')::uuid;
      if not exists(select 1 from sc_admin_private.accounts a join auth.users u on a.user_id=u.id
        where a.user_id=uid and u.email_confirmed_at is not null and u.deleted_at is null and not u.is_anonymous) then return null; end if;
      insert into sc_invites_private.sc_codes(user_id) values(uid) on conflict(user_id) do nothing;
      select code into c from sc_invites_private.sc_codes where user_id=uid;
      return jsonb_build_object('code',c,'balance',sc_invites_private.sc_balance(uid),
        'invited',(select count(*) from sc_invites_private.sc_referrals where inviter=uid and bound_at is not null),
        'qualified',(select count(*) from sc_invites_private.sc_referrals where inviter=uid and inviter_eligible
           and reward_month=date_trunc('month',clock_timestamp() at time zone 'America/Fortaleza')::date),
        'notes',(select cardinality(note_ids) from sc_invites_private.sc_referrals where invitee=uid),
        'next_expiry',(select min(expires_at) from sc_invites_private.sc_token_ledger c
           where c.user_id=uid and c.amount>0 and c.expires_at>clock_timestamp()
             and c.amount+coalesce((select sum(d.amount) from sc_invites_private.sc_token_ledger d where d.credit_id=c.id),0)>0));
    when 'release_notes' then
      -- Purge expired unbound clicks; a completed referral is never removed.
      delete from sc_invites_private.sc_referrals where bound_at is null and clicked_at+interval '30 days'<=clock_timestamp();
      return to_jsonb(sc_invites_private.sc_release_notes());
    when 'payment_jobs' then
      select coalesce(jsonb_agg(to_jsonb(j)),'[]'::jsonb) into result from (
        select r.id as referral,coalesce((select jsonb_agg(jsonb_build_object('id',p.payment_id,'cents',p.amount_cents))
          from public.sc_subscription_payments p where p.user_id=r.invitee and p.payment_id is not null),'[]'::jsonb) as payments
        from sc_invites_private.sc_referrals r where r.invitee is not null and r.paid_reversed_at is null
          and exists(select 1 from public.sc_subscription_payments p where p.user_id=r.invitee and p.payment_id is not null)
          and (r.paid_released_at is null or r.paid_released_at+interval '90 days'>clock_timestamp())
        order by r.paid_checked_at nulls first,r.id limit 10
      ) j;
      return result;
    when 'settle_payment' then
      return to_jsonb(sc_invites_private.sc_settle_payment((p_data->>'referral')::uuid,p_data->>'payment_id',
        (p_data->>'approved_at')::timestamptz,coalesce((p_data->>'valid')::boolean,false)));
    when 'admin' then
      return jsonb_build_object('referrals',(select count(*) from sc_invites_private.sc_referrals where bound_at is not null),
        'qualified',(select count(*) from sc_invites_private.sc_referrals where notes_ready_at is not null),
        'paid',(select count(*) from sc_invites_private.sc_referrals where paid_released_at is not null and paid_reversed_at is null and inviter_eligible),
        'tokens_issued',(select coalesce(sum(amount),0) from sc_invites_private.sc_token_ledger where amount>0));
    else raise exception 'Unknown invite operation' using errcode='22023';
  end case;
end
$$;

-- Only the key-checked wrapper is callable from the anonymous Data API role.
create function public.sc_invites_backend(p_key text,p_action text,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select sc_invites_private.sc_backend(p_key,p_action,p_data)
$$;
revoke all on all functions in schema sc_invites_private from public,anon,authenticated,service_role;
grant usage on schema sc_invites_private to anon;
grant execute on function sc_invites_private.sc_backend(text,text,jsonb) to anon;
grant execute on function sc_invites_private.sc_user_lock(uuid),sc_invites_private.sc_spend(uuid,text,integer) to service_role;
revoke all on function public.sc_invites_backend(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.sc_invites_backend(text,text,jsonb) to anon;
commit;
