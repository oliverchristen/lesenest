-- New volumes of series a reader collects, found once a week by the Edge Function check-series,
-- and the devices that asked for a push message about them. Safe to run again.

-- One row per new volume and reader. The function inserts with the service role; the reader may only read
-- their rows and mark them seen or dismissed, so a volume is reported once and stays dismissed.
create table if not exists public.series_news (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  series_name text not null,
  -- Catalogue data of the new volume, as the app's Book type.
  book jsonb not null,
  found_at timestamptz not null default now(),
  seen_at timestamptz,
  dismissed_at timestamptz,
  primary key (user_id, id)
);

alter table public.series_news enable row level security;

drop policy if exists "Own series news" on public.series_news;
create policy "Own series news" on public.series_news
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Mark own series news" on public.series_news;
create policy "Mark own series news" on public.series_news
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.series_news from anon, authenticated;
grant select on public.series_news to authenticated;
grant update (seen_at, dismissed_at) on public.series_news to authenticated;

-- Web push: one row per device that switched push messages on. The endpoint is an address at the push
-- service of the device's browser (Google, Apple, Mozilla, Microsoft); p256dh and auth encrypt the message.
create table if not exists public.push_subscriptions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Own push subscriptions" on public.push_subscriptions;
create policy "Own push subscriptions" on public.push_subscriptions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Series looked up in the catalogues per book (by ISBN, or title and author), so the weekly run asks
-- the catalogues only about books it has not seen for a while. Holds no personal data; only the function reads it.
create table if not exists public.series_lookups (
  key text primary key,
  series_name text,
  volume int,
  checked_at timestamptz not null default now()
);

alter table public.series_lookups enable row level security;
revoke all on public.series_lookups from public, anon, authenticated;
