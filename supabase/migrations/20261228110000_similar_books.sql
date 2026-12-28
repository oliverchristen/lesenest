-- Books like another one, picked by Claude in the Edge Function similar-books (service role). Safe to run again.

-- One row per title, author and language; books is null when the model does not know the book.
-- Holds nothing about readers. Everyone may read the picks, only the function writes them.
create table if not exists public.similar_books (
  key text primary key,
  books jsonb,
  model text not null,
  created_at timestamptz not null default now()
);

alter table public.similar_books enable row level security;

drop policy if exists "Readable by everyone" on public.similar_books;
create policy "Readable by everyone" on public.similar_books for select to anon, authenticated using (true);

revoke all on public.similar_books from public, anon, authenticated;
grant select on public.similar_books to anon, authenticated;
grant select, insert, update on public.similar_books to service_role;

-- Limits how many new picks are made a day (each costs money), per reader and for all readers together.
-- Deleting an account keeps its rows without the user, so new accounts cannot reset the overall limit.
create table if not exists public.similar_book_requests (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  requested_at timestamptz not null default now()
);
create index if not exists similar_book_requests_time on public.similar_book_requests (requested_at);
alter table public.similar_book_requests enable row level security;
revoke all on public.similar_book_requests from public, anon, authenticated;

-- Records one request and says whether it is within both limits. For the service role only: it takes the limits as arguments.
create or replace function public.claim_similar_books(caller uuid, reader_limit int, total_limit int) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  by_reader int;
  by_all int;
begin
  -- One claim at a time, so parallel requests cannot slip past the limits.
  perform pg_advisory_xact_lock(hashtext('claim_similar_books'));
  delete from public.similar_book_requests where requested_at < now() - interval '2 days';
  select count(*) filter (where user_id = caller), count(*) into by_reader, by_all
    from public.similar_book_requests where requested_at > now() - interval '1 day';
  if by_reader >= reader_limit or by_all >= total_limit then
    return false;
  end if;
  insert into public.similar_book_requests (user_id) values (caller);
  return true;
end;
$$;

revoke execute on function public.claim_similar_books(uuid, int, int) from public, anon, authenticated;
grant execute on function public.claim_similar_books(uuid, int, int) to service_role;
