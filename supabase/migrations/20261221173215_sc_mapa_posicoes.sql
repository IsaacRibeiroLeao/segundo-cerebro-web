-- Uma posição por nota. O par nulo registra a restauração do layout
-- para que navegadores antigos não reimportem posições já descartadas.
create table public.sc_mapa_posicoes (
  nota_id uuid primary key references public.sc_notas(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  x double precision,
  y double precision,
  constraint coordenadas_validas check (
    (x is null and y is null) or
    (x is not null and y is not null and abs(x) < 10000 and abs(y) < 10000)
  )
);

create index sc_mapa_posicoes_user_idx on public.sc_mapa_posicoes(user_id);
alter table public.sc_mapa_posicoes enable row level security;
revoke all on public.sc_mapa_posicoes from public, anon, authenticated;
grant select, insert, update on public.sc_mapa_posicoes to authenticated;

create policy sc_mapa_ler on public.sc_mapa_posicoes
  for select to authenticated using (user_id = (select auth.uid()));

create policy sc_mapa_inserir on public.sc_mapa_posicoes
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.sc_notas n
      where n.id = nota_id and n.user_id = (select auth.uid())
    )
  );

create policy sc_mapa_editar on public.sc_mapa_posicoes
  for update to authenticated using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.sc_notas n
      where n.id = nota_id and n.user_id = (select auth.uid())
    )
  );
