-- Emails the site's owner, through Resend, when someone joins the waitlist.
--
-- Run once in the Supabase SQL editor, after add-waitlist-email.sql. Safe to
-- run again. It changes nothing about the welcome email, and deletes nothing.
--
-- The address for the alerts is kept in Supabase Vault as waitlist_alert_email,
-- not in this file. Set or change it there, or with:
--   select vault.create_secret('you@example.com', 'waitlist_alert_email');
--
-- To turn the alerts off:
--   drop trigger if exists waitlist_alert on public.waitlist;

begin;

-- The public can't set this: their insert permission names its columns
alter table public.waitlist add column if not exists alert_requested_at timestamptz;

create or replace function public.send_waitlist_alert()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  v_key    text;
  v_to     text;
  v_today  int;
  v_total  int;
  v_name   text := trim(regexp_replace(new.first_name, '[[:cntrl:][:space:]]+', ' ', 'g'));
  v_text   text;
  c_max    constant int := 15;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'resend_api_key';
  select decrypted_secret into v_to from vault.decrypted_secrets where name = 'waitlist_alert_email';
  if v_key is null or v_to is null then return null; end if;

  -- With the 80 welcome emails, this stays under Resend's free 100 a day
  select count(*) into v_today from public.waitlist
   where alert_requested_at > now() - interval '24 hours';
  if v_today >= c_max then return null; end if;

  select count(*) into v_total from public.waitlist;

  v_text := v_name || ' just joined the Cypress Mind waitlist.' || E'\n\n'
    || 'Email: ' || regexp_replace(new.email, '[[:cntrl:][:space:]]+', ' ', 'g') || E'\n'
    || 'Role: ' || coalesce(nullif(regexp_replace(new.role, '[[:cntrl:][:space:]]+', ' ', 'g'), ''), 'not given') || E'\n'
    || 'Plan they clicked: ' || coalesce(new.plan, 'none') || E'\n\n'
    || 'People on the list now: ' || v_total || E'\n'
    || 'See the list: https://supabase.com/dashboard/project/vfpxovpwwabisfjjqkpm/editor'
    || case when v_today = c_max - 1 then E'\n\n' || 'That is ' || c_max
         || ' alerts in 24 hours, so they pause for now. New people are still being saved to the list.'
       else '' end;

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || trim(v_key),
      'Content-Type', 'application/json',
      'Idempotency-Key', 'waitlist-alert-' || new.id),
    body := jsonb_build_object(
      'from', 'Cypress Mind <hello@cypressmind.com>',
      'to', jsonb_build_array(trim(v_to)),
      'subject', 'New on the waitlist: ' || v_name,
      'text', v_text),
    timeout_milliseconds := 10000);

  update public.waitlist set alert_requested_at = now() where id = new.id;
  return null;
exception when others then
  raise warning 'waitlist alert not requested: %', sqlerrm;
  return null;
end $fn$;

revoke execute on function public.send_waitlist_alert() from public, anon, authenticated;

drop trigger if exists waitlist_alert on public.waitlist;
create trigger waitlist_alert after insert on public.waitlist
  for each row execute function public.send_waitlist_alert();

commit;
