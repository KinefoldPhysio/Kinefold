import {z} from 'zod'
import {practiceDetails,id} from './identity.js'
import {HttpError} from './errors.js'
import {forbidden} from './db.js'
import {reportQuery} from './report-query.js'
import {timeSpan} from './booking.js'
import {rate,reportDates,daysBetween} from '../src/lib/reporting.js'
import {addDays,dateKey} from '../src/lib/dates.js'
import {windowFor,weekday} from '../src/lib/schedule.js'

const date=z.iso.date().refine(d=>d>='1900-01-01'&&d<='2199-12-31')
const filters=z.strictObject({period:z.enum(['day','week','month','custom']),anchor:date.optional(),from:date.optional(),to:date.optional(),practitioner:id.optional()})
const add=(rows,key)=>rows.reduce((s,v)=>s+v[key],0)
const combine=(rows,keys)=>Object.fromEntries(keys.map(k=>[k,add(rows,k)]))
function breakdown(rows,key){
 const groups=new Map()
 for(const r of rows){
  const k=r[key]||'unspecified'
  groups.set(k,(groups.get(k)||0)+r.total)
 }
 return [...groups].map(([name,total])=>({name,total})).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name))
}
const counts={visits:0,done:0,noShow:0,cancelled:0,open:0,overdue:0,used:0,blocked:0}
const fields=[...Object.keys(counts),'capacity']
const occupancy=({used,capacity,invalid})=>invalid?null:rate(used,capacity)
function activity(ctx,period,days){
 const {rows,hours}=ctx
 const map=new Map(rows.bookings.map(b=>[b.practitioner+b.day,b]))
 const staff=[]
 for (const m of rows.staff){
  const person=[]
  for(const day of days.values()){
   const entry=map.get(m.id+day.day)||counts
   // Historical availability is not versioned. Suppress the utilization
   // estimate where the configured hours cannot explain actual bookings.
   const span=m.suspended||m.job==='secretary'?null:windowFor(day.day,hours,m.availability)
   const available=span?span[1]-span[0]:0
   const capacity=Math.max(0,available-entry.blocked)
   const invalid=entry.used+entry.blocked>available
   const record={...entry,capacity,invalid}
   for(const name of fields)day[name]+=record[name]
   day.invalid||=invalid
   person.push(record)
  }
  const work=combine(person,fields)
  if((!m.suspended&&m.job!=='secretary')||work.visits||work.blocked){
   const invalid=person.some(r=>r.invalid)
   staff.push({id:m.id,name:m.name,...work,utilization:occupancy({...work,invalid})})
  }
 }
 const list=[...days.values()]
 const total=combine(list,fields)
 const invalid=list.some(d=>d.invalid)
 const {seen,past,new:first,first:former,retained}=rows.attendance[0]
 const selected=period==='current',patients=selected?seen:past,initial=selected?first:former
 const byDay=Array.from({length:7},(_,index)=>{
  const active=list.filter(d=>weekday(d.day)===index)
  const work=combine(active,fields)
  return {index,dates:active.length,...work,utilization:occupancy({...work,invalid:active.some(d=>d.invalid)})}
 })
 for(const d of list)if(d.invalid)d.capacity=null
 const resolved=total.done+total.cancelled+total.noShow
 return {...total,invalid,resolved,completion:rate(total.done,resolved),cancellations:rate(total.cancelled,resolved),missed:rate(total.noShow,resolved),
  utilization:occupancy({...total,invalid}),staff,patients,initial,returning:patients-initial,byDay,
  ...(selected?{prior:past,retained,retention:rate(retained,past)}:{})}
}
function clinical({rows},period,days,staff){
 const included=rows.notes.filter(n=>days.has(n.day))
 for(const n of included){
  const day=days.get(n.day)
  day.documented+=n.signed
  day.incomplete+=n.drafts
  day.missing+=n.missing
 }
 const details=rows.casework.find(r=>r.period===period)
 for(const s of details?.daily||[])days.get(s.day).sessions+=s.sessions
 const work=list=>{
  const summary=combine(list,['completed','signed','drafts','missing'])
  return {...summary,coverage:rate(summary.signed,summary.completed)}
 }
 const notes=work(included)
 const patients=details?.stats?.patients||0
 const sessions=add([...days.values()],'sessions')
 const practitioners=staff.map(m=>({name:m.name,id:m.id,...work(included.filter(n=>n.practitioner===m.id))})).filter(m=>m.completed)
 return {...notes,practitioners,sessions,patients,standaloneDrafts:add(details?.daily||[],'standalone_drafts'),
  frequency:patients?Math.round(sessions/patients*10)/10:null,
  outcomes:details?.stats||null,...(period==='current'?{followup:rows.followup[0].due}:{})}
}
function financial({rows,practitioner},days,start,end){
 const here=list=>list.filter(r=>days.has(r.day))
 const receipts=here(rows.revenue)
 const expenses=here(rows.overhead)
 const rent=here(rows.rent)
 for(const r of receipts)days.get(r.day).receipts+=r.total
 for(const r of expenses)days.get(r.day).expenses+=r.total
 for(const r of rent)days.get(r.day).rental+=r.total
 for(const day of days.values()){
  if(practitioner){day.expenses=null;day.rental=null;day.net=null}
  else day.net=day.receipts+day.rental-day.expenses
 }
 const month=start.slice(0,7)
 const budget=!practitioner&&start.endsWith('-01')&&month===end.slice(0,7)?rows.budget.find(b=>b.month===start)?.amount_cents??null:null
 const marketing=add(expenses.filter(e=>e.category==='marketing'),'total')
 const charges=combine(here(rows.charges),['priced','billed','due','unknown','unpaid','undated'])
 const receiptsTotal=add(receipts,'total'),rental=add(rent,'total'),paid=add(expenses,'total')
 const practitionerNames=new Map(rows.staff.map(s=>[s.id,s.name]))
 return {...charges,unpriced:add(here(rows.unpriced),'n'),
  receipts:receiptsTotal,services:breakdown(receipts,'service'),methods:breakdown(receipts,'method'),
  clinicians:breakdown(receipts,'practitioner').map(c=>({...c,id:c.name,name:practitionerNames.get(c.name)||'Former member'})),
  ...(practitioner?{}:{rental,expenses:paid,income:receiptsTotal+rental,net:receiptsTotal+rental-paid,budget,marketing,byCategory:breakdown(expenses,'category')})
 }
}
function summarize(ctx,range,period){
 const {start,end}=range,{rights}=ctx,days=new Map()
 for(let n=0;n<=daysBetween(start,end);n++){
  const day=addDays(start,n)
  days.set(day,{day,...counts,capacity:0,invalid:false,
   ...(rights.clinical?{documented:0,incomplete:0,missing:0,sessions:0}:{}),
   ...(rights.admin?{receipts:0,expenses:0,net:0,rental:0}:{})})
 }
 const metrics=activity(ctx,period,days)
 const out={start,end,activity:metrics}
 if(rights.clinical)out.clinical=clinical(ctx,period,days,metrics.staff)
 if(rights.admin)out.finance=financial(ctx,days,start,end)
 if(period==='current')out.daily=[...days.values()]
 return out
}
export function reportRoutes(route){
 route('get','/reports',null,async({db,query,rights,me})=>{
  const filtersIn=filters.parse(query)
  const practice=await practiceDetails(db)
  const today=dateKey(new Date(),practice.zone)
  if(!rights.desk&&filtersIn.practitioner&&filtersIn.practitioner!==me.id)forbidden()
  const practitioner=rights.desk?filtersIn.practitioner||null:me.id
  const range=reportDates(filtersIn,today)
  if(range.error)throw new HttpError(400,range.error)
  const {start,end,previous,partial}=range
  const rows=await db.need(reportQuery(rights),[previous.start,previous.end,start,end,practitioner,practice.zone,...timeSpan(previous.start,end,practice.zone)])
  if(practitioner&&!rows.staff.some(s=>s.id===practitioner&&s.job!=='secretary'))throw new HttpError(404,'This clinician is unavailable.')
  const ctx={rows,hours:practice.hours,practitioner,rights}
  return {...summarize(ctx,range,'current'),previous:summarize(ctx,previous,'previous'),practitioner,today,partial}
 })
}
