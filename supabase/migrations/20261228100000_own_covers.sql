-- The reader's own photos of covers, for books without one in the catalogues. Only the reader sees them.
-- library_books.book ->> 'ownCover' names the photo a book shows. Safe to run again.

create table if not exists public.own_covers (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) <= 64),
  -- A data: URL with the photo, shrunk by the app to at most 1024 px.
  image text not null check (image like 'data:image/jpeg;base64,%' and length(image) <= 1000000),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.own_covers enable row level security;

drop policy if exists "Own cover photos" on public.own_covers;
create policy "Own cover photos" on public.own_covers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.own_covers from anon;
grant select, insert, update, delete on public.own_covers to authenticated;

-- A photo goes when its book leaves the library or shows another photo, whichever device did that.
create or replace function public.drop_unused_own_cover() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.own_covers where user_id = old.user_id and id = old.book ->> 'ownCover';
  return null;
end;
$$;

create or replace trigger library_books_cover_removed after delete on public.library_books
  for each row when (old.book ->> 'ownCover' is not null)
  execute function public.drop_unused_own_cover();

create or replace trigger library_books_cover_changed after update on public.library_books
  for each row when (old.book ->> 'ownCover' is not null and old.book ->> 'ownCover' is distinct from new.book ->> 'ownCover')
  execute function public.drop_unused_own_cover();
