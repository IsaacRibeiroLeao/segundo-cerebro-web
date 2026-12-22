-- Second Brain beta feedback: private storage and narrowly scoped RPCs.
create schema sc_feedback_private;
revoke all on schema sc_feedback_private from public, anon, authenticated;
create table sc_feedback_private.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  kind text not null check (kind in ('suggestion','bug','support','privacy','billing')),
  subject text not null check (char_length(subject) between 3 and 100),
  message text not null check (char_length(message) between 10 and 2000),
  allow_contact boolean not null default false,
  status text not null default 'new' check (status in ('new','reviewing','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, request_id)
);
alter table sc_feedback_private.reports enable row level security;
revoke all on sc_feedback_private.reports from public, anon, authenticated;
create index sc_reports_user_created on sc_feedback_private.reports (user_id, created_at desc);
create index sc_reports_status_created on sc_feedback_private.reports (status, created_at desc, id desc);
create index sc_reports_created on sc_feedback_private.reports (created_at desc, id desc);

create function public.sc_submit_feedback(p_request_id uuid, p_kind text, p_subject text, p_message text, p_allow_contact boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  existing sc_feedback_private.reports%rowtype;
  report_id uuid;
begin
  if sc_admin_private.live_session() is null then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if p_request_id is null or p_kind is null or p_kind not in ('suggestion','bug','support','privacy','billing') or
    p_subject is null or char_length(btrim(p_subject)) not between 3 and 100 or
    p_message is null or char_length(btrim(p_message)) not between 10 and 2000 or p_allow_contact is null then
    raise exception 'Invalid report' using errcode='22023';
  end if;
  -- Serialize submissions for one account, even under concurrent retries.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 859123));
  select * into existing from sc_feedback_private.reports r where r.user_id=uid and r.request_id=p_request_id;
  if found then
    if (existing.kind,existing.subject,existing.message,existing.allow_contact) is distinct from
       (p_kind,btrim(p_subject),btrim(p_message),p_allow_contact) then
      raise exception 'Request conflict' using errcode='22023';
    end if;
    return existing.id;
  end if;
  if (select count(*) from sc_feedback_private.reports r where r.user_id=uid and r.created_at>now()-interval '1 day') >= 10 then
    raise exception 'Daily feedback limit reached' using errcode='54000';
  end if;
  insert into sc_feedback_private.reports(user_id, request_id, kind, subject, message, allow_contact)
    values(uid,p_request_id,p_kind,btrim(p_subject),btrim(p_message),p_allow_contact)
    returning id into report_id;
  return report_id;
end
$$;
revoke all on function public.sc_submit_feedback(uuid,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.sc_submit_feedback(uuid,text,text,text,boolean) to authenticated;

create function public.sc_my_feedback()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if sc_admin_private.live_session() is null then raise exception 'Access denied' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc)
    from (select id,kind,subject,status,created_at,updated_at from sc_feedback_private.reports
      where user_id=auth.uid() order by created_at desc,id desc limit 30) r), '[]'::jsonb);
end
$$;
revoke all on function public.sc_my_feedback() from public, anon, authenticated;
grant execute on function public.sc_my_feedback() to authenticated;

create function public.sc_admin_feedback(p_status text, p_kind text, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if sc_admin_private.access_state() is distinct from 'granted' then raise exception 'Access denied' using errcode='42501'; end if;
  if p_status is null or p_status not in ('all','new','reviewing','resolved') or
     p_kind is null or p_kind not in ('all','suggestion','bug','support','privacy','billing') or
     p_offset is null or p_offset<0 or p_offset>100000 then raise exception 'Invalid filter' using errcode='22023'; end if;
  return jsonb_build_object(
    'counts',(select jsonb_build_object('new',count(*) filter(where status='new'),
      'reviewing',count(*) filter(where status='reviewing'),'resolved',count(*) filter(where status='resolved'))
      from sc_feedback_private.reports),
    'total',(select count(*) from sc_feedback_private.reports r where (p_status='all' or r.status=p_status) and (p_kind='all' or r.kind=p_kind)),
    'items',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc)
      from (select f.id,f.kind,f.subject,f.message,f.status,f.created_at,f.updated_at,
        case when f.allow_contact then u.email else null end as email,
        f.allow_contact
        from sc_feedback_private.reports f join auth.users u on u.id=f.user_id
        where (p_status='all' or f.status=p_status) and (p_kind='all' or f.kind=p_kind)
        order by f.created_at desc,f.id desc offset p_offset limit 20) r), '[]'::jsonb));
end
$$;
revoke all on function public.sc_admin_feedback(text,text,integer) from public, anon, authenticated;
grant execute on function public.sc_admin_feedback(text,text,integer) to authenticated;

create function public.sc_admin_update_feedback(p_id uuid, p_status text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if sc_admin_private.access_state() is distinct from 'granted' then raise exception 'Access denied' using errcode='42501'; end if;
  if p_status is null or p_status not in ('new','reviewing','resolved') then raise exception 'Invalid status' using errcode='22023'; end if;
  update sc_feedback_private.reports set status=p_status,updated_at=now() where id=p_id and status is distinct from p_status;
  return exists(select 1 from sc_feedback_private.reports where id=p_id and status=p_status);
end
$$;
revoke all on function public.sc_admin_update_feedback(uuid,text) from public, anon, authenticated;
grant execute on function public.sc_admin_update_feedback(uuid,text) to authenticated;
