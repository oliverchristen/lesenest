-- Suggestions a reader dismissed in «For you»: never suggested again, also not by the AI.
-- Only the work key, title and author are kept. Safe to run again.

create table if not exists public.dismissed_suggestions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Normalised title and author surname (src/suggestions/taste.ts workKey), so other editions stay away too.
  key text not null,
  title text not null,
  author text not null default '',
  dismissed_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.dismissed_suggestions enable row level security;

drop policy if exists "Own dismissed suggestions" on public.dismissed_suggestions;
create policy "Own dismissed suggestions" on public.dismissed_suggestions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.dismissed_suggestions from anon;
grant select, insert, update, delete on public.dismissed_suggestions to authenticated;
