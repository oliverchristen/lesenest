-- Lets a signed-in user delete their own account.
-- Deleting the auth user cascades to library_books and shelves (foreign keys with on delete cascade).
-- Runs with the owner's rights because the browser may not touch auth.users directly;
-- it can only ever delete the caller's own row.

create or replace function public.delete_own_account() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = caller;
end;
$$;

revoke execute on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
