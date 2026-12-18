-- Draft: review and create a versioned migration with Supabase CLI before deploying.
-- All billing writes are service-role only. No customer data or card details are stored.
begin;
create table public.sc_assinaturas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  dev_mode boolean not null,
  product_id text not null,
  cycle text not null check (cycle in ('MONTHLY', 'ANNUALLY')),
  amount integer not null check (amount >= 100),
  status text not null default 'PENDING' check (status in ('PENDING','ACTIVE','CANCELLED','CLOSED')),
  checkout_id text unique,
  checkout_url text,
  provider_subscription_id text unique,
  provider_customer_id text,
  access_until timestamptz,
  provider_updated_at timestamptz,
  created_at timestamptz not null default now()
);
create index sc_assinaturas_user_idx on public.sc_assinaturas(user_id, dev_mode, created_at desc);
create unique index sc_assinaturas_one_open on public.sc_assinaturas(user_id, dev_mode)
  where status in ('PENDING', 'ACTIVE');
alter table public.sc_assinaturas enable row level security;
revoke all on public.sc_assinaturas from public, anon, authenticated;
grant select, insert, update on public.sc_assinaturas to service_role;

create table public.sc_assinatura_eventos (
  event_id text primary key,
  assinatura_id uuid not null references public.sc_assinaturas(id) on delete restrict,
  event_type text not null,
  received_at timestamptz not null default now()
);
alter table public.sc_assinatura_eventos enable row level security;
revoke all on public.sc_assinatura_eventos from public, anon, authenticated;
grant select, insert on public.sc_assinatura_eventos to service_role;

-- One checkout in progress per user/environment. Concurrent calls reuse the same externalId.
create function public.sc_reservar_assinatura(
  p_user uuid, p_dev boolean, p_product text, p_cycle text, p_amount integer
) returns public.sc_assinaturas
language plpgsql security invoker set search_path = '' as $$
declare v_row public.sc_assinaturas;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text || ':' || p_dev::text, 0));
  select * into v_row from public.sc_assinaturas
    where user_id = p_user and dev_mode = p_dev
      and (status in ('PENDING','ACTIVE') or (status = 'CANCELLED' and access_until > now()))
    order by created_at desc limit 1;
  if found then return v_row; end if;
  insert into public.sc_assinaturas(user_id, dev_mode, product_id, cycle, amount)
    values(p_user, p_dev, p_product, p_cycle, p_amount) returning * into v_row;
  return v_row;
end; $$;
revoke all on function public.sc_reservar_assinatura(uuid,boolean,text,text,integer) from public, anon, authenticated;
grant execute on function public.sc_reservar_assinatura(uuid,boolean,text,text,integer) to service_role;

-- Atomically record delivery and transition; older or duplicated events cannot restore access.
create function public.sc_aplicar_evento_assinatura(
  p_id uuid, p_event_id text, p_event_type text, p_dev boolean,
  p_checkout text, p_subscription text, p_customer text,
  p_updated_at timestamptz, p_status text, p_access_until timestamptz
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare v_row public.sc_assinaturas;
begin
  select * into v_row from public.sc_assinaturas where id = p_id and dev_mode = p_dev for update;
  if not found then return false; end if;
  if (v_row.checkout_id is not null and v_row.checkout_id <> p_checkout)
    or (v_row.provider_subscription_id is not null and v_row.provider_subscription_id <> p_subscription)
    or (v_row.provider_customer_id is not null and v_row.provider_customer_id <> p_customer)
    then raise exception 'Provider identifier mismatch'; end if;
  insert into public.sc_assinatura_eventos(event_id, assinatura_id, event_type)
    values(p_event_id, p_id, p_event_type) on conflict (event_id) do nothing;
  if not found then return false; end if;
  if v_row.status = 'CANCELLED' or v_row.status = 'CLOSED'
     or (v_row.provider_updated_at is not null and v_row.provider_updated_at > p_updated_at)
     then return false; end if;
  update public.sc_assinaturas
    set checkout_id = p_checkout, provider_subscription_id = p_subscription,
        provider_customer_id = p_customer, provider_updated_at = p_updated_at,
        status = p_status, access_until = p_access_until
    where id = p_id;
  return true;
end; $$;
revoke all on function public.sc_aplicar_evento_assinatura(uuid,text,text,boolean,text,text,text,timestamptz,text,timestamptz) from public, anon, authenticated;
grant execute on function public.sc_aplicar_evento_assinatura(uuid,text,text,boolean,text,text,text,timestamptz,text,timestamptz) to service_role;
commit;
