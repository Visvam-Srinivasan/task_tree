-- TaskTree schema. Paste into Supabase -> SQL Editor -> Run.

create table if not exists public.chapters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null,
  color       text not null default '#6366f1',
  position    double precision not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.tasks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chapter_id   uuid not null references public.chapters (id) on delete cascade,
  -- Deleting a task deletes all of its subtasks, recursively.
  parent_id    uuid references public.tasks (id) on delete cascade,
  kind         text not null default 'task',
  repeat_interval text,
  title        text not null default '',
  description  text not null default '',
  urgent       boolean not null default false,
  important    boolean not null default false,
  deadline     date,
  completed_at timestamptz,
  archived_at  timestamptz,
  position     double precision not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.tasks add column if not exists kind text not null default 'task';
alter table public.tasks add column if not exists repeat_interval text;

create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null default '',
  body        jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists tasks_chapter_id_idx on public.tasks (chapter_id);
create index if not exists tasks_parent_id_idx  on public.tasks (parent_id);
create index if not exists tasks_user_id_idx    on public.tasks (user_id);
create index if not exists chapters_user_id_idx on public.chapters (user_id);
create index if not exists notes_user_id_idx    on public.notes (user_id);

-- Row Level Security: each signed-in user sees and changes only their own rows.
alter table public.chapters enable row level security;
alter table public.tasks    enable row level security;
alter table public.notes    enable row level security;

drop policy if exists "own chapters" on public.chapters;
create policy "own chapters" on public.chapters
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "own tasks" on public.tasks;
create policy "own tasks" on public.tasks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "own notes" on public.notes;
create policy "own notes" on public.notes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Make sure the API roles can reach the tables (RLS still applies).
grant select, insert, update, delete on public.chapters, public.tasks, public.notes to authenticated;
grant select on public.chapters to anon;  -- only used by the keep-alive ping; RLS returns 0 rows
