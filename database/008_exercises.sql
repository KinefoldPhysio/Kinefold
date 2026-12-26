set local search_path=pg_catalog,pm;

create table pm.exercise_templates(
 id uuid primary key default gen_random_uuid(), org_id uuid not null,
 author uuid not null, title text not null check(length(trim(title)) between 1 and 90),
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 30),
 version integer not null default 1,
 updated_at timestamptz not null default now(),
 foreign key(org_id,author) references pm.members(org_id,id)
);
create unique index template_titles on pm.exercise_templates(org_id,lower(trim(title)));
select pm.protect('exercise_templates');
grant select,insert,delete on pm.exercise_templates to pm_runtime;
grant update(title,items,version) on pm.exercise_templates to pm_runtime;
create policy consult_exercises on pm.exercise_templates for select to pm_runtime using(org_id=pm.org() and pm.clinical());
create policy create_exercises on pm.exercise_templates for insert to pm_runtime with check(org_id=pm.org() and author=pm.actor() and pm.prescriber());
create policy edit_exercises on pm.exercise_templates for update to pm_runtime using(org_id=pm.org() and pm.prescriber() and (author=pm.actor() or pm.admin()));
create policy remove_exercises on pm.exercise_templates for delete to pm_runtime using(org_id=pm.org() and pm.prescriber() and (author=pm.actor() or pm.admin()));

-- The clinician can rotate or revoke a grant but cannot retrieve a bearer value.
create table pm.handouts(
 id uuid primary key default gen_random_uuid(), org_id uuid not null,
 visit_id uuid not null, patient_id uuid not null, practitioner uuid not null,
 visit_version integer not null, digest text not null unique check(digest ~ '^[a-f0-9]{64}$'),
 consent_at timestamptz not null default now(),
 expires_at timestamptz not null check(expires_at>consent_at and expires_at<=consent_at+interval '90 days'),
 revoked_at timestamptz,
 unique(org_id,id),
 foreign key(org_id,visit_id,patient_id,practitioner)
   references pm.visits(org_id,id,patient_id,practitioner) on delete cascade
);
create unique index active_handout on pm.handouts(visit_id) where revoked_at is null;
create index patient_grants on pm.handouts(org_id,patient_id,visit_id);
create table pm.exercise_checks(
 org_id uuid not null, handout_id uuid not null,
 day date not null, exercise smallint not null check(exercise between 0 and 29),
 primary key(handout_id,day,exercise),
 foreign key(org_id,handout_id) references pm.handouts(org_id,id) on delete cascade
);
select pm.protect('handouts',true,false);
select pm.protect('exercise_checks',false,false);
grant select(id,org_id,visit_id,patient_id,practitioner,visit_version,consent_at,expires_at,revoked_at),
 insert(org_id,visit_id,patient_id,practitioner,visit_version,digest,expires_at),update(revoked_at) on pm.handouts to pm_runtime;
grant select on pm.exercise_checks to pm_runtime;
create policy grant_info on pm.handouts for select to pm_runtime using(org_id=pm.org() and pm.treat(patient_id));
create policy grant_create on pm.handouts for insert to pm_runtime with check(
 org_id=pm.org() and pm.treat(patient_id) and pm.actor()=practitioner and pm.prescriber()
 and exists(select from pm.visits v join pm.patients p on p.id=v.patient_id
    where v.id=visit_id and v.version=visit_version and v.status='complete' and v.program is not null and not p.archived)
);
create policy grant_cancel on pm.handouts for update to pm_runtime using(
 org_id=pm.org() and pm.treat(patient_id) and pm.prescriber() and revoked_at is null
) with check(revoked_at is not null and revoked_at<=clock_timestamp());
create policy program_progress on pm.exercise_checks for select to pm_runtime using(
 org_id=pm.org() and exists(select from pm.handouts h where h.id=handout_id)
);

-- Revocation persists even if access is later restored.
create function pm.end_sharing() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='visits' then
   update pm.handouts set revoked_at=now() where visit_id=old.id and revoked_at is null;
 elsif tg_table_name='patients' then
   update pm.handouts set revoked_at=now() where org_id=old.org_id and patient_id=old.id and revoked_at is null;
 elsif tg_table_name='members' then
   update pm.handouts set revoked_at=now() where org_id=old.org_id and practitioner=old.id and revoked_at is null;
 end if;
 return null;
end $$;
revoke all on function pm.end_sharing() from public;
create trigger close_old_version after update on pm.visits for each row execute function pm.end_sharing();
create trigger close_reassigned after update on pm.patients for each row
 when ((old.practitioner,old.cover,old.archived) is distinct from (new.practitioner,new.cover,new.archived))
 execute function pm.end_sharing();
create trigger close_inactive after update on pm.members for each row
 when ((old.suspended,old.job,old.prescribe) is distinct from (new.suspended,new.job,new.prescribe))
 execute function pm.end_sharing();

-- Only the authenticated server worker can submit a digest to this narrowly scoped function.
create function pm.open_handout(key_digest text, slot int default null, done boolean default null) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare h record; today date;
begin
 select g.id,g.org_id,g.expires_at,v.program,c.zone,c.name
   into h
 from pm.handouts g join pm.visits v on v.id=g.visit_id and v.version=g.visit_version
 join pm.members m on m.id=g.practitioner
 join pm.patients p on p.id=g.patient_id
 join pm.practices c on c.id=g.org_id
 where g.digest=key_digest and g.revoked_at is null and g.expires_at>clock_timestamp()
   and not p.archived and not m.suspended and m.id in (p.practitioner,p.cover)
   and (m.job in ('admin','senior') or (m.job='junior' and m.prescribe))
   and v.status='complete' and v.program is not null for update of g;
 if not found then return null; end if;
 today=(clock_timestamp() at time zone h.zone)::date;
 if slot is not null then
   if slot<0 or slot>=jsonb_array_length(h.program->'items') or done is null then return null; end if;
   if done then
     insert into pm.exercise_checks(org_id,handout_id,day,exercise) values(h.org_id,h.id,today,slot)
       on conflict do nothing;
   else
     delete from pm.exercise_checks where handout_id=h.id and day=today and exercise=slot;
   end if;
 end if;
 return jsonb_build_object(
   'practice',h.name,'today',today,'expires',h.expires_at,
   'program',h.program,
   'done',coalesce((select jsonb_agg(exercise order by exercise) from pm.exercise_checks where handout_id=h.id and day=today),'[]'::jsonb));
end $$;
revoke all on function pm.open_handout(text,integer,boolean) from public;
grant execute on function pm.open_handout(text,integer,boolean) to pm_worker;

-- A revoked junior prescriber may correct the visit without changing the program.
alter policy change_notes on pm.visits
 with check(org_id=pm.org() and practitioner=pm.actor() and pm.treat(patient_id));
create function pm.check_prescribing() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user='pm_runtime' and not pm.prescriber() and new.program is distinct from old.program then
   raise exception 'Prescribing permission required' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function pm.check_prescribing() from public;
create trigger guard_program before update of program on pm.visits for each row execute function pm.check_prescribing();

