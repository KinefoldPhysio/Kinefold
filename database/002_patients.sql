set local search_path=pg_catalog,pm;
-- Only demographic information belongs in this relation. Never join a chart for reception.
create table pm.patients(
 id uuid primary key default gen_random_uuid(),org_id uuid not null references pm.practices,
 practitioner uuid not null,cover uuid,
 name text not null check(length(trim(name)) between 1 and 160),phone text not null default '' check(length(phone)<=50),
 age smallint check(age between 0 and 130),contact_allowed boolean not null default false,
 archived boolean not null default false,
 version int not null default 1,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(org_id,id),
 foreign key(org_id,practitioner) references pm.members(org_id,id),
 foreign key(org_id,cover) references pm.members(org_id,id),
 check(cover is distinct from practitioner)
);
create index directory on pm.patients(org_id,archived,lower(name));
create index assigned_patients on pm.patients(org_id,practitioner);
create index assisting_patients on pm.patients(org_id,cover);
create table pm.charts(
 id uuid primary key,org_id uuid not null, email text not null default '',date_of_birth date,
 referred_by text not null default '',symptoms text not null default '',imaging_findings text not null default '',
 assessment text not null default '',pain_management text not null default '',condition text not null default '',
 underlying_conditions text not null default '',medication text not null default '',history text not null default '',goals text not null default '',
 intake jsonb not null default '{"tabs":[],"answers":{},"summary":""}' check(jsonb_typeof(intake->'tabs')='array'),
 updated_at timestamptz not null default now(),
 foreign key(org_id,id) references pm.patients(org_id,id) on delete cascade
);
create table pm.chart_versions(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,patient_id uuid not null,
 replaced_at timestamptz not null default now(), replaced_by uuid not null,content jsonb not null,
 foreign key(org_id,patient_id) references pm.patients(org_id,id) on delete cascade
);
create index chart_archive on pm.chart_versions(org_id,patient_id,replaced_at desc);
create table pm.form_drafts(
 id uuid primary key default gen_random_uuid(),org_id uuid not null references pm.practices,
 name text not null check(length(trim(name)) between 1 and 100),tabs jsonb not null default '[]',
 revision integer not null default 1, updated_at timestamptz not null default now(),
 unique(org_id,id),unique(org_id,name)
);
create table pm.form_versions(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,form_id uuid not null,
 name text not null,revision integer not null,tabs jsonb not null,
 published_by uuid not null default pm.actor(),published_at timestamptz not null default now(),
 foreign key(org_id,form_id) references pm.form_drafts(org_id,id),
 unique(org_id,form_id,revision)
);
create table pm.form_defaults(
 org_id uuid primary key references pm.practices,id uuid not null,
 foreign key(org_id,id) references pm.form_drafts(org_id,id)
);
create function pm.treat(pid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select pm.clinical() and exists(select from pm.patients p where p.id=pid and p.org_id=pm.org()
 and pm.actor() in(p.practitioner,p.cover))
$$;
create function pm.check_assignment() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if (new.org_id,new.id) is distinct from (old.org_id,old.id) then raise exception 'Invalid identity' using errcode='42501'; end if;
   if (old.practitioner,old.cover,old.archived) is distinct from (new.practitioner,new.cover,new.archived)
     and current_user='pm_runtime' and not (pm.admin() or (pm.job()='senior' and old.practitioner=pm.actor() and old.practitioner=new.practitioner and old.cover is not distinct from new.cover))
     then raise exception 'Assignment restricted' using errcode='42501'; end if;
   new.version=old.version+1;
 end if;
 if tg_op='INSERT' or (old.practitioner,old.cover) is distinct from (new.practitioner,new.cover) then
   if not exists(select from pm.members where org_id=new.org_id and id=new.practitioner and not suspended and job<>'secretary')
    or (new.cover is not null and not exists(select from pm.members where org_id=new.org_id and id=new.cover and not suspended and job<>'secretary'))
   then raise exception 'Invalid clinician' using errcode='23514'; end if;
 end if;
 return new;
end $$;
create trigger patient_assignment before insert or update on pm.patients for each row execute function pm.check_assignment();
create function pm.remember_chart() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (to_jsonb(old)-'updated_at') is distinct from (to_jsonb(new)-'updated_at') then
 insert into pm.chart_versions(org_id,patient_id,replaced_by,content) values(old.org_id,old.id,pm.actor(),to_jsonb(old));
 end if;
 return new;
end $$;
create trigger remember_chart before update on pm.charts for each row execute function pm.remember_chart();
revoke all on function pm.treat(uuid),pm.check_assignment(),pm.remember_chart() from public;
grant execute on function pm.treat(uuid) to pm_runtime,pm_worker;
select pm.protect('patients');
select pm.protect('charts');
select pm.protect('chart_versions',false,false);
select pm.protect('form_drafts');
select pm.protect('form_versions',true,false);
select pm.protect('form_defaults',true,false);
grant select,insert,update,delete on pm.patients to pm_runtime;
grant select,insert,update on pm.charts,pm.form_drafts,pm.form_defaults to pm_runtime;
grant select on pm.chart_versions to pm_runtime;
grant select,insert on pm.form_versions to pm_runtime;
create policy patient_read on pm.patients for select to pm_runtime using(org_id=pm.org() and (pm.desk() or pm.actor() in (practitioner,cover)));
create policy patient_add on pm.patients for insert to pm_runtime with check(org_id=pm.org() and (pm.desk() or (pm.job()='senior' and practitioner=pm.actor() and cover is null)));
create policy patient_update on pm.patients for update to pm_runtime using(org_id=pm.org() and (pm.desk() or pm.actor() in(practitioner,cover)));
create policy patient_delete on pm.patients for delete to pm_runtime using(org_id=pm.org() and practitioner=pm.actor() and pm.job() in ('admin','senior'));
create policy assigned_charts on pm.charts to pm_runtime using(org_id=pm.org() and pm.treat(id)) with check(org_id=pm.org() and pm.treat(id));
create policy chart_history on pm.chart_versions for select to pm_runtime using(org_id=pm.org() and pm.treat(patient_id));
create policy form_management on pm.form_drafts to pm_runtime using(org_id=pm.org() and pm.admin());
create policy form_read on pm.form_versions for select to pm_runtime using(org_id=pm.org() and pm.clinical());
create policy form_publish on pm.form_versions for insert to pm_runtime with check(org_id=pm.org() and pm.admin() and published_by=pm.actor());
create policy default_form_read on pm.form_defaults for select to pm_runtime using(org_id=pm.org() and pm.clinical());
create policy default_form on pm.form_defaults to pm_runtime using(org_id=pm.org() and pm.admin());
