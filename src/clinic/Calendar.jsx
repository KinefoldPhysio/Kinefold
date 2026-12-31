import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {boundedDate,isClinicDate} from '../lib/date-selection'
import DatePicker from '../components/DatePicker'
import {ChevronLeft,ChevronRight,Check,CalendarPlus,Clock3,SlidersHorizontal} from 'lucide-react'
import {usePractice,useAction,useResource,usePeriodResource} from './context'
import {PageTitle,Choice,Result,Warning} from './Common'
import {IconButton,Dialog} from '../components/UI'
import {api} from '../lib/api'
import {clinicianList} from '../lib/roles'
import {dateKey,formatDate} from '../lib/dates'
import {remoteSlots,calendarDates,movePeriod,layoutEvents,openGridStep,minutes,hhmm,ampm,calendarTime,statusLabels,inactive,timeOf,windowFor} from '../lib/schedule'
import {tap} from '../platform/runtime'
import {CalendarSelector,GoogleEvent} from './Google'
import Appointment from './Appointment'
import './calendar.css'

function dateText(day,view){
 if(view==='day')return formatDate(day,{month:'short',weekday:'short',year:'numeric'})
 if(view==='month')return formatDate(day,{day:undefined,year:'numeric'})
 const dates=calendarDates(day,view)
 const a=dates[0],b=dates.at(-1)
 return formatDate(a,{month:'short',year:a.slice(0,4)!==b.slice(0,4)?'numeric':undefined})+' – '+(a.slice(0,7)===b.slice(0,7)?Number(b.slice(8))+', '+b.slice(0,4):formatDate(b,{month:'short',year:'numeric'}))
}
function slotTarget(x,y){
 const el=document.elementFromPoint(x,y)?.closest('[data-drop-day]')
 if(!(el instanceof HTMLElement))return null
 const {dropDay:day,offset,step}=el.dataset
 const time=step?hhmm(Number(offset)+Math.floor((y-el.getBoundingClientRect().top)/Number(step))*15):null
 return {el,day,time}
}
function useMove(move){
 /** @typedef {{timer?:ReturnType<typeof setTimeout>, target?:ReturnType<typeof slotTarget>, node?:HTMLButtonElement, active?:boolean, ignoreUntil?:number, pointer?:number, start?:[number,number], enable?:()=>void}} Drag */
 const drag=useRef(/** @type {Drag} */ ({}))
 function reset(){
  const state=drag.current
  clearTimeout(state.timer)
  state.target?.el.classList.remove('over-slot')
  state.node?.classList.remove('moving')
  if(state.active)drag.current.ignoreUntil=performance.now()+500
  drag.current={ignoreUntil:drag.current.ignoreUntil}
 }
 useEffect(()=>()=>{clearTimeout(drag.current.timer)},[])
 function handlers(item,open){
  return {
   onClick:e=>{if(e.detail&&performance.now()<drag.current.ignoreUntil)return;open(item)},
   onPointerDown:e=>{
    if(!e.isPrimary||e.button!==0||item.remote||item.status==='completed'||inactive(item))return
    const state=drag.current
    state.start=[e.clientX,e.clientY]
    state.node=e.currentTarget
    state.pointer=e.pointerId
    state.node.setPointerCapture(e.pointerId)
    state.enable=()=>{
     state.active=true
     state.node.classList.add('moving')
     if(!state.node.hasPointerCapture(state.pointer))state.node.setPointerCapture(state.pointer)
     if(e.pointerType==='touch')tap()
    }
    if(e.pointerType==='touch')state.timer=setTimeout(state.enable,420)
   },
   onContextMenu:e=>{if(drag.current.active)e.preventDefault()},
   onPointerMove:e=>{
    const state=drag.current
    if(state.pointer!==e.pointerId||state.node!==e.currentTarget)return
    if(!state.active&&Math.hypot(e.clientX-state.start[0],e.clientY-state.start[1])>6){
      if(e.pointerType==='touch'){reset();return}
      state.enable()
    }
    if(state.active){
     e.preventDefault()
     state.target?.el.classList.remove('over-slot')
     const hit=slotTarget(e.clientX,e.clientY)
     if(hit){
       hit.el.classList.add('over-slot')
       hit.el.dataset.time=hit.time?ampm(hit.time):formatDate(hit.day,{month:'short'})
     }
     state.target=hit
    }
   },
   onPointerCancel:reset,
   onLostPointerCapture:()=>{if(drag.current.pointer!=null)reset()},
   onPointerUp:e=>{
    const {active,target,pointer}=drag.current
    if(pointer!==e.pointerId)return
    reset()
    if(active&&target)move(item,target.day,target.time)
   }
  }
 }
 return handlers
}
function tone(a){
 return a.remote?'google':a.status
}
function Month({days,events,day,today,open,select,handlers}){
 return <div className="month-table">
 {days.slice(0,7).map(d=><div className="month-dow" key={d}>{formatDate(d,{weekday:'short',day:undefined,month:undefined})}</div>)}
 {days.map((d,index)=>{
   const list=events.filter(a=>a.day===d)
   return <div className={'month-square'+(d.slice(0,7)!==day.slice(0,7)?' out-month':'')+(d===today?' current-day':'')} key={index} data-drop-day={d}>
   <button className="month-number" type="button" onClick={()=>select(d)} aria-label={formatDate(d)+', '+list.length+' entries'}><span key={d}>{Number(d.slice(-2))}</span></button>
   <div className="calendar-dots">{list.slice(0,4).map(a=><i key={a.id} data-tone={tone(a)}/>)}</div>
   {list.slice(0,3).map(a=><button type="button" key={a.id} className="month-event" data-tone={tone(a)} title={[a.name,a.time,statusLabels[a.status]].filter(Boolean).join(', ')} {...handlers(a,open)}><b>{a.allDay?'':a.time}</b> {a.name}</button>)}
   {list.length>3&&<button type="button" className="month-extra" onClick={()=>select(d)}>+{list.length-3} more</button>}
   </div>
 })}
 </div>
}
const unit=27
function moveSlot(event){
 const key=event.key
 if(!['ArrowDown','ArrowUp','Home','End'].includes(key))return
 const slots=Array.from(event.currentTarget.closest('.date-lane').querySelectorAll('.grid-step button'))
 const next=key==='Home'?0:key==='End'?slots.length-1:slots.indexOf(event.currentTarget)+(key==='ArrowUp'?-1:1)
 event.preventDefault()
 slots[next]?.focus()
}
function TimeGrid({day:chosen,days,events,today,open,select,handlers,zone,hours,practitioner}){
 const multi=days.length>1
 const grid=useRef(null)
 useLayoutEffect(()=>{
   const el=grid.current
   const active=el?.querySelector('[data-day="'+chosen+'"]')
   const scroll=el?.parentElement
   if(scroll&&active&&multi){
     scroll.scrollLeft=active.getBoundingClientRect().left-scroll.getBoundingClientRect().left+scroll.scrollLeft-(scroll.clientWidth-active.clientWidth+50)/2
   }
 },[chosen,multi])
 const schedule=Object.fromEntries(days.map(day=>[day,windowFor(day,hours,practitioner?.availability)]))
 const windows=Object.values(schedule).filter(Boolean)
 const entries=events.filter(a=>!a.allDay)
 const from=Math.max(0,Math.floor(Math.min(8*60,...windows.map(w=>w[0]),...entries.map(a=>a.from))/60)*60)
 const to=Math.min(1440,Math.ceil(Math.max(18*60,...windows.map(w=>w[1]),...entries.map(a=>a.to))/60)*60)
 const times=Array.from({length:(to-from)/30},(_,i)=>from+i*30)
 const now=minutes(timeOf(usePractice().now,zone))
 const allDay=events.filter(a=>a.allDay)
 const style={'--height':(to-from)/15*unit+'px','--hour':4*unit+'px','--days':days.length}
 return <div ref={grid} className={'calendar-grid'+(multi?' week-layout':'')} style={style}>
 <div className="grid-header"><span>Local</span>{days.map((day,index)=><button key={index} data-day={day} className={day===today?'current-day':''} onClick={()=>select(day)} title={formatDate(day,{year:'numeric'})}><span>{formatDate(day,{weekday:'short',month:undefined,day:undefined})}</span><b key={day}>{Number(day.slice(-2))}</b></button>)}</div>
 {allDay.length>0&&<div className="all-day"><small>All day</small>{days.map(day=><div key={day}>{allDay.filter(entry=>entry.day===day).map(a=><button key={a.id} className="all-day-event" data-tone={tone(a)} onClick={()=>open(a)}>{a.name}</button>)}</div>)}</div>}
 <div className="grid-body">
 <div className="time-axis">{times.filter(t=>t%60===0).map(t=><span key={t} style={{top:(t-from)/15*unit}}>{hhmm(t)}</span>)}</div>
 {days.map((day,column)=>{
  // Reserve at least 15 minutes of visual space so even a very short
  // appointment has a touch target. Keep the original duration in the editor.
  const lanes=layoutEvents(entries.filter(a=>a.day===day).map(a=>({...a,to:Math.max(a.from+15,a.to)})))
  const win=schedule[day]
  const steps=times.map(t=>openGridStep(t,win,lanes))
  const first=steps.findIndex(Boolean)
  return <div key={column} className="date-lane" role="group" aria-label={formatDate(day)}>
   {times.map((t,index)=>{
    const gap=steps[index]
    const available=win&&win[0]<t+30&&t<win[1]
    return <div key={t} className={'grid-step'+(!available?' closed':'')} data-drop-day={day} data-offset={t} data-step={unit}>
     {gap&&<button type="button" tabIndex={index===first?0:-1} aria-label={'Book '+day+' at '+hhmm(gap.start)}
      aria-description="Use up and down arrows for other openings on this day."
      style={{top:(gap.start-t)/15*unit,height:(gap.end-gap.start)/15*unit-1}}
      onKeyDown={moveSlot} onClick={()=>open({day,time:hhmm(gap.start)})}/>}
    </div>
   })}
   {lanes.map(a=>{
      const h=(a.to-a.from)/15*unit
      const label=[a.name,a.time,a.service,a.provider,statusLabels[a.status]].filter(Boolean).join(', ')
      const eventStyle={top:(a.from-from)/15*unit+1,height:Math.max(24,h-3),left:'calc('+100*a.lane/a.columns+'% + 3px)',width:'calc('+100/a.columns+'% - 6px)'}
      return <button type="button" key={a.id} className={'planner-event'+(inactive(a)?' inactive':'')+(a.remote?' remote-event':'')} data-tone={tone(a)} style={eventStyle} title={label} {...handlers(a,open)}>
       <strong>{a.name}</strong>
       {h<42&&<span className="visually-hidden">{a.time}</span>}
       {h>=42&&<span>{a.time}{!multi&&a.service?', '+a.service:''}</span>}
       {h>=65&&<span>{a.provider||a.service}{!multi&&statusLabels[a.status]?', '+statusLabels[a.status]:''}</span>}
       {h>=86&&multi&&statusLabels[a.status]&&<span>{statusLabels[a.status]}</span>}
       <span className="visually-hidden">{[day,(multi||h<42)&&a.service,h<65&&a.provider,h<(multi?86:65)&&statusLabels[a.status]].filter(Boolean).join(', ')}</span>
      </button>
   })}
   {day===today&&now>=from&&now<to&&<div className="now-rule" aria-hidden style={{top:(now-from)/15*unit}}/>}
  </div>
 })}
 </div>
 </div>
}

function Planner({data,updating,people,day,change,view,setView,days,today,hidden,hide,cancelled,show,filters,toggle}){
 const {member,team,rights,practice,google,revision}=usePractice()
 const range={from:days[0],to:days.at(-1)}
 const active=google.value?.configured&&google.value.calendars.some(c=>c.visible)
 const remote=useResource(active?'/google/events?'+new URLSearchParams(range):null,revision)
 const [dialog,open]=useState(null)
 const [move,setMove]=useState(null)
 const act=useAction()
 const staff=clinicianList(team).filter(s=>rights.desk||s.id===member.id)
 const visible=staff.filter(t=>!hidden.includes(t.id))
 const practitioner=visible.length===1?visible[0]:null
 const names=new Map(people.map(p=>[p.id,p.name]))
 const events=data.appointments.filter(a=>!hidden.includes(a.practitioner)&&(cancelled||!inactive(a))).map(a=>{
   const author=team.find(t=>t.id===a.practitioner)
   const clock=calendarTime(a,practice.zone)
   return {...a,...clock,name:names.get(a.patient_id)||a.service,provider:author?.name,from:minutes(clock.time),to:minutes(clock.time)+clock.duration,color:author?.color||'#426e83'}
 })
 events.push(...remoteSlots(remote.value?.events||[],days,practice.zone))
 function select(d){change(d);setView('day')}
 function showBooking(item){open(item.id?item:{practitioner:practitioner?.id,...item})}
 const handlers=useMove((item,d,t)=>{
   if(!updating&&(d!==item.day||t&&t!==item.time)){act.setError('');setMove({item,day:d,time:t||item.time})}
 })
 async function relocate(){
   if(!move)return
   const a=move.item
   if(await act.run(()=>api('/appointments/'+a.id,{method:'PATCH',body:{day:move.day,time:move.time,version:a.version}}),'Visit rescheduled'))setMove(null)
 }
 const controls={events,days,day,today,select,open:showBooking,handlers,hours:practice.hours,zone:practice.zone,practitioner}
 return <>
 <div className="planner-strip">
 <div className="planner-people">{staff.map(t=><button key={t.id} aria-pressed={!hidden.includes(t.id)} style={{'--tint':t.color}} onClick={()=>hide(hidden.includes(t.id)?hidden.filter(id=>id!==t.id):[...hidden,t.id])}><i>{!hidden.includes(t.id)&&<Check size={12} strokeWidth={3}/>}</i>{t.name}</button>)}</div>
 <button className="compact-link" aria-expanded={filters} onClick={()=>toggle(!filters)}><SlidersHorizontal size={16}/>Options</button>
 </div>
 {filters&&<div className="calendar-options sheet"><label className="tick"><input type="checkbox" checked={cancelled} onChange={e=>show(e.target.checked)}/>Show cancelled and missed visits</label>
 <small>Times are in {practice.zone}. Drag a visit to change its time, or open it and select Reschedule.</small>
 <CalendarSelector range={range} refresh={remote.retry}/>
 {!updating&&data.occupied.length>0&&<details><summary>Other room bookings</summary>{data.occupied.map((a,i)=><p key={i}>{data.rooms.find(r=>r.id===a.room_id)?.name}, {formatDate(dateKey(a.starts_at,practice.zone),{month:'short'})}, {timeOf(a.starts_at,practice.zone)} – {timeOf(a.ends_at,practice.zone)}</p>)}</details>}
 </div>}
 <Warning error={remote.error||(remote.value?.failed?.length?'Some Google calendars are unavailable. Check the account in Settings.':'')} retry={remote.retry}/>
 <div className="calendar-paper" aria-busy={updating||remote.loading} inert={updating}>{view==='month'?<Month {...controls}/>:<TimeGrid {...controls}/>}</div>
 {dialog?.remote&&<GoogleEvent item={dialog} close={()=>open(null)}/>}
 {dialog&&!dialog.remote&&<Appointment item={dialog} rooms={data.rooms} close={()=>open(null)} onSave={item=>{const date=dateKey(item.starts_at,practice.zone);if(!days.includes(date))change(date)}}/>}
 {move&&<Dialog title="Move appointment?" onClose={()=>setMove(null)} focusField={false}>
 <div className="stack"><p><strong>{move.item.name}</strong></p>
 <div className="booking-when"><Clock3 size={20}/>{formatDate(move.day,{weekday:'short',month:'short'})}, {ampm(move.time)}, {move.item.duration} min</div>
 <Warning error={act.error}/><div className="form-end"><button className="button secondary" onClick={()=>setMove(null)}>Cancel</button><button className="button primary" disabled={act.busy} onClick={relocate}>Move appointment</button></div></div></Dialog>}
 </>
}
function LinkedBooking({id,data,close,change}){
 const {practice}=usePractice()
 const [booking]=useState(()=>data.appointments.find(a=>a.id===id))
 if(!booking)return <div className="actions"><Warning error="This appointment is no longer on your calendar for this date."/><button className="button secondary" onClick={close}>Dismiss</button></div>
 return <Appointment item={booking} rooms={data.rooms} close={close} onSave={a=>change(dateKey(a.starts_at,practice.zone))}/>
}
export default function Calendar(){
 const {practice,revision,records,route,now}=usePractice()
 const today=dateKey(now,practice.zone)
 const [,date,patient]=route.split('/')
 const [day,setDay]=useState(()=>isClinicDate(date)?date:today)
 const change=d=>setDay(boundedDate(d))
 const [view,setView]=useState(()=>matchMedia('(max-width:760px)').matches?'day':'week')
 const [linked,focus]=useState(date===day&&patient?patient:null)
 function closeLinked(){
  focus(null)
  history.replaceState(history.state,'','#/calendar/'+day)
 }
 const [adding,add]=useState(/** @type {{day:string,patient_id?:string}} */(date==='new'&&patient?{day:today,patient_id:patient}:null))
 const [hidden,hide]=useState([])
 const [cancelled,show]=useState(false)
 const [filters,toggle]=useState(false)
 const days=calendarDates(day,view)
 const state=usePeriodResource('/calendar','from='+boundedDate(days[0])+'&to='+boundedDate(days.at(-1)),revision)
 return <div className="stack calendar-page">
 <PageTitle actions={<button className="button primary" data-guide-anchor onClick={()=>add({day})}><CalendarPlus size={17}/>Appointment</button>}>Calendar</PageTitle>
 <div className="calendar-bar">
 <div className="planner-period"><IconButton label="Previous period" disabled={boundedDate(movePeriod(day,view,-1))===day} onClick={()=>change(movePeriod(day,view,-1))}><ChevronLeft size={18}/></IconButton>
 <DatePicker caption="Go to date" display={dateText(day,view)} required value={day} onChange={e=>change(e.target.value)}/>
 <IconButton label="Next period" disabled={boundedDate(movePeriod(day,view,1))===day} onClick={()=>change(movePeriod(day,view,1))}><ChevronRight size={18}/></IconButton></div>
 <button className="button secondary today-action" onClick={()=>change(today)}>Today</button>
 <Choice label="Calendar view" items={[['day','Day'],['week','Week'],['month','Month']]} value={view} onChange={setView}/>
 </div>
 <Result state={state} label="Checking your calendar">{data=><Result state={records} label="Loading bookings">{patients=><>
 <Planner updating={state.previous} {...{hidden,hide,cancelled,show,filters,toggle}} data={data} people={patients.patients} day={day} change={change} view={view} setView={setView} days={days} today={today}/>
 {linked&&!state.previous&&<LinkedBooking id={linked} data={data} close={closeLinked} change={change}/>}
 {adding&&<Appointment item={adding} rooms={data.rooms} close={()=>add(null)} onSave={a=>change(dateKey(a.starts_at,practice.zone))}/>}</>}</Result>}</Result>
 </div>
}
