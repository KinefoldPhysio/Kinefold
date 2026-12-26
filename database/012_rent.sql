set local search_path=pg_catalog,pm;

-- Each receipt belongs to the host practice. Only the named renter and the
-- host administrators may access it. Never store the gross basis here.
create table pm.rent_payments(
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null references pm.practices,
 agreement_id uuid not null references pm.agreements,
 month date not null check(extract(day from month)=1),
 amount_cents integer not null check(amount_cents between 1 and 100000000),
 paid_on date not null check(paid_on>=month),
 method text not null check(method in ('cash','card','transfer','other')),
 state text not null default 'pending' check(state in ('pending','confirmed','declined','withdrawn')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
select pm.protect('rent_payments');
create unique index rent_once on pm.rent_payments(agreement_id,month) where state in ('confirmed','pending');
create index rent_income on pm.rent_payments(org_id,paid_on) where state='confirmed';
alter table pm.expenses add column settlement_id uuid unique references pm.rent_payments;
alter table pm.expenses add constraint rent_cost check(settlement_id is null or
 (category='rent' and movement_id is null and rule_id is null and not voided));
grant select,insert(org_id,agreement_id,month,amount_cents,paid_on,method),update(state) on pm.rent_payments to pm_runtime;

create policy rental_parties on pm.rent_payments for select to pm_runtime using(pm.admin() and
 (org_id=pm.org() or exists(select from pm.agreements a where a.id=agreement_id and a.practitioner=pm.actor())));
create policy tenant_pays on pm.rent_payments for insert to pm_runtime with check(pm.admin() and
 exists(select from pm.agreements a where a.id=agreement_id and a.org_id=rent_payments.org_id and a.practitioner=pm.actor() and a.ended_at is null));
create policy verify_rent on pm.rent_payments for update to pm_runtime using(pm.admin() and state='pending' and
 (org_id=pm.org() or exists(select from pm.agreements a where a.id=agreement_id and a.practitioner=pm.actor())))
 with check(pm.admin() and ((org_id=pm.org() and state in ('confirmed','declined')) or
 (state='withdrawn' and exists(select from pm.agreements a where a.id=agreement_id and a.practitioner=pm.actor()))));

-- This aggregate can be obtained only by the private practitioner in their
-- own transaction, even when the caller is an administrator at the host.
create function pm.rent_quote(link uuid,period date) returns integer
language plpgsql stable security definer set search_path='' as $$
declare a pm.agreements; begins date; today date; collected numeric;
begin
 select * into a from pm.agreements
 where id=link and practitioner=pm.actor() and ended_at is null;
 if not found or not pm.admin() or pm.org()=a.org_id then return null;end if;
 select (a.started_at at time zone zone)::date,(now() at time zone zone)::date into begins,today
 from pm.practices where id=pm.org() and founder=pm.actor();
 if not found or period>today or extract(day from period)<>1 or period+interval '1 month'<=begins then return null;end if;
 if a.terms='fixed' then return a.rate;end if;
 select coalesce(sum(amount_cents),0) into collected from pm.collections
 where org_id=pm.org() and practitioner=pm.actor() and paid_at>=greatest(period,begins) and paid_at<period+interval '1 month' and paid_at<=today;
 return round(collected*a.rate/10000)::int;
end $$;
revoke all on function pm.rent_quote(uuid,date) from public;
grant execute on function pm.rent_quote(uuid,date) to pm_runtime;

create function pm.validate_rent() returns trigger language plpgsql security definer set search_path='' as $$
declare a pm.agreements; renter pm.members; z text; host text;
begin
 select * into a from pm.agreements where id=new.agreement_id and org_id=new.org_id and ended_at is null for update;
 if not found or not pm.admin() then raise exception 'Rental link unavailable' using errcode='42501';end if;
 select * into renter from pm.members where id=a.practitioner;
 select zone into z from pm.practices where id=renter.org_id;
 if tg_op='INSERT' then
   if renter.id<>pm.actor() or new.state<>'pending' then raise exception 'Only the renter can submit' using errcode='42501';end if;
   if new.amount_cents is distinct from pm.rent_quote(new.agreement_id,new.month) then
     raise exception 'Changed rent' using errcode='40001';
   end if;
   if new.paid_on>(now() at time zone z)::date or new.paid_on<(a.started_at at time zone z)::date then
    raise exception 'Invalid payment date' using errcode='23514';end if;
 elsif old.state<>'pending' or not (
     (new.state='withdrawn' and renter.id=pm.actor()) or
     (new.state in ('confirmed','declined') and pm.org()=a.org_id)
   ) then raise exception 'Cannot review' using errcode='42501';
 elsif new.state='confirmed' then
    select name into host from pm.practices where id=a.org_id;
    insert into pm.expenses(org_id,actor,title,category,vendor,amount_cents,paid_on,method,settlement_id)
    values(renter.org_id,renter.id,'Room rental · '||to_char(new.month,'Mon YYYY'),'rent',host,new.amount_cents,new.paid_on,new.method,new.id);
 end if;
 return new;
end $$;
create function pm.rent_lock() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='agreements' then
  if old.ended_at is not null or new.ended_at is null or exists(select from pm.rent_payments where agreement_id=old.id and state='pending') then
   raise exception 'Review pending rental payments first' using errcode='P1030';end if;
 elsif old.settlement_id is not null then
   raise exception 'Linked rental expense' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function pm.validate_rent(),pm.rent_lock() from public;
create trigger validate_rent before insert or update on pm.rent_payments for each row execute function pm.validate_rent();
create trigger lock_rent before update on pm.expenses for each row execute function pm.rent_lock();
create trigger lock_agreement before update on pm.agreements for each row execute function pm.rent_lock();
