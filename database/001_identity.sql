-- Run only in a fresh project. No public table or auth.users writes.
do $$
begin
 if current_setting('server_version_num')::int < 150000 then raise exception 'PostgreSQL 15+ required'; end if;
 if to_regclass('public.patients') is not null or to_regnamespace('pm') is not null then
   raise exception 'Use a dedicated empty database';
 end if;
 if exists(select from pg_publication where puballtables) then raise exception 'Remove global publication first'; end if;
end $$;
create role pm_runtime nologin nosuperuser nobypassrls;
create role pm_worker nologin nosuperuser nobypassrls;
grant pm_runtime, pm_worker to current_user;
create schema pm;
revoke all on schema pm from public;
grant usage on schema pm to pm_runtime,pm_worker;
alter default privileges in schema pm revoke all on tables from public;
set local search_path=pm,pg_catalog;
create table pm.versions (name text primary key, applied_at timestamptz not null default now());

create table pm.practices(
 id uuid primary key default gen_random_uuid(),
 founder uuid not null unique,
 name text not null check(length(trim(name)) between 1 and 100),
 zone text not null default 'Asia/Beirut',
 hours jsonb not null default '{"1":["09:00","17:00"],"2":["09:00","17:00"],"3":["09:00","17:00"],"4":["09:00","17:00"],"5":["09:00","17:00"]}',
 address text not null default '', phone text not null default '',
 faq text not null default '', reminder_hours int not null default 24 check(reminder_hours between 1 and 168),
 reminders boolean not null default false,
 partnership text not null default '',
 updated_at timestamptz not null default now()
);
create table pm.members(
 id uuid primary key,
 org_id uuid not null references pm.practices(id),
 name text not null check(length(trim(name)) between 1 and 90),
 job text not null check(job in ('admin','senior','junior','secretary')),
 suspended boolean not null default false, prescribe boolean not null default false,
 color text not null default '#187568' check(color ~ '^#[0-9a-fA-F]{6}$'),
 availability jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(org_id,id)
);
create table pm.invitations(
 id uuid primary key default gen_random_uuid(), org_id uuid not null references pm.practices(id),
 email text not null check(email=lower(trim(email))), name text not null,
 job text not null check(job in ('admin','senior','junior','secretary','independent')),
 terms text check(terms in ('fixed','percentage')), rate int,
 expires_at timestamptz not null default now()+interval '7 days',
 unique(org_id,email),
 check(case when job='independent' then terms is not null and rate is not null and rate between 0 and (case when terms='fixed' then 100000000 else 10000 end) else terms is null and rate is null end)
);
create table pm.agreements(
 id uuid primary key default gen_random_uuid(), org_id uuid not null references pm.practices(id),
 practitioner uuid not null references pm.members(id), name text not null,
 terms text not null check(terms in ('fixed','percentage')), rate int not null check(rate>=0),
 started_at timestamptz not null default now(), ended_at timestamptz
);
create unique index linked_practice on pm.agreements(practitioner) where ended_at is null;
create table pm.activity(
 id uuid primary key default gen_random_uuid(), org_id uuid not null,
 actor uuid, entity text not null, record uuid, action text not null,
 happened_at timestamptz not null default now()
);
create index history_by_practice on pm.activity(org_id,happened_at desc);

create function pm.actor() returns uuid language sql stable as $$
 select nullif(current_setting('pm.actor',true),'')::uuid
$$;
create function pm.org() returns uuid language sql stable security definer set search_path='' as $$
 select org_id from pm.members where id=pm.actor() and not suspended
$$;
create function pm.job() returns text language sql stable security definer set search_path='' as $$
 select job from pm.members where id=pm.actor() and not suspended
$$;
create function pm.admin() returns boolean language sql stable as $$select coalesce(pm.job()='admin',false)$$;
create function pm.desk() returns boolean language sql stable as $$select coalesce(pm.job() in ('admin','secretary'),false)$$;
create function pm.clinical() returns boolean language sql stable as $$select coalesce(pm.job() in ('admin','senior','junior'),false)$$;
create function pm.prescriber() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select job in ('admin','senior') or (job='junior' and prescribe) from pm.members where id=pm.actor() and not suspended),false)
$$;
create function pm.touch() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=clock_timestamp();return new; end $$;
create function pm.audit() returns trigger language plpgsql security definer set search_path='' as $$
declare row_id uuid; tenant uuid;
begin
 if tg_op='DELETE' then row_id:=old.id;tenant:=old.org_id;
 else row_id:=new.id;tenant:=new.org_id;end if;
 insert into pm.activity(org_id,actor,entity,record,action) values(tenant,pm.actor(),tg_table_name,row_id,tg_op);
 return null;
end $$;
-- Migration helper. Only the installing owner can call it.
create function pm.protect(tab text,audited boolean default true,timed boolean default true) returns void language plpgsql set search_path='' as $$
begin
 execute format('alter table pm.%I enable row level security',tab);
 execute format('revoke all on pm.%I from public',tab);
 execute format('grant select,insert,update,delete on pm.%I to pm_worker',tab);
 execute format('create policy trusted_worker on pm.%I to pm_worker using(true) with check(true)',tab);
 if audited then execute format('create trigger log_change after insert or update or delete on pm.%I for each row execute function pm.audit()',tab); end if;
 if timed then execute format('create trigger mark_changed before update on pm.%I for each row execute function pm.touch()',tab); end if;
end $$;
select pm.protect('practices',false);
select pm.protect('members');
select pm.protect('invitations',true,false);
select pm.protect('agreements',true,false);
select pm.protect('activity',false,false);
revoke update,delete on pm.activity from pm_worker;
revoke all on all functions in schema pm from public;
grant execute on function pm.actor(),pm.org(),pm.job(),pm.admin(),pm.desk(),pm.clinical(),pm.prescriber() to pm_runtime,pm_worker;
grant select(id,name,zone,hours,address,phone,faq,reminders,reminder_hours,updated_at,founder) on pm.practices to pm_runtime;
grant select on pm.members,pm.invitations,pm.agreements,pm.activity to pm_runtime;
grant update(name,zone,hours,address,phone,faq,reminder_hours,reminders,partnership) on pm.practices to pm_runtime;
grant update(name,job,suspended,prescribe,color,availability) on pm.members to pm_runtime;
grant insert,delete on pm.invitations to pm_runtime;
grant update(ended_at) on pm.agreements to pm_runtime;
create policy own_practice on pm.practices for select to pm_runtime using(id=pm.org());
create policy manage_practice on pm.practices for update to pm_runtime using(id=pm.org() and pm.admin());
create policy staff_list on pm.members for select to pm_runtime using(org_id=pm.org());
create policy manage_staff on pm.members for update to pm_runtime
 using(org_id=pm.org() and pm.admin() and id<>pm.actor() and id<>(select founder from pm.practices where id=pm.org()))
 with check(org_id=pm.org() and pm.admin());
create policy invite_staff on pm.invitations to pm_runtime using(org_id=pm.org() and pm.admin()) with check(org_id=pm.org() and pm.admin());
create policy linked on pm.agreements to pm_runtime using((pm.admin() and org_id=pm.org()) or (practitioner=pm.actor() and pm.org() is not null));
grant insert on pm.activity to pm_runtime;
create policy note_action on pm.activity for insert to pm_runtime with check(org_id=pm.org() and actor=pm.actor() and entity='practice' and action='UPDATE' and pm.admin());
create policy review_activity on pm.activity for select to pm_runtime using(org_id=pm.org() and pm.admin());
create function pm.partnership() returns text language sql stable security definer set search_path='' as $$
 select partnership from pm.practices where id=pm.org() and pm.admin()
$$;
revoke all on function pm.partnership() from public;
grant execute on function pm.partnership() to pm_runtime;
