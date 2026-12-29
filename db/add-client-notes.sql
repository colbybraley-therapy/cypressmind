-- Clinical notes and outside work, kept in the database instead of as plain
-- text in the browser.
--
-- Each therapist reads and writes only their own, only for their own clients,
-- and only after their second sign-in step. No client or visitor has access.
-- Deleting a client deletes that client's notes and outside work.
--
-- Run once in the Supabase SQL editor BEFORE deploying the pages that use it,
-- and after add-account-safety.sql. Safe to run again. Deletes no records.

begin;

create table if not exists public.client_notes (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.clients (id) on delete cascade,
  therapist_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('note', 'homework')),
  body         text not null,
  due          date,
  done         boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists client_notes_client on public.client_notes (client_id, kind, created_at);

alter table public.client_notes enable row level security;
revoke all on public.client_notes from public, anon, authenticated;
grant select, delete on public.client_notes to authenticated;
grant insert (id, client_id, kind, body, due, done, created_at) on public.client_notes to authenticated;
grant update (done) on public.client_notes to authenticated;

drop policy if exists "therapist keeps own client notes" on public.client_notes;
create policy "therapist keeps own client notes" on public.client_notes
  for all to authenticated
  using (therapist_id = auth.uid() and (select public.therapist_status()) = 'ok')
  with check (therapist_id = auth.uid() and (select public.therapist_status()) = 'ok'
    and exists (select 1 from public.clients c
                 where c.id = client_id and c.user_id::text = auth.uid()::text));

-- The email each client uses for the journal, also kept in the browser before
alter table public.clients add column if not exists journal_email text;

commit;
