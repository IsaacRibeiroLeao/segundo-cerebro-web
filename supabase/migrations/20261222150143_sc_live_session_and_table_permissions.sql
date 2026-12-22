-- Second Brain only: keep the existing per-owner and consent policies.
create schema if not exists sc_session_api_private;
revoke all on schema sc_session_api_private from public, anon, authenticated;
grant usage on schema sc_session_api_private to authenticated;

create or replace function sc_session_api_private.is_active()
returns boolean language sql stable security definer set search_path = ''
as $$ select sc_admin_private.live_session() is not null $$;
revoke all on function sc_session_api_private.is_active() from public, anon, authenticated;
grant execute on function sc_session_api_private.is_active() to authenticated;

create or replace function public.sc_session_active()
returns boolean language sql stable security invoker set search_path = ''
as $$ select sc_session_api_private.is_active() $$;
revoke all on function public.sc_session_active() from public, anon, authenticated;
grant execute on function public.sc_session_active() to authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'sc_billing_usage','sc_conexoes','sc_grifos','sc_leitura',
    'sc_mapa_posicoes','sc_nota_refs','sc_notas','sc_perfil','sc_reflexoes',
    'sc_revisoes','sc_subscription_payments','sc_subscriptions'
  ] loop
    execute format('revoke all privileges on table public.%I from public, anon', t);
    execute format('create policy sc_active_session on public.%I as restrictive for all to authenticated using ((select sc_session_api_private.is_active())) with check ((select sc_session_api_private.is_active()))', t);
  end loop;
end $$;

create index if not exists sc_reflexoes_user_id_idx on public.sc_reflexoes(user_id);
create index if not exists sc_subscription_payments_reference_idx on public.sc_subscription_payments(reference);
notify pgrst, 'reload schema';
