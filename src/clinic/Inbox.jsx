import DatePicker from '../components/DatePicker'
import SlidingPanel from '../components/SlidingPanel'
import SlideGroup from '../components/SelectionMotion'
import {useState} from 'react'
import {ArrowLeft,Phone,MessageSquare,UserRound,ChevronDown,Check,Plus,CalendarClock,CalendarX2,MessageCircleMore,ShieldCheck,ArrowUpRight,Send} from 'lucide-react'
import {api} from '../lib/api'
import {dateKey,formatDate} from '../lib/dates'
import {ampm,timeOf,duration} from '../lib/schedule'
import {canRead} from '../lib/roles'
import {Avatar,Field,Dialog,Empty} from '../components/UI'
import {Available} from './Appointment'
import {PageTitle,Choice,Result,Warning,Row} from './Common'
import PatientPicker from './PatientPicker'
import {usePractice,useAction,useGuard,useResource,go} from './context'
import './inbox.css'
const when=(date,z)=>formatDate(dateKey(date,z),{month:'short'})+', '+ampm(timeOf(date,z))
const label=s=>formatDate(s.day,{weekday:'short',month:'short'})+', '+ampm(s.time)
const requestLabel=k=>k==='reschedule'?'Reschedule':'Cancellation'
const same=(a,b)=>a&&b&&a.day===b.day&&a.time===b.time
const status={queued:'Queued',received:'Received',recorded:'Recorded',sending:'Sending',sent:'Submitted',delivered:'Delivered',read:'Read',failed:'Failed',uncertain:'Delivery unknown',suppressed:'Not sent'}
const attention=s=>['failed','suppressed','uncertain'].includes(s)

function RequestCall({item,close}){
 const {practice}=usePractice()
 const [kind,choose]=useState('reschedule')
 const action=useAction()
 async function save(){
  if(await action.run(()=>action.save('/appointments/'+item.id+'/request',{method:'POST',body:{version:item.version,kind}}),'Request added for review'))close()
 }
 return <Dialog title="Record a phone request" subtitle={when(item.starts_at,practice.zone)} onClose={close} focusField={false}>
 <div className="stack">
 <Choice items={[['reschedule','Move visit'],['cancel','Cancel visit']]} label="Requested change" value={kind} onChange={choose}/>
 <p className="hint">The appointment stays in the calendar until a staff member reviews the request.</p>
 <Warning error={action.error}/>
 <button className="button primary" onClick={save} disabled={action.busy}>Send for review</button>
 </div>
 </Dialog>
}
function Pending({request:r,item,canDecide}){
 const {practice,now,notify}=usePractice()
 const [chosen,select]=useState(r.selected||null)
 const [agreed,check]=useState(false)
 const [day,setDay]=useState(r.selected?.day||r.options[0]?.day||dateKey(now,practice.zone))
 const action=useAction()
 const move=r.kind==='reschedule'
 const agree=move&&!same(chosen,r.selected)
 const pick=slot=>{select(slot);check(false);if(slot)setDay(slot.day)}
 const decide=async approve=>{
  if(!confirm(approve?move?'Move the appointment to '+label(chosen)+'?':'Approve this cancellation?':'Decline this request and keep the original appointment?'))return
  const result=await action.run(()=>api('/requests/'+r.id+'/decision',{method:'POST',body:{
   approve,version:r.version,...(move&&approve?{selected:chosen,agreed}:{})
  }}))
  if(result)notify((approve?'Change approved. ':'Request declined. ')+(result.queued?'Reply queued.':'Please contact the patient.'))
 }
 return <section className="review-change stack">
 <div className="thread-title">
 <div className="row-detail"><strong>{move?'Reschedule request':'Cancellation request'}</strong>
 <small>{r.channel==='call'?'By phone':'WhatsApp'}, {when(r.created_at,practice.zone)}</small></div>
 {move?<CalendarClock size={20}/>:<CalendarX2 size={20}/>}
 </div>
 <div><small>Current appointment</small><p>{when(r.previous_start,practice.zone)}{item?', '+duration(item)+' min':''}</p></div>
 {!canDecide?<p className="hint">Reception or the appointment’s practitioner can review this request.</p>:
 <>
 {move&&<>
 {r.selected&&<p><small>Patient preference</small><br/>{label(r.selected)}</p>}
 {!!r.options.length&&<div className="time-offers"><small>Suggested alternatives, {practice.zone}</small>
 <SlideGroup className="actions" value={chosen} variant="ring">{r.options.map(s=><button type="button" aria-pressed={!!same(chosen,s)} key={s.day+s.time} onClick={()=>pick(s)}>{label(s)}</button>)}</SlideGroup></div>}
 {item&&<details className="thread-other" open={r.options.length===0||undefined}>
 <summary>Check another time <ChevronDown size={16}/></summary>
 <div className="stack">
 <Field label="Preferred date"><DatePicker required caption="Preferred date" value={day} min={dateKey(now,practice.zone)} onChange={e=>{setDay(e.target.value);pick(null)}}/></Field>
 <Available form={{...item,duration:duration(item),day,time:chosen?.time}} except={item.id} pick={time=>pick({time,day})}/>
 </div></details>}
 {chosen&&<strong>New time, {label(chosen)}</strong>}
 {chosen&&agree&&<label className="tick"><input type="checkbox" checked={agreed} onChange={e=>check(e.target.checked)}/>The patient agreed to this time.</label>}
 </>}
 <Warning error={action.error}/>
 <div className="form-end">
 <button className="button secondary" disabled={action.busy} onClick={()=>decide(false)}>Decline</button>
 <button className="button primary" onClick={()=>decide(true)} disabled={action.busy||!item||(move&&(!chosen||agree&&!agreed))}><Check size={16}/>{move?'Approve move':'Approve cancellation'}</button>
 </div>
 </>}
 </section>
}
function Thread({person:p,data}){
 const ctx=usePractice()
 const {member,team,practice,rights}=ctx
 const [reply,set]=useState('')
 const [call,open]=useState(null)
 const action=useAction()
 const guard=useGuard(!!reply)
 const {chat,messages,eligible,connected,appointments,requests}=data
 const pending=requests.filter(r=>r.state==='pending')
 const allowed=connected&&eligible&&chat?.recent
 async function send(kind){
   if(kind==='reply'&&!confirm('Send this administrative message to '+p.name+' on WhatsApp?'))return
   const result=await action.run(()=>action.save('/inbox/'+p.id,{method:'POST',body:{action:kind,...(kind==='reply'?{text:reply}:{})}}),
     {call:'Phone contact recorded',reply:'Message queued',handled:'Marked as handled',takeover:'Automatic replies paused',resume:'Assistant resumed'}[kind])
   if(result&&kind==='reply'){guard();set('')}
 }
 const recent=messages.at(-1)
 const privateMessage=messages.some(m=>m.direction==='in'&&m.topic==='unknown'&&!m.content)
 return <div className="sheet stack thread">
 <header className="thread-title">
 <a className="back-action mobile-threads" href="#/messages" aria-label="Back to inbox"><ArrowLeft size={20}/></a>
 <div className="row-detail"><h2>{p.name}</h2><small>{p.phone||'Phone missing'}</small></div>
 <a href={'#/patients/'+p.id} className="back-action" aria-label="Open patient">Patient <ArrowUpRight size={17}/></a>
 </header>
 {chat?.needs_reply&&<div className="follow-banner"><span>Staff follow-up needed</span><button type="button" className="text-link" onClick={()=>send('handled')} disabled={action.busy}>Mark handled</button></div>}
 {pending.map(r=><Pending key={r.id+r.version} request={r} item={appointments.find(a=>a.id===r.appointment_id)} canDecide={rights.desk||appointments.some(a=>a.id===r.appointment_id&&a.practitioner===member.id)}/>)}
 {recent&&attention(recent.state)&&<Warning error={recent.state==='uncertain'?'Delivery is unknown. Check with the provider before sending again.':'Last message was not delivered. Follow up by phone.'}/>}
 <div className="thread-actions actions">
 {p.phone&&<a className="button secondary" href={'tel:'+p.phone.replace(/[^+\d]/g,'')}><Phone size={16}/>Call</a>}
 <button className="button secondary" disabled={action.busy} onClick={()=>send('call')}>Log call</button>
 {connected&&<button className="button secondary" disabled={action.busy} onClick={()=>send(chat?.takeover?'resume':'takeover')}><UserRound size={16}/>{chat?.takeover?'Resume assistant':'Take over'}</button>}
 </div>
 <Warning error={action.error}/>
 {appointments.some(a=>!pending.some(r=>r.appointment_id===a.id))&&<section className="thread-upcoming"><h3>Upcoming appointments</h3>
 {appointments.filter(a=>!pending.some(r=>r.appointment_id===a.id)).map(a=><Row key={a.id} title={when(a.starts_at,practice.zone)} sub={team.find(t=>t.id===a.practitioner)?.name} onClick={()=>open(a)}><small>Log request</small></Row>)}</section>}
 <section className="thread-history stack">
 <h3>Conversation history</h3>
 {(!canRead(p,ctx)&&privateMessage)&&<p className="hint">Unstructured replies are visible to the patient’s assigned clinician only.</p>}
 {!messages.length?<p className="hint">Calls, approvals and appointment messages will appear here.</p>:
 <div role="log" className="transcript" aria-label="Conversation history" ref={el=>{if(el&&el.dataset.latest!==recent.id){el.scrollTop=el.scrollHeight;el.dataset.latest=recent.id}}}>
 {messages.map(m=>{
 const author=m.direction==='in'?p.name:m.actor?team.find(t=>t.id===m.actor)?.name||'Staff':'Assistant'
 return <div key={m.id} className={'thread-event event-'+m.direction}>
 <small>{author}, {when(m.created_at,practice.zone)}</small>
 <p dir="auto">{m.content||m.body}</p>
 <small className={attention(m.state)?'delivery-problem':''}>{m.content?m.body+', ':''}{status[m.state]}</small>
 </div>})}
 </div>}
 </section>
 {allowed?<form className="stack" onSubmit={e=>{e.preventDefault();send('reply')}}>
 <Field label="Reply on WhatsApp" hint="Administrative messages only. Replying pauses automatic replies for this patient."><textarea rows={3} required maxLength={1200} placeholder="Write an appointment message" value={reply} onChange={e=>set(e.target.value)}/></Field>
 <div className="form-end"><button type="submit" disabled={!reply.trim()||action.busy} className="button primary"><Send size={16}/>Send reply</button></div>
 </form>:<p className="hint">{!connected?'WhatsApp delivery is off. Calls and scheduling requests still work.':!eligible?'Check consent and a unique international phone number on the patient record.':'A patient message within the last 24 hours is needed to send a reply.'}</p>}
 {requests.some(r=>r.state!=='pending')&&<details className="thread-other">
 <summary>Past requests <ChevronDown size={16}/></summary>
 {requests.filter(r=>r.state!=='pending').map(r=><Row key={r.id} title={requestLabel(r.kind)+', '+r.state} sub={when(r.previous_start,practice.zone)+(r.selected?' → '+label(r.selected):'')}/>)}
 </details>}
 {call&&<RequestCall item={call} close={()=>open(null)}/>}
 </div>
}

function List({box,patients,pid}){
 const {practice}=usePractice()
 const [filter,change]=useState('all')
 const byId=new Map(patients.map(p=>[p.id,p]))
 const rows=new Map()
 for(const r of box.pending)rows.set(r.patient_id,{title:requestLabel(r.kind)+', '+when(r.previous_start,practice.zone),action:true})
 for(const f of box.failures)if(!rows.has(f.patient_id))rows.set(f.patient_id,{title:status[f.state]+', Check delivery',action:true})
 for(const t of box.threads)if(!rows.has(t.patient_id))rows.set(t.patient_id,{title:t.needs_reply?'Staff follow-up needed':t.takeover?'Staff handling':t.body||'Appointment contact',action:t.needs_reply})
 const threadsFor=filter=>Array.from(rows).filter(([id,t])=>byId.has(id)&&(filter==='all'||t.action))
 return <div className="sheet stack inbox-list">
 <PatientPicker label="Find a patient" required={false} people={patients.filter(p=>!p.archived)} onChange={p=>p&&go('/messages/'+p.id)}/>
 <Choice items={[['all','All'],['action','Needs attention']]} guideTarget label="Filter conversations" value={filter} onChange={change}/>
 <SlidingPanel className="conversation-list" value={filter} order={['all','action']} select={change}>{current=>{
 const filter=current,threads=threadsFor(filter)
 return <>

 {threads.map(([id,t])=><a key={id} className="pm-row" href={'#/messages/'+id} aria-current={id===pid?'true':undefined}>
 <Avatar name={byId.get(id).name}/><span className="row-detail"><strong>{byId.get(id).name}</strong><small>{t.title}</small></span>{t.action&&<MessageSquare size={15}/>}</a>)}
 {!threads.length&&<p className="hint">{filter==='all'?'Find a patient to log a call or an appointment change.':'No conversations need attention.'}</p>}

 </>}}</SlidingPanel></div>
}
export default function Inbox(){
 const {route,revision,records,practice,rights}=usePractice()
 const pid=route.split('/')[1]
 const box=useResource('/inbox',revision)
 const state=useResource(pid?'/inbox/'+pid:null,revision)
 return <Result state={box} label="Checking the inbox">{data=><Result state={records} label="Checking patient access">{({patients})=>{
  const person=patients.find(p=>p.id===pid)
  return <div className={'stack inbox-page'+(pid?' thread-open':'')}>
  <PageTitle description={data.connected?'WhatsApp connected, '+(data.automated&&practice.reminders?'Reminders '+practice.reminder_hours+'h before visits':'Scheduled reminders off'):'Phone follow-up and appointment changes, WhatsApp off'}
    actions={rights.admin&&<a className="button secondary" href="#/settings"><ShieldCheck size={17}/>Settings</a>}>Messages</PageTitle>
  <div className="inbox-split">
  <List box={data} patients={patients} pid={pid}/>
  {person?<Result state={state} label="Opening conversation">{detail=><Thread key={person.id} person={person} data={detail}/>}</Result>:
    <div className={'sheet inbox-intro'+(pid?' invalid-thread':'')}>
    <Empty icon={MessageCircleMore} title={pid?'Conversation unavailable':'Choose a patient'} action={pid?<a className="back-action" href="#/messages">Back to inbox</a>:<a className="button secondary" href="#/calendar"><Plus size={16}/>Open calendar</a>}>
    {pid?'Check the patient assignment.':'Review requests and keep a record of appointment messages and phone calls.'}</Empty></div>}
  </div>
  </div>
 }}</Result>}</Result>
}
