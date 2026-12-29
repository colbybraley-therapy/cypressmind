-- Closes the tables and journal lookups that were readable without permission.
-- Already run on the live database on 2026-12-29. Safe to run again.

begin;

-- Remove the rules that let everyone in
drop policy if exists "client_read_activities" on public.activities;
drop policy if exists "Therapist reads responses" on public.session_responses;
drop policy if exists "Client joins by code" on public.sessions;
drop policy if exists "Update waiting or active sessions" on public.sessions;
drop policy if exists "anon can read encounters" on public.quest_encounters;
drop policy if exists "anon can insert encounters" on public.quest_encounters;
drop policy if exists "insert_via_active_session" on public.quest_encounters;
drop policy if exists "anon can read sessions" on public.quest_sessions;
drop policy if exists "anon can insert sessions" on public.quest_sessions;
drop policy if exists "anon can update sessions" on public.quest_sessions;
drop policy if exists "Anon can insert session" on public.wheel_sessions;
drop policy if exists "Anon can update session" on public.wheel_sessions;

-- Let each therapist read results from their own sessions only
drop policy if exists "therapist reads own responses" on public.session_responses;
create policy "therapist reads own responses" on public.session_responses
  for select to authenticated using (exists (
    select 1 from public.sessions s
    where s.id = session_responses.session_id and s.therapist_id = auth.uid()));

drop policy if exists "therapist reads own encounters" on public.quest_encounters;
create policy "therapist reads own encounters" on public.quest_encounters
  for select to authenticated using (exists (
    select 1 from public.sessions s
    where s.id::text = quest_encounters.session_id::text and s.therapist_id = auth.uid()));

drop policy if exists "therapist reads own quests" on public.quest_sessions;
create policy "therapist reads own quests" on public.quest_sessions
  for select to authenticated using (exists (
    select 1 from public.sessions s
    where s.id::text = quest_sessions.id::text and s.therapist_id = auth.uid()));

-- Turn off the two journal lookups until they check who is asking
-- (add-journal-consent.sql later removes them for good)
do $$ begin
  if to_regprocedure('public.get_client_id_by_email(text)') is not null then
    revoke execute on function public.get_client_id_by_email(text) from public, anon, authenticated;
  end if;
  if to_regprocedure('public.get_journal_entries_for_client(text)') is not null then
    revoke execute on function public.get_journal_entries_for_client(text) from public, anon, authenticated;
  end if;
end $$;

commit;
