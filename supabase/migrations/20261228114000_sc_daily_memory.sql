-- The edge function reserves a single generation per local day before calling AI.
create table public.sc_daily_memories (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  note_id uuid not null references public.sc_notas(id) on delete cascade,
  related_id uuid references public.sc_notas(id) on delete cascade,
  locale text not null check (locale in ('pt-BR','en-US')),
  reserved_at timestamptz not null default now(),
  versions text not null,
  context text,
  question text,
  useful boolean,
  primary key (user_id, day)
);
create index sc_daily_memory_note on public.sc_daily_memories(note_id);
create index sc_daily_memory_related on public.sc_daily_memories(related_id);
alter table public.sc_daily_memories enable row level security;
revoke all on public.sc_daily_memories from public, anon, authenticated;
grant select, insert, update, delete on public.sc_daily_memories to service_role;
