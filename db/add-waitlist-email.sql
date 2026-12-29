-- Sends a welcome email, through Resend, to each person who joins the waitlist.
--
-- Before running this:
--   1. cypressmind.com is a verified domain in Resend.
--   2. A Resend key with "Sending access" is saved in Supabase Vault under the
--      name resend_api_key. Never put the key in this file or on the website.
--   3. The pictures in assets/landing/email-*.* are on the live site.
--
-- Run once in the Supabase SQL editor, after add-waitlist.sql. Safe to run
-- again. It emails nobody who is already on the list, and deletes nothing.
--
-- The email is only requested here; Resend's own Emails page shows whether it
-- arrived. waitlist.welcome_requested_at stays empty for anyone who was not
-- sent one. A failure here never stops someone from joining.
--
-- To turn the email off:
--   drop trigger if exists waitlist_welcome on public.waitlist;

create extension if not exists pg_net with schema extensions;

begin;

-- The public can't set this: their insert permission names its columns
alter table public.waitlist add column if not exists welcome_requested_at timestamptz;

create or replace function public.send_waitlist_welcome()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  v_key  text;
  v_name text := trim(new.first_name);
  v_hi   text;
  v_html text;
  v_text text;
begin
  -- One plain address only, and never a second email to the same one
  if new.email !~ '^[^[:space:]<>,;:"()@]+@[^[:space:]<>,;:"()@]+\.[^[:space:]<>,;:"()@.]+$'
     or exists (select 1 from public.waitlist w
                 where lower(w.email) = lower(new.email) and w.welcome_requested_at is not null) then
    return null;
  end if;

  -- The form is public, so stay under Resend's free limit of 100 a day
  if (select count(*) from public.waitlist
       where welcome_requested_at > now() - interval '24 hours') >= 80 then
    return null;
  end if;

  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'resend_api_key';
  if v_key is null then return null; end if;

  -- Use the name only if it looks like one, so that nobody can put a link or a
  -- message of their own into an email from Cypress Mind
  v_hi := case when char_length(v_name) <= 30
                and v_name ~ '^[[:alpha:]]+(([ ''’-]|\. )[[:alpha:]]+)*\.?$'
               then 'Hi ' || v_name || ',' else 'Hi there,' end;

  v_html := replace($html$<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>You're on the Cypress Mind waitlist</title></head>
<body style="margin:0;padding:0;background:#EEF3F0;">
<div style="display:none;max-height:0;overflow:hidden;">Your three free printable pages are inside.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF3F0;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;">
<tr><td align="center" style="padding:36px 32px 0;">
<img src="https://cypressmind.com/assets/landing/email-tree.png" width="31" height="80" alt="" style="display:block;border:0;">
<p style="margin:10px 0 0;font-family:Georgia,serif;font-size:20px;color:#1C2B1E;">Cypress Mind</p>
<h1 style="margin:24px 0 0;font-family:Georgia,serif;font-weight:normal;font-size:32px;line-height:1.25;color:#1C2B1E;">Congratulations, you're on the list!</h1>
</td></tr>
<tr><td style="padding:24px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#3F4A44;">
<p style="margin:0 0 16px;">{{hi}}</p>
<p style="margin:0 0 16px;">Thank you for joining the Cypress Mind waitlist. You're one of the first to hear about a new way to help kids and teens, ages 6 to 17, talk about feelings through characters and stories.</p>
<p style="margin:0 0 24px;">You don't have to wait to try some of it. Here are three free pages to print for your office: four character cards, eight story prompts and a boundaries worksheet.</p>
</td></tr>
<tr><td align="center" style="padding:0 32px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#355E3B" style="border-radius:6px;">
<a href="https://cypressmind.com/assets/landing/cypress-mind-free-sample.pdf" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">Get your free pages</a>
</td></tr></table>
<p style="margin:10px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#5B665F;">PDF, 3 pages. Made with help from AI.</p>
</td></tr>
<tr><td style="padding:28px 32px 0;"><a href="https://cypressmind.com/characters.html"><img src="https://cypressmind.com/assets/landing/email-characters.jpg" width="536" alt="The Scout, the Weaver, the Warden and the Dreamer" style="display:block;width:100%;height:auto;border:0;border-radius:8px;"></a></td></tr>
<tr><td style="padding:24px 32px 36px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#3F4A44;">
<p style="margin:0 0 16px;"><strong style="color:#1C2B1E;">What happens next?</strong> Cypress Mind is invite-only for now. We'll email you when there's a place for you to try it.</p>
<p style="margin:0 0 16px;">Have a question, or an idea for something your clients would love? Just reply to this email. Please don't include any client information.</p>
<p style="margin:0;">Growing together,<br>Cypress Mind</p>
</td></tr></table>
<p style="max-width:536px;margin:20px auto 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#5B665F;">You're getting this because this address joined the waitlist at cypressmind.com. If that wasn't you, or you'd like to be taken off the list, reply and tell us.<br>Autumn Blaze LLC, Fort Worth, TX</p>
</td></tr></table>
</body></html>$html$, '{{hi}}', v_hi);

  v_text := replace($txt${{hi}}

Congratulations, you're on the list!

Thank you for joining the Cypress Mind waitlist. You're one of the first to hear about a new way to help kids and teens, ages 6 to 17, talk about feelings through characters and stories.

You don't have to wait to try some of it. Here are three free pages to print for your office: four character cards, eight story prompts and a boundaries worksheet. (PDF, made with help from AI.)
https://cypressmind.com/assets/landing/cypress-mind-free-sample.pdf

What happens next? Cypress Mind is invite-only for now. We'll email you when there's a place for you to try it.

Have a question, or an idea for something your clients would love? Just reply to this email. Please don't include any client information.

Growing together,
Cypress Mind

You're getting this because this address joined the waitlist at cypressmind.com. If that wasn't you, or you'd like to be taken off the list, reply and tell us.
Autumn Blaze LLC, Fort Worth, TX$txt$, '{{hi}}', v_hi);

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || trim(v_key),
      'Content-Type', 'application/json',
      'Idempotency-Key', 'waitlist-welcome-' || new.id),
    body := jsonb_build_object(
      'from', 'Cypress Mind <hello@cypressmind.com>',
      'to', jsonb_build_array(new.email),
      'reply_to', 'hello@cypressmind.com',
      'subject', 'Congratulations, you''re on the Cypress Mind waitlist!',
      'html', v_html,
      'text', v_text),
    timeout_milliseconds := 10000);

  update public.waitlist set welcome_requested_at = now() where id = new.id;
  return null;
exception when others then
  raise warning 'waitlist welcome email not requested: %', sqlerrm;
  return null;
end $fn$;

revoke execute on function public.send_waitlist_welcome() from public, anon, authenticated;

drop trigger if exists waitlist_welcome on public.waitlist;
create trigger waitlist_welcome after insert on public.waitlist
  for each row execute function public.send_waitlist_welcome();

commit;
