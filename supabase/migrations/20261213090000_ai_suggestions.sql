-- Limits how often a user can have books suggested by the AI (it costs money per request).
-- The app asks at most once a day; the limit leaves room for a few devices and retries.
-- Only the security definer function below touches the table; nothing else may read or write it.
-- Consent itself lives in the user's metadata (ai_suggestions), next to the UI language.

create table if not exists public.suggestion_requests (
  user_id uuid not null references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);
create index if not exists suggestion_requests_user_time on public.suggestion_requests (user_id, requested_at);
alter table public.suggestion_requests enable row level security;
revoke all on public.suggestion_requests from public, anon, authenticated;

-- Records one request for the caller and says whether it is within the daily limit.
create or replace function public.claim_suggestion_request(daily_limit int default 5) returns boolean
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
  delete from public.suggestion_requests where requested_at < now() - interval '2 days';
  select count(*) into used from public.suggestion_requests where user_id = caller and requested_at > now() - interval '1 day';
  if used >= daily_limit then
    return false;
  end if;
  insert into public.suggestion_requests (user_id) values (caller);
  return true;
end;
$$;

revoke execute on function public.claim_suggestion_request(int) from public, anon;
grant execute on function public.claim_suggestion_request(int) to authenticated;
