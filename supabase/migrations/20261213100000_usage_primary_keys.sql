-- Gives the usage tables of the daily limits a primary key, so rows can also be edited or deleted
-- in the Supabase table editor (it refuses tables without one). Safe to run again.

alter table public.cover_readings add column if not exists id bigint generated always as identity primary key;
alter table public.suggestion_requests add column if not exists id bigint generated always as identity primary key;
