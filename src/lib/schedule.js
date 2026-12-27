import {addDays,dateKey,weekDates} from './dates.js'
export const statusLabels={pending:'Unconfirmed',confirmed:'Confirmed',arrived:'Arrived',completed:'Completed',no_show:'No-show',cancelled:'Cancelled',blocked:'Unavailable'}
export const inactive=a=>a.status==='cancelled'||a.status==='no_show'
export const blocksTime=a=>!inactive(a)
export const keepAppointment=a=>!!a.patient_id&&!inactive(a)
export const duration=a=>Math.round((Date.parse(a.ends_at)-Date.parse(a.starts_at))/60000)
export const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(-2))
export const hhmm=v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0')
export const ampm=t=>String(Number(t.slice(0,2))%12||12)+t.slice(2)+(Number(t.slice(0,2))<12?' am':' pm')
export const weekday=d=>new Date(d+'T12:00:00Z').getUTCDay()
const clocks=new Map()
export function timeOf(timestamp,zone){
 if(!clocks.has(zone)){
   if(clocks.size>24)clocks.clear()
   clocks.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'}))
 }
 return clocks.get(zone).format(new Date(timestamp))
}
export function windowFor(day,hours,availability){
 const index=weekday(day)
 const clinic=hours?.[index]
 const staff=availability==null?clinic:availability[index]
 if(!clinic||!staff)return null
 const start=Math.max(minutes(clinic[0]),minutes(staff[0]))
 const end=Math.min(minutes(clinic[1]),minutes(staff[1]))
 return end>start?[start,end]:null
}
export function monthStart(d){return d.slice(0,8)+'01'}
export function movePeriod(day,view,amount){
 if(view!=='month')return addDays(day,(view==='week'?7:1)*amount)
 const date=new Date(monthStart(day)+'T12:00:00Z')
 date.setUTCMonth(date.getUTCMonth()+amount)
 const next=date.toISOString().slice(0,10)
 date.setUTCMonth(date.getUTCMonth()+1,0)
 return next.slice(0,8)+String(Math.min(date.getUTCDate(),Number(day.slice(8)))).padStart(2,'0')
}
export function calendarDates(day,view){
 if(view==='day')return [day]
 if(view==='week')return weekDates(day)
 const start=weekDates(monthStart(day))[0]
 const last=addDays(movePeriod(monthStart(day),'month',1),-1)
 const end=weekDates(last)[6]
 const result=[]
 for(let d=start;d<=end;d=addDays(d,1))result.push(d)
 return result
}
export function calendarTime(a,zone){
 const day=dateKey(a.starts_at,zone)
 const time=timeOf(a.starts_at,zone)
 return {day,time,duration:duration(a)}
}
// Each half hour can have several bookings. Offer only the free portion
// large enough to select safely on the grid. Shorter gaps and parallel
// practitioners remain available from the exact-time appointment editor.
export function openGridStep(t,win,occupied){
 if(!win)return null
 let start=Math.max(t,win[0])
 const end=Math.min(t+30,win[1])
 if(start>=end)return null
 for(const event of occupied){
   if(event.to<=start)continue
   if(event.from>=end)break
   if(event.from-start>=15)return {start,end:event.from}
   start=Math.max(start,event.to)
   if(start>=end)return null
 }
 return end-start>=15?{start,end}:null
}

// Put overlapping appointments side by side. Expand back to full width once the group ends.
export function layoutEvents(items){
 const sorted=items.slice().sort((a,b)=>a.from-b.from||b.to-a.to)
 const result=[]
 let group=[],lanes=[],end=0
 function flush(){
  for(const item of group)result.push({...item,columns:lanes.length})
  group=[];lanes=[];end=0
 }
 for(const item of sorted){
  if(item.from>=end)flush()
  let lane=lanes.findIndex(until=>until<=item.from)
  if(lane<0)lane=lanes.length
  lanes[lane]=item.to
  group.push({...item,lane})
  end=Math.max(end,item.to)
 }
 flush()
 return result
}
export function statusOf(a,sessions){
 if(a.status!=='completed')return null
 const visit=sessions.find(s=>s.appointment_id===a.id)
 return visit?visit.status:'missing'
}

export function remoteSlots(events,days,zone){
 const result=[]
 for(const e of events){
   const start=e.allDay?e.start:dateKey(e.start,zone)
   const end=e.allDay?addDays(e.end,-1):dateKey(Date.parse(e.end)-1,zone)
   for(const day of days){
    if(day<start||day>end)continue
    const time=e.allDay||day!==start?'00:00':timeOf(e.start,zone)
    const last=e.allDay||day!==dateKey(e.end,zone)?1440:minutes(timeOf(e.end,zone))
    result.push({...e,id:[e.calendar,e.event_id,day].join('/'),day,time,from:minutes(time),to:last,name:e.title,remote:true})
   }
 }
 return result
}
