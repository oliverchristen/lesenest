-- Short texts about books, written by Claude in the Edge Function book-text (service role). Safe to run again.

-- One row per title, author and language; text is null when the model does not know the book.
-- Holds nothing about readers. Everyone may read the texts, only the function writes them.
create table if not exists public.book_texts (
  key text primary key,
  text text,
  model text not null,
  created_at timestamptz not null default now()
);

alter table public.book_texts enable row level security;

drop policy if exists "Readable by everyone" on public.book_texts;
create policy "Readable by everyone" on public.book_texts for select to anon, authenticated using (true);

revoke all on public.book_texts from public, anon, authenticated;
grant select on public.book_texts to anon, authenticated;
grant select, insert, update on public.book_texts to service_role;

-- Limits how many new texts are written a day (each costs money), per reader and for all readers together.
-- Deleting an account keeps its rows without the user, so new accounts cannot reset the overall limit.
create table if not exists public.book_text_requests (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  requested_at timestamptz not null default now()
);
create index if not exists book_text_requests_time on public.book_text_requests (requested_at);
alter table public.book_text_requests enable row level security;
revoke all on public.book_text_requests from public, anon, authenticated;

-- Records one request and says whether it is within both limits. For the service role only: it takes the limits as arguments.
create or replace function public.claim_book_text(caller uuid, reader_limit int, total_limit int) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  by_reader int;
  by_all int;
begin
  -- One claim at a time, so parallel requests cannot slip past the limits.
  perform pg_advisory_xact_lock(hashtext('claim_book_text'));
  delete from public.book_text_requests where requested_at < now() - interval '2 days';
  select count(*) filter (where user_id = caller), count(*) into by_reader, by_all
    from public.book_text_requests where requested_at > now() - interval '1 day';
  if by_reader >= reader_limit or by_all >= total_limit then
    return false;
  end if;
  insert into public.book_text_requests (user_id) values (caller);
  return true;
end;
$$;

revoke execute on function public.claim_book_text(uuid, int, int) from public, anon, authenticated;
grant execute on function public.claim_book_text(uuid, int, int) to service_role;
