-- Waitlist for signup.html. Run once in the Supabase SQL editor.
-- The public site can add a row and nothing else. Read the list in the
-- Supabase dashboard (Table Editor > waitlist).

create table if not exists public.waitlist (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  first_name text not null check (char_length(first_name) between 1 and 80),
  email      text not null unique check (char_length(email) <= 254 and email like '%_@_%'),
  role       text check (char_length(role) <= 60),
  plan       text check (plan in ('solo', 'small', 'group', 'enterprise'))
);

alter table public.waitlist enable row level security;

revoke all on public.waitlist from anon, authenticated;
grant insert (first_name, email, role, plan) on public.waitlist to anon, authenticated;

drop policy if exists "waitlist: anyone can join" on public.waitlist;
create policy "waitlist: anyone can join"
  on public.waitlist for insert to anon, authenticated
  with check (true);
