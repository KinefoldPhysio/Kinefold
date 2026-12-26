import {useState} from 'react'
import {stockStatus} from '../lib/operations'
import {PackageOpen,ReceiptText,Banknote,MessageSquare,CalendarClock,CalendarPlus,Plus,UserPlus,ChevronRight,CalendarDays,Clock3,CheckCheck,FileClock,ArrowUpRight,CalendarCheck2} from 'lucide-react'
import {formatDate,dateKey} from '../lib/dates'
import {editUrl,newVisit} from '../lib/visits'
import {ampm,timeOf,duration,inactive} from '../lib/schedule'
import {canRead} from '../lib/roles'
import {usePractice,useResource} from './context'
import {PageTitle,Result,Row,Choice} from './Common'
import {Empty} from '../components/UI'
import {GoogleEvent} from './Google'
import Appointment,{Status,ClinicalPreview} from './Appointment'
import './day.css'

function ScheduleList({items,people,open,day}){
 const {team,practice,now}=usePractice()
 const next=items.find(a=>!inactive(a)&&!['completed','blocked'].includes(a.status)&&Date.parse(a.ends_at)>now)
 return <div className="day-list">{items.map(a=>{
   const p=people.get(a.patient_id)
   const author=team.find(t=>t.id===a.practitioner)
   return <button className={'timeline-item'+(a===next?' timeline-next':'')+(inactive(a)?' muted-entry':'')} key={a.id} onClick={()=>open(a)}>
   <span className="visit-clock"><strong>{ampm(timeOf(a.starts_at,practice.zone))}</strong><small>{day?duration(a)+' min':formatDate(dateKey(a.starts_at,practice.zone),{month:'short'})}</small></span>
   <span className="visit-line" style={{'--line':author?.color}}/>
   <span className="row-detail"><strong>{p?.name||a.service}</strong><small>{[p?a.service:'',author?.name].filter(Boolean).join(' · ')}</small></span>
   <Status status={a.status}/>
   <ChevronRight className="event-arrow" size={16}/>
   </button>
 })}</div>
}
function Group({title,icon:Icon,items,children,initial=false}){
 const [expanded,set]=useState(initial)
 if(!items.length)return null
 return <div className="task-group">
 <button className="work-toggle" aria-expanded={expanded} onClick={()=>set(!expanded)}><Icon size={17}/><strong>{title}</strong><span>{items.length}</span><ChevronRight size={16}/></button>
 {expanded&&<div>{children}</div>}</div>
}
function Agenda({data,records}){
 const ctx=usePractice()
 const {rights,practice,member,now,team}=ctx
 const [selected,open]=useState(null)
 const active=ctx.google.value?.configured&&ctx.google.value.calendars.some(c=>c.visible)
 const google=useResource(active?'/google/events?from='+data.today+'&to='+data.today:null,ctx.revision)
 const [mode,change]=useState(rights.clinical?'mine':'all')
 const mine=mode==='mine'
 const {patients,sessions}=records
 const people=new Map(patients.map(p=>[p.id,p]))
 const visible=a=>!mine||a.practitioner===member.id
 const appointments=data.appointments.filter(visible)
 const upcoming=appointments.filter(a=>a.patient_id&&!inactive(a)&&a.status!=='completed'&&Date.parse(a.ends_at)>now)
 const next=upcoming[0]
 const patient=next&&people.get(next.patient_id)
 const overdue=data.overdue.filter(visible)
 const pending=data.pending.filter(visible)
 const drafts=sessions.filter(s=>s.status==='draft'&&s.practitioner===member.id)
 const last=new Map()
 const scheduled=new Set(data.next.map(n=>n.patient_id))
 for(const s of sessions)if(s.status==='complete'&&!last.has(s.patient_id))last.set(s.patient_id,s)
 const due=[...last.values()].filter(s=>s.follow_up&&s.follow_up<=data.today&&!scheduled.has(s.patient_id)&&!people.get(s.patient_id)?.archived&&s.practitioner===member.id)
 const outstanding=data.missing
 const changes=data.changes||[]
 const replies=data.replies||[]
 const total=data.rent.length+data.stock.length+data.bills.length+changes.length+replies.length+outstanding.length+drafts.length+pending.length+overdue.length+due.length
 const book=()=>open({day:data.today})
 const appts=appointments.filter(a=>a.patient_id&&!inactive(a))
 const actions=<><button className="button primary" onClick={book}><CalendarPlus size={17}/>Appointment</button>{member.job!=='junior'&&<a className="button secondary" href="#/patients/new"><UserPlus size={17}/>New patient</a>}</>
 return <div className="stack day-screen">
 <PageTitle description={formatDate(data.today,{weekday:'long',year:'numeric'})+' · '+practice.zone} actions={actions}>My Day</PageTitle>
 <div className="day-spread">
 <div className="stack">
 <div className="sheet day-schedule">
 <div className="day-header"><div><h2>Today’s schedule</h2><small>{appts.length?appts.length+(appts.length===1?' visit · ':' visits · ')+upcoming.length+' remaining':'No scheduled visits'}</small></div>
 {rights.desk&&rights.clinical&&team.filter(t=>t.job!=='secretary').length>1?<Choice label="Show appointments" items={[['mine','Mine'],['all','Clinic']]} value={mode} onChange={change}/>:<a href="#/calendar" className="compact-link">Calendar <ArrowUpRight size={16}/></a>}</div>
 {appointments.length?<ScheduleList items={appointments} people={people} open={open} day/>:<Empty icon={CalendarDays} title="Your day is open" action={<button className="button secondary" onClick={book}><Plus size={16}/>Add appointment</button>}>Scheduled visits and blocked time will appear in order here.</Empty>}
 </div>
 {active&&<section className="sheet rows"><h2>Google Calendar</h2>
 <Result state={google} label="Checking connected calendars">{g=><>
 {g.failed.length>0&&<p>Some calendars could not be loaded. Review Google access in Settings.</p>}
 {!g.events.length&&!g.failed.length&&<p>No additional Google events.</p>}
 {g.events.map(e=><Row key={e.calendar+e.event_id} title={e.title} sub={(e.allDay?'All day':ampm(timeOf(e.start,practice.zone)))+' · '+e.provider} onClick={()=>open({...e,remote:true})}/>)}
 </>}</Result></section>}
 {patient&&canRead(patient,ctx)&&<section className="sheet stack upcoming-preview"><div className="day-header"><div><small>Up next · {ampm(timeOf(next.starts_at,practice.zone))}</small><h2>{patient.name}</h2></div><button className="button secondary" onClick={()=>open(next)}>Prepare <ArrowUpRight size={16}/></button></div><ClinicalPreview person={patient} item={next} sessions={sessions}/></section>}
 </div>
 <aside className="stack">
 <section className="sheet day-tasks">
 <h2>Needs attention</h2>
 {!total&&<div className="quiet-state"><CheckCheck size={19}/>Nothing pending right now.</div>}
 <Group title="Review appointment changes" icon={CalendarClock} items={changes} initial>{changes.map(r=><Row key={r.id} title={people.get(r.patient_id)?.name} sub={(r.kind==='cancel'?'Cancellation':'Reschedule')+' · '+formatDate(dateKey(r.previous_start,practice.zone),{month:'short'})} href={'#/messages/'+r.patient_id}><small>Review</small></Row>)}</Group>
 <Group title="Replies needed" icon={MessageSquare} items={replies} initial>{replies.map(r=><Row key={r.patient_id} title={people.get(r.patient_id)?.name} href={'#/messages/'+r.patient_id}><small>Follow up</small></Row>)}</Group>
 <Group title="Missing visit notes" icon={FileClock} items={outstanding} initial>{outstanding.map(a=><Row key={a.id} href={'#'+newVisit(a.patient_id,a.id)} title={people.get(a.patient_id)?.name} sub={formatDate(dateKey(a.starts_at,practice.zone),{month:'short'})+' · '+a.service}><small>Start note</small></Row>)}</Group>
 <Group title="Unfinished notes" icon={FileClock} items={drafts} initial>{drafts.map(s=><Row key={s.id} title={people.get(s.patient_id)?.name} sub={formatDate(s.session_date)} href={'#'+editUrl(s)}/>)}</Group>
 <Group title="Update attendance" icon={CalendarCheck2} items={overdue}><ScheduleList items={overdue} people={people} open={open}/></Group>
 <Group title="Confirm in the next 48h" icon={Clock3} items={pending} initial={pending.length<=3}><ScheduleList items={pending} people={people} open={open}/></Group>
 <Group title="Follow-up due" icon={Clock3} items={due} initial>{due.map(s=><Row key={s.id} title={people.get(s.patient_id)?.name} sub={'Due '+formatDate(s.follow_up)} onClick={()=>open({patient_id:s.patient_id,day:data.today})}/>)}</Group>
 <Group title="Stock and service" icon={PackageOpen} items={data.stock}>{data.stock.map(s=><Row key={s.id} title={[s.name,s.lot,s.location].filter(Boolean).join(' · ')} sub={stockStatus(s,data.today).alerts.join(' · ')} href={'#/inventory/'+s.id}/>)}</Group>
 <Group title="Rent to confirm" icon={ReceiptText} items={data.rent}>{data.rent.map(r=><Row key={r.id+r.month} title={r.name} sub={formatDate(r.month,{day:undefined,year:'numeric'})} href={'#/team/'+r.id}/>)}</Group>
 <Group title="Expenses due" icon={ReceiptText} items={data.bills}>{data.bills.map(s=><Row key={s.id} title={s.title} sub={'Due '+formatDate(s.next_due)} href={'#/expenses/due/'+s.id}/>)}</Group>
 </section>
 <section className="sheet day-links"><h2>Quick actions</h2>{rights.payments&&<Row icon={Banknote} title="Review outstanding payments" href="#/payments/pending"/>}{rights.clinical&&<Row icon={FileClock} title="Record visit" href="#/visits/new"/>}<Row icon={CalendarDays} title="Full calendar" href="#/calendar"/><Row icon={CalendarPlus} title="Block time" onClick={()=>open({day:data.today,status:'blocked',service:'Unavailable'})}/></section>
 </aside>
 </div>
 {selected?.remote&&<GoogleEvent item={selected} close={()=>open(null)}/>}
 {selected&&!selected.remote&&<Appointment item={selected} rooms={data.rooms} close={()=>open(null)}/>}
 </div>
}
export default function Day(){
 const {records,revision}=usePractice()
 const state=useResource('/day',revision)
 return <Result state={state} label="Checking your day">{data=><Result state={records} label="Preparing patient list">{list=><Agenda data={data} records={list}/>}</Result>}</Result>
}
