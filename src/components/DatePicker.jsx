import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { calendarDates, movePeriod } from '../lib/schedule'
import { formatDate } from '../lib/dates'
import './DatePicker.css'

const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
const monthOf = value => value ? `${value.slice(0,7)}-01` : `${todayKey().slice(0,7)}-01`

export default function DatePicker({ id = undefined, value, onChange, min, 'aria-describedby': description = undefined, 'aria-label': label = undefined }) {
  const [open, setOpen] = useState(false)
  const [calendar, setCalendar] = useState(() => ({ value: value || null, month: monthOf(value || min) }))
  const root = useRef(null)
  const trigger = useRef(null)
  const month=(value||null)!==calendar.value?monthOf(value||min):calendar.month
  const setMonth=next=>setCalendar({value:value||null,month:next})
  useEffect(() => {
    if (!open) return
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false) }
    const escape = event => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [open])
  const days = calendarDates(month, 'month')
  const start = min ? Date.parse(`${min}T00:00:00`) : -Infinity
  return <div className="kin-date" ref={root}>
    <button ref={trigger} type="button" id={id} className="kin-date-trigger" aria-label={label || (!id ? 'Choose follow-up date' : undefined)} aria-describedby={description} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(v => !v)}>
      <CalendarDays size={17}/><span>{value ? formatDate(value,{weekday:'short',month:'short',day:'numeric',year:'numeric'}) : 'Choose a date'}</span><ChevronRight size={16}/>
    </button>
    {open && <div className="kin-date-popover" role="dialog" aria-label="Choose follow-up date">
      <div className="kin-date-heading"><button type="button" aria-label="Previous month" onClick={()=>setMonth(movePeriod(month,'month',-1))}><ChevronLeft size={17}/></button><strong>{formatDate(month,{month:'long',year:'numeric',day:undefined})}</strong><button type="button" aria-label="Next month" onClick={()=>setMonth(movePeriod(month,'month',1))}><ChevronRight size={17}/></button></div>
      <div className="kin-date-grid" role="grid" aria-label={formatDate(month,{month:'long',year:'numeric',day:undefined})}>
        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><span key={day} role="columnheader">{day}</span>)}
        {days.map(day=>{
          const disabled=Date.parse(`${day}T00:00:00`)<start
          return <div role="gridcell" key={day}><button type="button" data-date={day} disabled={disabled} aria-label={formatDate(day,{weekday:'long',month:'long',day:'numeric',year:'numeric'})} aria-pressed={day===value} className={(day.slice(0,7)!==month.slice(0,7)?'outside-month ':'')+(day===todayKey()?'today ':'')} onClick={()=>{onChange({target:{value:day}});setOpen(false);requestAnimationFrame(()=>trigger.current?.focus())}}>{Number(day.slice(-2))}</button></div>
        })}
      </div>
      <div className="kin-date-footer"><button type="button" className="kin-date-today" onClick={()=>{if(Date.parse(`${todayKey()}T00:00:00`)>=start){onChange({target:{value:todayKey()}});setOpen(false);requestAnimationFrame(()=>trigger.current?.focus())}}}>Today</button>{value&&<button type="button" className="kin-date-clear" onClick={()=>{onChange({target:{value:''}});setOpen(false);requestAnimationFrame(()=>trigger.current?.focus())}}><X size={14}/>Clear</button>}</div>
    </div>}
  </div>
}
