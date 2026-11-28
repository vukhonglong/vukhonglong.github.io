-- VKL staging importer permissions
-- Run in Supabase SQL Editor. Grants only the server-side service_role.
grant select, insert, update on table public.vkl_firestore_documents to service_role;
grant select, insert, update on table public.vkl_migration_runs to service_role;
grant usage, select on all sequences in schema public to service_role;
