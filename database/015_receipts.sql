set local search_path=pg_catalog,pm;
-- A row exists only if the original transaction committed. No response bodies,
-- names, notes, program links, credentials or financial values go in this table.
create table pm.save_receipts(
 org_id uuid not null,
 actor uuid not null,
 id uuid not null,
 checksum text not null check(length(checksum)=64),
 targets uuid[] not null check(cardinality(targets) between 1 and 128),
 submitted_at timestamptz not null default now(),
 primary key(org_id,actor,id),
 foreign key(org_id,actor) references pm.members(org_id,id)
);
create index purge_save_receipts on pm.save_receipts(submitted_at);
select pm.protect('save_receipts',false,false);
grant select,insert(org_id,actor,id,checksum,targets) on pm.save_receipts to pm_runtime;
create policy own_commits on pm.save_receipts for select to pm_runtime using(org_id=pm.org() and actor=pm.actor());
create policy commit_record on pm.save_receipts for insert to pm_runtime with check(org_id=pm.org() and actor=pm.actor());
