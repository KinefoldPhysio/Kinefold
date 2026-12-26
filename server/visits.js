import {exerciseProgram} from './exercises.js'
import {z} from 'zod'
import {sessionSchema} from './validation.js'
import {changed,conflict,forbidden,json} from './db.js'
import {practiceDetails} from './identity.js'
import {dateKey} from '../src/lib/dates.js'
import {HttpError} from './errors.js'

const id=z.uuid(),version=z.int().positive()
export const receipt=z.strictObject({
 amount_cents:z.int().min(0).max(100000000),
 payment_received:z.boolean().nullable(),
 method:z.enum(['cash','card','transfer','other']).nullable(),
 paid_at:z.iso.date().nullable(),version:version.nullable(),
}).refine(r=>r.amount_cents===0?r.payment_received===null&&!r.paid_at&&!r.method:r.payment_received===true?!!r.paid_at:!r.paid_at&&!r.method)
const visit=sessionSchema.omit({calendar_id:true,event_id:true,payment_received:true,amount_cents:true}).extend({
 status:z.enum(['draft','complete']),
 notes:z.string().trim().max(10000).optional(),
 treatment:z.string().trim().max(10000).default(''),
 follow_up:z.iso.date().nullable().optional(),
 appointment_id:id.nullable().optional(),
 program:exerciseProgram.nullable().optional(),
 payment:receipt.nullable().optional(),
 version:version.optional()
}).refine(v=>v.status==='draft'||!!v.treatment)
const columns=['session_date','status','assessment','pain_management','symptoms','pain_score','msk_ultrasound','treatment','progress','plan','notes','observations','follow_up','program']

export async function applyPayment(db,visit,payment,service,zone){
 const existing=await db.first('select * from charges where visit_id=$1 for update',[visit.id])
 if(payment===undefined){
   if(existing&&existing.service_date!==visit.session_date)
     await db.query('update charges set service_date=$1 where id=$2',[visit.session_date,existing.id])
   return
 }
 if(existing?.parts.length)conflict('Use Payments to review the individual receipts for this visit.')
 if(payment===null){
  if(existing)conflict('Use the payment fields to correct this amount. A recorded payment cannot be cleared by a blank form.')
  return
 }
 if(visit.status!=='complete')throw new HttpError(400,'Complete the note before recording a payment.')
 if(payment.paid_at&&payment.paid_at>dateKey(new Date(),zone))throw new HttpError(400,'Payment date cannot be in the future.')
 if((existing?.version??null)!==payment.version)conflict('The payment was changed separately. Review it again before saving.')
 const values=[payment.amount_cents,payment.payment_received,payment.method,payment.paid_at,visit.session_date]
 if(existing)await changed(db,'update charges set amount_cents=$1,payment_received=$2,method=$3,paid_at=$4,service_date=$5 where id=$6 and version=$7 returning id',[...values,existing.id,payment.version])
 else await db.query("insert into charges(org_id,amount_cents,payment_received,method,paid_at,service_date,patient_id,practitioner,visit_id,service) values(pm.org(),$1,$2,$3,$4,$5,$6,$7,$8,$9)",[...values,visit.patient_id,visit.practitioner,visit.id,service||'Physiotherapy'])
}
export async function saveVisit({db,body,params,me,rights}){
 const key=params.id?id.parse(params.id):null
 const data=visit.parse(body)
 if(data.payment!==undefined&&me.job==='junior')forbidden()
 if(data.program!==undefined&&!rights.prescribe)forbidden()
 const clinical=await db.need('select id,archived from patients where id=$1 and pm.treat(id) for share',[data.patient_id])
 if(clinical.archived&&!key)conflict('Restore the patient before recording a new visit.')
 const practice=await practiceDetails(db)
 let current=null
 if(key){
  current=await db.need('select * from visits where id=$1 and practitioner=pm.actor() for update',[key])
  if(current.version!==data.version)conflict()
  if(current.status==='complete'&&data.status==='draft')conflict('Completed visits cannot be reverted to drafts.')
  if(current.patient_id!==data.patient_id||current.appointment_id!==(data.appointment_id||null))forbidden()
 }else if(data.version)conflict()
 let appointment
 if(data.appointment_id){
   appointment=await db.need('select * from appointments where id=$1 and practitioner=pm.actor() and patient_id=$2 for update',[data.appointment_id,data.patient_id])
   if(['cancelled','blocked','no_show'].includes(appointment.status))conflict('Update the appointment status before adding notes.')
   if(dateKey(appointment.starts_at,practice.zone)!==data.session_date)conflict('Use the date of the appointment.')
   if(!key&&await db.first('select id from visits where appointment_id=$1',[appointment.id]))conflict('This appointment already has a note. Open the existing one to continue.')
 }
 const fields=columns.filter(k=>k in data)
 const values=fields.map(k=>['observations','program'].includes(k)&&data[k]?json(data[k]):data[k])
 const args=fields.map((_,i)=>'$'+(i+3))
 const saved=key?await changed(db,'update visits set '+fields.map((k,i)=>k+'='+args[i]).join(',')+' where id=$1 and version=$2 returning *',[key,data.version,...values])
 :await db.need('insert into visits(org_id,practitioner,patient_id,appointment_id,'+fields.join(',')+') values(pm.org(),pm.actor(),$1,$2,'+args.join(',')+') returning *',[data.patient_id,data.appointment_id||null,...values])
 if(appointment&&appointment.status!=='completed'&&data.status==='complete'){
   await changed(db,"update appointments set status='completed' where id=$1 and version=$2 returning id",[appointment.id,appointment.version])
 }
 if(me.job!=='junior')await applyPayment(db,saved,data.payment,appointment?.service,practice.zone)
 return {id:saved.id,patient_id:saved.patient_id,version:saved.version,status:saved.status}
}
export function visitRoutes(route){
 route('post','/visits','clinical',saveVisit)
 route('put','/visits/:id','clinical',saveVisit)
 route('delete','/visits/:id','remove',async({db,params,body})=>{
   const v=z.strictObject({version}).parse(body)
   await changed(db,'delete from visits where id=$1 and version=$2 and practitioner=pm.actor() returning id',[id.parse(params.id),v.version])
 })
 route('get','/visits/:id/history','clinical',({db,params})=>db.rows('select * from visit_versions where visit_id=$1 order by replaced_at desc',[id.parse(params.id)]))
 route('get','/documentation','clinical',({db})=>db.rows(
   "select a.*,s.id as visit_id,coalesce(s.status,'missing') as note_status from appointments a left join visits s on s.appointment_id=a.id where a.practitioner=pm.actor() and a.status='completed' and pm.treat(a.patient_id) order by a.starts_at desc"))
}
