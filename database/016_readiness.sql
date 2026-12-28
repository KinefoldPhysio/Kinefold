-- Keep the application release marker readable by its restricted worker role.
-- The table is private and contains migration names only, but RLS was enabled
-- without a worker policy in the Supabase project, making startup see zero rows.
alter table pm.versions enable row level security;
grant select(name) on pm.versions to pm_worker;
create policy migration_catalog_read on pm.versions
  for select to pm_worker using (true);
