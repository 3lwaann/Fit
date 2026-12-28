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

-- Added later: the next follow-up date for a job. Safe to run again.
alter table public.jobs add column if not exists follow_up date;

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

-- LinkedIn outreach: the people you message. Safe to run again.
create table if not exists public.outreach (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  person      text not null default '',
  headline    text not null default '',
  company     text not null default '',
  profile_url text not null default '',
  goal        text not null default 'Referral',
  status      text not null default 'Sent',
  date_sent   date,
  follow_up   date,
  message     text not null default '',
  notes       text not null default '',
  photo       text not null default '',
  created_at  timestamptz not null default now()
);
alter table public.outreach add column if not exists photo text not null default '';
create index if not exists outreach_user_idx on public.outreach (user_id, date_sent desc);
alter table public.outreach enable row level security;
drop policy if exists "own outreach" on public.outreach;
create policy "own outreach" on public.outreach for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Masters applications: programs, deadlines and what is still missing. Safe to run again.
create table if not exists public.masters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  university  text not null default '',
  program     text not null default '',
  status      text not null default 'Shortlisted',
  deadline    date,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
alter table public.masters enable row level security;
drop policy if exists "own masters" on public.masters;
create policy "own masters" on public.masters for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ─── Admin ──────────────────────────────────────────────────────────────────
-- Admins can see the list of users on the /admin page. Nobody can read or change
-- this table through the app; you add admins yourself in the SQL Editor:
--   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

-- Returns every user for admins, and nothing for anyone else.
create or replace function public.admin_users()
returns table (
  id uuid,
  email text,
  signed_up timestamptz,
  last_sign_in timestamptz,
  confirmed boolean,
  jobs bigint,
  analyses bigint
)
language sql stable security definer set search_path = public
as $$
  select u.id, u.email::text, u.created_at, u.last_sign_in_at, u.email_confirmed_at is not null,
         (select count(*) from public.jobs j where j.user_id = u.id),
         (select count(*) from public.analyses a where a.user_id = u.id)
  from auth.users u
  where public.is_admin()
  order by u.created_at desc
$$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.admin_users() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_users() to authenticated;

-- ─── Resume files ───────────────────────────────────────────────────────────
-- Keeps the original PDF you upload so the Resume page can show it.
-- Each user can only read and write files in their own folder.

insert into storage.buckets (id, name, public)
values ('resumes', 'resumes', false)
on conflict (id) do nothing;

drop policy if exists "own resume files" on storage.objects;
create policy "own resume files" on storage.objects for all to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─── Company logos ──────────────────────────────────────────────────────────
-- Logos found once are saved here, so the app doesn't look them up again.
-- logo is a small image (data URL), or null when none was found (tried again later).

create table if not exists public.company_logos (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  key text not null,
  logo text check (logo is null or (logo like 'data:image/%' and length(logo) < 250000)),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.company_logos enable row level security;
drop policy if exists "own logos" on public.company_logos;
create policy "own logos" on public.company_logos for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─── Master Profile (optional) ──────────────────────────────────────────────
-- Extra skills, summaries, roles and projects that don't fit on a 1-page CV.
-- Everything is optional: an empty profile ({}) means tailoring uses only the resume.

create table if not exists public.master_profiles (
  user_id    uuid primary key default auth.uid() references auth.users on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.master_profiles enable row level security;
drop policy if exists "own master profile" on public.master_profiles;
create policy "own master profile" on public.master_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Which Master Profile items a tailored resume used (null when none). Optional.
alter table public.analyses add column if not exists bank_used jsonb;

-- ─── Sign-ins and devices ───────────────────────────────────────────────────
-- Shows you on the Admin page where your account is signed in, so you can spot
-- a device that isn't yours. Each user only sees their own sign-ins.

create table if not exists public.login_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  session_id uuid,
  device_id text,
  device text,
  user_agent text,
  ip text,
  city text,
  country text
);
create index if not exists login_events_user_time on public.login_events (user_id, created_at desc);
alter table public.login_events enable row level security;
drop policy if exists "own login events read" on public.login_events;
drop policy if exists "own login events add" on public.login_events;
create policy "own login events read" on public.login_events for select to authenticated using (auth.uid() = user_id);
create policy "own login events add" on public.login_events for insert to authenticated with check (auth.uid() = user_id);

-- Keep the history small: every new sign-in clears entries older than 2 days
-- (for everyone). No scheduled job needed.
create or replace function public.trim_login_events()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.login_events where created_at < now() - interval '2 days';
  return null;
end
$$;
drop trigger if exists trim_login_events on public.login_events;
create trigger trim_login_events after insert on public.login_events
  for each statement execute function public.trim_login_events();

-- Your devices that are signed in right now (from Supabase's own session list).
create or replace function public.my_sessions()
returns table (
  id uuid,
  created_at timestamptz,
  last_active timestamptz,
  user_agent text,
  ip text
)
language sql stable security definer set search_path = ''
as $$
  select s.id,
         s.created_at,
         greatest(s.updated_at, s.refreshed_at at time zone 'utc', s.created_at),
         s.user_agent::text,
         host(s.ip)::text
  from auth.sessions s
  where s.user_id = auth.uid()
    and (s.not_after is null or s.not_after > now())
  order by 3 desc
$$;

revoke all on function public.my_sessions() from public, anon;
grant execute on function public.my_sessions() to authenticated;

-- Names you give your devices on the Admin page ("My laptop", "Work PC").
create table if not exists public.device_names (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  device_key text not null,
  name text not null check (char_length(name) between 1 and 40),
  updated_at timestamptz not null default now(),
  primary key (user_id, device_key)
);
alter table public.device_names enable row level security;
drop policy if exists "own device names" on public.device_names;
create policy "own device names" on public.device_names for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
