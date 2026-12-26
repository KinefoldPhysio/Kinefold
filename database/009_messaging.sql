set local search_path=pg_catalog,pm;
create function pm.message_number(input text) returns text language sql immutable strict as $$
 select regexp_replace(input,'[ ().-]','','g')
$$;
revoke all on function pm.message_number(text) from public;
grant execute on function pm.message_number(text) to pm_runtime,pm_worker;
create index whatsapp_lookup on pm.patients(org_id,pm.message_number(phone));
-- No external caller can pick among several patients who share a phone.
create function pm.can_contact(pid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from pm.patients p where p.org_id=pm.org() and p.id=pid and (pm.desk() or pm.treat(pid))
  and p.contact_allowed and not p.archived and pm.message_number(p.phone) ~ '^\+[1-9][0-9]{6,14}$'
  and not exists(select from pm.patients x where x.org_id=p.org_id and x.id<>pid and pm.message_number(x.phone)=pm.message_number(p.phone)))
$$;
revoke all on function pm.can_contact(uuid) from public;
grant execute on function pm.can_contact(uuid) to pm_runtime;

create table pm.conversations(
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null, patient_id uuid not null unique,
 takeover boolean not null default false, needs_reply boolean not null default false,
 last_inbound timestamptz, last_reminder uuid, last_version int,
 updated_at timestamptz not null default now(),
 foreign key(org_id,patient_id) references pm.patients(org_id,id) on delete cascade
);
select pm.protect('conversations');
grant select,insert(org_id,patient_id),update(takeover,needs_reply) on pm.conversations to pm_runtime;
create policy handle_inbox on pm.conversations to pm_runtime using(org_id=pm.org() and (pm.desk() or pm.treat(patient_id)));

create table pm.messages(
 id uuid primary key default gen_random_uuid(), org_id uuid not null, patient_id uuid not null,
 direction text not null check(direction in('in','out','call')),
 topic text not null check(topic in('question','appointment','confirm','cancel','reschedule','hours','location','faq','choice','handoff','stop','reminder','decision','custom','followup','offer','unknown')),
 body text not null check(length(body) between 1 and 1600),
 state text not null check(state in('received','recorded','queued','sending','sent','delivered','read','failed','uncertain','suppressed')),
 appointment_id uuid,expected_version int,actor uuid, provider_id text unique,
 dedupe text unique, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(org_id,id,patient_id),
 foreign key(org_id,patient_id) references pm.patients(org_id,id) on delete cascade,
 foreign key(org_id,actor) references pm.members(org_id,id),
 foreign key(org_id,appointment_id) references pm.appointments(org_id,id) on delete cascade,
 check((direction='in')=(state='received')),
 check((direction='call')=(state='recorded')),
 check((appointment_id is null)=(expected_version is null))
);
create index message_history on pm.messages(org_id,patient_id,created_at desc);
create index messages_to_deliver on pm.messages(created_at) where state in ('sending','queued');
create index scheduled_confirmations on pm.appointments(starts_at,org_id) where status in ('pending','confirmed');
select pm.protect('messages');
grant select on pm.messages to pm_runtime;
grant insert(org_id,patient_id,direction,topic,actor,body,state,appointment_id,expected_version) on pm.messages to pm_runtime;
create policy message_history on pm.messages for select to pm_runtime using(org_id=pm.org() and (pm.desk() or pm.treat(patient_id)));
create policy staff_message on pm.messages for insert to pm_runtime with check(
 org_id=pm.org() and actor=pm.actor() and (pm.desk() or pm.treat(patient_id))
 and ((direction='call' and topic in ('confirm','cancel','reschedule','followup','decision','handoff'))
    or (direction='out' and state='queued' and topic in ('custom','decision') and pm.can_contact(patient_id)
      and exists(select from pm.conversations c where c.patient_id=messages.patient_id and c.last_inbound>now()-interval '24 hours')))
 and (appointment_id is null or exists(select from pm.appointments a where a.id=messages.appointment_id and a.patient_id=messages.patient_id and a.version=expected_version))
);
-- Unstructured patient text is a separate clinician-only record. Reception only sees the event type.
create table pm.inbound_text(
 id uuid primary key,org_id uuid not null,patient_id uuid not null,
 content text not null check(length(content) between 1 and 4096),
 foreign key(org_id,id,patient_id) references pm.messages(org_id,id,patient_id) on delete cascade
);
select pm.protect('inbound_text',false,false);
grant select on pm.inbound_text to pm_runtime;
create policy patient_message on pm.inbound_text for select to pm_runtime using(org_id=pm.org() and pm.treat(patient_id));

create table pm.change_requests(
 id uuid primary key default gen_random_uuid(),org_id uuid not null,patient_id uuid not null,appointment_id uuid not null,
 kind text not null check(kind in ('cancel','reschedule')), channel text not null check(channel in ('call','whatsapp')),
 state text not null default 'pending' check(state in ('pending','approved','declined','superseded')),
 previous_start timestamptz not null, appointment_version int not null,
 options jsonb not null default '[]' check(jsonb_typeof(options)='array' and jsonb_array_length(options)<=8),
 selected jsonb, decided_by uuid,
 version integer not null default 1,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(org_id,patient_id) references pm.patients(org_id,id) on delete cascade,
 foreign key(org_id,appointment_id) references pm.appointments(org_id,id) on delete cascade,
 foreign key(org_id,decided_by) references pm.members(org_id,id),
 check((state in('approved','declined'))=(decided_by is not null)),
 check(kind='reschedule' or (selected is null and options='[]'))
);
create unique index one_pending on pm.change_requests(appointment_id) where state='pending';
create index open_work on pm.change_requests(org_id,state,created_at);
create index requests_by_patient on pm.change_requests(org_id,patient_id);
select pm.protect('change_requests');
grant select,insert(org_id,patient_id,appointment_id,kind,channel,previous_start,appointment_version,options,selected),
 update(state,decided_by,selected) on pm.change_requests to pm_runtime;
create policy request_history on pm.change_requests for select to pm_runtime using(org_id=pm.org() and (pm.desk() or pm.treat(patient_id)));
create policy record_request on pm.change_requests for insert to pm_runtime with check(
 org_id=pm.org() and channel='call' and exists(
  select from pm.appointments a where a.id=change_requests.appointment_id and a.patient_id=change_requests.patient_id
   and a.starts_at=previous_start and a.version=appointment_version and a.status in ('pending','confirmed') and a.starts_at>now())
);
create policy review_request on pm.change_requests for update to pm_runtime using(
 org_id=pm.org() and state='pending' and exists(select from pm.appointments a where a.id=change_requests.appointment_id and a.version=appointment_version)
) with check(org_id=pm.org() and decided_by=pm.actor() and state in ('approved','declined'));
create function pm.request_state() returns trigger language plpgsql set search_path='' as $$
begin
 new.version=old.version+1;
 return new;
end $$;
revoke all on function pm.request_state() from public;
create trigger request_state before update on pm.change_requests for each row execute function pm.request_state();

create function pm.reset_conversation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='appointments' then
   update pm.change_requests set state='superseded' where appointment_id=new.id and state='pending' and appointment_version<>new.version;
   update pm.messages set state='suppressed' where appointment_id=new.id and state='queued' and expected_version<>new.version;
 else
   update pm.messages set state='suppressed' where org_id=old.org_id and patient_id=old.id and state='queued';
   update pm.conversations set last_inbound=null,last_reminder=null,last_version=null where patient_id=old.id;
   update pm.change_requests set state='superseded' where org_id=old.org_id and patient_id=old.id and channel='whatsapp' and state='pending';
 end if;
 return null;
end $$;
revoke all on function pm.reset_conversation() from public;
create trigger close_request after update on pm.appointments for each row execute function pm.reset_conversation();
create trigger close_contact after update on pm.patients for each row
 when ((old.archived,old.contact_allowed,pm.message_number(old.phone)) is distinct from (new.archived,new.contact_allowed,pm.message_number(new.phone)))
 execute function pm.reset_conversation();
