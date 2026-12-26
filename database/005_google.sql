set local search_path=pg_catalog,pm;
-- Only the server role may read OAuth secrets, PKCE verifier or browser state.
create table pm.google_states(
 id uuid primary key default gen_random_uuid(), org_id uuid not null, practitioner uuid not null,
 start_hash text unique, state_hash text unique, browser_hash text, verifier text,
 allow_write boolean not null, native boolean not null default false, expires_at timestamptz not null,
 foreign key(org_id,practitioner) references pm.members(org_id,id)
);
create index google_state_expiry on pm.google_states(expires_at);
create table pm.google_accounts(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,practitioner uuid not null,
 principal text not null, allow_write boolean not null default false, secret text not null,
 updated_at timestamptz not null default now(),
 foreign key(org_id,practitioner) references pm.members(org_id,id),
 unique(org_id,practitioner,id), unique(practitioner,principal)
);
create table pm.google_calendars(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,practitioner uuid not null,
 account_id uuid not null,calendar_id text not null,name text not null,role text not null,
 color text not null default '#49668E',visible boolean not null default false,
 available boolean not null default true,updated_at timestamptz not null default now(),
 foreign key(org_id,practitioner,account_id) references pm.google_accounts(org_id,practitioner,id) on delete cascade,
 unique(org_id,practitioner,id),unique(account_id,calendar_id)
);
create index google_visible on pm.google_calendars(practitioner,visible);
create table pm.google_bindings(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,practitioner uuid not null,
 appointment_id uuid not null unique,calendar uuid not null,event_id text not null,
 managed boolean not null,etag text, synced_start timestamptz,synced_end timestamptz,
 status text not null default 'queued' check(status in ('synced','queued','retry','review','closed')),
 issue text, attempt int not null default 0, next_at timestamptz not null default now(), lease uuid,
 updated_at timestamptz not null default now(),
 unique(calendar,event_id),
 foreign key(org_id,practitioner,calendar) references pm.google_calendars(org_id,practitioner,id) on delete cascade,
 foreign key(org_id,appointment_id) references pm.appointments(org_id,id) on delete cascade
);
create index google_pending on pm.google_bindings(next_at) where status in ('queued','retry','synced');
select pm.protect('google_states',false,false);
select pm.protect('google_accounts');
select pm.protect('google_calendars');
select pm.protect('google_bindings');
grant select(id,practitioner,principal,allow_write,updated_at) on pm.google_accounts to pm_runtime;
grant select,update(visible) on pm.google_calendars to pm_runtime;
grant select,insert,delete on pm.google_bindings to pm_runtime;
create policy own_google_account on pm.google_accounts for select to pm_runtime using(org_id=pm.org() and practitioner=pm.actor() and pm.clinical());
create policy own_calendars on pm.google_calendars to pm_runtime using(org_id=pm.org() and practitioner=pm.actor() and pm.clinical());
create policy own_sync on pm.google_bindings to pm_runtime using(org_id=pm.org() and practitioner=pm.actor() and pm.clinical())
 with check (org_id=pm.org() and practitioner=pm.actor() and pm.clinical() and exists(
  select from pm.appointments a where a.id=appointment_id and a.practitioner=pm.actor() and a.patient_id is not null and pm.treat(a.patient_id)
 ) and exists(select from pm.google_calendars c join pm.google_accounts g on g.id=c.account_id where c.id=calendar and c.available and g.allow_write and c.role in ('writer','owner')));
-- Retain local intent even during an outage. A reassignment must not leak future visits to the old clinician.
create function pm.queue_sync() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.practitioner<>old.practitioner then
   delete from pm.google_bindings where appointment_id=new.id;
 elsif (new.starts_at,new.ends_at,new.status='cancelled') is distinct from (old.starts_at,old.ends_at,old.status='cancelled') then
   update pm.google_bindings set status='queued',next_at=case when lease is null then now() else next_at end,attempt=0 where appointment_id=new.id and status not in ('review','closed');
 end if;
 return null;
end $$;
revoke all on function pm.queue_sync() from public;
create trigger queue_sync after update on pm.appointments for each row execute function pm.queue_sync();
