import {randomUUID} from 'node:crypto'
import {HttpError} from './errors.js'
import {reviseBooking} from './booking.js'
import {canWrite} from './google-client.js'
import {dateKey} from '../src/lib/dates.js'
import {timeOf} from '../src/lib/schedule.js'

const instant=t=>Date.parse(t)
const same=(a,b)=>instant(a)===instant(b)
const selectBinding='select b.*,a.version,a.starts_at,a.ends_at,a.status as attendance,p.zone,c.calendar_id,c.available,c.role,g.allow_write,g.secret,g.principal '+
 'from google_bindings b join google_calendars c on c.id=b.calendar join google_accounts g on g.id=c.account_id join appointments a on b.appointment_id=a.id and a.practitioner=b.practitioner '+
 'join practices p on p.id=a.org_id join members m on m.id=a.practitioner and not m.suspended and m.job<>\'secretary\' '+
 'join patients person on person.id=a.patient_id and a.practitioner in(person.practitioner,person.cover) '
export function supported(event){
 return !!(event?.id&&event?.etag&&event.start?.dateTime&&event.end?.dateTime&&event.status!=='cancelled'&&
   (!event.eventType||event.eventType==='default')&&!event.recurringEventId&&!event.attendees?.length&&!event.attendeesOmitted&&event.organizer?.self!==false)
}
export function localTime(event,zone){
 const begin=event?.start?.dateTime,end=event?.end?.dateTime
 const duration=(instant(end)-instant(begin))/60000
 if(!Number.isInteger(duration)||duration<5||duration>480||instant(begin)%60000!==0)throw new HttpError(409,'Only appointments of 5–480 whole minutes can be added. Select another time.')
 return {day:dateKey(begin,zone),time:timeOf(begin,zone),duration}
}
async function fetchExisting(client,row){
 try{return await client.fetch(row,row.event_id)}
 catch(e){if(e.status===404)return null;throw e}
}
function timeBody(row){
 return {start:{dateTime:row.starts_at,timeZone:row.zone},end:{dateTime:row.ends_at,timeZone:row.zone}}
}
const review=message=>({status:'review',issue:message})
async function reconcile(client,b,choice){
 if(!canWrite(b))return review('Calendar write permission changed. Reconnect the account or stop syncing.')
 const localCancel=b.attendance==='cancelled'
 let event
 // Deterministic random UUID-derived event key allows safe recovery from a lost create response.
 if(!b.etag&&b.managed&&!localCancel){
  try{
   event=await client.write(b,b.event_id,'POST',{id:b.event_id,summary:'Appointment',visibility:'private',...timeBody(b),extendedProperties:{private:{pmBinding:b.id}}})
  }catch(e){
    if(e.status!==412)throw e
    event=await fetchExisting(client,b)
    if(!event||event.extendedProperties?.private?.pmBinding!==b.id)return review('A different Google event already uses this reference.')
  }
 }else event=await fetchExisting(client,b)
 if(event?.status==='cancelled'||!event){
   if(localCancel)return {status:'closed'}
   return review('The Google event was removed. Review attendance locally and stop syncing.')
 }
 if(!supported(event))return review('This event has guests, recurrence or a protected type. Edit it in Google Calendar.')
 if(b.managed&&event.extendedProperties?.private?.pmBinding!==b.id)return review('The Google event reference changed. Stop syncing and check the calendar.')
 if(choice&&choice.etag!==event.etag)return review('Google changed again. Review the latest event time.')
 const remoteStart=event.start.dateTime,remoteEnd=event.end.dateTime
 const sameTimes=same(remoteStart,b.starts_at)&&same(remoteEnd,b.ends_at)
 const localMoved=!!b.etag&&(!same(b.starts_at,b.synced_start)||!same(b.ends_at,b.synced_end))
 const remoteMoved=!!b.etag&&(!same(remoteStart,b.synced_start)||!same(remoteEnd,b.synced_end))
 if(localCancel){
  if(!b.managed||remoteMoved||event.etag!==b.etag)return review('The clinic visit was cancelled. Check the separate Google event before unlinking.')
  await client.write(b,b.event_id,'DELETE',null,event.etag)
  return {status:'closed'}
 }
 if(!sameTimes){
   if(!choice&&((localMoved&&remoteMoved)||!b.etag))return review('Both times changed. Choose the appointment time to keep.')
   if(choice?.direction==='clinic'||(!choice&&localMoved)){
    if(!choice&&b.etag!==event.etag)return review('Google also changed. Compare both times first.')
    event=await client.write(b,b.event_id,'PATCH',timeBody(b),event.etag)
   }else{
    if(!['pending','confirmed'].includes(b.attendance))return review('Visit already started. Review the time with the clinic.')
    return {status:'synced',event,adjust:localTime(event,b.zone)}
   }
 }
 return {status:'synced',event}
}
export async function syncOne(database,client,key,actor=null,choice=null){
 const lease=randomUUID()
 const row=await database.worker(async db=>{
   const b=await db.first(selectBinding+" where b.id=$1 and ($2::uuid is null or b.practitioner=$2) and b.status<>'closed' and (b.lease is null or b.next_at<now()) and ($2::uuid is not null or (b.next_at<=now() and b.status<>'review')) for update of b",[key,actor])
   if(!b)return null
   if(choice&&choice.version!==b.version)throw new HttpError(409,'Review the updated clinic time before choosing a version.')
   await db.query("update google_bindings set lease=$2,next_at=now()+interval '90 seconds' where id=$1",[key,lease])
   return b
 },actor)
 if(!row){if(actor)throw new HttpError(409,'This event is unavailable or already syncing. Try again shortly.');return}
 async function finish(result){
   return database.worker(async db=>{
    const current=await db.first(selectBinding+' where b.id=$1 and b.lease=$2 for update of a,b',[key,lease])
    if(!current)return null
    if(current.version!==row.version)result={status:'queued',issue:null}
    if(result.adjust){
      await reviseBooking(db,row.appointment_id,{version:row.version,...result.adjust},row.zone)
    }
    const e=result.event
    const seconds=result.status==='queued'?0:result.status==='retry'?Math.min(3600,30*2**Math.min(row.attempt,7)):300
    return db.first("update google_bindings set lease=null,status=$2,issue=$3,etag=coalesce($4,etag),synced_start=coalesce($5,synced_start),synced_end=coalesce($6,synced_end),next_at=now()+$7::int*interval '1 second',attempt=case when $2='retry' then attempt+1 else 0 end where id=$1 returning id,status,issue",
      [key,result.status,result.issue||null,e?.etag||null,e?.start?.dateTime||null,e?.end?.dateTime||null,seconds])
   },row.practitioner)
 }
 try{return await finish(await reconcile(client,row,choice))}
 catch(e){
  if(e.status===503)return finish({status:'retry',issue:'Google is unavailable. A retry is scheduled.'})
  if(e instanceof HttpError&&[409,412,403].includes(e.status))return finish(review(e.message))
  return finish(review('Unable to apply this change. Check appointment conflicts and clinic hours.'))
 }
}
export async function syncQueue(database,client){
 if(!client?.configured||!database)return
 const rows=await database.worker(db=>db.rows(selectBinding+" where b.status in ('synced','queued','retry') and b.next_at<=now() and (b.status<>'synced' or a.ends_at>now()-interval '1 day') order by b.next_at limit 20"))
 for(const row of rows)await syncOne(database,client,row.id)
}
export async function compareTimes(database,client,key,actor){
 const row=await database.worker(db=>db.need(selectBinding+' where b.id=$1 and b.practitioner=pm.actor()',[key]),actor)
 const event=await fetchExisting(client,row)
 return {version:row.version,clinic:[row.starts_at,row.ends_at],google:event&&supported(event)?[event.start.dateTime,event.end.dateTime]:null,etag:event?.etag,editable:canWrite(row)&&supported(event)&&!['cancelled','no_show'].includes(row.attendance)}
}
