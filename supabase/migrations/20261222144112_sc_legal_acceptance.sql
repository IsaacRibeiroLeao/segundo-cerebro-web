create schema sc_legal_private;
revoke all on schema sc_legal_private from public, anon, authenticated;
create table sc_legal_private.release (
  singleton boolean primary key default true check(singleton),
  version text not null,
  enforce boolean not null default false
);
insert into sc_legal_private.release(version) values ('2026-12-22.1');

create table sc_legal_private.acceptances (
  user_id uuid not null references auth.users(id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key(user_id, version)
);
create table sc_legal_private.consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  version text not null,
  purpose text not null check(purpose in ('study','ai')),
  enabled boolean not null,
  created_at timestamptz not null default now()
);
create index sc_consent_latest on sc_legal_private.consent_events(user_id,version,purpose,id desc);
alter table sc_legal_private.release enable row level security;
alter table sc_legal_private.acceptances enable row level security;
alter table sc_legal_private.consent_events enable row level security;
revoke all on all tables in schema sc_legal_private from public,anon,authenticated;
revoke all on all sequences in schema sc_legal_private from public,anon,authenticated;

create function sc_legal_private.has_consent(p_uid uuid,p_version text,p_purpose text)
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce((select enabled from sc_legal_private.consent_events
    where user_id=p_uid and version=p_version and purpose=p_purpose order by id desc limit 1),false)
$$;
revoke all on function sc_legal_private.has_consent(uuid,text,text) from public,anon,authenticated;

create function public.sc_legal_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v text; accepted_at timestamptz; study boolean; ai boolean;
begin
  if sc_admin_private.live_session() is null then raise exception 'Access denied' using errcode='42501'; end if;
  select version into v from sc_legal_private.release where singleton;
  select a.accepted_at into accepted_at from sc_legal_private.acceptances a where a.user_id=auth.uid() and a.version=v;
  study:=sc_legal_private.has_consent(auth.uid(),v,'study');
  ai:=study and sc_legal_private.has_consent(auth.uid(),v,'ai');
  return jsonb_build_object('accepted',accepted_at is not null,'study',study,'ai',ai,'version',v,'accepted_at',accepted_at);
end
$$;
revoke all on function public.sc_legal_state() from public,anon,authenticated;
grant execute on function public.sc_legal_state() to authenticated;

-- A single immutable receipt per account and document version. Privacy is
-- acknowledged; specific, revocable consents are recorded separately.
create function public.sc_accept_legal(p_version text,p_accept boolean,p_adult boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v text;
begin
  if sc_admin_private.live_session() is null then raise exception 'Access denied' using errcode='42501'; end if;
  select version into v from sc_legal_private.release where singleton;
  if p_version is distinct from v or p_accept is distinct from true or p_adult is distinct from true
    then raise exception 'Invalid legal acceptance' using errcode='22023'; end if;
  insert into sc_legal_private.acceptances(user_id,version) values(auth.uid(),v) on conflict do nothing;
  return public.sc_legal_state();
end
$$;
revoke all on function public.sc_accept_legal(text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.sc_accept_legal(text,boolean,boolean) to authenticated;

create function public.sc_set_legal_consent(p_version text,p_purpose text,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v text; uid uuid:=auth.uid();
begin
  if sc_admin_private.live_session() is null then raise exception 'Access denied' using errcode='42501'; end if;
  select version into v from sc_legal_private.release where singleton;
  if p_version is distinct from v or p_purpose is null or p_purpose not in ('study','ai') or p_enabled is null then
    raise exception 'Invalid consent' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,912679));
  if not exists(select 1 from sc_legal_private.acceptances a where a.user_id=uid and a.version=v)
    then raise exception 'Accept the terms first' using errcode='42501'; end if;
  if p_enabled and p_purpose='ai' and not sc_legal_private.has_consent(uid,v,'study') then
    raise exception 'Study consent required' using errcode='22023';
  end if;
  if p_enabled is distinct from sc_legal_private.has_consent(uid,v,p_purpose) then
    insert into sc_legal_private.consent_events(user_id,version,purpose,enabled) values(uid,v,p_purpose,p_enabled);
  end if;
  if p_purpose='study' and not p_enabled and sc_legal_private.has_consent(uid,v,'ai') then
    insert into sc_legal_private.consent_events(user_id,version,purpose,enabled) values(uid,v,'ai',false);
  end if;
  return public.sc_legal_state();
end
$$;
revoke all on function public.sc_set_legal_consent(text,text,boolean) from public,anon,authenticated;
grant execute on function public.sc_set_legal_consent(text,text,boolean) to authenticated;

create function public.sc_legal_can_store()
returns boolean language plpgsql stable security definer set search_path='' as $$
declare v text; active boolean;
begin
  if sc_admin_private.live_session() is null then return false; end if;
  select version,enforce into v,active from sc_legal_private.release where singleton;
  return not active or (exists(select 1 from sc_legal_private.acceptances a where a.user_id=auth.uid() and a.version=v)
    and sc_legal_private.has_consent(auth.uid(),v,'study'));
end
$$;
revoke all on function public.sc_legal_can_store() from public,anon,authenticated;
grant execute on function public.sc_legal_can_store() to authenticated;

create function public.sc_legal_can_use_ai()
returns boolean language plpgsql stable security definer set search_path='' as $$
declare v text; active boolean;
begin
  if sc_admin_private.live_session() is null then return false; end if;
  select version,enforce into v,active from sc_legal_private.release where singleton;
  return not active or (exists(select 1 from sc_legal_private.acceptances a where a.user_id=auth.uid() and a.version=v)
    and sc_legal_private.has_consent(auth.uid(),v,'study') and sc_legal_private.has_consent(auth.uid(),v,'ai'));
end
$$;
revoke all on function public.sc_legal_can_use_ai() from public,anon,authenticated;
grant execute on function public.sc_legal_can_use_ai() to authenticated;

-- Restrictive policies are ANDed with existing row ownership policies.
-- Read, export and deletion stay available after consent withdrawal.
do $$
declare tbl text;
begin
  foreach tbl in array array['sc_notas','sc_nota_refs','sc_conexoes','sc_reflexoes','sc_revisoes','sc_grifos','sc_leitura','sc_mapa_posicoes']
  loop
    execute format('create policy sc_legal_insert on public.%I as restrictive for insert to authenticated with check ((select public.sc_legal_can_store()))',tbl);
    execute format('create policy sc_legal_update on public.%I as restrictive for update to authenticated using (true) with check ((select public.sc_legal_can_store()))',tbl);
  end loop;
end $$;
