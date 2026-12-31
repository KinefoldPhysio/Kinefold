import DatePicker from '../components/DatePicker'
import SlideGroup from '../components/SelectionMotion'
import {useLayoutEffect,useRef,useState} from 'react'
import {CalendarDays,ChevronDown,ChevronLeft,ChevronRight,CalendarClock,ArrowUpRight,Phone} from 'lucide-react'
import {recordLink} from '../lib/visits'
import {formatDate,dateKey} from '../lib/dates'
import {clinicianList,canRead} from '../lib/roles'
import {statusLabels,calendarTime,ampm,inactive,timeOf} from '../lib/schedule'
import {Dialog,Field} from '../components/UI'
import Select from '../components/Select'
import {SyncAppointment} from './Google'
import PatientPicker from './PatientPicker'
import {Choice,Warning,Result,Submit} from './Common'
import {usePractice,useAction,useGuard,useResource} from './context'

export function Status({status}){
 return <span className={'appt-status flag-'+status}><i/>{statusLabels[status]||status}</span>
}
export function Available({form,except,pick}){
 const {revision,practice,now}=usePractice()
 const {practitioner,day,duration,room_id,patient_id}=form
 const params=new URLSearchParams({practitioner,from:day,duration})
 if(room_id)params.set('room_id',room_id)
 if(patient_id)params.set('patient_id',patient_id)
 if(except)params.set('except',except)
 const valid=day&&practitioner&&duration>=5&&duration<=480&&day>=dateKey(now,practice.zone)
 const state=useResource(valid?'/slots?'+params:null,revision)
 const slots=state.value||[]
 const strip=useRef(null)
 const [edges,mark]=useState({start:true,end:true})
 useLayoutEffect(()=>{
   const el=strip.current
   if(!el)return
   const selected=el.querySelector('[aria-pressed=true]')
   el.scrollLeft=selected?selected.offsetLeft-(el.clientWidth-selected.clientWidth)/2:0
   function measure(){
     mark({start:el.scrollLeft<=1,end:el.scrollWidth-el.clientWidth-el.scrollLeft<=1})
   }
   measure()
   const observer=new ResizeObserver(measure)
   observer.observe(el)
   el.addEventListener('scroll',measure,{passive:true})
   return ()=>{observer.disconnect();el.removeEventListener('scroll',measure)}
 },[state.value])
 function scroll(direction){
   const el=strip.current
   el.scrollBy({left:direction*el.clientWidth*.86,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
 }
 return <div className="slot-options" aria-busy={state.loading}>
 <small>Available starts, {practice.zone}</small>
 {slots.length?<div className="slot-controls">
 <button type="button" aria-label="Earlier times" disabled={edges.start} onClick={()=>scroll(-1)}><ChevronLeft size={16}/></button>
 <div className="slot-viewport" ref={strip}>
 <SlideGroup className="slot-times" value={form.time} variant="ring">{slots.map(t=><button type="button" key={t.time} aria-pressed={t.time===form.time} onClick={()=>pick(t.time)}>{ampm(t.time)}</button>)}</SlideGroup>
 </div>
 <button type="button" aria-label="Later times" disabled={edges.end} onClick={()=>scroll(1)}><ChevronRight size={16}/></button>
 </div>:<div className="slot-message" role="status">
 {state.error?<><small>Times unavailable.</small><button type="button" onClick={state.retry}>Retry</button></>:
 <small className={state.loading?'slot-check':''}>{!valid?'Choose a current or future date and valid duration.':state.loading?'Checking times…':'No remaining openings on this day. Try another date.'}</small>}
 </div>}
 </div>
}
function ScheduleForm({item,close,onDone,rooms,people}){
 const ctx=usePractice()
 const {practice,team,member,rights}=ctx
 const providers=clinicianList(team).filter(t=>rights.desk||t.id===member.id)
 const editing=!!item.id
 const [form,set]=useState(()=>{
   const patient=people.find(p=>p.id===item.patient_id)
   const initial=editing?calendarTime(item,practice.zone):{day:item.day||dateKey(new Date(),practice.zone),time:item.time||'09:00',duration:item.duration||60}
   return {...initial,service:item.service||'Physiotherapy',status:item.status||'pending',patient_id:item.patient_id||null,practitioner:item.practitioner||(rights.desk?patient?.practitioner:null)||providers.find(t=>t.id===member.id)?.id||providers[0]?.id||'',room_id:item.room_id||null,repeat:1,interval:1}
 })
 const [dirty,mark]=useState(false)
 const clear=useGuard(dirty)
 const [repeat,recurring]=useState(false)
 const act=useAction()
 const blocked=editing?!item.patient_id:form.status==='blocked'
 const patient=people.find(p=>p.id===form.patient_id)
 const who=providers.filter(t=>!patient||[patient.practitioner,patient.cover].includes(t.id))
 function update(fields){mark(true);set(v=>({...v,...fields}))}
 const field=(key,num=false)=>({value:form[key],onChange:e=>update({[key]:num&&e.target.value!==''?Number(e.target.value):e.target.value})})
 function canDismiss(){return !act.busy&&(!dirty||confirm('Discard the appointment changes?'))}
 function cancel(){clear();close()}
 async function save(e){
   e.preventDefault()
   if(!blocked&&!patient)return act.setError('Select a patient from the search results.')
   if(!who.some(t=>t.id===form.practitioner))return act.setError('Choose a practitioner assigned to the patient.')
   const {repeat:count,interval,patient_id,...rest}=form
   const result=await act.run(()=>act.save('/appointments'+(editing?'/'+item.id:''),{method:editing?'PATCH':'POST',body:editing?{...rest,version:item.version}:{...rest,patient_id,...(repeat?{repeat:count,interval}:{})}}),editing?'Appointment updated':blocked?'Time blocked':repeat?'Appointments scheduled':'Appointment scheduled')
   if(result){clear();onDone(editing?result:result[0])}
 }
 return <Dialog title={editing?blocked?'Change blocked time':'Change appointment':'New appointment'} onClose={cancel} canDismiss={canDismiss} mobilePage className="booking booking-form" focusField={false}>
 <form className="stack" onSubmit={save}>
 {!editing&&<Choice label="Booking type" items={[['patient','Patient visit'],['block','Block time']]} value={blocked?'block':'patient'} onChange={key=>update({patient_id:null,status:key==='block'?'blocked':'pending',service:key==='block'?'Unavailable':'Physiotherapy'})}/>}
 {!blocked&&<PatientPicker locked={editing} people={people.filter(p=>p.id===form.patient_id||!p.archived)} value={form.patient_id} onChange={p=>update({patient_id:p?.id||null,...(p&&rights.desk&&![p.practitioner,p.cover].includes(form.practitioner)?{practitioner:p.practitioner}:{})})}/>}
 <div className="pm-grid">
 <Field label="Physiotherapist"><Select {...field('practitioner')} required><option value="">Select therapist</option>{who.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
 <Field label={blocked?'Label':'Service'}><input maxLength={90} required {...field('service')}/></Field>
 <Field label="Date"><DatePicker caption="Date" required min="1900-01-01" max="2199-12-31" {...field('day')}/></Field>
 <div className="paired">
 <Field label="Start time"><input type="time" required {...field('time')}/></Field>
 <Field label="Minutes"><input type="number" required inputMode="numeric" min={5} max={480} {...field('duration',true)}/></Field>
 </div>
 {rooms.length>0&&<Field label="Room"><Select value={form.room_id||''} onChange={e=>update({room_id:e.target.value||null})}><option value="">No room</option>{rooms.map(r=><option key={r.id} value={r.id}>{r.name+(r.external?', '+r.host:'')}</option>)}</Select></Field>}
 {!blocked&&<Field label="Status"><Select {...field('status')}>{Object.entries(statusLabels).filter(([k])=>k!=='blocked'&&(editing||!['cancelled','no_show'].includes(k))).map(([k,v])=><option key={k} value={k}>{v}</option>)}</Select></Field>}
 </div>
 <Available form={form} except={item.id} pick={time=>update({time})}/>
 {!editing&&<div><label className="tick"><input type="checkbox" checked={repeat} onChange={e=>{recurring(e.target.checked);update({repeat:4})}}/>Repeat weekly</label>
 {repeat&&<div className="paired"><Field label="Every"><Select value={String(form.interval)} onChange={e=>update({interval:Number(e.target.value)})}>{[1,2,3,4].map(v=><option key={v} value={String(v)}>{v===1?'Week':v+' weeks'}</option>)}</Select></Field><Field label="Total visits"><input required type="number" min="2" max="52" {...field('repeat',true)}/></Field></div>}</div>}
 <Submit action={act} secondary={<button type="button" className="button secondary" onClick={()=>{if(canDismiss())cancel()}}>Cancel</button>}>{editing?'Save changes':blocked?'Block time':repeat?'Schedule series':'Schedule visit'}</Submit>
 </form></Dialog>
}
export function ClinicalPreview({person,item}){
 const ctx=usePractice()
 const state=useResource('/appointments/'+item.id+'/prepare',ctx.revision)
 if(!state.value&&!state.error)return <span className="visually-hidden" role="status">Checking the last visit</span>
 return <Result state={state} label="Checking the last visit">{data=><ClinicalBackground person={person} data={data}/>}</Result>
}
function ClinicalBackground({person:contact,data}){
 if(!data||!contact||data.patient_id!==contact.id)return null
 const person={...contact,...data.patient}
 const {previous,pending}=data
 const lines=[['Assessment',previous?.assessment||person.assessment||person.symptoms],['Treatment',previous?.treatment],['Response',previous?.progress],['Next session',previous?.plan||person.goals]].filter(([,s])=>s)
 return <section className="preparation">
 <div className="actions"><h3>{previous?'Previous visit, '+formatDate(previous.session_date,{month:'short'}):'Clinical background'}</h3>{previous?.pain_score!=null&&<small>Pain {previous.pain_score}/10</small>}</div>
 {person.condition&&<strong>{person.condition}</strong>}
 <dl>{lines.map(([label,text])=><div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>
 {!previous&&!person.condition&&!lines.length&&<small>No previous findings recorded.</small>}
 {pending>0&&<a className="text-link" href={'#/patients/'+person.id}>{pending} unfinished {pending===1?'note':'notes'}</a>}
 </section>
}

function Preview({item,people,rooms,edit,close,done}){
 const ctx=usePractice()
 const {team,practice}=ctx
 const act=useAction()
 const person=people.find(p=>p.id===item.patient_id)
 const clinician=team.find(m=>m.id===item.practitioner)
 const room=rooms.find(r=>r.id===item.room_id)
 const {day,time,duration}=calendarTime(item,practice.zone)
 const details=[item.service,clinician?.name,room?.name].filter(Boolean).join(', ')
 const canEdit=!inactive(item)
 const clinical=person&&canRead(person,ctx)
 const state=useResource(clinical?'/appointments/'+item.id+'/prepare':null,ctx.revision)
 const changed=clinical&&state.value&&state.value.patient_id!==person.id
 const visit=clinical&&state.value?.visit
 const document=person&&canRead(person,ctx)&&canEdit&&item.practitioner===ctx.member.id
 async function status(status,future=false){
   if((status==='cancelled'||status==='no_show')&&!confirm(future?'Cancel this and all later unstarted visits in the series?':status==='no_show'?'Mark this as a no-show?':'Cancel this appointment?'))return
   const result=await act.run(()=>act.save('/appointments/'+item.id,{method:'PATCH',body:{version:item.version,status,future}}),'Calendar updated')
   if(result)done(result)
 }
 return <Dialog title={person?.name||item.service} subtitle={details} mobilePage className="booking" onClose={close} focusField={false}>
 <div className="stack">
 <div className="booking-when"><CalendarDays size={20}/><div className="row-detail"><strong>{formatDate(day,{weekday:'long',month:'short'})}</strong><small>{ampm(time)} – {ampm(timeOf(item.ends_at,practice.zone))}, {duration} min</small></div><Status status={item.status}/></div>
 {person&&<div className="actions">{person.phone&&<a className="button secondary" href={'tel:'+person.phone.replace(/[^+\d]/g,'')}><Phone size={16}/>{person.phone}</a>}<a className="button secondary" href={'#/patients/'+person.id}>Open patient<ArrowUpRight size={16}/></a><a className="button secondary" href={'#/messages/'+person.id}>Messages</a></div>}
 {clinical&&<Result state={state} label="Checking the last visit">{data=>changed?<Warning error="The appointment has changed. Reopen it to see current details."/>:<ClinicalBackground person={person} data={data}/>}</Result>}
 {document&&state.value&&!changed&&<a href={'#'+recordLink(visit,item)} className="button primary">{visit?.status==='complete'?'View visit note':visit?'Continue note':item.status==='completed'?'Complete missing note':'Start visit'}</a>}
 <SyncAppointment appointment={item}/>
 <Warning error={act.error}/>
 <div className="actions">
 {item.status==='pending'&&<button className="button primary" disabled={act.busy} onClick={()=>status('confirmed')}>Confirm visit</button>}
 {['pending','confirmed'].includes(item.status)&&<button className="button secondary" disabled={act.busy} onClick={()=>status('arrived')}>Check in</button>}
 {person&&canEdit&&item.status!=='completed'&&<button className={'button '+(item.status==='arrived'?'primary':'secondary')} disabled={act.busy} onClick={()=>status('completed')}>Mark completed</button>}
 {!visit&&!changed&&item.status!=='completed'&&<button className="button secondary" disabled={act.busy} onClick={edit}><CalendarClock size={16}/>{canEdit?'Reschedule':'Edit status'}</button>}
 </div>
 {canEdit&&!changed&&!visit&&item.status!=='completed'&&<details className="change-status"><summary>Other actions <ChevronDown size={16}/></summary>
 <div className="actions">
 {person&&<button className="button secondary" disabled={act.busy} onClick={()=>status('no_show')}>Mark no-show</button>}
 <button className="button secondary danger" disabled={act.busy} onClick={()=>status('cancelled')}>{item.patient_id?'Cancel visit':'Release time'}</button>
 {item.series_id&&<button className="button secondary danger" disabled={act.busy} onClick={()=>status('cancelled',true)}>Cancel this and following</button>}
 </div></details>}
 </div></Dialog>
}
export default function Appointment({item,rooms,close,onSave=null}){
 const ctx=usePractice()
 const [editing,edit]=useState(!item.id||item.edit)
 const done=result=>{close();onSave?.(result)}
 return <Result state={ctx.records} label="Opening appointment">{({patients})=>editing?
 <ScheduleForm item={item} people={patients} rooms={rooms} close={close} onDone={done}/>:
 <Preview item={item} people={patients} rooms={rooms} edit={()=>edit(true)} close={close} done={done}/>}</Result>
}
