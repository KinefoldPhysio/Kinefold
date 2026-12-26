set local search_path=pg_catalog,pm;
create table pm.visit_versions(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,
 patient_id uuid not null,visit_id uuid not null,content jsonb not null,
 replaced_at timestamptz not null default now(),replaced_by uuid not null,
 foreign key(org_id,patient_id) references pm.patients(org_id,id) on delete cascade,
 foreign key(org_id,visit_id) references pm.visits(org_id,id) on delete cascade
);
select pm.protect('visit_versions',false,false);
create index previous_visit on pm.visit_versions(org_id,visit_id,replaced_at desc);
grant select on pm.visit_versions to pm_runtime;
create policy previous_notes on pm.visit_versions for select to pm_runtime using(org_id=pm.org() and pm.treat(patient_id));

create function pm.amend_visit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if (new.org_id,new.patient_id,new.practitioner,new.id,new.appointment_id,new.calendar_id,new.event_id,new.created_at)
      is distinct from (old.org_id,old.patient_id,old.practitioner,old.id,old.appointment_id,old.calendar_id,old.event_id,old.created_at) or
      (old.status='complete' and new.status='draft') then
     raise exception 'Cannot revise visit identity' using errcode='42501';
   end if;
   if old.status='complete' then
     insert into pm.visit_versions(org_id,patient_id,visit_id,replaced_by,content)
       values(old.org_id,old.patient_id,old.id,pm.actor(),to_jsonb(old));
   end if;
   new.version=old.version+1;
 end if;
 if new.appointment_id is not null and not exists(
    select from pm.appointments a join pm.practices p on p.id=a.org_id
    where a.id=new.appointment_id and a.org_id=new.org_id and a.patient_id=new.patient_id
     and a.practitioner=new.practitioner and a.status not in ('cancelled','blocked','no_show')
     and (a.starts_at at time zone p.zone)::date=new.session_date) then
  raise exception 'Invalid appointment' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function pm.amend_visit() from public;
create trigger amend_visit before insert or update on pm.visits for each row execute function pm.amend_visit();

create function pm.payment_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if (new.id,new.org_id,new.patient_id,new.practitioner,new.visit_id,new.created_at) is distinct from (old.id,old.org_id,old.patient_id,old.practitioner,old.visit_id,old.created_at)
    then raise exception 'Payment identity cannot be changed' using errcode='42501'; end if;
   new.version=old.version+1;
 end if;
 return new;
end $$;
revoke all on function pm.payment_guard() from public;
create trigger payment_guard before update on pm.charges for each row execute function pm.payment_guard();
