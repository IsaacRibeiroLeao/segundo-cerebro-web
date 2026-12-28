-- Retain stage 3 on existing dispatches and count it as the first reminder.
alter table sc_mail_private.dispatch drop constraint dispatch_stage_check;
alter table sc_mail_private.dispatch add constraint dispatch_stage_check check (stage in (2,3,7));

CREATE OR REPLACE FUNCTION sc_mail_private.worker(secret text, op text, job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare candidate record; result uuid;
begin
 if length(secret)<32 or not exists(select 1 from sc_mail_private.config where key_hash=sha256(convert_to(secret,'UTF8'))) then
   raise exception 'Access denied' using errcode='42501';
 end if;
 if op in ('sent','failed') then
   update sc_mail_private.dispatch set state=op,sent_at=case when op='sent' then now() end
   where id=job and state='claimed';
   return to_jsonb(found);
 end if;
 if op is distinct from 'claim' then raise exception 'Unknown operation'; end if;
 select s.*,u.email,stage.day_no into candidate
 from sc_mail_private.settings s join auth.users u on u.id=s.user_id
 cross join lateral (select case when s.last_seen<=now()-interval '7 days' then 7 else 2 end day_no) stage
 where s.enabled and u.deleted_at is null and not u.is_anonymous and u.email_confirmed_at is not null
   and (u.banned_until is null or u.banned_until<=now())
   and s.address_hash=sha256(convert_to(lower(u.email),'UTF8'))
   and s.last_seen<=now()-interval '48 hours' and s.last_seen>now()-interval '9 days'
   and not exists(select 1 from sc_mail_private.dispatch d where d.user_id=s.user_id and d.cycle=s.last_seen
     and (d.stage=stage.day_no or (stage.day_no=2 and d.stage=3) or d.claimed_at>now()-interval '24 hours'))
 order by s.last_seen limit 1 for update of s skip locked;
 if not found then return null; end if;
 insert into sc_mail_private.dispatch(user_id,cycle,stage,template,locale)
 values(candidate.user_id,candidate.last_seen,candidate.day_no,
   case when candidate.day_no=7 then 'hope'
        when exists(select 1 from public.sc_notas n where n.user_id=candidate.user_id) then 'pause'
        else 'first' end,candidate.locale)
 on conflict do nothing returning id into result;
 if result is null then return null; end if;
 return (select jsonb_build_object('id',id,'recipient',candidate.email,'token',candidate.stop_token,
   'locale',locale,'template',template) from sc_mail_private.dispatch where id=result);
end $function$;
