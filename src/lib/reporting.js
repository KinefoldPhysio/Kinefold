import {addDays,weekDates,formatDate} from './dates.js'
import {dashboardRange} from './revenue.js'
import {shiftMonth} from './operations.js'

export const daysBetween=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
export const rate=(part,total)=>total>0?Math.round(part/total*1000)/10:null
export const percent=n=>n==null?'Not available':n+'%'
export const hours=m=>m==null?'Not available':+(m/60).toFixed(1)+' h'
const min=(a,b)=>a<b?a:b
export function reportDates({period,anchor=undefined,from=undefined,to=undefined},today){
 const end=anchor||today
 const r=dashboardRange(period,end,{start:from,end:to})
 if(r.error)return r
 if(r.start>today||period==='custom'&&r.end>today)return {error:'Choose dates through today.'}
 const until=min(r.end,today)
 const span=daysBetween(r.start,until)
 if(span>365)return {error:'Choose up to 366 days for each report.'}
 let previous={end:addDays(r.start,-1),start:addDays(r.start,-1-span)}
 if(period==='month'){
  const start=shiftMonth(r.start,-1)
  previous={start,end:r.end===until?previous.end:min(previous.end,addDays(start,span))}
 }else if(period==='week')previous={start:addDays(r.start,-7),end:addDays(until,-7)}
 return {start:r.start,end:until,previous,partial:until<r.end}
}
export function dateRange({start=undefined,end=undefined}){
 const first=formatDate(start,{month:'short',year:start.slice(0,4)===end.slice(0,4)&&start!==end?undefined:'numeric'})
 return first+(start===end?'':' – '+formatDate(end,{month:'short',year:'numeric'}))
}
export function seriesFor(daily){
 const unit=daily.length<=15?'day':daily.length<=98?'week':'month'
 const groups=new Map()
 for(const row of daily){
  const key=unit==='day'?row.day:unit==='week'?weekDates(row.day)[0]:row.day.slice(0,7)
  const group=groups.get(key)||{start:row.day}
  group.end=row.day
  for(const [name,n] of Object.entries(row))if(typeof n==='number')group[name]=(group[name]||0)+n
  groups.set(key,group)
 }
 return {unit,points:[...groups.values()]}
}
export const reportTitles={activity:'Activity',clinical:'Clinical',finance:'Finances'}
export const dailyFields={
 activity:[['visits','Scheduled'],['done','Completed'],['cancelled','Cancelled'],['noShow','No show'],['open','Unresolved'],['used','Booked minutes'],['blocked','Blocked minutes'],['capacity','Available minutes']],
 clinical:[['documented','Notes complete'],['incomplete','Drafts'],['missing','Notes missing'],['sessions','Authorized visits']],
 finance:[['receipts','Dated patient payments USD'],['rental','Rent received USD'],['expenses','Paid costs USD'],['net','Net cash USD']]
}
// Numeric cells and ISO dates only. CSV never interpolates user-entered text.
export function reportCsv(report,section){
 const fields=dailyFields[section]
 if(!fields||!report[section])throw Error('This view is unavailable.')
 const lines=[['Date',...fields.map(([,name])=>name)].join(',')]
 for(const d of report.daily){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.day))throw Error('Invalid report date.')
  const cells=fields.map(([key])=>{
   const amount=d[key]
   if(amount===null)return ''
   if(!Number.isSafeInteger(amount))throw Error('Invalid report value.')
   return section==='finance'?(amount/100).toFixed(2):amount
  })
  lines.push([d.day,...cells].join(','))
 }
 return lines.join('\r\n')+'\r\n'
}
