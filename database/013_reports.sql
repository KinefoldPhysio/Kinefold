set local search_path=pg_catalog,pm;
create index completed_patient_history on pm.appointments(org_id,patient_id,starts_at) where status='completed';
create index reporting_visits on pm.visits(org_id,session_date) include(status,practitioner);
create index paid_installments on pm.charges(org_id) where parts<>'[]';
create index undated_payments on pm.charges(org_id,service_date) where payment_received and paid_at is null;
-- An owner may count missing records across practitioners without access to
-- medical text or patient identities. Other clinicians get their workload only.
create function pm.documentation(first_day date,last_day date)
 returns table (practitioner uuid,day date,completed int,signed int,drafts int,missing int)
 language sql stable security definer set search_path='' as $$
 select a.practitioner,(a.starts_at at time zone p.zone)::date,
   count(*)::int,count(*) filter(where v.status='complete')::int,
   count(*) filter(where v.status='draft')::int,count(*) filter(where v.id is null)::int
 from pm.appointments a join pm.practices p on p.id=a.org_id
 left join pm.visits v on v.appointment_id=a.id and v.org_id=a.org_id
 where a.org_id=pm.org() and a.status='completed' and
   (pm.admin() or (pm.clinical() and a.practitioner=pm.actor() and pm.treat(a.patient_id)))
   and last_day between first_day and first_day+365
   and a.starts_at>=first_day::timestamp at time zone p.zone
   and a.starts_at<(last_day+1)::timestamp at time zone p.zone
 group by 1,2
$$;
revoke all on function pm.documentation(date,date) from public;
grant execute on function pm.documentation(date,date) to pm_runtime;
