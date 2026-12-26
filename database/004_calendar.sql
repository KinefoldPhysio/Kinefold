set local search_path=pg_catalog,pm;
create table pm.rooms(
 id uuid primary key default gen_random_uuid(), org_id uuid not null references pm.practices,
 name text not null check(length(trim(name)) between 1 and 80), active boolean not null default true,
 shared boolean not null default false, updated_at timestamptz not null default now(), unique(org_id,name)
);
create table pm.appointments(
 id uuid primary key default gen_random_uuid(), org_id uuid not null,
 practitioner uuid not null, patient_id uuid, room_id uuid references pm.rooms,
 starts_at timestamptz not null,ends_at timestamptz not null,
 service text not null default 'Physiotherapy' check(length(trim(service)) between 1 and 90),
 status text not null default 'pending' check(status in ('pending','confirmed','arrived','completed','cancelled','no_show','blocked')),
 series_id uuid,version int not null default 1,created_by uuid not null default pm.actor(),
 updated_at timestamptz not null default now(),created_at timestamptz not null default now(),
 unique(org_id,id),unique(org_id,id,patient_id,practitioner),
 check((patient_id is null and status in('blocked','cancelled')) or (patient_id is not null and status<>'blocked')),
 check(ends_at>=starts_at+interval '5 minutes' and ends_at<=starts_at+interval '8 hours'),
 foreign key(org_id,practitioner) references pm.members(org_id,id),
 foreign key(org_id,patient_id) references pm.patients(org_id,id) on delete cascade
);
alter table pm.visits add constraint own_appointment foreign key(org_id,appointment_id,patient_id,practitioner)
 references pm.appointments(org_id,id,patient_id,practitioner) on delete cascade;
create index diary on pm.appointments(org_id,starts_at);
create index practitioner_bookings on pm.appointments(practitioner,starts_at,ends_at);
create index patient_bookings on pm.appointments(patient_id,starts_at,ends_at);
create index shared_room_bookings on pm.appointments(room_id,starts_at,ends_at) where room_id is not null;
create index series_bookings on pm.appointments(org_id,series_id) where series_id is not null;
create index missing_notes on pm.appointments(org_id,practitioner,starts_at) where status='completed';
select pm.protect('rooms');
select pm.protect('appointments');
grant select,insert,update on pm.rooms,pm.appointments to pm_runtime;
create policy room_admin on pm.rooms to pm_runtime using(org_id=pm.org() and pm.admin());
create policy room_read on pm.rooms for select to pm_runtime using(org_id=pm.org());
create policy agenda on pm.appointments for select to pm_runtime using(org_id=pm.org() and (pm.desk() or (pm.clinical() and practitioner=pm.actor())));
create policy create_appointment on pm.appointments for insert to pm_runtime with check(org_id=pm.org() and created_by=pm.actor() and (pm.desk() or (pm.clinical() and practitioner=pm.actor())));
create policy change_appointment on pm.appointments for update to pm_runtime using(org_id=pm.org() and (pm.desk() or (pm.clinical() and practitioner=pm.actor())));
-- Only an active renter can see a host's explicitly shared rooms.
create function pm.room_options() returns table(id uuid, name text, host text, zone text, hours jsonb, external boolean)
 language sql stable security definer set search_path='' as $$
 select r.id,r.name,p.name,p.zone,p.hours,r.org_id<>pm.org() from pm.rooms r join pm.practices p on p.id=r.org_id
 where pm.org() is not null and r.active and (r.org_id=pm.org() or (r.shared and pm.clinical() and exists(
   select from pm.agreements a where a.org_id=r.org_id and a.practitioner=pm.actor() and a.ended_at is null)))
 order by r.org_id<>pm.org(),r.name
$$;
create function pm.room_use(s timestamptz,e timestamptz) returns table(room_id uuid, starts_at timestamptz,ends_at timestamptz)
 language sql stable security definer set search_path='' as $$
 select a.room_id,a.starts_at,a.ends_at from pm.appointments a join pm.room_options() r on a.room_id=r.id
 where a.status not in ('cancelled','no_show') and a.starts_at<e and a.ends_at>s and s<e and e<=s+interval '46 days'
 and (a.org_id<>pm.org() or (not pm.desk() and a.practitioner<>pm.actor()))
$$;
-- availability uses the host's zone even if the renter works in another time zone
create function pm.within_hours(hours jsonb,zone text,start_time timestamptz,end_time timestamptz) returns boolean
 language sql stable set search_path='' as $$
 with d as (select start_time at time zone zone s,end_time at time zone zone e),
 slots as (select s,e,hours->(extract(dow from s)::int::text) h from d)
 select coalesce(s::date=e::date and s::time>=(h->>0)::time and e::time<=(h->>1)::time,false) from slots
$$;
create function pm.check_booking() returns trigger language plpgsql security definer set search_path='' as $$
declare changed boolean:=true; staff pm.members; clinic pm.practices; key text;
begin
 if tg_op='UPDATE' then
   if (new.id,new.org_id,new.created_by,new.patient_id,new.series_id) is distinct from (old.id,old.org_id,old.created_by,old.patient_id,old.series_id)
    then raise exception 'Identity cannot change' using errcode='42501'; end if;
   changed=(new.practitioner,new.starts_at,new.ends_at,new.room_id) is distinct from (old.practitioner,old.starts_at,old.ends_at,old.room_id)
     or (old.status in ('cancelled','no_show') and new.status not in ('cancelled','no_show'));
   if (changed or new.status in ('no_show','cancelled') or (old.status='completed' and new.status<>'completed')) and exists(select from pm.visits where appointment_id=old.id)
    then raise exception 'Documented appointment' using errcode='P1010'; end if;
   new.version=old.version+1;
 end if;
 if not changed or new.status in ('cancelled','no_show') then return new; end if;
 select * into staff from pm.members where id=new.practitioner and org_id=new.org_id and job<>'secretary' and not suspended;
 if not found then raise exception 'Inactive provider' using errcode='23514'; end if;
 if new.patient_id is not null and not exists(select from pm.patients p where p.id=new.patient_id and p.org_id=new.org_id and not p.archived and new.practitioner in(p.practitioner,p.cover))
  then raise exception 'Practitioner is not assigned' using errcode='P1002'; end if;
 select * into clinic from pm.practices where id=new.org_id;
 if not pm.within_hours(clinic.hours,clinic.zone,new.starts_at,new.ends_at)
   or (staff.availability is not null and not pm.within_hours(staff.availability,clinic.zone,new.starts_at,new.ends_at))
   then raise exception 'Closed' using errcode='P1003'; end if;
 if new.room_id is not null and not exists(
   select from pm.rooms r join pm.practices p on p.id=r.org_id where r.id=new.room_id and r.active and pm.within_hours(p.hours,p.zone,new.starts_at,new.ends_at)
    and (r.org_id=new.org_id or (r.shared and exists(select from pm.agreements a where a.org_id=r.org_id and a.practitioner=new.practitioner and a.ended_at is null))))
    then raise exception 'Room unavailable' using errcode='P1004'; end if;
 -- One lock for each participant. The overlap check sees even rows hidden by RLS.
 for key in select k::text from unnest(array[new.practitioner,new.patient_id,new.room_id]) k where k is not null order by k
 loop perform pg_advisory_xact_lock(hashtextextended(key,3274)); end loop;
 if exists(select from pm.appointments a where a.id<>new.id and a.status not in ('cancelled','no_show') and a.starts_at<new.ends_at and a.ends_at>new.starts_at
    and (a.practitioner=new.practitioner or a.patient_id=new.patient_id or a.room_id=new.room_id))
    then raise exception 'Conflicting slot' using errcode='23P01'; end if;
 return new;
end $$;
create trigger booking_rules before insert or update on pm.appointments for each row execute function pm.check_booking();
revoke all on function pm.room_options(),pm.room_use(timestamptz,timestamptz),pm.within_hours(jsonb,text,timestamptz,timestamptz),pm.check_booking() from public;
grant execute on function pm.room_options(),pm.room_use(timestamptz,timestamptz) to pm_runtime,pm_worker;

create function pm.busy_times(s timestamptz,e timestamptz,staff uuid,room uuid,pid uuid,skip_id uuid)
 returns table(starts_at timestamptz,ends_at timestamptz)
 language sql stable security definer set search_path='' as $$
 select a.starts_at,a.ends_at from pm.appointments a
 where pm.org() is not null and s<e and e<=s+interval '46 days' and a.status not in ('cancelled','no_show')
 and a.starts_at<e and a.ends_at>s and a.id is distinct from skip_id
 and ((a.org_id=pm.org() and ((a.practitioner=staff and (pm.desk() or staff=pm.actor())) or (a.patient_id=pid and (pm.desk() or pm.treat(pid)))))
   or (a.room_id=room and exists(select from pm.room_options() r where r.id=room)))
$$;
revoke all on function pm.busy_times(timestamptz,timestamptz,uuid,uuid,uuid,uuid) from public;
grant execute on function pm.busy_times(timestamptz,timestamptz,uuid,uuid,uuid,uuid) to pm_runtime,pm_worker;
