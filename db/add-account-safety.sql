-- Safer accounts:
--   1. Only listed therapists can use the therapist tables, and only after
--      their second sign-in step once they have set one up.
--   2. A new account can be created only for an email address that a listed
--      therapist has invited to the journal.
--
-- Run once in the Supabase SQL editor BEFORE deploying the pages that use it,
-- and BEFORE turning sign-ups back on. Safe to run again. Deletes no records.
-- Run it after add-journal-consent.sql; running that file again later would
-- undo part of this one, so run this one again too.
--
-- The invitation rule does nothing until it is chosen in Supabase:
--   Authentication > Auth Hooks > Before User Created > Postgres >
--   public.only_invited_accounts
--
-- To add a therapist: Authentication > Users > Create new user, then
--   insert into public.therapists (user_id)
--   select id from auth.users where email = 'their address';

begin;

create table if not exists public.therapists (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.therapists enable row level security;
revoke all on public.therapists from public, anon, authenticated;

-- First run only: everyone who already has a client list is a therapist
insert into public.therapists (user_id)
select distinct u.id from public.clients c join auth.users u on u.id::text = c.user_id::text
 where not exists (select 1 from public.therapists);

-- 'not_therapist', 'needs_setup' (no second step yet), 'needs_code' or 'ok'
create or replace function public.therapist_status()
returns text language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from public.therapists where user_id = auth.uid()) then 'not_therapist'
    when not exists (select 1 from auth.mfa_factors
                      where user_id = auth.uid() and status = 'verified') then 'needs_setup'
    when coalesce(auth.jwt()->>'aal', '') <> 'aal2' then 'needs_code'
    else 'ok' end;
$$;

-- 'needs_setup' is let through so that nobody is locked out by this file. The
-- dashboard asks for the second step to be set up before it opens.
create or replace function public.therapist_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.therapist_status() in ('ok', 'needs_setup');
$$;

revoke execute on function public.therapist_status(), public.therapist_allowed() from public, anon;
grant execute on function public.therapist_status(), public.therapist_allowed() to authenticated;

-- Restrictive: applies on top of each table's own rules, never instead of them
do $$ declare t text; begin
  foreach t in array array['clients', 'sessions', 'session_responses', 'session_summaries',
      'activities', 'scores', 'quest_sessions', 'quest_encounters', 'wheel_sessions',
      'therapist_clients'] loop
    execute format('drop policy if exists "verified therapists only" on public.%I', t);
    execute format('create policy "verified therapists only" on public.%I as restrictive
      for all to authenticated using ((select public.therapist_allowed()))
      with check ((select public.therapist_allowed()))', t);
  end loop;
end $$;

-- Same as add-journal-consent.sql, plus the therapist check
create or replace function public.journal_shared_entries(p_client_email text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v public.therapist_clients;
begin
  if auth.uid() is null or not public.therapist_allowed() then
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

-- Supabase asks this before it creates any account by email or Google.
-- (Accounts an administrator creates in the Supabase dashboard skip it.)
create or replace function public.only_invited_accounts(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_email text := lower(trim(coalesce(event->'user'->>'email', '')));
begin
  if v_email <> '' and exists (
    select 1 from public.therapist_clients tc
      join public.therapists t on t.user_id::text = tc.therapist_id::text
     where lower(trim(tc.client_email)) = v_email) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403, 'message', 'invitation_needed'));
end $$;
revoke execute on function public.only_invited_accounts(jsonb) from public, anon, authenticated;
grant execute on function public.only_invited_accounts(jsonb) to supabase_auth_admin;

commit;

-- Check this list: it should show only people who should have a dashboard.
select u.email as therapist_accounts
  from public.therapists t join auth.users u on u.id = t.user_id order by 1;
