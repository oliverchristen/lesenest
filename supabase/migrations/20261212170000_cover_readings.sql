-- Limits how often a user can have a cover read by the AI fallback (it costs money per photo).
-- Only the security definer function below touches the table; nothing else may read or write it.

create table if not exists public.cover_readings (
  user_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now()
);
create index if not exists cover_readings_user_time on public.cover_readings (user_id, read_at);
alter table public.cover_readings enable row level security;
revoke all on public.cover_readings from public, anon, authenticated;

-- Records one reading for the caller and says whether it is within the daily limit.
create or replace function public.claim_cover_reading(daily_limit int default 30) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  used int;
begin
  if caller is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.cover_readings where read_at < now() - interval '2 days';
  select count(*) into used from public.cover_readings where user_id = caller and read_at > now() - interval '1 day';
  if used >= daily_limit then
    return false;
  end if;
  insert into public.cover_readings (user_id) values (caller);
  return true;
end;
$$;

revoke execute on function public.claim_cover_reading(int) from public, anon;
grant execute on function public.claim_cover_reading(int) to authenticated;
