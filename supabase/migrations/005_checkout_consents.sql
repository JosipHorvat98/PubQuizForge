-- file: supabase/migrations/005_checkout_consents.sql
-- Evidence trail for the digital-content withdrawal waiver shown at checkout.
-- Run in Supabase Dashboard -> SQL Editor.

create table if not exists public.checkout_consents (
  id              uuid primary key default gen_random_uuid(),
  session_id      text unique,
  email           text,
  user_id         uuid,
  kind            text,
  consent_version text not null,
  accepted_at     timestamptz not null default now(),
  ip              text,
  user_agent      text
);

alter table public.checkout_consents enable row level security;

-- Only the server (service role) reads/writes this table; no public access.
