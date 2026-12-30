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
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td style="padding:24px 40px;"><table role="presentation" cellpadding="0" cellspacing="0" align="left"><tr><td style="padding-right:10px;"><img src="https://cypressmind.com/assets/landing/email-tree.png" width="17" height="44" alt="" style="display:block;border:0;"></td><td style="font-family:Georgia,serif;font-size:20px;color:#1C2B1E;">Cypress Mind</td></tr></table></td></tr>
<tr><td><img src="https://cypressmind.com/assets/landing/email-willowmere.jpg" width="600" alt="A stone mill beside a stream in the village of Willowmere" style="display:block;width:100%;height:auto;border:0;"></td></tr>
<tr><td style="padding:32px 40px 0;"><h1 style="margin:0;font-family:Georgia,serif;font-weight:normal;color:#1C2B1E;font-size:32px;line-height:1.25;">Congratulations, you're on the list!</h1></td></tr>
<tr><td style="padding:18px 40px 8px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#3F4A44;"><p style="margin:0 0 16px;">{{hi}}</p><p style="margin:0 0 16px;">Thanks for joining the Cypress Mind waitlist. We're building a world where clients can visit places like Willowmere, meet the villagers, and find it a little easier to talk about hard things.</p><p style="margin:0 0 16px;">Want a first taste? These three pages are yours to print and use in your next session.</p></td></tr>
<tr><td style="padding:0 40px;"><a href="https://cypressmind.com/assets/landing/cypress-mind-free-sample.pdf"><img src="https://cypressmind.com/assets/landing/email-pages.jpg" width="520" alt="The three free printable pages" style="display:block;width:100%;height:auto;border:0;border-radius:8px;"></a></td></tr>
<tr><td style="padding:24px 40px 0;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="top" style="padding:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#3F4A44;"><strong style="color:#1C2B1E;">Four character cards</strong><br>Ask a client which one feels most like them.</td></tr><tr><td valign="top" style="padding:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#3F4A44;"><strong style="color:#1C2B1E;">Eight story prompts</strong><br>Start a conversation without starting with "How do you feel?"</td></tr><tr><td valign="top" style="padding:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#3F4A44;"><strong style="color:#1C2B1E;">A boundaries worksheet</strong><br>Practice what to say yes and no to.</td></tr></table></td></tr>
<tr><td style="padding:10px 40px 0;"><table role="presentation" cellpadding="0" cellspacing="0" align="left"><tr><td bgcolor="#355E3B" style="border-radius:6px;"><a href="https://cypressmind.com/assets/landing/cypress-mind-free-sample.pdf" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">Print your pages</a></td></tr></table></td></tr>
<tr><td style="padding:28px 40px 36px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#3F4A44;"><p style="margin:0 0 16px;">Cypress Mind is invite-only for now. We'll email you when there's a place for you. Questions? Just reply, and please leave out any client information.</p><p style="margin:0 0 0px;">Growing together,<br>Cypress Mind</p></td></tr>
</table>
<p style="max-width:520px;margin:20px auto 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#5B665F;">You're getting this because this address joined the waitlist at cypressmind.com. Not you, or want to come off the list? Just reply.<br>Autumn Blaze LLC, Fort Worth, TX</p>
</td></tr></table>
</body></html>$html$, '{{hi}}', v_hi);

  v_text := replace($txt${{hi}}

Congratulations, you're on the list!

Thanks for joining the Cypress Mind waitlist. We're building a world where clients can visit places like Willowmere, meet the villagers, and find it a little easier to talk about hard things.

Want a first taste? These three pages are yours to print and use in your next session.

- Four character cards: ask a client which one feels most like them.
- Eight story prompts: start a conversation without starting with "How do you feel?"
- A boundaries worksheet: practice what to say yes and no to.

Print your pages: https://cypressmind.com/assets/landing/cypress-mind-free-sample.pdf

Cypress Mind is invite-only for now. We'll email you when there's a place for you. Questions? Just reply, and please leave out any client information.

Growing together,
Cypress Mind

You're getting this because this address joined the waitlist at cypressmind.com. Not you, or want to come off the list? Just reply.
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
