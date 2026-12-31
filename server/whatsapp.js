import {activeSender,senders} from './business-sender.js'
import twilio from 'twilio'
import {urlencoded} from 'express'
import {z} from 'zod'
import {HttpError} from './errors.js'
import {appointmentSummary} from './office-replies.js'
import {inbound,thread} from './conversations.js'
import {reminderText,stamp} from './conversation-language.js'
const number=/^\+[1-9]\d{6,14}$/
const sid=/^SM[0-9a-f]{32}$/i
const sender=z.strictObject({number:z.string().regex(number),template:z.string().regex(/^HX[0-9a-f]{32}$/i).optional()})
const channel=sender.extend({additional:z.array(sender).max(20).optional()})
const callback='/api/whatsapp/status/'
const incoming='/api/whatsapp/incoming'

// Trusted server configuration is the routing directory. Never infer a clinic from the sender.
export function whatsappConfig(env,publicUrl,factory=twilio){
 if(env.TWILIO_ENABLED!=='true')return null
 const account=env.TWILIO_ACCOUNT_SID,token=env.TWILIO_AUTH_TOKEN
 try{
   if(!/^AC[0-9a-f]{32}$/i.test(account)||!token||!publicUrl.startsWith('https://'))throw Error()
   const rows=z.record(z.uuid(),channel).parse(JSON.parse(env.TWILIO_CHANNELS))
   const channels=new Map(Object.entries(rows))
   const byNumber=new Map()
   for(const [org,c] of channels){
     for(const option of [c,...(c.additional||[])]){
       if(byNumber.has(option.number))throw Error()
       byNumber.set(option.number,org)
     }
   }
   if(!byNumber.size)throw Error()
   const api=factory(account,token,{autoRetry:false,timeout:12000,logLevel:'error'})
   return {
    account,channels,byNumber,
    validate(req){
     if(req.body?.AccountSid!==account||!req.get('x-twilio-signature')||req.originalUrl.includes('?'))return false
     try{return twilio.validateRequest(token,req.get('x-twilio-signature'),publicUrl+req.originalUrl,req.body)}catch{return false}
    },
    deliver(job){
      const c=activeSender({channels},job.org_id,job.business_number)
      if(!c||c.number!==job.business_number)throw Error('Sender unavailable')
      const data=job.topic==='reminder'?{contentSid:c.template,contentVariables:JSON.stringify({1:stamp(job.starts_at,job.zone)})}:{body:job.body}
      return api.messages.create({from:'whatsapp:'+c.number,to:'whatsapp:'+job.recipient,
       ...data,statusCallback:publicUrl+callback+job.id})
    }
   }
 }catch{throw new Error('Invalid WhatsApp settings. Verify HTTPS, a unique sender per practice and server credentials.')}
}
function phone(address){
 if(typeof address!=='string'||!address.startsWith('whatsapp:'))return null
 const value=address.slice('whatsapp:'.length)
 return number.test(value)?value:null
}
export function whatsappRoutes(app,database,transport){
 const validate=[urlencoded({extended:false,limit:'48kb',parameterLimit:120}),(req,res,next)=>{
  if(!transport||!database)return res.sendStatus(404)
  if(!req.is('application/x-www-form-urlencoded')||!transport.validate(req))return res.sendStatus(403)
  if(!sid.test(req.body.MessageSid)||typeof req.body.MessageSid!=='string')return res.sendStatus(400)
  next()
 }]
 app.post(incoming,...validate,async(req,res)=>{
   const b=req.body
   const org=transport.byNumber.get(phone(b.To)),from=phone(b.From)
   if(!org||!from||typeof b.Body!=='string'||b.Body.length>4096)throw new HttpError(400,'Unsupported envelope.')
   const text=b.Body.trim()
   await inbound(database,{org,phone:from,sid:b.MessageSid,text,stop:b.OptOutType==='STOP',sender:phone(b.To),transport})
   res.type('text/xml').send('<Response/>')
 })
 app.post(callback+':id',...validate,async(req,res)=>{
   const b=req.body
   const org=transport.byNumber.get(phone(b.From))
   const state=new Map([['sent','sent'],['read','read'],['delivered','delivered'],['undelivered','failed'],['failed','failed']]).get(b.MessageStatus)
   if(!org||!z.uuid().safeParse(req.params.id).success)return res.sendStatus(400)
   if(state)await database.worker(async db=>{
     const item=await db.first("select id,state,provider_id,business_number from messages where org_id=$1 and id=$2 and direction='out' for update",[org,req.params.id])
     if(!item||item.business_number!==phone(b.From)||(item.provider_id&&item.provider_id!==b.MessageSid))return
     if(!allowedTransition(item.state,state))return
     await db.query('update messages set state=$2,provider_id=$3 where id=$1',[item.id,state,b.MessageSid])
   })
   res.sendStatus(204)
 })
}
function allowedTransition(previous,state){
 if(['failed','suppressed','read','queued'].includes(previous))return false
 if(previous==='delivered')return state==='read'
 return previous!==state
}
const contactRules="p.contact_allowed and not p.archived and pm.message_number(p.phone) ~ '^\\+[1-9][0-9]{6,14}$' and not exists(select from patients others where others.org_id=p.org_id and others.id<>p.id and pm.message_number(others.phone)=pm.message_number(p.phone))"

export async function queueReminders(database,transport){
 if(!transport)return 0
 const possible=[...transport.channels.keys()].filter(org=>senders(transport,org).some(c=>c.template))
 if(!possible.length)return 0
 return database.worker(async db=>{
 const clinics=await db.rows('select id,whatsapp_sender from practices where id=any($1::uuid[]) and reminders',[possible])
 const configured=new Map(clinics.map(c=>[c.id,activeSender(transport,c.id,c.whatsapp_sender)]))
 const enabled=clinics.filter(c=>configured.get(c.id)?.template).map(c=>c.id)
 if(!enabled.length)return 0
 const due=await db.rows("select a.id,a.org_id,a.patient_id,a.starts_at,a.version,c.zone from appointments a join practices c on c.id=a.org_id join patients p on p.id=a.patient_id join members m on m.id=a.practitioner left join conversations t on t.patient_id=a.patient_id "+
 "where c.id=any($1::uuid[]) and c.reminders and a.status in ('pending','confirmed') and a.starts_at>now()+interval '15 minutes' and a.starts_at<=now()+interval '7 days' and a.starts_at<=now()+c.reminder_hours*interval '1 hour' "+
 "and not m.suspended and m.job<>'secretary' and m.id in(p.practitioner,p.cover) and not coalesce(t.takeover,false) and "+contactRules+
 " and not exists(select from change_requests r where r.appointment_id=a.id and r.state='pending') and not exists(select 1 from messages q where q.appointment_id=a.id and q.topic='reminder' and q.dedupe='reminder:'||a.id::text||':'||extract(epoch from a.starts_at)::bigint::text) "+
 "order by a.starts_at limit 100 for update of a skip locked",[enabled])
 let created=0
 for(const a of due){
   const chat=await thread(db,a.org_id,a.patient_id)
   if(chat.takeover)continue
   const body=reminderText(stamp(a.starts_at,a.zone))
   const claim='reminder:'+a.id+':'+Math.floor(Date.parse(a.starts_at)/1000)
   const row=await db.first("insert into messages(org_id,patient_id,direction,topic,body,state,appointment_id,expected_version,dedupe,business_number) values($1,$2,'out','reminder',$3,'queued',$4,$5,$6,$7) on conflict(dedupe) do nothing returning id",[a.org_id,a.patient_id,body,a.id,a.version,claim,configured.get(a.org_id).number])
   if(row)created++
 }
 return created
 })
}
// Commit a single delivery claim before contacting the provider. Never retry an unknown outcome automatically.
async function claim(database,transport){
 return database.worker(async db=>{
   const msg=await db.first("select * from messages where state='queued' order by created_at,id limit 1 for update skip locked")
   if(!msg)return null
   const contact=await db.first("select pm.message_number(p.phone) as recipient,t.takeover,pr.whatsapp_sender,t.last_sender,t.last_inbound>now()-interval '24 hours' as recent,pr.reminders,pr.zone,pr.reminder_hours from patients p join practices pr on pr.id=p.org_id join conversations t on t.patient_id=p.id where p.org_id=$1 and p.id=$2 and "+contactRules,[msg.org_id,msg.patient_id])
   const a=msg.appointment_id&&await db.first("select a.*,m.suspended,exists(select from change_requests r where r.appointment_id=a.id and r.state='pending') as pending from appointments a join members m on m.id=a.practitioner where a.id=$1 and a.org_id=$2 and a.patient_id=$3 and a.version=$4",[msg.appointment_id,msg.org_id,msg.patient_id,msg.expected_version])
   const actor=msg.actor&&await db.first("select m.id from members m join patients p on p.org_id=m.org_id where m.id=$1 and p.id=$2 and not m.suspended and (m.job in ('admin','secretary') or m.id in(p.practitioner,p.cover))",[msg.actor,msg.patient_id])
   const c=activeSender(transport,msg.org_id,contact?.whatsapp_sender)
   const reminder=msg.topic==='reminder'
   // A queued list has no single appointment version. Suppress it if the calendar changed
   // while the worker was waiting, including a previously empty list.
   let outdated=false
   if(msg.topic==='appointment' && contact){
     const upcoming=await db.rows("select starts_at from appointments where org_id=$1 and patient_id=$2 and status in ('pending','confirmed') and starts_at>now() order by starts_at limit 5",[msg.org_id,msg.patient_id])
     outdated=!['en','ar','fr'].some(lang=>appointmentSummary(upcoming,contact.zone,lang)===msg.body)
     if(outdated)await db.query('update conversations set needs_reply=true where patient_id=$1 and org_id=$2',[msg.patient_id,msg.org_id])
   }
   const stopped=outdated||!c||!contact||msg.business_number!==c.number||(!reminder&&contact.last_sender!==c.number)||(msg.actor&&!actor)||(msg.appointment_id&&!a)||(contact.takeover&&!['handoff','custom'].includes(msg.topic))||
     (reminder?(!c.template||!contact.reminders||a?.pending||a?.suspended||!['pending','confirmed'].includes(a?.status)||Date.parse(a.starts_at)<=Date.now()||Date.parse(a.starts_at)>Date.now()+contact.reminder_hours*3600000):!contact.recent)
   if(stopped){
     await db.query("update messages set state='suppressed' where id=$1",[msg.id])
     return {skipped:true}
   }
   await db.query("update messages set state='sending' where id=$1",[msg.id])
   return {...msg,recipient:contact.recipient,zone:contact.zone,starts_at:a?.starts_at}
 })
}
export async function sendQueue(database,transport,limit=25){
 if(!transport)return
 await database.worker(db=>db.query("update messages set state='uncertain' where state='sending' and updated_at<now()-interval '3 minutes'"))
 for(let i=0;i<limit;i++){
   const job=await claim(database,transport)
   if(!job)break
   if(job.skipped)continue
   let state='uncertain',key=null
   try{
     const result=await transport.deliver(job)
     if(sid.test(result.sid)){
      key=result.sid
      state=['failed','undelivered'].includes(result.status)?'failed':'sent'
     }
   }catch(err){
     if(err?.status>=400&&err.status<500&&err.status!==408)state='failed'
   }
   await database.worker(async db=>{
    await db.query("update messages set provider_id=$2,state=$3 where id=$1 and state='sending'",[job.id,key,state])
    if(['reminder','decision'].includes(job.topic)&&state==='sent')
      await db.query('update conversations set last_reminder=$1,last_version=$2,last_inbound=case when last_sender=$4 then last_inbound else null end,last_sender=$4 where patient_id=$3 and exists(select 1 from patients where id=$3 and contact_allowed and not archived)',[job.appointment_id,job.expected_version,job.patient_id,job.business_number])
   })
 }
}

export function startDelivery(database,transport){
 if(!database||!transport)return ()=>{}
 let running=false,remindersAt=0
 async function tick(){
   if(running)return
   running=true
   try{
    if(Date.now()>remindersAt){await queueReminders(database,transport);remindersAt=Date.now()+60000}
    await sendQueue(database,transport)
   }catch{console.warn('delivery_worker_interrupted')}
   finally{running=false}
 }
 const timer=setInterval(tick,5000)
 return ()=>clearInterval(timer)
}
