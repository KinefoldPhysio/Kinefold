set local search_path=pg_catalog,pm;
-- Hide an explicitly imported Google event in its owner's overlay. Reception sees only the booking.
create table pm.google_imports(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,practitioner uuid not null,
 appointment_id uuid not null unique,patient_id uuid not null,calendar uuid not null,event_id text not null,
 unique(calendar,event_id),
 foreign key(org_id,practitioner,calendar) references pm.google_calendars(org_id,practitioner,id) on delete cascade,
 foreign key(org_id,appointment_id,patient_id,practitioner) references pm.appointments(org_id,id,patient_id,practitioner) on delete cascade
);
select pm.protect('google_imports',true,false);
grant select,insert on pm.google_imports to pm_runtime;
create policy own_imports on pm.google_imports to pm_runtime using(org_id=pm.org() and practitioner=pm.actor() and pm.treat(patient_id));
create function pm.detach_google_import() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.practitioner<>old.practitioner then
   delete from pm.google_imports where appointment_id=old.id;
 end if;
 return new;
end $$;
revoke all on function pm.detach_google_import() from public;
create trigger detach_google before update on pm.appointments for each row execute function pm.detach_google_import();
