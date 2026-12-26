set local search_path=pg_catalog,pm;
-- Visit notes never share a row or a read policy with the desk's payments.
create table pm.visits(
 id uuid primary key default gen_random_uuid(), org_id uuid not null,
 patient_id uuid not null,practitioner uuid not null,
 appointment_id uuid,session_date date not null,
 status text not null default 'complete' check(status in ('draft','complete')),
 symptoms text not null default '', pain_score smallint check(pain_score between 0 and 10),
 assessment text not null default '',pain_management text not null default '',msk_ultrasound text not null default '',
 treatment text not null default '',progress text not null default '',plan text not null default '',
 notes text not null default '',observations jsonb,program jsonb,follow_up date,
 calendar_id text,event_id text,
 version int not null default 1,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(status='draft' or length(trim(treatment))>0),
 check((calendar_id is null)=(event_id is null)),
 unique(org_id,id),unique(org_id,id,patient_id,practitioner),unique(org_id,appointment_id),
 foreign key(org_id,patient_id) references pm.patients(org_id,id) on delete cascade,
 foreign key(org_id,practitioner) references pm.members(org_id,id)
);
create index visit_timeline on pm.visits(org_id,patient_id,session_date desc,created_at desc);
create index visits_by_clinician on pm.visits(org_id,practitioner,session_date desc);
create index queued_followups on pm.visits(org_id,follow_up) where follow_up is not null;
create table pm.charges(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,patient_id uuid not null,practitioner uuid not null,
 visit_id uuid unique, service_date date not null,service text not null default 'Physiotherapy',
 amount_cents int not null check(amount_cents between 0 and 100000000),
 payment_received boolean,paid_at date,method text check(method in ('cash','card','transfer','other')),
 version int not null default 1,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(amount_cents>0 or payment_received is null),
 check(payment_received is true or (paid_at is null and method is null)),
 foreign key(org_id,patient_id) references pm.patients(org_id,id) on delete cascade,
 foreign key(org_id,practitioner) references pm.members(org_id,id),
 foreign key(org_id,visit_id,patient_id,practitioner) references pm.visits(org_id,id,patient_id,practitioner) on delete cascade
);
create index charge_lookup on pm.charges(org_id,patient_id,service_date);
create index charge_report on pm.charges(org_id,service_date,practitioner);
create index receivables on pm.charges(org_id,service_date) where payment_received is false;
create table pm.appointment_links(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,practitioner uuid not null,patient_id uuid,
 calendar_id text not null,event_id text not null,source text not null default 'manual',
 matched_event_name text not null default '', matched_patient_name text not null default '',
 updated_at timestamptz not null default now(),
 check(source in ('manual','automatic','blocked') and (source='blocked')=(patient_id is null)),
 unique(org_id,practitioner,calendar_id,event_id),
 foreign key(org_id,patient_id) references pm.patients(org_id,id) on delete cascade,
 foreign key(org_id,practitioner) references pm.members(org_id,id)
);
create index linked_patient on pm.appointment_links(org_id,patient_id);
select pm.protect('visits');
select pm.protect('charges');
select pm.protect('appointment_links');
grant select,insert,update,delete on pm.visits,pm.charges,pm.appointment_links to pm_runtime;
create policy visit_history on pm.visits for select to pm_runtime using(org_id=pm.org() and pm.treat(patient_id));
create policy own_notes on pm.visits for insert to pm_runtime with check(org_id=pm.org() and practitioner=pm.actor() and pm.treat(patient_id) and (program is null or pm.prescriber()));
create policy change_notes on pm.visits for update to pm_runtime using(org_id=pm.org() and practitioner=pm.actor() and pm.treat(patient_id))
 with check(org_id=pm.org() and practitioner=pm.actor() and pm.treat(patient_id) and (program is null or pm.prescriber()));
create policy remove_note on pm.visits for delete to pm_runtime using(org_id=pm.org() and practitioner=pm.actor() and pm.treat(patient_id) and pm.job() in ('senior','admin'));
create policy charges on pm.charges to pm_runtime using(org_id=pm.org() and (pm.desk() or (pm.job()='senior' and practitioner=pm.actor() and pm.treat(patient_id))))
 with check(org_id=pm.org() and (pm.desk() or (pm.job()='senior' and practitioner=pm.actor() and pm.treat(patient_id))));
create policy event_link on pm.appointment_links to pm_runtime using(org_id=pm.org() and practitioner=pm.actor() and pm.clinical() and (patient_id is null or pm.treat(patient_id)));
