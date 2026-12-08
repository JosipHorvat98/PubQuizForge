-- file: supabase/migrations/007_download_tracking.sql
-- Evidence trail: how often a buyer actually downloaded (refund / chargeback
-- decisions). Run in Supabase Dashboard -> SQL Editor.

alter table public.downloads
  add column if not exists download_count      integer not null default 0,
  add column if not exists first_downloaded_at timestamptz,
  add column if not exists last_downloaded_at  timestamptz;
