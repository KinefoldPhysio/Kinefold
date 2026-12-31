import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { addDays, dateKey } from '../lib/dates'
import { datePanel, firstDate, friendlyDate, lastDate, readableDay, selectionMonth, weekdays } from '../lib/date-selection'
import { usePractice } from '../clinic/context'
import './DatePicker.css'

function Wheel({label, options, value, choose}) {
  const track=useRef(null)
  const timer=useRef(null)
  const index=options.findIndex(o=>o.key===value)
  useLayoutEffect(()=>{
    clearTimeout(timer.current)
    track.current.scrollTop=Math.max(0,index)*40
    return ()=>clearTimeout(timer.current)
  },[index,options.length])
  const change=i=>{if(options[i] && i!==index) choose(options[i].key)}
  return <div className="kin-wheel" ref={track} role="listbox" aria-label={label}
    tabIndex={0} aria-activedescendant={'cal-'+label+'-'+value}
    onKeyDown={e=>{
      const next={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:options.length-1,PageDown:index+5,PageUp:index-5}[e.key]
      if(next!=null){e.preventDefault();change(Math.min(options.length-1,Math.max(0,next)))}
    }}
    onScroll={e=>{
      const at=Math.round(e.currentTarget.scrollTop/40)
      clearTimeout(timer.current)
      if(at!==index)timer.current=setTimeout(()=>change(at),110)
    }}>
    {options.map(({key,label:name},i)=><div key={key} id={'cal-'+label+'-'+key}
      role="option" aria-selected={i===index} onClick={()=>change(i)}>{name}</div>)}
  </div>
}

function CalendarPanel({value,today,min,max,required,apply,close,caption,trigger}) {
  const root=useRef(null)
  const gesture=useRef(null)
  const [month,show]=useState(()=>selectionMonth(value||today,min,max))
  const [wheels,toggle]=useState(false)
  const [back,reverse]=useState(false)
  const panel=datePanel(month,today,min,max)
  const [cursor,focus]=useState(()=>value && panel.valid(value)?value:panel.valid(today)?today:panel.days.find(day=>panel.valid(day)))
  const go=(next)=>{
    if(!next)return
    reverse(next<month)
    show(next)
    const key=next.slice(0,8)+(cursor?.slice(-2)||'01')
    const allowed=datePanel(next,today,min,max).days.filter(d=>d.startsWith(next.slice(0,7))&&panel.valid(d))
    focus(allowed.find(d=>d>=key)||allowed.at(-1))
  }
  useLayoutEffect(()=>{
    const el=root.current
    const anchor=trigger.current
    el.showModal()
    function position(){
      const b=anchor.getBoundingClientRect()
      const x=Math.min(innerWidth-el.offsetWidth-12,Math.max(12,b.left))
      const y=b.bottom+8+el.offsetHeight<innerHeight-10?b.bottom+8:b.top-el.offsetHeight-8
      el.style.left=innerWidth<550?'':x+'px'
      el.style.top=innerWidth<550?'':Math.max(10,Math.min(innerHeight-el.offsetHeight-10,y<10?(innerHeight-el.offsetHeight)/2:y))+'px'
    }
    position()
    window.addEventListener('resize',position)
    return ()=>{window.removeEventListener('resize',position);el.close();anchor?.focus({preventScroll:true})}
  },[trigger])
  useLayoutEffect(()=>{
    if(wheels)root.current.querySelector('[role=listbox]')?.focus({preventScroll:true})
    else root.current.querySelector('[data-date="'+cursor+'"]')?.focus({preventScroll:true})
  },[cursor,wheels])
  function step(delta){go(delta<0?panel.previous:panel.next)}
  function keys(e){
    const by={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key]
    if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();step(e.key==='PageUp'?-1:1);return}
    if(!by||!cursor)return
    e.preventDefault()
    const target=addDays(cursor,by)
    if(!panel.valid(target))return
    if(target.slice(0,7)!==month.slice(0,7))go(selectionMonth(target,min,max))
    focus(target)
  }
  return <dialog className="kin-date-panel" ref={root}
    aria-label={'Choose '+caption.toLowerCase()} onCancel={e=>{e.stopPropagation();e.preventDefault();close()}}
    onClick={e=>{e.stopPropagation();if(e.target===root.current)close()}}
    onKeyDown={e=>e.stopPropagation()}>
    <div className="kin-date-body">
      <div className="kin-date-heading">
        {wheels?<span/>:<button type="button" disabled={!panel.previous} aria-label="Previous month" onClick={()=>step(-1)}><ChevronLeft size={18}/></button>}
        <button type="button" aria-label={wheels?'Back to calendar days':'Choose month and year, currently '+panel.title}
          aria-expanded={wheels} onClick={()=>toggle(!wheels)}>{panel.title}<ChevronDown size={15}/></button>
        {wheels?<button type="button" aria-label="Confirm month and year" onClick={()=>toggle(false)}><Check size={18}/></button>:
        <button type="button" aria-label="Next month" disabled={!panel.next} onClick={()=>step(1)}><ChevronRight size={18}/></button>}
      </div>
      {wheels?<div className="kin-rollers">
        <Wheel label="Month" value={panel.current} options={panel.availableMonths} choose={go}/>
        <Wheel label="Year" value={panel.year} options={panel.years.map(key=>({key,label:String(key)}))}
          choose={year=>go(selectionMonth(year+month.slice(4),min,max))}/>
      </div>:<div className="kin-days" onKeyDown={keys}
        onPointerDown={e=>{if(e.isPrimary)gesture.current={x:e.clientX,y:e.clientY}}}
        onPointerCancel={()=>{gesture.current=null}}
        onPointerUp={e=>{
          const start=gesture.current
          gesture.current=null
          if(!start)return
          const dx=e.clientX-start.x
          if(Math.abs(dx)>34 && Math.abs(dx)>1.4*Math.abs(e.clientY-start.y)){
            e.preventDefault()
            const el=root.current
            const block=event=>{if(event.detail){event.stopPropagation();event.preventDefault()}}
            el.addEventListener('click',block,{once:true,capture:true})
            const clear=()=>el.removeEventListener('click',block,true)
            el.addEventListener('pointerdown',clear,{once:true})
            setTimeout(()=>{clear();el.removeEventListener('pointerdown',clear)},320)
            step(dx<0?1:-1)
          }
        }}>
        <div className="kin-week" aria-hidden="true">{weekdays.map(day=><span key={day}>{day}</span>)}</div>
        <div className="kin-date-grid" key={month} data-back={back} role="group" aria-label={panel.title}>
          {panel.days.map(day=><button type="button" key={day} disabled={!panel.valid(day)} data-date={day}
            tabIndex={day===cursor?0:-1} className={day.slice(0,7)===panel.current.slice(0,7)?'':'outside-month'}
            aria-label={readableDay(day)} aria-current={day===today?'date':undefined} aria-pressed={day===value}
            onClick={()=>apply(day)}><span>{Number(day.slice(-2))}</span></button>)}
        </div>
      </div>}
      <div className="kin-date-footer">
        {panel.shortcuts.map(s=><button key={s.key} type="button" onClick={()=>apply(s.key)}>{s.label}</button>)}
        {!required && value && <button type="button" aria-label="Clear date" onClick={()=>apply('')}><X size={16}/>Clear</button>}
        <button type="button" aria-label="Close calendar" onClick={close}><X size={18}/></button>
      </div>
    </div>
  </dialog>
}

export default function DatePicker({ id=undefined, value, onChange, min=firstDate, max=lastDate,
  required=false, disabled=false, caption='Follow-up date', display=null,
  'aria-describedby':description=undefined, 'aria-label':label=undefined }) {
  const practice=usePractice()
  const today=dateKey(practice?.now,practice?.practice?.zone)
  const [open,setOpen]=useState(false)
  const trigger=useRef(null)
  const invalid=(!value&&required)||(value&&(value<min||value>max))
  const field=useRef(null)
  useEffect(()=>{
    if(field.current)field.current.setCustomValidity(invalid?'Choose a valid '+caption.toLowerCase()+'.':'')
  },[invalid,caption])
  return <div className={'kin-date'+(display?' kin-period':'')}>
    <button ref={trigger} type="button" id={id} disabled={disabled}
      className="kin-date-trigger" aria-label={(label||caption)+', '+(display||friendlyDate(value,today))}
      aria-invalid={invalid||undefined} aria-describedby={description} aria-expanded={open} aria-haspopup="dialog"
      onClick={()=>setOpen(true)}><CalendarDays size={17}/><span>{display||friendlyDate(value,today)}</span><ChevronDown size={16}/></button>
    {invalid && !disabled && <input ref={field} className="kin-validity" tabIndex={-1} aria-label={'Invalid '+caption}
      onInvalid={e=>{e.preventDefault();trigger.current?.focus();setOpen(true)}}/>}
    {open && !disabled && <CalendarPanel {...{value,today,min,max,required,caption,trigger}} close={()=>setOpen(false)}
      apply={next=>{setOpen(false);onChange({target:{value:next}})}}/>}
  </div>
}
