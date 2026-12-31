import { addDays, formatDate, weekDates } from './dates.js'
import { movePeriod } from './schedule.js'

export const firstDate='1900-01-01'
export const lastDate='2199-12-31'
export const boundedDate=day=>day<firstDate?firstDate:day>lastDate?lastDate:day
export function isClinicDate(day){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || boundedDate(day)!==day) return false
  const date=new Date(day+'T12:00:00Z')
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(day)
}
export const weekdays=['Mo','Tu','We','Th','Fr','Sa','Su']
export const months=Array.from({length:12},(_,i)=>formatDate('2000-'+String(i+1).padStart(2,'0')+'-01',{month:'long',day:undefined}))
const monthKey=(key)=>key.slice(0,7)+'-01'
export const readableDay=(key)=>formatDate(key,{weekday:'long',month:'long',day:'numeric',year:'numeric'})
export function friendlyDate(value,today){
  if(!value)return 'Choose a date'
  const prefix = value===today?'Today, ':value===addDays(today,-1)?'Yesterday, ':value===addDays(today,1)?'Tomorrow, ':''
  return prefix + formatDate(value,{month:'short',day:'numeric',year:'numeric'})
}
export function selectionMonth(day, min=firstDate, max=lastDate){
  const lo=monthKey(min || firstDate), hi=monthKey(max || lastDate)
  const target=monthKey(day)
  return target<lo?lo:target>hi?hi:target
}
// Calendar math uses civil dates. Time zone conversion is confined to choosing "today".
export function datePanel(month, today, min=firstDate, max=lastDate) {
  const lo=min || firstDate,hi=max || lastDate
  const current=selectionMonth(month,lo,hi)
  const first=weekDates(current)[0]
  const days=Array.from({length:42},(_,i)=>addDays(first,i))
  const valid=key=>key>=lo && key<=hi
  const year=Number(current.slice(0,4))
  const start=Number(lo.slice(0,4))
  const years=Array.from({length:Math.max(1,Number(hi.slice(0,4))-start+1)},(_,i)=>start+i)
  const availableMonths=months.map((label,i)=>({
    key:year+'-'+String(i+1).padStart(2,'0')+'-01',label,
  })).filter(({key})=>key>=monthKey(lo)&&key<=monthKey(hi))
  return {
    current,year,years,availableMonths,valid,days,
    title:formatDate(current,{month:'long',year:'numeric',day:undefined}),
    previous:current>monthKey(lo)?movePeriod(current,'month',-1):null,
    next:current<monthKey(hi)?movePeriod(current,'month',1):null,
    shortcuts:[{key:addDays(today,-1),label:'Yesterday'},{key:today,label:'Today'},{key:addDays(today,1),label:'Tomorrow'}].filter(({key})=>valid(key)),
  }
}
