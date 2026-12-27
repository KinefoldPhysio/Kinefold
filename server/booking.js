import {Temporal} from '@js-temporal/polyfill'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {HttpError} from './errors.js'
import {practiceDetails} from './identity.js'
import {changed,conflict,forbidden} from './db.js'
import {addDays,dateKey} from '../src/lib/dates.js'
import {calendarTime,windowFor,hhmm,minutes,timeOf} from '../src/lib/schedule.js'

const id=z.uuid(),day=z.iso.date().refine(v=>v>='1900-01-01'&&v<='2199-12-31'),clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const period=z.strictObject({from:day,to:day}).refine(q=>q.from<=q.to&&q.to<=addDays(q.from,44))
const schedule=z.strictObject({
 patient_id:id.nullable(),practitioner:id,room_id:id.nullable().default(null),
 day,time:clock,duration:z.int().min(5).max(480),
 service:z.string().trim().min(1).max(90).default('Physiotherapy'),
 status:z.enum(['pending','confirmed','arrived','completed','no_show','cancelled','blocked']).default('pending')
})
const create=schedule.extend({repeat:z.int().min(1).max(52).default(1),interval:z.int().min(1).max(4).default(1)})
const update=schedule.omit({patient_id:true}).extend({room_id:id.nullable(),service:schedule.shape.service.unwrap(),status:schedule.shape.status.unwrap()}).partial().extend({version:z.int().positive(),future:z.boolean().optional()})
const room=z.strictObject({name:z.string().trim().min(1).max(80),active:z.boolean(),shared:z.boolean()})

export function instant(day,time,zone){
 try{
   return Temporal.PlainDateTime.from(day+'T'+time).toZonedDateTime(zone,{disambiguation:'reject'}).toInstant().toString()
 }catch{throw new HttpError(400,'That local time is skipped or repeated by the clock change. Choose a different time.')}
}
export function startDate(day,zone){
 return Temporal.PlainDate.from(day).toZonedDateTime(zone).startOfDay().toInstant().toString()
}
export const endTime=(start,duration)=>new Date(Date.parse(start)+duration*60000).toISOString()
export function timeSpan(from,to,zone){return [startDate(from,zone),startDate(addDays(to,1),zone)]}
export async function getCalendar(db,from,to,practice){
 const clinic=practice||await practiceDetails(db)
 const span=timeSpan(from,to,clinic.zone)
 return {
  appointments:await db.rows('select * from appointments where starts_at>=$1 and starts_at<$2 order by starts_at,practitioner',span),
  rooms:await db.rows('select * from room_options()'),
  occupied:await db.rows('select * from room_use($1,$2) order by starts_at',span),
  zone:clinic.zone,from,to
 }
}

function checkBooking(a){
 if(a.patient_id===null?!['blocked','cancelled'].includes(a.status):a.status==='blocked')throw new HttpError(400,'Choose a patient or block the time.')
}
export async function book(db,v,actor,org,zone){
 const a=create.parse(v)
 checkBooking(a)
 const series=a.repeat>1?randomUUID():null
 const result=[]
 for(let n=0;n<a.repeat;n++){
   const date=addDays(a.day,7*n*a.interval)
   const start=instant(date,a.time,zone)
   const item=await db.need('insert into appointments(org_id,patient_id,practitioner,room_id,starts_at,ends_at,service,status,series_id,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *',
    [org,a.patient_id,a.practitioner,a.room_id,start,endTime(start,a.duration),a.service,a.status,series,actor])
   result.push(item)
 }
 return result
}
export async function reviseBooking(db,key,body,zone){
 const data=update.parse(body)
 const old=await db.need('select * from appointments where id=$1 for update',[key])
 if(old.version!==data.version)conflict()
 const apply=async item=>{
   const a={...item,...calendarTime(item,zone),...data}
   checkBooking(a)
   const start=instant(a.day,a.time,zone)
   return changed(db,'update appointments set practitioner=$1,room_id=$2,starts_at=$3,ends_at=$4,service=$5,status=$6 where id=$7 and version=$8 returning *',
     [a.practitioner,a.room_id,start,endTime(start,a.duration),a.service,a.status,item.id,item.version])
 }
 if(data.future){
  if(!old.series_id||data.status!=='cancelled'||Object.keys(data).some(k=>!['future','version','status'].includes(k)))throw new HttpError(400,'Only future cancellations can be applied to a series.')
  const rest=await db.rows("select * from appointments where id<>$1 and series_id=$2 and starts_at>=$3 and status in('pending','confirmed','blocked') order by starts_at for update",[old.id,old.series_id,old.starts_at])
  for(const item of rest)await apply(item)
 }
 return apply(old)
}
export async function openTimes(db,{from,days=1,practitioner,room_id=undefined,patient_id=undefined,duration=60,except=undefined,now=Date.now(),limit=80},clinic){
 const practice=clinic||await practiceDetails(db)
 const zone=practice.zone
 const staff=await db.need("select id,availability from members where id=$1 and org_id=$2 and not suspended and job<>'secretary'",[practitioner,practice.id])
 const room=room_id&&await db.need('select * from room_options() where id=$1',[room_id])
 const span=timeSpan(from,addDays(from,days-1),zone)
 const busy=await db.rows('select * from busy_times($1,$2,$3,$4,$5,$6)',[...span,practitioner,room_id||null,patient_id||null,except||null])
 const intervals=busy.map(b=>[Date.parse(b.starts_at),Date.parse(b.ends_at)])
 const options=[]
 for(let n=0;n<days&&options.length<limit;n++){
  const day=addDays(from,n)
  const window=windowFor(day,practice.hours,staff.availability)
  if(!window)continue
  for(let m=window[0];m+duration<=window[1]&&options.length<limit;m+=15){
   const time=hhmm(m)
   let stamp
   try{stamp=instant(day,time,zone)}catch{continue}
   const start=Date.parse(stamp),end=start+duration*60000
   if(start<=now||intervals.some(([a,b])=>a<end&&b>start))continue
   if(room?.external){
     const rday=dateKey(stamp,room.zone)
     const w=windowFor(rday,room.hours)
     if(!w||rday!==dateKey(end,room.zone)||minutes(timeOf(stamp,room.zone))<w[0]||minutes(timeOf(end,room.zone))>w[1])continue
   }
   options.push({day,time})
  }
 }
 return options
}

export function bookingRoutes(route){
 route('get','/calendar',null,async({db,query})=>{
   const {from,to}=period.parse(query)
   return getCalendar(db,from,to)
 })
 route('get','/rooms','admin',({db})=>db.rows('select * from rooms order by active desc,name'))
 route('post','/rooms','admin',({db,body})=>{
  const r=room.parse(body)
  return db.need('insert into rooms(org_id,name,shared,active) values(pm.org(),$1,$2,$3) returning *',[r.name,r.shared,r.active])
 })
 route('put','/rooms/:id','admin',({db,body,params})=>{
  const r=room.parse(body)
  return db.need('update rooms set name=$1,shared=$2,active=$3 where id=$4 returning *',[r.name,r.shared,r.active,id.parse(params.id)])
 })
 route('get','/appointments/:id',null,({db,params})=>db.need('select * from appointments where id=$1',[id.parse(params.id)]))
 route('post','/appointments',null,async({db,me,body,rights})=>{
   const a=create.parse(body)
   if(!rights.desk&&a.practitioner!==me.id)forbidden()
   return book(db,a,me.id,me.org_id,(await practiceDetails(db)).zone)
 })
 route('patch','/appointments/:id',null,async({db,me,body,params,rights})=>{
   const v=update.parse(body)
   if(v.practitioner&&!rights.desk&&v.practitioner!==me.id)forbidden()
   return reviseBooking(db,id.parse(params.id),v,(await practiceDetails(db)).zone)
 })
 route('get','/slots',null,async({db,me,rights,query})=>{
   const params=z.strictObject({from:day,practitioner:id,duration:z.coerce.number().int().min(5).max(480),except:id.optional(),room_id:id.optional(),patient_id:id.optional()}).parse(query)
   if(!rights.desk&&params.practitioner!==me.id)forbidden()
   if(params.patient_id)await db.need('select id from patients where id=$1',[params.patient_id])
   return openTimes(db,params)
 })
 route('get','/day',null,async({db,me,rights})=>{
   const practice=await practiceDetails(db)
   const today=dateKey(new Date(),practice.zone)
   const data=await getCalendar(db,today,today,practice)
   const pending=await db.rows("select * from appointments where status='pending' and ends_at>now() and starts_at<now()+interval '2 days' order by starts_at")
   const missing=rights.clinical?await db.rows("select a.* from appointments a where a.status='completed' and a.practitioner=$1 and pm.treat(a.patient_id) and not exists(select from visits where appointment_id=a.id) order by a.starts_at desc",[me.id]):[]
   const drafts=rights.clinical?await db.rows("select id,patient_id,session_date from visits where status='draft' and practitioner=$1 order by session_date desc,created_at desc",[me.id]):[]
   const due=rights.clinical?await db.rows(`select v.patient_id,v.follow_up,v.id from
   (select distinct on(patient_id) id,patient_id,practitioner,follow_up from visits
    where status='complete' order by patient_id,session_date desc,created_at desc,id desc) v
    join patients p on p.id=v.patient_id
    where v.practitioner=$1 and v.follow_up<=$2 and not p.archived and not exists(
     select 1 from appointments a where a.patient_id=v.patient_id and a.status in ('confirmed','pending','arrived') and a.ends_at>now())
    order by v.follow_up,v.id`,[me.id,today]):[]
   const overdue=await db.rows("select * from appointments where ends_at<now() and ends_at>=now()-interval '7 days' and status in('pending','confirmed','arrived') order by starts_at desc")
   const changes=await db.rows("select r.id,r.patient_id,r.kind,r.channel,r.selected,r.created_at,r.previous_start,a.practitioner from change_requests r join appointments a on a.id=r.appointment_id where r.state='pending' order by r.created_at")
   const replies=await db.rows("select patient_id,updated_at from conversations where needs_reply order by updated_at")
   const stock=rights.admin?await db.rows("select id,name,lot,location,quantity,unit,reorder_at,expires_on,service_due from stock_items where not archived and (quantity<=reorder_at or (quantity>0 and (expires_on<=$1::date+30 or service_due<=$1::date+30))) order by name,lot",[today]):[]
   const bills=rights.admin?await db.rows("select id,title,next_due from cost_rules where active and next_due<=$1 order by next_due,title",[today]):[]
   const rent=rights.admin?await db.rows("select a.name,a.id,r.month from agreements a join rent_payments r on r.agreement_id=a.id where a.org_id=pm.org() and r.state='pending' order by r.month"):[] 
   return {...data,pending,missing,overdue,drafts,due,today,changes,replies,stock,bills,rent}
 })
}
