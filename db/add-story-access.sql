-- Story access: lets the client pages (adventure/, Willowmere, Finn) work
-- without an account and without opening any table to the public.
--
-- Each session gets a long random client_key. The client pages call the
-- story_* functions below with that key. Every function checks the key and
-- only ever touches that one session and its client.
--
--   * A key works while the session is open, for up to 12 hours.
--   * The 6-character code can be exchanged for the key once, within 2 hours.
--   * Ending the session turns the key off.
--
-- Run once in the Supabase SQL editor, after lock-open-data.sql and BEFORE
-- deploying the pages that use it. Safe to run again. Deletes no records.

begin;

alter table public.sessions
  add column if not exists client_key uuid not null default gen_random_uuid();
create unique index if not exists sessions_client_key on public.sessions (client_key);

-- Client pages no longer touch these tables directly
revoke all on public.sessions, public.session_responses, public.activities,
              public.quest_sessions, public.quest_encounters, public.wheel_sessions
  from anon;

-- Therapists save results to their own sessions while signed in
drop policy if exists "Insert responses for active sessions" on public.session_responses;
drop policy if exists "therapist adds responses to own sessions" on public.session_responses;
create policy "therapist adds responses to own sessions" on public.session_responses
  for insert to authenticated with check (exists (
    select 1 from public.sessions s
    where s.id = session_responses.session_id
      and s.client_id = session_responses.client_id
      and s.therapist_id = auth.uid()));

-- Internal: the open session for a key, or an error. Not callable by pages.
create or replace function public.story_session(p_key uuid)
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare v public.sessions;
begin
  select * into v from public.sessions s
   where s.client_key = p_key
     and s.status in ('waiting', 'active')
     and s.created_at > now() - interval '12 hours';
  if not found then
    raise exception 'session_closed' using errcode = 'P0001';
  end if;
  return v;
end $$;

-- Exchange the 6-character code for the session key. Works once per code.
create or replace function public.story_join(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.sessions;
begin
  if p_code is null or length(trim(p_code)) <> 6 then return null; end if;
  update public.sessions s set status = 'active'
   where s.id = (select x.id from public.sessions x
                  where x.code = upper(trim(p_code)) and x.status = 'waiting'
                    and x.created_at > now() - interval '2 hours'
                  order by x.created_at desc limit 1 for update)
  returning * into v;
  if not found then return null; end if;
  return jsonb_build_object('key', v.client_key);
end $$;

-- Everything a client page needs to draw itself, and nothing else.
-- to_jsonb(...)->>'column' keeps this working if an optional column is absent.
create or replace function public.story_state(p_key uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.sessions := public.story_session(p_key);
begin
  if v.status = 'waiting' then
    update public.sessions s set status = 'active' where s.id = v.id;
  end if;
  return jsonb_build_object(
    'activity_type', v.activity_type,
    'character', (
      select to_jsonb(r)->'response_data' from public.session_responses r
       where r.client_id = v.client_id and r.step_index = -1
       order by to_jsonb(r)->>'created_at' desc nulls last limit 1),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', a.name, 'activity_type', a.activity_type,
               'activity_icon', to_jsonb(a)->>'activity_icon')
             order by a.created_at)
        from public.activities a
       where a.client_id = v.client_id and a.done is not true), '[]'::jsonb),
    'encounters', coalesce((
      select jsonb_agg(jsonb_build_object(
               'npc_id', q.npc_id, 'choice_index', q.choice_index,
               'choice_label', q.choice_label)
             order by to_jsonb(q)->>'created_at')
        from public.quest_encounters q
        join public.sessions s on s.id::text = q.session_id::text
       where s.client_id = v.client_id
         and s.activity_type = 'willowmere_boundaries'), '[]'::jsonb));
end $$;

-- Lets the hub notice when the therapist ends the session.
create or replace function public.story_is_open(p_key uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sessions s
    where s.client_key = p_key and s.status in ('waiting', 'active')
      and s.created_at > now() - interval '12 hours');
$$;

-- Save an answer. step -1 is the character, -2 is XP, 0 and up are activities.
create or replace function public.story_save_response(p_key uuid, p_step int, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.sessions := public.story_session(p_key);
begin
  if p_step is null or p_step < -2 or p_step > 1000 or p_data is null
     or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 20000 then
    raise exception 'invalid_response' using errcode = '22023';
  end if;
  insert into public.session_responses
    (session_id, client_id, activity_type, step_index, response_data)
  values (v.id, v.client_id,
          case when p_step = -2 then 'xp_update' else v.activity_type end,
          p_step, p_data);
  if p_step >= 0 then
    begin
      update public.sessions s set client_step = p_step where s.id = v.id;
    exception when undefined_column then null;  -- prompts just don't advance
    end;
  end if;
end $$;

-- Save one Willowmere choice.
create or replace function public.story_save_encounter(
  p_key uuid, p_npc_id text, p_choice int, p_details jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.sessions := public.story_session(p_key);
begin
  if p_npc_id is null
     or p_npc_id not in ('ember','maren','kids','pip','voss','wren','finn','lira')
     or p_choice is null or p_choice not between 0 and 2 then
    raise exception 'invalid_encounter' using errcode = '22023';
  end if;
  insert into public.quest_sessions (id, status) values (v.id, 'active')
    on conflict (id) do nothing;
  insert into public.quest_encounters
    (session_id, npc_id, npc_name, location, boundary_type,
     choice_index, choice_label, choice_text, reaction)
  values (v.id, p_npc_id,
     left(p_details->>'npc_name', 80),      left(p_details->>'location', 80),
     left(p_details->>'boundary_type', 80), p_choice,
     left(p_details->>'choice_label', 80),  left(p_details->>'choice_text', 500),
     left(p_details->>'reaction', 500));
end $$;

-- Mark Willowmere finished. Quietly does nothing if the session has ended.
create or replace function public.story_complete(p_key uuid)
returns void language sql security definer set search_path = '' as $$
  update public.quest_sessions q set status = 'complete', completed_at = now()
    from public.sessions s
   where s.id::text = q.id::text and s.client_key = p_key
     and s.status in ('waiting', 'active')
     and s.created_at > now() - interval '12 hours';
$$;

revoke execute on function public.story_session(uuid) from public, anon, authenticated;
revoke execute on function
  public.story_join(text), public.story_state(uuid), public.story_is_open(uuid),
  public.story_save_response(uuid, int, jsonb),
  public.story_save_encounter(uuid, text, int, jsonb), public.story_complete(uuid)
  from public;
grant execute on function
  public.story_join(text), public.story_state(uuid), public.story_is_open(uuid),
  public.story_save_response(uuid, int, jsonb),
  public.story_save_encounter(uuid, text, int, jsonb), public.story_complete(uuid)
  to anon, authenticated;

commit;
