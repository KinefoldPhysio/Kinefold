set local search_path=pg_catalog,pm;

create table pm.stock_items(
 id uuid primary key default gen_random_uuid(),org_id uuid not null references pm.practices,
 name text not null check(length(trim(name)) between 1 and 120),
 kind text not null check(kind in('equipment','supply')),unit text not null check(length(trim(unit)) between 1 and 24),
 lot text not null default '',location text not null default '',supplier text not null default '',
 quantity int not null default 0 check(quantity between 0 and 1000000),
 reorder_at int not null default 0 check(reorder_at between 0 and 1000000),
 expires_on date, service_due date,archived boolean not null default false,
 version integer not null default 1,updated_at timestamptz not null default now(),
 unique(org_id,id),
 check(not archived or quantity=0),
 check(case when kind='supply' then service_due is null else expires_on is null end)
);
create unique index stock_by_location on pm.stock_items(org_id,lower(name),lower(lot),lower(location)) where not archived;
create index maintenance_due on pm.stock_items(org_id,service_due) where not archived;
create table pm.stock_moves(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,item_id uuid not null,
 actor uuid not null default pm.actor(),action text not null check(action in ('opening','received','used','discarded','count','maintenance')),
 expected_version int not null, previous int not null,quantity int not null check(quantity between 0 and 1000000),
 recorded_on date not null,next_service date,notes text not null default '' check(length(notes)<=500),
 created_at timestamptz not null default now(),
 foreign key(org_id,actor) references pm.members(org_id,id),
 foreign key(org_id,item_id) references pm.stock_items(org_id,id),
 unique(org_id,id),unique(item_id,expected_version)
);
create index stock_timeline on pm.stock_moves(item_id,created_at desc);

create table pm.cost_rules(
 id uuid primary key default gen_random_uuid(),org_id uuid not null references pm.practices,
 title text not null check(length(trim(title)) between 1 and 120),
 category text not null check(category in ('rent','utilities','equipment','maintenance','supplies','marketing','software','other')),
 vendor text not null default '',
 amount_cents int not null check(amount_cents between 1 and 100000000),
 cadence text not null check(cadence in ('week','month','year')),
 first_due date not null,next_due date not null check(next_due>=first_due),active boolean not null default true,
 version int not null default 1,updated_at timestamptz not null default now(),unique(org_id,id)
);
create index expense_calendar on pm.cost_rules(org_id,active,next_due);

create table pm.expenses(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,actor uuid not null default pm.actor(),
 title text not null check(length(trim(title)) between 1 and 160),
 category text not null check(category in ('rent','utilities','equipment','maintenance','supplies','marketing','software','other')),
 vendor text not null default '',
 amount_cents int not null check(amount_cents between 1 and 100000000),
 paid_on date not null,method text not null check(method in('cash','card','transfer','other')),
 notes text not null default '' check(length(notes)<=500),voided boolean not null default false,
 submission_id uuid,rule_id uuid, due_on date, movement_id uuid unique,
 version int not null default 1,updated_at timestamptz not null default now(),
 foreign key(org_id,actor) references pm.members(org_id,id),
 foreign key(org_id,rule_id) references pm.cost_rules(org_id,id),
 foreign key(org_id,movement_id) references pm.stock_moves(org_id,id),
 check((rule_id is null)=(due_on is null)),check(movement_id is null or rule_id is null),
 unique(rule_id,due_on),unique(org_id,submission_id)
);
create index paid_costs on pm.expenses(org_id,paid_on,category) where not voided;
create table pm.budgets(
 id uuid primary key default gen_random_uuid(),org_id uuid not null references pm.practices,
 month date not null check(extract(day from month)=1),amount_cents int not null check(amount_cents between 0 and 100000000),
 version int not null default 1,updated_at timestamptz not null default now(),unique(org_id,month)
);
do $$
declare t text;
begin
 foreach t in array array['stock_items','stock_moves','cost_rules','expenses','budgets'] loop
  perform pm.protect(t,true,t<>'stock_moves');
  execute format('create policy owner_only on pm.%I to pm_runtime using(org_id=pm.org() and pm.admin()) with check(org_id=pm.org() and pm.admin())',t);
  execute format('grant select on pm.%I to pm_runtime',t);
  if t<>'stock_moves' then execute format('create trigger version before update on pm.%I for each row execute function pm.request_state()',t);end if;
 end loop;
end $$;
grant insert(org_id,name,kind,unit,lot,location,supplier,reorder_at,expires_on,service_due),
 update(name,lot,location,supplier,reorder_at,expires_on,service_due,archived) on pm.stock_items to pm_runtime;
grant insert(org_id,item_id,expected_version,action,previous,quantity,recorded_on,next_service,notes) on pm.stock_moves to pm_runtime;
grant insert(org_id,title,category,vendor,amount_cents,cadence,first_due,next_due),
 update(title,category,vendor,amount_cents,next_due,active) on pm.cost_rules to pm_runtime;
grant insert(org_id,title,category,vendor,amount_cents,paid_on,method,notes,submission_id,rule_id,due_on,movement_id),
 update(title,category,vendor,amount_cents,paid_on,method,notes,voided) on pm.expenses to pm_runtime;
grant insert(org_id,month,amount_cents),update(amount_cents) on pm.budgets to pm_runtime;

-- One movement locks and revises one stock balance. Application writes cannot bypass the journal.
create function pm.apply_stock() returns trigger language plpgsql security definer set search_path='' as $$
declare s pm.stock_items;
begin
 if new.org_id<>pm.org() or not pm.admin() or new.actor<>pm.actor() then
   raise exception 'Inventory permission' using errcode='42501';
 end if;
 select * into s from pm.stock_items where id=new.item_id and org_id=new.org_id for update;
 if not found or s.archived or s.quantity<>new.previous or s.version<>new.expected_version then
   raise exception 'Stock has changed' using errcode='40001';
 end if;
 if new.recorded_on>(select (now() at time zone zone)::date from pm.practices where id=s.org_id)
   or (new.action<>'maintenance' and new.next_service is not null)
   or (new.action='maintenance' and (s.kind<>'equipment' or s.quantity=0 or new.quantity<>s.quantity or new.next_service<=new.recorded_on))
   or (new.action='opening' and (s.version<>1 or new.previous<>0))
   or (new.action='received' and new.quantity<=s.quantity)
   or (new.action in('used','discarded') and new.quantity>=s.quantity)
   or (new.action='count' and new.quantity=s.quantity)
   or (new.action='used' and s.expires_on<new.recorded_on)
   then raise exception 'Invalid movement' using errcode='23514'; end if;
 update pm.stock_items set quantity=new.quantity,
  service_due=case when new.action='maintenance' then new.next_service else service_due end
  where id=s.id;
 return new;
end $$;
revoke all on function pm.apply_stock() from public;
create trigger apply_stock before insert on pm.stock_moves for each row execute function pm.apply_stock();
create function pm.check_expense() returns trigger language plpgsql set search_path='' as $$
begin
 if new.paid_on>(select (now() at time zone zone)::date from pm.practices where id=new.org_id)
  or (tg_op='UPDATE' and old.voided)
  or (new.movement_id is not null and not exists(
   select from pm.stock_moves m where m.id=new.movement_id and m.org_id=new.org_id and m.action in ('opening','received','maintenance')
  ))
 then raise exception 'Invalid expense' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function pm.check_expense() from public;
create trigger check_expense before insert or update on pm.expenses for each row execute function pm.check_expense();
