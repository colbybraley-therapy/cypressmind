-- Deleting a client removes every record connected to them, all at once: if
-- any part fails, nothing is deleted and the dashboard says so.
--
-- One thing stays: the client's own journal. It belongs to the client's
-- account and may hold private entries the therapist was never shown. The
-- therapist's connection to it is removed.
--
-- Run once in the Supabase SQL editor BEFORE deploying the pages that use it,
-- after add-client-notes.sql. Safe to run again. Running it deletes nothing.

begin;

create or replace function public.delete_client(p_client_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_email text;
begin
  if public.therapist_status() is distinct from 'ok' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select lower(trim(journal_email)) into v_email from public.clients c
   where c.id = p_client_id and c.user_id::text = auth.uid()::text for update;
  if not found then
    raise exception 'client_not_found' using errcode = 'P0002';
  end if;

  delete from public.quest_encounters where session_id::text in
    (select id::text from public.sessions where client_id = p_client_id);
  delete from public.quest_sessions where id::text in
    (select id::text from public.sessions where client_id = p_client_id);
  -- Wheel rows carry only the session's code
  delete from public.wheel_sessions w
   where (w.therapist_id is null or w.therapist_id::text = auth.uid()::text)
     and w.session_code in (select code from public.sessions
                             where client_id = p_client_id and code <> '');
  delete from public.session_summaries where client_id = p_client_id
     or session_id::text in (select id::text from public.sessions where client_id = p_client_id);
  delete from public.session_responses where client_id = p_client_id
     or session_id in (select id from public.sessions where client_id = p_client_id);
  delete from public.sessions where client_id = p_client_id;
  delete from public.scores where activity_id in
    (select id from public.activities where client_id = p_client_id);
  delete from public.activities where client_id = p_client_id;
  delete from public.client_notes where client_id = p_client_id;
  -- The journal invitation and connection, unless another client uses that email
  delete from public.therapist_clients tc
   where tc.therapist_id::text = auth.uid()::text
     and lower(trim(tc.client_email)) = v_email
     and not exists (select 1 from public.clients c
                      where c.user_id::text = auth.uid()::text and c.id <> p_client_id
                        and lower(trim(c.journal_email)) = v_email);
  delete from public.clients where id = p_client_id;
end $$;

-- Which of these clients no longer exist, so that a browser can drop what it
-- still holds about them
create or replace function public.clients_gone(p_ids uuid[])
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(i), '{}') from unnest(p_ids) i
   where public.therapist_status() = 'ok'
     and not exists (select 1 from public.clients c where c.id = i);
$$;

revoke execute on function public.delete_client(uuid), public.clients_gone(uuid[]) from public, anon;
grant execute on function public.delete_client(uuid), public.clients_gone(uuid[]) to authenticated;

commit;
