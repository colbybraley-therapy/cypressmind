-- ONE-TIME CLEAN-UP. THIS DELETES RECORDS AND CANNOT BE UNDONE.
--
-- Before add-client-deletion.sql, deleting a client left some records behind.
-- This removes only records whose client or session no longer exists, plus
-- Wheel spins over a day old that were never saved to a client. Nothing that
-- belongs to a client still on your list, active or past, is touched.
--
-- It ends with a list of how many records were removed from each table.

with
gone_sessions as (
  delete from public.sessions s
   where s.client_id is not null and not exists (select 1 from public.clients c where c.id = s.client_id)
  returning s.id),
kept_sessions as (
  select s.id::text as id, s.code from public.sessions s
   where s.client_id is null or exists (select 1 from public.clients c where c.id = s.client_id)),
encounters as (
  delete from public.quest_encounters q
   where not exists (select 1 from kept_sessions k where k.id = q.session_id::text) returning 1),
quests as (
  delete from public.quest_sessions q
   where not exists (select 1 from kept_sessions k where k.id = q.id::text) returning 1),
responses as (
  delete from public.session_responses r
   where not exists (select 1 from kept_sessions k where k.id = r.session_id::text) returning 1),
summaries as (
  delete from public.session_summaries r
   where not exists (select 1 from kept_sessions k where k.id = r.session_id::text) returning 1),
gone_activities as (
  delete from public.activities a
   where a.client_id is not null and not exists (select 1 from public.clients c where c.id = a.client_id)
  returning a.id),
gone_scores as (
  delete from public.scores s
   where not exists (select 1 from public.activities a join public.clients c on c.id = a.client_id
                      where a.id = s.activity_id) returning 1),
wheels as (
  delete from public.wheel_sessions w
   where w.started_at < now() - interval '1 day'
     and not exists (select 1 from kept_sessions k where k.code = w.session_code) returning 1)
          select 'sessions' as removed_from, count(*) from gone_sessions
union all select 'story choices', count(*) from encounters
union all select 'story records', count(*) from quests
union all select 'session answers', count(*) from responses
union all select 'session summaries', count(*) from summaries
union all select 'activities', count(*) from gone_activities
union all select 'scores', count(*) from gone_scores
union all select 'wheel spins', count(*) from wheels;
