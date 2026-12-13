-- Lets the weekly Edge Function check-series (service role) read libraries and write what it finds.
-- New Supabase projects no longer grant tables to service_role by themselves. Safe to run again.

grant select on public.library_books to service_role;
grant select, insert, update on public.series_news to service_role;
grant select, delete on public.push_subscriptions to service_role;
grant select, insert, update on public.series_lookups to service_role;
