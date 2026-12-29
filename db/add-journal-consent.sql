-- Journal sharing: a therapist sees an entry only when BOTH are true:
--   1. the client accepted that therapist from their own journal, and
--   2. the client shared that entry.
-- Private entries return nothing at all: no text, mood words, dates or counts.
--
-- The client can stop sharing at any time. An invitation alone gives a
-- therapist nothing, and invitations made before this file need accepting.
--
-- Run once in the Supabase SQL editor BEFORE deploying the pages that use it.
-- Safe to run again. Deletes no records.

begin;

-- Set only by journal_accept / journal_disconnect below, never by a therapist
alter table public.therapist_clients
  add column if not exists consented_at timestamptz;

revoke all on public.therapist_clients from anon;
revoke insert, update on public.therapist_clients from authenticated;
grant insert (therapist_id, client_email, client_name)
  on public.therapist_clients to authenticated;

-- Therapists no longer read the journal table directly
drop policy if exists "therapists read client entries" on public.journal_entries;

-- The old lookups never checked who was asking
drop function if exists public.get_journal_entries_for_client(text);
drop function if exists public.get_client_id_by_email(text);

-- For the client: therapists who invited them, and whether they accepted.
create or replace function public.journal_connections()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'therapist_id', tc.therapist_id::text,
           'name', nullif(t.raw_user_meta_data->>'full_name', ''),
           'email', t.email,
           'connected', tc.consented_at is not null and tc.client_id::text = me.id::text)
         order by t.email), '[]'::jsonb)
    from auth.users me
    join public.therapist_clients tc on lower(trim(tc.client_email)) = lower(me.email)
    join auth.users t on t.id::text = tc.therapist_id::text
   where me.id = auth.uid() and me.email_confirmed_at is not null
     and t.id <> me.id;
$$;

-- For the client: let this therapist see entries I share. True if it worked.
create or replace function public.journal_accept(p_therapist_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.therapist_clients tc
     set client_id = me.id, accepted_at = now(), consented_at = now()
    from auth.users me
   where me.id = auth.uid() and me.email_confirmed_at is not null
     and lower(trim(tc.client_email)) = lower(me.email)
     and tc.therapist_id::text = p_therapist_id
     and tc.therapist_id::text <> me.id::text;
  return found;
end $$;

-- For the client: stop this therapist seeing anything.
create or replace function public.journal_disconnect(p_therapist_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.therapist_clients tc set consented_at = null
   where tc.client_id::text = auth.uid()::text
     and tc.therapist_id::text = p_therapist_id;
  return found;
end $$;

-- For the therapist: entries a connected client shared.
-- status is 'none' (not invited), 'invited' (not accepted) or 'connected'.
create or replace function public.journal_shared_entries(p_client_email text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v public.therapist_clients;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  select * into v from public.therapist_clients tc
   where tc.therapist_id::text = auth.uid()::text
     and lower(trim(tc.client_email)) = lower(trim(p_client_email))
   order by tc.consented_at desc nulls last limit 1;
  if not found then
    return jsonb_build_object('status', 'none', 'entries', '[]'::jsonb);
  end if;
  if v.consented_at is null or v.client_id is null then
    return jsonb_build_object('status', 'invited', 'entries', '[]'::jsonb);
  end if;
  return jsonb_build_object('status', 'connected', 'entries', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', je.id, 'created_at', je.created_at, 'mood_words', je.mood_words,
             'pathway', je.pathway, 'theme', je.theme, 'entry_text', je.entry_text,
             'flagged_for_session', je.flagged_for_session)
           order by je.created_at desc)
      from public.journal_entries je
     where je.client_id::text = v.client_id::text and je.shared is true), '[]'::jsonb));
end $$;

revoke execute on function
  public.journal_connections(), public.journal_accept(text),
  public.journal_disconnect(text), public.journal_shared_entries(text)
  from public, anon;
grant execute on function
  public.journal_connections(), public.journal_accept(text),
  public.journal_disconnect(text), public.journal_shared_entries(text)
  to authenticated;

commit;
