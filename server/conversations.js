import {businessSender} from './business-sender.js'
import {z} from 'zod'
import {dateKey,formatDate} from '../src/lib/dates.js'
import {ampm,duration,calendarTime} from '../src/lib/schedule.js'
import {openTimes,reviseBooking,instant} from './booking.js'
import {practiceDetails} from './identity.js'
import {HttpError} from './errors.js'
import {changed,conflict,json} from './db.js'
import {suggestions,stamp,handoffText,adminInfo,interpret,intentText} from './conversation-language.js'

const id=z.uuid(),version=z.int().positive()
const time=z.strictObject({day:z.iso.date(),time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)})
const request=z.strictObject({kind:z.enum(['cancel','reschedule']),version,selected:time.nullable().optional()})
const decision=z.strictObject({approve:z.boolean(),version,agreed:z.boolean().optional(),selected:time.nullable().optional()})
const active="status in ('pending','confirmed') and starts_at>now()"
const pending="state='pending'"
export async function thread(db,org,patient){
 await db.query('insert into conversations(org_id,patient_id) values($1,$2) on conflict(patient_id) do nothing',[org,patient])
 return db.need("select *,coalesce(last_inbound>now()-interval '24 hours',false) as can_reply from conversations where patient_id=$1 for update",[patient])
}
async function writeStaff(db,me,patient,topic,body,booking,sender=null){
 return db.need('insert into messages(org_id,patient_id,direction,topic,body,state,actor,appointment_id,expected_version,business_number) values(pm.org(),$1,$2,$3,$4,$5,$6,$7,$8,$9) returning id,state',
 [patient,sender?'out':'call',topic,body,sender?'queued':'recorded',me.id,booking?.id??null,booking?.version??null,sender])
}
export async function alternatives(db,a,practice,now=Date.now()){
 // The slot service uses pm.actor() to limit free/busy and room visibility.
 if(!await db.first("select id from members where id=$1 and not suspended and job<>'secretary'",[a.practitioner]))return []
 if(a.room_id&&!await db.first('select id from room_options() where id=$1',[a.room_id]))return []
 const base=dateKey(now,practice.zone)
 const from=dateKey(a.starts_at,practice.zone)>base?dateKey(a.starts_at,practice.zone):base
 const slots=await openTimes(db,{from,days:10,practitioner:a.practitioner,room_id:a.room_id,patient_id:a.patient_id,duration:duration(a),except:a.id,now:now+30*60000,limit:130},practice)
 const current=calendarTime(a,practice.zone)
 return suggestions(slots.filter(s=>s.day!==current.day||s.time!==current.time),current.time)
}
function checkNewTime(a,slot,zone){
 if(!slot)throw new HttpError(400,'Select a new date and time agreed with the patient.')
 const at=Date.parse(instant(slot.day,slot.time,zone))
 if(at<=Date.now()||at===Date.parse(a.starts_at))conflict('Choose a different future time.')
}
async function makeRequest(db,a,kind,channel,practice,selected){
 if(kind==='cancel'&&selected)throw new HttpError(400,'A cancellation cannot have a new time.')
 if(selected)checkNewTime(a,selected,practice.zone)
 const options=kind==='reschedule'?await alternatives(db,a,practice):[]
 return db.need('insert into change_requests(org_id,patient_id,appointment_id,kind,channel,appointment_version,previous_start,options,selected) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *',
 [a.org_id,a.patient_id,a.id,kind,channel,a.version,a.starts_at,json(options),selected?json(selected):null])
}
async function incomingAppointment(db,pid){
 return db.rows("select * from appointments where patient_id=$1 and "+active+" order by starts_at limit 5 for update",[pid])
}

async function handleReply(db,clinic,p,chat,topic,text){
 const handoff=async()=>{
   await db.query('update conversations set takeover=true,needs_reply=true where id=$1',[chat.id])
   return {body:handoffText,topic:'handoff'}
 }
 if(topic==='stop'){
   await db.query('update patients set contact_allowed=false where id=$1',[p.id])
   await db.query('update conversations set needs_reply=false where id=$1',[chat.id])
   return null
 }
 if(chat.takeover){
   await db.query('update conversations set needs_reply=true where id=$1',[chat.id])
   return null
 }
 if(['hours','location','faq','question'].includes(topic)){
  const body=adminInfo(topic,clinic)
  return body?{body,topic}:handoff()
 }
 if(['handoff','unknown'].includes(topic))return handoff()
 const appointments=await incomingAppointment(db,p.id)
 if(topic==='appointment'){
   if(!appointments.length)return {topic,body:'No upcoming appointments were found. Reply HUMAN for assistance.'}
   return {topic,body:'Upcoming appointments\n'+appointments.map(a=>stamp(a.starts_at,clinic.zone)).join('\n')+
      (appointments.length>1?'\nReply HUMAN for changes to a specific visit.':'\nReply CONFIRM, CANCEL or RESCHEDULE.')}
 }
 const waiting=await db.rows("select * from change_requests where patient_id=$1 and state='pending' order by created_at for update",[p.id])
 if(topic==='choice'){
   if(waiting.length!==1)return handoff()
   const r=waiting[0],selection=r.options[Number(text.trim())-1]
   const a=appointments.find(a=>a.id===r.appointment_id&&a.version===r.appointment_version)
   if(!selection||r.channel!=='whatsapp'||!a||r.selected||Date.parse(instant(selection.day,selection.time,clinic.zone))<=Date.now())return handoff()
   await db.query('update change_requests set selected=$2 where id=$1',[r.id,json(selection)])
   return {topic,appointment:a,body:'We received your preference. Your current appointment stays in place until the clinic approves the change.'}
 }
 if(appointments.length!==1||waiting.length)return handoff()
 const a=appointments[0]
 const anchored=chat.last_reminder===a.id&&chat.last_version===a.version
 if(chat.last_reminder&&!anchored)return handoff()
 if(topic==='confirm'){
   const direct=/^(confirm|confirm appointment|je confirme|تأكيد)[.!]*$/iu.test(text.trim())
   if(!direct){
    const latest=await db.first("select topic,state from messages where patient_id=$1 and direction='out' order by created_at desc limit 1",[p.id])
    if(!anchored||latest?.topic!=='reminder'||!['sent','delivered','read'].includes(latest.state))return handoff()
   }
   const updated=a.status==='confirmed'?a:await db.need("update appointments set status='confirmed' where id=$1 and version=$2 returning *",[a.id,a.version])
   await db.query('update conversations set last_reminder=$2,last_version=$3 where id=$1',[chat.id,a.id,updated.version])
   return {topic,appointment:updated,body:'Confirmed for '+stamp(a.starts_at,clinic.zone)+'. Thank you.'}
 }
 if(!['cancel','reschedule'].includes(topic))return handoff()
 await db.query("select set_config('pm.actor',$1,true)",[a.practitioner])
 let options
 try{
  if(topic==='reschedule')options=await alternatives(db,a,clinic)
 }finally{await db.query("select set_config('pm.actor','',true)")}
 const r=await db.need("insert into change_requests(org_id,patient_id,appointment_id,kind,channel,appointment_version,previous_start,options) values($1,$2,$3,$4,'whatsapp',$5,$6,$7) returning *",[p.org_id,p.id,a.id,topic,a.version,a.starts_at,json(options||[])])
 if(!r.options.length)return {topic,appointment:a,body:(topic==='cancel'?'Cancellation':'Rescheduling')+' requested. Your current appointment stays in place until the clinic approves the change.'}
 const offer=r.options.map((s,i)=>(i+1)+'. '+formatDate(s.day,{weekday:'short',month:'short'})+' at '+ampm(s.time))
 return {topic:'offer',appointment:a,body:'Which time would you prefer? ('+clinic.zone+')\n'+offer.join('\n')+'\nReply with the number. These times are not reserved. Your appointment stays unchanged until staff approval.'}
}

// Verified provider input only. Never dispatch raw messages to a language service or a secretary.
export async function inbound(database,{org,phone,sid,text,sender,transport,stop=false}){
 return database.worker(async db=>{
  const people=await db.rows('select * from patients where org_id=$1 and pm.message_number(phone)=$2 order by id for update',[org,phone])
  const topic=stop?'stop':interpret(text)
  // Opt-outs apply across the clinic, even when sent to a retired sender.
  if(topic!=='stop'&&(await businessSender(db,transport,org))?.number!==sender)return
  if(people.length!==1){
   if(topic==='stop')await db.query('update patients set contact_allowed=false where org_id=$1 and pm.message_number(phone)=$2 and contact_allowed',[org,phone])
   return
  }
  const p=people[0]
  if(!p.contact_allowed||p.archived)return
  const clinic=await db.need('select id,name,zone,phone,address,hours,faq from practices where id=$1',[org])
  const msg=await db.first("insert into messages(org_id,patient_id,provider_id,direction,topic,body,state,business_number) values($1,$2,$3,'in',$4,$5,'received',$6) on conflict(provider_id) do nothing returning id",[org,p.id,sid,topic,intentText[topic],sender])
  if(!msg)return
  if(text)await db.query('insert into inbound_text(id,org_id,patient_id,content) values($1,$2,$3,$4)',[msg.id,org,p.id,text])
  const chat=await thread(db,org,p.id)
  if(chat.last_sender!==sender){
    chat.last_reminder=null
    chat.last_version=null
  }
  await db.query('update conversations set last_inbound=now(),last_sender=$2,last_reminder=$3,last_version=$4 where id=$1',[chat.id,sender,chat.last_reminder,chat.last_version])
  const result=await handleReply(db,clinic,p,chat,topic,text)
  if(!result)return
  const {appointment:a}=result
  await db.query("insert into messages(org_id,patient_id,direction,topic,body,state,appointment_id,expected_version,dedupe,business_number) values($1,$2,'out',$3,$4,'queued',$5,$6,$7,$8)",[org,p.id,result.topic,result.body,a?.id??null,a?.version??null,'reply:'+sid,sender])
 })
}

export async function pendingChanges(db){
 return db.rows("select r.id,r.patient_id,r.kind,r.channel,r.selected,r.created_at,r.previous_start,a.practitioner from change_requests r join appointments a on a.id=r.appointment_id where r.state='pending' order by r.created_at")
}
export function conversationRoutes(route,transport){
 route('get','/inbox',null,async({db,me})=>{
  const sender=await businessSender(db,transport,me.org_id)
  return {
  connected:!!sender,automated:!!sender?.template,
  pending:await pendingChanges(db),
  threads:await db.rows("select c.patient_id,c.updated_at,c.takeover,c.needs_reply,last.body,last.direction,last.state,last.created_at from conversations c left join lateral (select body,direction,state,created_at from messages where patient_id=c.patient_id order by created_at desc,direction desc limit 1) last on true order by c.needs_reply desc,c.updated_at desc"),
  failures:await db.rows("select distinct on (patient_id) patient_id,state,created_at from messages m where state in ('failed','uncertain','suppressed') and created_at>now()-interval '7 days' and not exists(select 1 from messages x where x.patient_id=m.patient_id and x.created_at>m.created_at and x.direction<>'in') order by patient_id,created_at desc")
 }})
 route('get','/inbox/:id',null,async({db,params,me})=>{
  const pid=id.parse(params.id)
  const person=await db.need('select id,pm.can_contact(id) as eligible from patients where id=$1',[pid])
  const sender=await businessSender(db,transport,me.org_id)
  const chat=await db.first("select takeover,needs_reply,updated_at,last_inbound,coalesce(last_sender=$2 and last_inbound>now()-interval '24 hours',false) as recent from conversations where patient_id=$1",[pid,sender?.number??null])
  const messages=await db.rows("select m.id,m.actor,m.body,m.state,m.direction,m.created_at,m.topic,t.content from messages m left join inbound_text t on t.id=m.id where m.patient_id=$1 order by m.created_at desc,m.direction desc limit 100",[pid])
  const requests=await db.rows("select * from change_requests where patient_id=$1 order by (state='pending') desc,created_at desc limit 50",[pid])
  const appointments=await db.rows("select * from appointments where patient_id=$1 and "+active+" order by starts_at limit 100",[pid])
  return {messages:messages.reverse(),requests,appointments,chat,eligible:person.eligible,connected:!!sender}
 })
 route('post','/inbox/:id',null,async({db,me,params,body})=>{
   const data=z.discriminatedUnion('action',[
    z.strictObject({action:z.enum(['takeover','resume','handled','call'])}),
    z.strictObject({action:z.literal('reply'),text:z.string().trim().min(1).max(1200)})
   ]).parse(body)
   const patient=await db.need('select id,pm.can_contact(id) as eligible,archived from patients where id=$1 for share',[id.parse(params.id)])
   const chat=await thread(db,me.org_id,patient.id)
   if(data.action==='reply'){
    const sender=await businessSender(db,transport,me.org_id)
    if(!sender||sender.number!==chat.last_sender||!chat.can_reply||!patient.eligible)conflict('Messaging is unavailable. Check consent, the phone number and the reply window.')
    await writeStaff(db,me,patient.id,'custom',data.text,null,sender.number)
   }else if(data.action==='call'){
    await writeStaff(db,me,patient.id,'followup','Phone follow-up recorded.')
   }else if(['takeover','resume'].includes(data.action)){
    await writeStaff(db,me,patient.id,'handoff',data.action==='resume'?'Assistant resumed.':'Staff took over the conversation.')
   }
   return db.need('update conversations set takeover=$1,needs_reply=$2 where patient_id=$3 returning takeover,needs_reply',
    [data.action==='resume'?false:['takeover','reply'].includes(data.action)||chat.takeover,data.action==='takeover'&&chat.needs_reply,patient.id])
 })
 route('post','/appointments/:id/request',null,async({db,me,params,body})=>{
  const data=request.parse(body)
  const a=await db.need("select * from appointments where id=$1 and "+active+" for update",[id.parse(params.id)])
  if(a.version!==data.version)conflict()
  const practice=await practiceDetails(db)
  const r=await makeRequest(db,a,data.kind,'call',practice,data.selected)
  await thread(db,me.org_id,a.patient_id)
  await writeStaff(db,me,a.patient_id,data.kind,intentText[data.kind]+' by phone.',a)
  return r
 })
 route('post','/requests/:id/decision',null,async({db,me,params,body})=>{
  const data=decision.parse(body)
  const r=await db.need('select * from change_requests where id=$1 and '+pending,[id.parse(params.id)])
  const a=await db.need('select * from appointments where id=$1 for update',[r.appointment_id])
  if(a.version!==r.appointment_version||r.version!==data.version)conflict()
  const selected=data.selected||r.selected
  const clinic=await practiceDetails(db)
  const change=r.kind==='reschedule'
  if(data.approve){
   if(Date.parse(a.starts_at)<=Date.now())conflict('The appointment has already started. Resolve this request and review attendance in Calendar.')
   if(change){
    checkNewTime(a,selected,clinic.zone)
    const exact=r.selected&&r.selected.day===selected.day&&r.selected.time===selected.time
    if(!exact&&!data.agreed)throw new HttpError(400,'Confirm the new time with the patient before approval.')
   }
  }
  await changed(db,"update change_requests set state=$1,decided_by=pm.actor(),selected=$2 where id=$3 and state='pending' and version=$4 returning id",
   [data.approve?'approved':'declined',change&&selected?json(selected):null,r.id,data.version])
  const saved=data.approve?await reviseBooking(db,a.id,{version:a.version,...(change?{...selected,status:'confirmed'}:{status:'cancelled'})},clinic.zone):a
  const text=data.approve?change?'Your appointment has moved to '+stamp(saved.starts_at,clinic.zone)+'.':'Your appointment on '+stamp(a.starts_at,clinic.zone)+' has been cancelled.':'Your requested change was declined. Your original appointment on '+stamp(a.starts_at,clinic.zone)+' is unchanged.'
  const chat=await thread(db,me.org_id,a.patient_id)
  const sender=await businessSender(db,transport,me.org_id)
  const automatic=!!(sender&&sender.number===chat.last_sender&&r.channel==='whatsapp'&&chat.can_reply&&!chat.takeover&&(await db.need('select pm.can_contact($1) as allowed',[a.patient_id])).allowed)
  await writeStaff(db,me,a.patient_id,'decision',text,saved,automatic?sender.number:null)
  await db.query('update conversations set needs_reply=$1 where id=$2',[!automatic,chat.id])
  return {appointment:saved,queued:automatic}
 })
}
