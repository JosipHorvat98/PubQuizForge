-- file: supabase/migrations/006_newsletter_double_optin.sql
-- Double opt-in for the newsletter. Run in Supabase Dashboard -> SQL Editor.

alter table public.newsletter_subscribers
  add column if not exists confirmed_at        timestamptz,
  add column if not exists confirmation_token  text,
  add column if not exists confirmation_sent_at timestamptz;

create index if not exists newsletter_subscribers_confirmation_token_idx
  on public.newsletter_subscribers (confirmation_token);

-- Existing opt-ins were collected with clear consent, so treat them as
-- confirmed to avoid cutting off the current list.
update public.newsletter_subscribers
  set confirmed_at = created_at
  where confirmed_at is null;
