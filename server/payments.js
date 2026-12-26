import {z} from 'zod'
import {dateKey} from '../src/lib/dates.js'
import {changed,conflict,forbidden,json} from './db.js'
import {HttpError} from './errors.js'
import {practiceDetails} from './identity.js'
import {receipt} from './visits.js'

const id=z.uuid(),version=z.int().positive()
const portion=z.strictObject({amount_cents:z.int().min(1).max(100000000),paid_at:z.iso.date(),method:z.enum(['cash','card','transfer','other'])})
const create=z.strictObject({appointment_id:id.nullable(),visit_id:id.nullable(),payment:receipt,first:portion.optional()})
 .refine(v=>!!v.appointment_id!==!!v.visit_id&&v.payment.version===null)
const update=z.discriminatedUnion('action',[
 z.strictObject({action:z.literal('collect'),version,receipt:portion}),
 z.strictObject({action:z.literal('undo'),version,index:z.int().min(0).max(99)}),
 z.strictObject({action:z.literal('correct'),version,payment:receipt}),
])
const fields='id,visit_id,appointment_id,patient_id,service_date,practitioner,service,amount_cents,collected_cents,payment_received,paid_at,method,parts,version'
function validPayment(payment,first,day){
 if(payment.payment_received===null&&payment.amount_cents>0)throw new HttpError(400,'Choose a payment status.')
 if(payment.paid_at>day||first?.paid_at>day)throw new HttpError(400,'Payment date cannot be in the future.')
 if(first&&(payment.payment_received||first.amount_cents>payment.amount_cents))throw new HttpError(400,'Check the amount collected against the visit price.')
}
export async function billable(db,patient){
 const args=patient?[patient]:[]
 const filter=patient?' where patient_id=$1':''
 const unpriced=await db.rows('select * from unpriced()'+filter+' order by service_date desc',args)
 const charges=await db.rows('select '+fields+' from charges'+filter+' order by service_date desc,created_at desc',args)
 return {unpriced,charges}
}
export function paymentRoutes(route){
 route('get','/payments','payments',({db,query})=>billable(db,query.patient_id?id.parse(query.patient_id):null))
 route('get','/payments/:id/history','payments',async({db,params})=>{
  const c=await db.need('select id from charges where id=$1',[id.parse(params.id)])
  return db.rows('select actor,replaced_at,content from charge_versions where charge_id=$1 order by replaced_at desc',[c.id])
 })
 route('post','/payments','payments',async({db,body})=>{
  const {appointment_id,visit_id,payment,first}=create.parse(body)
  const practice=await practiceDetails(db)
  validPayment(payment,first,dateKey(new Date(),practice.zone))
  if(appointment_id)await db.need('select id from appointments where id=$1 for update',[appointment_id])
  const slot=await db.first('select * from unpriced() where appointment_id=$1 or visit_id=$2',[appointment_id,visit_id])
  if(!slot)conflict('This service is unavailable or has already been priced. Refresh the payment register.')
  const params=[slot.patient_id,slot.practitioner,slot.visit_id,slot.appointment_id,slot.service,slot.service_date,
    payment.amount_cents,payment.payment_received,payment.paid_at,payment.method,json(first?[first]:[])]
  return db.need('insert into charges(org_id,patient_id,practitioner,visit_id,appointment_id,service,service_date,amount_cents,payment_received,paid_at,method,parts) values(pm.org(),$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning '+fields,params)
 })
 route('patch','/payments/:id','payments',async({db,params,body,me})=>{
   const data=update.parse(body)
   const current=await db.need('select * from charges where id=$1 for update',[id.parse(params.id)])
   if(current.version!==data.version)conflict('Another payment was recorded. Review the balance before collecting again.')
   const today=dateKey(new Date(),(await practiceDetails(db)).zone)
   if(data.action==='correct'){
    if(me.job==='secretary'&&(current.amount_cents!==data.payment.amount_cents||current.collected_cents))forbidden()
    if(current.parts.length)conflict('Review the individual receipts before changing the total.')
    const p=data.payment
    validPayment(p,null,today)
    return changed(db,'update charges set amount_cents=$3,payment_received=$4,method=$5,paid_at=$6 where id=$1 and version=$2 returning '+fields,[current.id,current.version,p.amount_cents,p.payment_received,p.method,p.paid_at])
   }
   const parts=[...current.parts]
   if(data.action==='collect'){
     if(data.receipt.paid_at>today)throw new HttpError(400,'Payment date cannot be in the future.')
     if(data.receipt.amount_cents>current.amount_cents-current.collected_cents)conflict('This amount exceeds the outstanding balance.')
     if(parts.length>=100)conflict('The receipt history on this service is full.')
     parts.push(data.receipt)
   }else{
     if(me.job==='secretary')forbidden()
     if(!parts[data.index])conflict()
     parts.splice(data.index,1)
   }
   return changed(db,'update charges set parts=$3,payment_received=false,paid_at=null,method=null where id=$1 and version=$2 returning '+fields,[current.id,current.version,json(parts)])
 })
}
