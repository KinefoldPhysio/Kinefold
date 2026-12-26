import {z} from 'zod'
import {randomUUID} from 'node:crypto'
import {HttpError} from './errors.js'
import {practiceDetails,scope} from './identity.js'
import {connectUrl} from './google-oauth.js'
import {saveCalendars,canWrite} from './google-client.js'
import {book,timeSpan} from './booking.js'
import {forbidden,conflict} from './db.js'
import {compareTimes,localTime,supported,syncOne} from './google-sync.js'
import {matchAppointment} from './patient-matching.js'
import {addDays} from '../src/lib/dates.js'

const uuid=z.uuid()
const key=z.string().min(1).max(1024).refine(k=>!['.','..'].includes(k)&&!/[/?#\s\\]/.test(k))
const range=z.strictObject({from:z.iso.date(),to:z.iso.date()}).refine(q=>q.from<=q.to&&q.to<=addDays(q.from,44))
const eventKey=z.strictObject({calendar:uuid,event:key})
const setting=z.strictObject({write:z.boolean(),native:z.boolean().default(false)})
const calendarAccount='select c.*,g.principal,g.secret,g.allow_write from google_calendars c join google_accounts g on g.id=c.account_id where c.practitioner=pm.actor() and c.org_id=pm.org() and pm.clinical() and c.available'
const secretCalendar=(database,actor,id)=>database.worker(db=>db.need(calendarAccount+' and c.id=$1',[id]),actor)
const nameOf=e=>(e.summary||'Busy').slice(0,2000)
const sameDayLink=(a,e)=>a.calendar_id===e.calendar_id&&a.event_id===e.event_id
async function saveLink(db,calendar,event,patient,source){
 const args=[calendar.calendar_id,event.id,patient?.id||null,source,source==='automatic'?nameOf(event):'',source==='automatic'?patient.name:'']
 const onConflict=source==='automatic'?" where appointment_links.source='automatic'":''
 await db.query("insert into appointment_links(org_id,practitioner,calendar_id,event_id,patient_id,source,matched_event_name,matched_patient_name) values(pm.org(),pm.actor(),$1,$2,$3,$4,$5,$6) on conflict(org_id,practitioner,calendar_id,event_id) do update set patient_id=excluded.patient_id,source=excluded.source,matched_event_name=excluded.matched_event_name,matched_patient_name=excluded.matched_patient_name"+onConflict,args)
}
function readEvent(c,e){
 if(!e.id||!e.start||!e.end||e.status==='cancelled')return null
 const url=/^https:\/\/(www\.google\.com\/calendar|calendar\.google\.com\/)/.test(e.htmlLink||'')?e.htmlLink:null
 return {calendar:c.id,calendar_id:c.calendar_id,event_id:e.id,
   title:nameOf(e),color:c.color,provider:c.name,link:url,syncable:canWrite(c)&&supported(e),
   start:e.start.date||e.start.dateTime,end:e.end.date||e.end.dateTime,allDay:!!e.start.date}
}
async function fetchRange(database,client,actor,input,matching=false){
 const {from,to}=range.parse(input)
 const practice=await scope(database,actor,'clinical',db=>practiceDetails(db))
 const calendars=await database.worker(db=>db.rows(calendarAccount+' and c.visible order by c.id'),actor)
 const [begin,end]=timeSpan(from,to,practice.zone)
 const failed=[],entries=new Map()
 // External calls stay outside DB transactions. Collapse shared calendars visible through two accounts.
 const unique=Array.from(new Map(calendars.sort((a,b)=>Number(canWrite(a))-Number(canWrite(b))).map(c=>[c.calendar_id,c])).values())
 for(let index=0;index<unique.length;index+=4){
  await Promise.all(unique.slice(index,index+4).map(async c=>{
    let events
    try{events=await client.events(c,begin,end)}catch{failed.push(c.name);return}
    for(const e of events){
     const item=readEvent(c,e)
     if(item)entries.set(JSON.stringify([c.calendar_id,e.id]),item)
    }
  }))
 }
 return scope(database,actor,'clinical',async db=>{
  const available=new Set((await db.rows('select id from google_calendars where available and visible')).map(c=>c.id))
  const connected=await db.rows('select b.event_id,c.calendar_id from (select calendar,event_id from google_bindings union all select calendar,event_id from google_imports) b join google_calendars c on c.id=b.calendar')
  const links=await db.rows('select * from appointment_links')
  const patients=await db.rows('select id,name,phone from patients where pm.actor() in (practitioner,cover) and not archived')
  const byId=new Map(patients.map(p=>[p.id,p]))
  const events=[]
  let matched=0
  for(const event of entries.values()){
   if(!available.has(event.calendar)||connected.some(a=>sameDayLink(a,event)))continue
   const saved=links.find(l=>sameDayLink(l,event))
   let patient=byId.get(saved?.patient_id)
   if(saved?.source==='automatic'&&(saved.matched_event_name!==event.title||saved.matched_patient_name!==patient?.name))patient=null
   let source=saved?.source
   if(matching&&!event.allDay&&source!=='blocked'&&source!=='manual'&&!patient&&event.title!=='Busy'){
     const result=matchAppointment(event.title,patients)
     if(result.patient_id){
       patient=byId.get(result.patient_id)
       await saveLink(db,event,{id:event.event_id,summary:event.title},patient,'automatic')
       matched++
       source='automatic'
     }
   }
   events.push({...event,source:patient?source:source==='blocked'?'blocked':null,patient_id:patient?.id||null})
  }
  return {events,failed,matched}
 })
}
async function bind(db,appointment,calendar,event){
 if(!canWrite(calendar)||event&&!supported(event))forbidden('Only single writable events without attendees can sync.')
 const eventId=event?.id||randomUUID().replaceAll('-','')
 const existing=await db.first('select b.id from google_bindings b join google_calendars c on c.id=b.calendar where c.calendar_id=$1 and b.event_id=$2',[calendar.calendar_id,eventId])
 if(existing)conflict('This event is already linked to an appointment.')
 return db.need('insert into google_bindings(org_id,practitioner,appointment_id,calendar,event_id,managed,etag,synced_start,synced_end,status) values(pm.org(),pm.actor(),$1,$2,$3,$4,$5,$6,$7,$8) returning id',
  [appointment.id,calendar.id,eventId,!event,event?.etag||null,event?.start?.dateTime||null,event?.end?.dateTime||null,event?'synced':'queued'])
}
export function googleRoutes(app,route,database,client,apiUrl){
 const status=(db)=>Promise.all([
   db.rows('select id,principal,allow_write,updated_at from google_accounts order by principal'),
   db.rows('select c.id,c.account_id,c.name,c.color,c.role,c.visible,c.available,g.allow_write from google_calendars c join google_accounts g on g.id=c.account_id where c.available order by c.name'),
   db.rows("select id,appointment_id,calendar,status,issue,updated_at from google_bindings where status<>'closed' order by updated_at desc"),
 ])
 route('get','/google','clinical',async({db})=>{
   const [accounts,calendars,bindings]=await status(db)
   return {configured:!!client?.configured,accounts,calendars:calendars.map(c=>({...c,writable:canWrite(c)})),bindings}
 })
 route('put','/google/calendars/:id','clinical',({db,params,body})=>db.need('update google_calendars set visible=$1 where id=$2 and available returning id,visible',[z.strictObject({visible:z.boolean()}).parse(body).visible,uuid.parse(params.id)]))
 route('delete','/google/sync/:id','clinical',({db,params})=>db.need('delete from google_bindings where id=$1 returning id',[uuid.parse(params.id)]))
 const handler=(method,path,fn)=>app[method]('/api/google'+path,async(req,res)=>{
   if(!client?.configured)throw new HttpError(503,'Google Calendar is not configured on this server.')
   const actor=req.actor.id
   const me=await scope(database,actor,'clinical',async(_,m)=>m)
   const value=await fn(req,actor,me)
   res.status(method==='post'?201:200).json(value)
 })
 handler('post','/connect',({body},actor,me)=>{
   const {write,native}=setting.parse(body)
   return database.worker(db=>connectUrl(db,me,apiUrl,client,write,native),actor)
 })
 handler('post','/accounts/:id/refresh',async({params},actor)=>{
   const account=await database.worker(db=>db.need('select * from google_accounts where id=$1 and practitioner=pm.actor() and org_id=pm.org()',[uuid.parse(params.id)]),actor)
   const calendars=await client.calendars(account)
   await database.worker(db=>saveCalendars(db,account,calendars),actor)
   return {updated:true}
 })
 handler('delete','/accounts/:id',async({params},actor)=>{
   const account=await database.worker(async db=>{
    await db.query('delete from google_states where practitioner=pm.actor()')
    return db.need('delete from google_accounts where id=$1 and practitioner=pm.actor() and org_id=pm.org() returning *',[uuid.parse(params.id)])
   },actor)
   try{await client.revoke(account);return {revoked:true}}catch{return {revoked:false}}
 })
 handler('get','/events',({query},actor)=>fetchRange(database,client,actor,query))
 handler('post','/match',({body},actor)=>fetchRange(database,client,actor,body,true))
 handler('post','/event',async({body},actor)=>{
   const v=eventKey.extend({action:z.enum(['preview','link','record','sync']),patient_id:uuid.nullable().optional(),expected:z.string().max(2000).optional(),etag:z.string().max(500).optional()}).parse(body)
   const c=await secretCalendar(database,actor,v.calendar)
   if(!c.visible)forbidden()
   const e=await client.fetch(c,v.event)
   if(e.status==='cancelled'||!e.id||e.id!==v.event)conflict('This event is no longer available.')
   return scope(database,actor,'clinical',async(db,me)=>{
    if(v.action==='preview'){
     const patients=await db.rows('select id,name from patients where pm.treat(id) and not archived')
     return {candidates:matchAppointment(nameOf(e),patients).candidates,etag:e.etag,start:e.start?.dateTime,end:e.end?.dateTime}
    }
    if(v.expected!==nameOf(e)||v.etag!==e.etag)conflict('Google changed this event. Reload and review it first.')
    const patient=v.patient_id?await db.need('select id,name from patients where id=$1 and pm.treat(id) and not archived',[v.patient_id]):null
    await saveLink(db,c,e,patient,patient?'manual':'blocked')
    if(v.action==='link')return {linked:!!patient}
    if(!patient)throw new HttpError(400,'Choose a patient first.')
    await db.query('select pg_advisory_xact_lock(hashtextextended($1,624))',[actor+c.calendar_id+e.id])
    if(await db.first('select 1 from google_imports i join google_calendars c on i.calendar=c.id where c.calendar_id=$1 and i.event_id=$2',[c.calendar_id,e.id]))conflict('This Google event has already been added to the clinic calendar.')
    const zone=(await practiceDetails(db)).zone
    const [a]=await book(db,{...localTime(e,zone),practitioner:actor,patient_id:patient.id},actor,me.org_id,zone)
    await db.query('insert into google_imports(org_id,practitioner,appointment_id,patient_id,calendar,event_id) values(pm.org(),pm.actor(),$1,$2,$3,$4)',[a.id,patient.id,c.id,e.id])
    if(v.action==='sync')await bind(db,a,c,e)
    return {id:a.id}
   })
 })
 handler('post','/sync',async({body},actor)=>{
   const v=z.strictObject({calendar:uuid,appointment:uuid}).parse(body)
   const c=await secretCalendar(database,actor,v.calendar)
   const link=await scope(database,actor,'clinical',async db=>{
    const a=await db.need("select id from appointments where id=$1 and practitioner=pm.actor() and pm.treat(patient_id) and status not in ('cancelled','blocked','no_show') for update",[v.appointment])
    return bind(db,a,c)
   })
   return syncOne(database,client,link.id,actor)
 })
 handler('get','/sync/:id',({params},actor)=>compareTimes(database,client,uuid.parse(params.id),actor))
 handler('post','/sync/:id',({params,body},actor)=>{
   const options=z.strictObject({choice:z.strictObject({etag:z.string().max(500),version:z.int().positive(),direction:z.enum(['clinic','google'])}).optional()}).parse(body??{})
   return syncOne(database,client,uuid.parse(params.id),actor,options.choice)
 })
}
