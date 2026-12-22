-- Privileged helpers live in non-exposed schemas; public RPCs are security invoker.
-- Table schemas remain inaccessible to authenticated clients.
create schema sc_feedback_api_private;
revoke all on schema sc_feedback_api_private from public,anon,authenticated;
grant usage on schema sc_feedback_api_private to authenticated;
create schema sc_legal_api_private;
revoke all on schema sc_legal_api_private from public,anon,authenticated;
grant usage on schema sc_legal_api_private to authenticated;
alter function public.sc_submit_feedback(uuid,text,text,text,boolean) set schema sc_feedback_api_private;
revoke all on function sc_feedback_api_private.sc_submit_feedback(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function sc_feedback_api_private.sc_submit_feedback(uuid,text,text,text,boolean) to authenticated;
create function public.sc_submit_feedback(p_request_id uuid,p_kind text,p_subject text,p_message text,p_allow_contact boolean) returns uuid
  language sql security invoker set search_path='' as $$
    select sc_feedback_api_private.sc_submit_feedback(p_request_id,p_kind,p_subject,p_message,p_allow_contact)
  $$;
revoke all on function public.sc_submit_feedback(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.sc_submit_feedback(uuid,text,text,text,boolean) to authenticated;

alter function public.sc_my_feedback() set schema sc_feedback_api_private;
revoke all on function sc_feedback_api_private.sc_my_feedback() from public,anon,authenticated;
grant execute on function sc_feedback_api_private.sc_my_feedback() to authenticated;
create function public.sc_my_feedback() returns jsonb
  language sql stable security invoker set search_path='' as $$
    select sc_feedback_api_private.sc_my_feedback()
  $$;
revoke all on function public.sc_my_feedback() from public,anon,authenticated;
grant execute on function public.sc_my_feedback() to authenticated;

alter function public.sc_admin_feedback(text,text,integer) set schema sc_feedback_api_private;
revoke all on function sc_feedback_api_private.sc_admin_feedback(text,text,integer) from public,anon,authenticated;
grant execute on function sc_feedback_api_private.sc_admin_feedback(text,text,integer) to authenticated;
create function public.sc_admin_feedback(p_status text,p_kind text,p_offset integer) returns jsonb
  language sql stable security invoker set search_path='' as $$
    select sc_feedback_api_private.sc_admin_feedback(p_status,p_kind,p_offset)
  $$;
revoke all on function public.sc_admin_feedback(text,text,integer) from public,anon,authenticated;
grant execute on function public.sc_admin_feedback(text,text,integer) to authenticated;

alter function public.sc_admin_update_feedback(uuid,text) set schema sc_feedback_api_private;
revoke all on function sc_feedback_api_private.sc_admin_update_feedback(uuid,text) from public,anon,authenticated;
grant execute on function sc_feedback_api_private.sc_admin_update_feedback(uuid,text) to authenticated;
create function public.sc_admin_update_feedback(p_id uuid,p_status text) returns boolean
  language sql security invoker set search_path='' as $$
    select sc_feedback_api_private.sc_admin_update_feedback(p_id,p_status)
  $$;
revoke all on function public.sc_admin_update_feedback(uuid,text) from public,anon,authenticated;
grant execute on function public.sc_admin_update_feedback(uuid,text) to authenticated;

alter function public.sc_legal_state() set schema sc_legal_api_private;
revoke all on function sc_legal_api_private.sc_legal_state() from public,anon,authenticated;
grant execute on function sc_legal_api_private.sc_legal_state() to authenticated;
create function public.sc_legal_state() returns jsonb
  language sql stable security invoker set search_path='' as $$
    select sc_legal_api_private.sc_legal_state()
  $$;
revoke all on function public.sc_legal_state() from public,anon,authenticated;
grant execute on function public.sc_legal_state() to authenticated;

alter function public.sc_accept_legal(text,boolean,boolean) set schema sc_legal_api_private;
revoke all on function sc_legal_api_private.sc_accept_legal(text,boolean,boolean) from public,anon,authenticated;
grant execute on function sc_legal_api_private.sc_accept_legal(text,boolean,boolean) to authenticated;
create function public.sc_accept_legal(p_version text,p_accept boolean,p_adult boolean) returns jsonb
  language sql security invoker set search_path='' as $$
    select sc_legal_api_private.sc_accept_legal(p_version,p_accept,p_adult)
  $$;
revoke all on function public.sc_accept_legal(text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.sc_accept_legal(text,boolean,boolean) to authenticated;

alter function public.sc_set_legal_consent(text,text,boolean) set schema sc_legal_api_private;
revoke all on function sc_legal_api_private.sc_set_legal_consent(text,text,boolean) from public,anon,authenticated;
grant execute on function sc_legal_api_private.sc_set_legal_consent(text,text,boolean) to authenticated;
create function public.sc_set_legal_consent(p_version text,p_purpose text,p_enabled boolean) returns jsonb
  language sql security invoker set search_path='' as $$
    select sc_legal_api_private.sc_set_legal_consent(p_version,p_purpose,p_enabled)
  $$;
revoke all on function public.sc_set_legal_consent(text,text,boolean) from public,anon,authenticated;
grant execute on function public.sc_set_legal_consent(text,text,boolean) to authenticated;

alter function public.sc_legal_can_store() set schema sc_legal_api_private;
revoke all on function sc_legal_api_private.sc_legal_can_store() from public,anon,authenticated;
grant execute on function sc_legal_api_private.sc_legal_can_store() to authenticated;
create function public.sc_legal_can_store() returns boolean
  language sql stable security invoker set search_path='' as $$
    select sc_legal_api_private.sc_legal_can_store()
  $$;
revoke all on function public.sc_legal_can_store() from public,anon,authenticated;
grant execute on function public.sc_legal_can_store() to authenticated;

alter function public.sc_legal_can_use_ai() set schema sc_legal_api_private;
revoke all on function sc_legal_api_private.sc_legal_can_use_ai() from public,anon,authenticated;
grant execute on function sc_legal_api_private.sc_legal_can_use_ai() to authenticated;
create function public.sc_legal_can_use_ai() returns boolean
  language sql stable security invoker set search_path='' as $$
    select sc_legal_api_private.sc_legal_can_use_ai()
  $$;
revoke all on function public.sc_legal_can_use_ai() from public,anon,authenticated;
grant execute on function public.sc_legal_can_use_ai() to authenticated;

-- Activation: the release's UI and Edge Function must already be live.
update sc_legal_private.release set enforce=true where singleton and version='2026-12-22.1';
