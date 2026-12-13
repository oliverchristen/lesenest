-- Lesenest: one library per account.
-- Every row belongs to the signed-in user; row level security keeps accounts apart.

create table if not exists public.shelves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  category text not null,
  custom_label text,
  auto boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.library_books (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  -- Catalogue data of the book (title, authors, cover, ...), as the app's Book type.
  book jsonb not null,
  shelf_id text,
  status text not null default 'none' check (status in ('none', 'read', 'reading', 'wantToRead')),
  pinned boolean not null default false,
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace trigger library_books_touch before update on public.library_books
  for each row execute function public.touch_updated_at();

alter table public.shelves enable row level security;
alter table public.library_books enable row level security;

drop policy if exists "Own shelves" on public.shelves;
create policy "Own shelves" on public.shelves
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Own books" on public.library_books;
create policy "Own books" on public.library_books
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- New Supabase projects no longer expose tables to the Data API automatically.
revoke all on public.shelves, public.library_books from anon;
grant select, insert, update, delete on public.shelves, public.library_books to authenticated;
