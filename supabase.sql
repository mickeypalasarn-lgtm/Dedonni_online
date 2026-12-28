create table if not exists public.dd_store (key text primary key, value jsonb not null);
alter table public.dd_store enable row level security; -- no policies: only the secret key can access
grant all on table public.dd_store to service_role;
