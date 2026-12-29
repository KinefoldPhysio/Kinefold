import {z} from 'zod'
import {uuid} from './validation.js'
import {forbidden} from './db.js'

export const chartFields=['condition','referred_by','symptoms','imaging_findings','assessment','pain_management','underlying_conditions','medication','history','goals','intake']

// Under the pm_runtime role, RLS remains authoritative for every relation.
// No list mode can return full notes, intake answers, drawings or exercise plans.
const projection=z.union([
 z.strictObject({view:z.enum(['roster','search','directory','visits']).default('roster')}),
 z.strictObject({view:z.enum(['chart','edit']),patient:uuid}),
 z.strictObject({view:z.literal('visit'),visit:uuid})
])
const compact='p.id,p.name,p.phone,p.age,p.practitioner,p.cover,p.archived,p.contact_allowed'
const order=' order by lower(p.name),p.id'

async function chart(db,rights,request) {
 let patientId=request.patient
 if(request.view==='visit'){
   if(!rights.clinical)forbidden()
   patientId=(await db.need('select patient_id from visits where id=$1',[request.visit])).patient_id
 }
 const patient=await db.first('select * from patients where id=$1',[patientId])
 if(!patient)return {patients:[],sessions:[]}
 const matches=request.view==='edit'
   ?await db.rows('select id,name,phone,archived from patients where id<>$1',[patientId]):[]
 const patients=[patient,...matches]
 // Use the same practitioner/desk scope as the calendar. No hidden calendars
 // or clinical preparation are pulled into the shortcut.
 const upcoming=request.view==='chart'?await db.first(`select id,starts_at,status
 from appointments where patient_id=$1 and status in ('pending','confirmed','arrived')
 and ends_at>now() order by starts_at,id limit 1`,[patientId]):undefined
 if(!rights.clinical)return {patients,sessions:[],upcoming}
 const medical=await db.first('select '+chartFields.join(',')+' from charts where id=$1',[patientId])
 if(medical)Object.assign(patient,medical)
 const sessions=await db.rows(`select v.*, c.amount_cents,c.collected_cents,
 jsonb_array_length(c.parts) as payment_count,c.payment_received,c.method,c.paid_at,
 c.id as charge_id,c.version as charge_version
 from visits v left join charges c on c.visit_id=v.id and c.org_id=v.org_id
 where v.patient_id=$1 order by v.session_date desc,v.created_at desc,v.id desc`,[patientId])
 return {patients,sessions,upcoming}
}

export async function recordView({db,rights,query}){
 const request=projection.parse(query)
 const {view}=request
 if(['chart','edit','visit'].includes(view))return chart(db,rights,request)
 if(view==='visits'&&!rights.clinical)forbidden()
 if(view==='roster'||!rights.clinical){
   const patients=await db.rows('select '+compact+' from patients p'+order)
   return {patients,sessions:[]}
 }
 const summary=view==='directory'
 const balances=summary&&rights.payments
 const patients=await db.rows(`select `+compact+`,c.condition,c.referred_by`+
   (summary?',v.last_visit':'')+(balances?',coalesce(b.pending_cents,0)::float8 as pending_cents':'')+
   ` from patients p left join charts c on c.id=p.id`+
   (summary?` left join (select patient_id,max(session_date) as last_visit
    from visits where status='complete' group by patient_id) v on v.patient_id=p.id`:'')+
   (balances?` left join (select patient_id,sum(amount_cents-coalesce(collected_cents,0)) as pending_cents
    from charges where payment_received is not true and amount_cents>0 group by patient_id) b on b.patient_id=p.id`:'')+order)
 const sessions=view==='visits'?await db.rows(`select id,patient_id,practitioner,status,session_date,pain_score,follow_up from visits
 order by session_date desc,created_at desc,id desc`):[]
 return {patients,sessions}
}

export async function preparation({db,params}){
 const booking=await db.need(`select a.patient_id,a.id,(a.starts_at at time zone p.zone)::date as day
 from appointments a join practices p on p.id=a.org_id
 where a.id=$1 and pm.treat(a.patient_id)`,[uuid.parse(params.id)])
 const patient=await db.first('select condition,assessment,symptoms,goals from charts where id=$1',[booking.patient_id])
 const visit=await db.first('select id,status from visits where appointment_id=$1',[booking.id])
 const previous=await db.first(`select session_date,assessment,treatment,progress,plan,pain_score from visits
 where patient_id=$1 and appointment_id is distinct from $2 and status='complete' and session_date<=$3
 order by session_date desc,created_at desc,id desc limit 1`,[booking.patient_id,booking.id,booking.day])
 const {count}=await db.need(`select count(*)::integer as count from visits
 where patient_id=$1 and appointment_id is distinct from $2 and status='draft'`,[booking.patient_id,booking.id])
 return {patient_id:booking.patient_id,patient,previous,visit,pending:count}
}
