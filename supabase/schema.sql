-- FitCheck database. Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again. Row Level Security makes sure each user sees only their own data.

create table if not exists public.profiles (
  user_id     uuid primary key default auth.uid() references auth.users on delete cascade,
  resume_text text not null default '',
  file_name   text,
  updated_at  timestamptz not null default now()
);

create table if not exists public.analyses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  job_title    text not null default '',
  company      text not null default '',
  jd_text      text not null,
  source_url   text,
  report       jsonb not null,
  rewrite      text,
  cover_letter text,
  created_at   timestamptz not null default now()
);

create table if not exists public.jobs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  company      text not null default '',
  job_title    text not null default '',
  source       text not null default '',
  link         text not null default '',
  date_applied date,
  location     text not null default '',
  status       text not null default 'Applied',
  response     text not null default 'No response',
  stage        text not null default 'None',
  contact      text not null default '',
  notes        text not null default '',
  created_at   timestamptz not null default now()
);

create index if not exists analyses_user_idx on public.analyses (user_id, created_at desc);
create index if not exists jobs_user_idx on public.jobs (user_id, date_applied desc);

alter table public.profiles enable row level security;
alter table public.analyses enable row level security;
alter table public.jobs     enable row level security;

drop policy if exists "own profile"  on public.profiles;
drop policy if exists "own analyses" on public.analyses;
drop policy if exists "own jobs"     on public.jobs;

create policy "own profile"  on public.profiles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own analyses" on public.analyses for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own jobs"     on public.jobs     for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
