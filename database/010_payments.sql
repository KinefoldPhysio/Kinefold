set local search_path=pg_catalog,pm;
alter table pm.charges add column appointment_id uuid unique,
 add foreign key(org_id,appointment_id,patient_id,practitioner) references pm.appointments(org_id,id,patient_id,practitioner) on delete cascade,
 add column parts jsonb not null default '[]' check(jsonb_typeof(parts)='array' and jsonb_array_length(parts)<=100),
 add column collected_cents int not null default 0 check(collected_cents between 0 and amount_cents);
-- Fresh installs contain no charges yet. Upgrade pre-existing rows without changing receipt dates.
alter table pm.charges disable trigger user;
update pm.charges c set appointment_id=v.appointment_id from pm.visits v where c.visit_id=v.id;
update pm.charges set collected_cents=amount_cents where payment_received;
alter table pm.charges enable trigger user;
create index collections_date on pm.charges(org_id,paid_at);
create index charge_owner on pm.charges(org_id,practitioner,service_date);
alter table pm.charges add unique(org_id,id);
create table pm.charge_versions(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,charge_id uuid not null,
 actor uuid,replaced_at timestamptz not null default now(), content jsonb not null,
 foreign key(org_id,charge_id) references pm.charges(org_id,id) on delete cascade
);

select pm.protect('charge_versions',false,false);
create index charge_amendments on pm.charge_versions(charge_id,replaced_at desc);
grant select on pm.charge_versions to pm_runtime;
create policy payment_history on pm.charge_versions for select to pm_runtime using(
 org_id=pm.org() and exists(select from pm.charges c where c.id=charge_id)
);
revoke delete on pm.charges from pm_runtime;
create or replace function pm.payment_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare
 v pm.visits;
 a pm.appointments;
 total bigint=0; line jsonb; paid date; latest date; today date;
begin
 if tg_op='UPDATE' then
  if (new.id,new.org_id,new.patient_id,new.practitioner,new.appointment_id,new.created_at)
       is distinct from (old.id,old.org_id,old.patient_id,old.practitioner,old.appointment_id,old.created_at)
    or (new.visit_id is distinct from old.visit_id and (old.visit_id is not null or old.appointment_id is null))
   then raise exception 'Payment identity cannot be changed' using errcode='42501'; end if;
  if pm.job()='secretary' and (old.collected_cents>0 or old.amount_cents>0 and new.amount_cents<>old.amount_cents)
    and (new.amount_cents<>old.amount_cents or new.parts is distinct from old.parts and
         (jsonb_array_length(new.parts)<>jsonb_array_length(old.parts)+1 or (new.parts - -1)<>old.parts)
         or old.payment_received is true)
   then raise exception 'Correction requires authorization' using errcode='42501'; end if;
  insert into pm.charge_versions(org_id,charge_id,actor,content) values(old.org_id,old.id,pm.actor(),to_jsonb(old));
  new.version=old.version+1;
 end if;
 if new.visit_id is not null then
   select * into v from pm.visits where id=new.visit_id and org_id=new.org_id;
   if not found or v.status<>'complete' or v.session_date<>new.service_date then
     raise exception 'Invalid billed visit' using errcode='23514';
   end if;
   new.appointment_id=v.appointment_id;
 end if;
 if new.appointment_id is not null then
   select * into a from pm.appointments where id=new.appointment_id and org_id=new.org_id;
   if not found or a.status<>'completed' or (tg_op='INSERT' and (a.starts_at at time zone (select zone from pm.practices where id=a.org_id))::date<>new.service_date)
    then raise exception 'Invalid billed appointment' using errcode='23514'; end if;
   if new.visit_id is null then
    select id into new.visit_id from pm.visits where appointment_id=a.id and status='complete';
   end if;
 end if;
 select (now() at time zone zone)::date into today from pm.practices where id=new.org_id;
 if new.parts<>'[]'::jsonb then
   for line in select value from jsonb_array_elements(new.parts) loop
    if jsonb_typeof(line)<>'object' or not (line ?& array['amount_cents','paid_at','method'])
      or line-array['amount_cents','paid_at','method']<>'{}'::jsonb
      or jsonb_typeof(line->'amount_cents')<>'number' or (line->>'amount_cents')!~'^[1-9][0-9]{0,8}$'
      or coalesce(line->>'paid_at','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(line->>'method','') not in ('cash','card','transfer','other')
     then raise exception 'Invalid receipt' using errcode='23514'; end if;
    paid=(line->>'paid_at')::date;
    if paid>today then raise exception 'Future receipt' using errcode='23514'; end if;
    latest=greatest(latest,paid);
    total=total+(line->>'amount_cents')::int;
   end loop;
   if total>new.amount_cents then raise exception 'Overpayment' using errcode='23514'; end if;
   new.collected_cents=total;
   new.payment_received=(total=new.amount_cents);
   new.paid_at=case when new.payment_received then latest end;
   new.method=case when new.payment_received and jsonb_array_length(new.parts)=1 then new.parts->0->>'method' end;
 else
   if new.paid_at>today then raise exception 'Future receipt' using errcode='23514'; end if;
   new.collected_cents=case when new.payment_received then new.amount_cents else 0 end;
 end if;
 return new;
end $$;
revoke all on function pm.payment_guard() from public;
drop trigger payment_guard on pm.charges;
create trigger payment_guard before insert or update on pm.charges for each row execute function pm.payment_guard();

create function pm.attach_payment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='complete' and new.appointment_id is not null then
  update pm.charges set visit_id=new.id where appointment_id=new.appointment_id and visit_id is null;
 end if;
 return null;
end $$;
revoke all on function pm.attach_payment() from public;
create trigger attach_payment after insert or update on pm.visits for each row execute function pm.attach_payment();
create function pm.keep_service() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (old.practitioner,old.starts_at,old.status) is distinct from (new.practitioner,new.starts_at,new.status)
   and exists(select from pm.charges where appointment_id=old.id) then
  raise exception 'Payment exists' using errcode='P1020';
 end if;
 return new;
end $$;
revoke all on function pm.keep_service() from public;
create trigger keep_service before update on pm.appointments for each row execute function pm.keep_service();

-- Reception can identify services awaiting a price, including notes recorded outside the calendar.
-- There is no chart text in this projection, and no authenticated Supabase client grant.
create function pm.unpriced() returns table(appointment_id uuid,visit_id uuid,patient_id uuid,practitioner uuid,service text,service_date date)
 language sql stable security definer set search_path='' as $$
 select a.id,null::uuid,a.patient_id,a.practitioner,a.service,(a.starts_at at time zone p.zone)::date
 from pm.appointments a join pm.practices p on p.id=a.org_id
 where a.org_id=pm.org() and a.status='completed' and a.patient_id is not null
 and (pm.desk() or (pm.job()='senior' and a.practitioner=pm.actor() and pm.treat(a.patient_id)))
 and not exists(select from pm.charges c where c.appointment_id=a.id)
 union all
 select null::uuid,v.id,v.patient_id,v.practitioner,'Physiotherapy',v.session_date
 from pm.visits v where v.org_id=pm.org() and v.status='complete' and v.appointment_id is null
 and (pm.desk() or (pm.job()='senior' and v.practitioner=pm.actor() and pm.treat(v.patient_id)))
 and not exists(select from pm.charges c where c.visit_id=v.id)
$$;
revoke all on function pm.unpriced() from public;
grant execute on function pm.unpriced() to pm_runtime;

-- Expand small instalment lists for accurate cash-date reporting, always with the caller's RLS.
create view pm.collections with (security_invoker=true) as
 select id as charge_id,org_id,practitioner,service,patient_id,paid_at,amount_cents,method
 from pm.charges where payment_received and amount_cents>0 and parts='[]'
 union all
 select c.id,c.org_id,c.practitioner,c.service,c.patient_id,(e->>'paid_at')::date,(e->>'amount_cents')::int,e->>'method'
 from pm.charges c cross join lateral jsonb_array_elements(c.parts) e;
revoke all on pm.collections from public;
grant select on pm.collections to pm_runtime,pm_worker;
