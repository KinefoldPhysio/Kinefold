// Each section is executed in the caller's existing transaction. One bounded
// result for both date windows keeps private identifiers out of the response.
export function reportQuery({admin,clinical}){
 const blocks=[
  ['staff',staffSql],['bookings',bookingSql],['attendance',patientSql]
 ]
 if(clinical)blocks.push(['notes',documentationSql],['casework',clinicalSql],['followup',followupSql])
 if(admin)blocks.push(['charges',chargesSql],['revenue',collectionSql],['unpriced',unpricedSql],['overhead',expenseSql],['rent',rentSql],['budget',budgetSql])
 return 'select '+blocks.map(([label,sql])=>"coalesce((select json_agg(r) from ("+sql+") r),'[]'::json) as "+label).join(',\n')
}

// $1..$4 are the inclusive comparison and selected date ranges. $5 is the
// authorized practitioner filter, $6 the practice time zone, $7 and $8 the
// corresponding half-open UTC bounds for indexed appointment scans.
const staffSql=`
 select id,name,availability,suspended,job from members
 where (pm.desk() or id=pm.actor()) and ($5::uuid is null or id=$5)`

const bookingSql=`
 select (starts_at at time zone $6)::date as day,practitioner,
 count(*) filter(where patient_id is not null)::int as visits,
 count(*) filter(where status='completed')::int as done,
 count(*) filter(where status='cancelled' and patient_id is not null)::int as cancelled,
 count(*) filter(where status='no_show')::int as "noShow",
 count(*) filter(where status in('pending','confirmed','arrived'))::int as open,
 count(*) filter(where ends_at<now() and status in('pending','confirmed','arrived'))::int as overdue,
 coalesce(sum(extract(epoch from ends_at-starts_at)/60) filter(where status='blocked'),0)::int as blocked,
 coalesce(sum(extract(epoch from ends_at-starts_at)/60) filter(where status in('pending','confirmed','completed','arrived')),0)::int as used
 from appointments where starts_at>=$7::timestamptz and starts_at<$8::timestamptz
 and ($5::uuid is null or practitioner=$5)
 group by 1,2`

const patientSql=`
 with attendance as (
  select patient_id,(starts_at at time zone $6)::date as day from appointments
  where status='completed' and starts_at<$8::timestamptz and ($5::uuid is null or practitioner=$5)
 ), people as (
  select patient_id,min(day) as first_day,
   bool_or(day between $1::date and $2::date) as prior,
   bool_or(day between $3::date and $4::date) as recent
  from attendance group by patient_id
 )
 select count(*) filter(where recent)::int as seen,
 count(*) filter(where recent and first_day>=$3::date)::int as new,
 count(*) filter(where prior)::int as past,
 count(*) filter(where prior and first_day>=$1::date)::int as first,
 count(*) filter(where prior and recent)::int as retained
 from people`

const documentationSql=`
 select * from pm.documentation($1,$2) where ($5::uuid is null or practitioner=$5)
 union all select * from pm.documentation($3,$4) where ($5::uuid is null or practitioner=$5)`

// RLS applies to case-level data even for an administrator. No patient IDs
// leave this statement. Only pairs on distinct days enter pain comparisons.
const clinicalSql=`
 with caseload as (
  select patient_id,session_date as day,created_at,status,pain_score,appointment_id,
   case when session_date>=$3::date then 'current' else 'previous' end as period,
   case when observations->>'adherence' ~ '^[0-9]+([.][0-9]+)?$' then (observations->>'adherence')::numeric end as adherence,
   case when jsonb_typeof(observations->'measures')='array' then jsonb_array_length(observations->'measures') else 0 end as measures
  from visits where (session_date between $1::date and $2::date or session_date between $3::date and $4::date)
   and ($5::uuid is null or practitioner=$5)
 ), summary as (
  select period,patient_id,count(*) as visits,count(*) filter(where appointment_id is null) as standalone,
   sum(measures) as measures,avg(adherence) as adherence,
   count(distinct day) filter(where pain_score is not null) as dates,
   (array_agg(pain_score order by day,created_at) filter(where pain_score is not null))[1] as initial,
   (array_agg(pain_score order by day desc,created_at desc) filter(where pain_score is not null))[1] as latest
  from caseload where status='complete' group by period,patient_id
 ), totals as (
  select period,count(*) as patients,sum(standalone) as standalone,sum(measures) as measures,
   count(adherence) as reporting,round(avg(adherence),1) as adherence,
   count(*) filter(where dates>=2) as paired,
   round(avg(initial) filter(where dates>=2),1) as initial,
   round(avg(latest) filter(where dates>=2),1) as latest,
   count(*) filter(where dates>=2 and latest<initial) as lower,
   count(*) filter(where dates>=2 and latest>initial) as higher
  from summary group by period
 ), daily as (
  select period,day,count(*) filter(where status='complete')::int as sessions,
    count(*) filter(where status='draft' and appointment_id is null)::int as standalone_drafts
  from caseload group by period,day
 )
 select period,json_agg(json_build_object('day',day,'sessions',sessions,'standalone_drafts',standalone_drafts)) as daily,
  (select row_to_json(t) from totals t where t.period=d.period) as stats
 from daily d group by period`

const followupSql=`
 with latest as (
  select distinct on(patient_id) patient_id,follow_up,practitioner
  from visits where status='complete' order by patient_id,session_date desc,created_at desc
 )
 select count(*)::int as due from latest v join patients p on p.id=v.patient_id
 where not p.archived and v.practitioner=pm.actor() and ($5::uuid is null or v.practitioner=$5)
 and v.follow_up<=(now() at time zone $6)::date and not exists(
  select from appointments a where a.patient_id=p.id and a.status in ('pending','confirmed','arrived') and a.ends_at>now())`

const chargesSql=`
 select service_date as day,sum(amount_cents) as billed,count(*) as priced,
 coalesce(sum(amount_cents-collected_cents) filter(where payment_received is false),0) as due,
 count(*) filter(where payment_received is false) as unpaid,
 coalesce(sum(amount_cents) filter(where payment_received is null and amount_cents>0),0) as unknown,
 coalesce(sum(amount_cents) filter(where payment_received and paid_at is null),0) as undated
 from charges where service_date between $1::date and $4::date and ($5::uuid is null or practitioner=$5)
 group by 1`
const collectionSql=`
 select paid_at as day,practitioner,service,method,sum(amount_cents) as total
 from collections where paid_at between $1::date and $4::date and ($5::uuid is null or practitioner=$5)
 group by 1,2,3,4`
const unpricedSql=`
 select service_date as day,count(*)::int as n from unpriced()
 where service_date between $1::date and $4::date and ($5::uuid is null or practitioner=$5) group by 1`
const expenseSql=`
 select paid_on as day,category,sum(amount_cents) as total from expenses
 where $5::uuid is null and not voided and paid_on between $1::date and $4::date group by 1,2`
const rentSql=`
 select paid_on as day,sum(amount_cents) as total from rent_payments
 where $5::uuid is null and org_id=pm.org() and state='confirmed' and paid_on between $1::date and $4::date group by 1`
const budgetSql=`
 select month,amount_cents from budgets where $5::uuid is null and
 month between date_trunc('month',$1::date)::date and $4::date`
