import SlidingPanel from '../components/SlidingPanel'
import {lazy,Suspense,useState} from 'react'
import {BookOpen,ArrowLeft,FileClock,Plus,FileText,Trash2,CalendarPlus,Pencil,ChevronDown,CheckCircle2} from 'lucide-react'
import {usePractice,useAction,useResource,go} from './context'
import {PageTitle,Result,Warning,Choice,Row} from './Common'
import {Empty,Dialog} from '../components/UI'
import Loading from '../components/Loading'
import PatientPicker from './PatientPicker'
import {dayLabel,patientMatcher} from '../lib/practice'
import {usd,paymentLabel,balanceDue} from '../lib/revenue'
import {dateKey} from '../lib/dates'
import {recordLink,recordUrl,editUrl,newVisit,noteFields,methodLabels,statusTitle} from '../lib/visits'
import {canRead} from '../lib/roles'
import {api} from '../lib/api'
import './patients.css'
import './visits.css'

const ProgramReview=lazy(()=>import('./ProgramReview'))
const ExerciseLibrary=lazy(()=>import('../components/ExerciseLibrary').then(m=>({default:m.Browser})))
const VisitEditor=lazy(()=>import('./VisitEditor'))
const Findings=lazy(()=>import('../components/Recovery').then(m=>({default:m.VisitFindings})))
function VisitInfo({s,patient=null}){
 return <div className="stack">
 <dl className="record-fields">
 {s.pain_score!=null&&<div><dt>Pain score</dt><dd>{s.pain_score} / 10</dd></div>}
 {noteFields.filter(([k])=>s[k]).map(([k,label])=><div key={k}><dt>{label}</dt><dd>{s[k]}</dd></div>)}
 {s.follow_up&&<div><dt>Follow-up</dt><dd>{dayLabel(s.follow_up)}</dd></div>}
 </dl>
 {s.observations&&<Suspense fallback={<Loading compact label="Loading findings"/>}><Findings value={s.observations}/></Suspense>}
 {s.program&&<Suspense fallback={<Loading compact label="Loading exercises"/>}><ProgramReview program={s.program} visit={s} patient={patient}/></Suspense>}
 </div>
}
function Changes({visit,close}){
 const versions=useResource(recordUrl(visit)+'/history')
 return <Dialog title="Visit revisions" onClose={close} wide>
 <Result state={versions} label="Loading revisions">{list=>list.length?list.map(v=><details key={v.id} className="sheet">
 <summary>Replaced {new Date(v.replaced_at).toLocaleString()} <ChevronDown size={16}/></summary>
 <VisitInfo s={v.content}/></details>):<p>Earlier versions of a completed note appear here after a correction.</p>}</Result>
 </Dialog>
}
function Detail({visit:s,patient:p}){
 const {rights,member,team}=usePractice()
 const own=member.id===s.practitioner
 const act=useAction()
 const [history,show]=useState(false)
 const back='/patients/'+p.id
 async function erase(){
   if(!confirm('Permanently delete this note, previous versions and its associated payment? A completed appointment will need a note again.'))return
   if(await act.run(()=>api(recordUrl(s),{method:'DELETE',body:{version:s.version}}),'Note removed'))go(back)
 }
 return <div className="stack visit-page">
 <a href={'#'+back} className="back-action"><ArrowLeft size={17}/>{p.name}</a>
 <PageTitle description={[statusTitle[s.status],team.find(t=>t.id===s.practitioner)?.name,s.appointment_id?'Linked appointment':''].filter(Boolean).join(' · ')} actions={own&&<a href={'#'+editUrl(s)} className="button primary"><Pencil size={16}/>{s.status==='draft'?'Continue note':'Edit visit'}</a>}>{dayLabel(s.session_date)}</PageTitle>
 <div className="visit-spread">
 <aside className="stack">
 <div className="sheet stack">
 <h2>{p.name}</h2>{p.condition&&<p>{p.condition}</p>}
 {s.amount_cents!=null&&<div><strong>{usd(s.amount_cents)} · {paymentLabel(s)}</strong><p className="hint">{[s.method&&methodLabels[s.method],s.paid_at&&dayLabel(s.paid_at)].filter(Boolean).join(' · ')}</p></div>}
 {rights.payments&&<a className="back-action" href={'#/payments/patient/'+p.id}>{balanceDue(s)>0?usd(balanceDue(s))+' remaining · ':''}Payments</a>}
 <a className="button secondary" href={'#/calendar/new/'+p.id}><CalendarPlus size={17}/>Next appointment</a>
 <a className="button secondary" href="#/day">Back to My Day</a>
 {s.status==='complete'&&<button className="back-action" onClick={()=>show(true)}><FileClock size={16}/>Visit revisions</button>}
 </div>
 </aside>
 <section className="sheet stack"><h2>Visit note</h2><VisitInfo s={s} patient={p}/>
 {own&&rights.remove&&<div className="form-end"><button className="button secondary danger" disabled={act.busy} onClick={erase}><Trash2 size={16}/>Delete session</button></div>}
 <Warning error={act.error}/>
 </section>
 </div>
 {history&&<Changes visit={s} close={()=>show(false)}/>}
 </div>
}
const noteFilters=[['all','All notes'],['missing','Missing'],['draft','Drafts'],['complete','Complete']]
function VisitList({patients,sessions}){
 const ctx=usePractice()
 const docs=useResource('/documentation',ctx.revision)
 const [browse,showLibrary]=useState(false)
 const [create,open]=useState(ctx.route==='visits/new')
 const [,view,start,end,actor]=ctx.route.split('/')
 const dated=start&&end&&[start,end].every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d)))
 const within=(s,date)=>!dated||(date>=start&&date<=end&&(!actor||s.practitioner===actor))
 const [scope,set]=useState(view==='pending'?'missing':view==='drafts'?'draft':view==='complete'?'complete':'all')
 const [q,search]=useState('')
 const people=patients.filter(p=>canRead(p,ctx))
 const byId=new Map(people.filter(patientMatcher(q)).map(p=>[p.id,p]))
 const filtered=sessions.filter(s=>within(s,s.session_date)&&byId.has(s.patient_id))
 const [limit,more]=useState(60)
 return <div className="stack visit-list">
 <PageTitle actions={<><button className="button secondary" type="button" onClick={()=>showLibrary(true)}><BookOpen size={16}/>Exercise library</button><button className="button primary" type="button" onClick={()=>open(true)}><Plus size={16}/>Record visit</button></>} description="Visit notes for your patients and appointments waiting for a record.">Visits</PageTitle>
 {dated&&<div className="entry-links"><span className="hint">{dayLabel(start)} – {dayLabel(end)}{actor?' · '+(ctx.team.find(m=>m.id===actor)?.name||'Selected clinician'):''}</span><a className="text-link" href="#/visits">Clear filters</a></div>}
 <div className="directory-tools visit-tools">
 <input className="pm-search" type="search" placeholder="Search patients" aria-label="Search visit notes by patient" value={q} onChange={e=>search(e.target.value)}/>
 <Choice items={noteFilters} guideTarget label="Documentation" value={scope} onChange={set}/>
 </div>
 <Result state={docs} label="Matching visits to notes">{items=>{
  const missing=items.filter(a=>within(a,dateKey(a.starts_at,ctx.practice.zone))&&a.note_status==='missing'&&byId.has(a.patient_id))
  return <SlidingPanel className="sheet rows visit-results" value={scope} order={noteFilters.map(([id])=>id)} select={set}>{current=>{
  const scope=current
  const entries=scope==='missing'?missing:filtered.filter(s=>scope==='all'||s.status===scope)
 return <>
  {scope==='all'&&missing.length>0&&<Row title={missing.length+' completed '+(missing.length===1?'visit needs':'visits need')+' a note'} icon={FileClock} onClick={()=>set('missing')}/>}
  {!entries.length&&<Empty icon={scope==='missing'?CheckCircle2:FileText} title={q?'No matching visits':scope==='missing'?'No missing records':scope==='draft'?'No drafts':scope==='complete'?'No completed notes':'No notes in this view'}>{q?'Try a different name or clear the search.':scope==='missing'?'Completed appointments without a note will appear here.':scope==='draft'?'Visits you save for later will appear here.':scope==='complete'?'Completed notes are organized by visit date.':'Start a visit to record an assessment or treatment.'}</Empty>}
  {entries.slice(0,limit).map(s=><Row key={s.id} href={'#'+(s.starts_at?newVisit(s.patient_id,s.id):recordLink(s))} title={byId.get(s.patient_id)?.name}
   sub={s.starts_at?dayLabel(dateKey(s.starts_at,ctx.practice.zone))+' · '+s.service:dayLabel(s.session_date)+' · '+statusTitle[s.status]+(s.pain_score!=null?' · Pain '+s.pain_score+'/10':'')}>{s.starts_at&&<small>Start note</small>}</Row>)}
  {entries.length>limit&&<button className="button secondary" onClick={()=>more(n=>n+60)}>Show more visits</button>}

 </>}}</SlidingPanel>
 }}</Result>
 {browse&&<Suspense fallback={<Loading compact label="Opening exercise library"/>}><ExerciseLibrary close={()=>showLibrary(false)}/></Suspense>}
 {create&&<Dialog title="Record visit" onClose={()=>open(false)}>
 <PatientPicker people={people.filter(p=>!p.archived)} onChange={p=>{if(p){open(false);go(newVisit(p.id))}}}/>
 <p className="hint">For a scheduled visit, start from the appointment to keep the note linked.</p>
 </Dialog>}
 </div>
}
export default function Visits(){
 const ctx=usePractice()
 const {records,route,member}=ctx
 const [,id,arg,appointmentId]=route.split('/')
 const booking=useResource(id==='new'&&appointmentId?'/appointments/'+appointmentId:null)
 return <Result state={records} label="Opening visits">{data=>{
   if(!id||['pending','drafts','complete'].includes(id)||(id==='new'&&!arg))return <VisitList key={route} {...data}/>
   const visit=data.sessions.find(s=>s.id===id||appointmentId&&s.appointment_id===appointmentId)
   const patient=data.patients.find(p=>p.id===(visit?.patient_id||arg))
   if((!visit&&id!=='new')||!patient||!canRead(patient,ctx))return records.loading?<Loading label="Opening visit"/>:<Empty title="Visit unavailable" action={<a className="button secondary" href="#/visits">All visits</a>}>Refresh the list and check the patient assignment.</Empty>
   if(visit&&(arg!=='edit'&&id!=='new'||visit.practitioner!==member.id))return <Detail visit={visit} patient={patient}/>
   const sessions=data.sessions.filter(s=>s.patient_id===patient.id&&s.status==='complete'&&s.id!==visit?.id)
   const render=a=><Suspense fallback={<Loading label="Preparing visit"/>}><VisitEditor key={route} patient={patient} sessions={sessions} appointment={a} record={visit}/></Suspense>
   if(appointmentId)return <Result state={booking} label="Opening appointment">{a=>a.practitioner===member.id&&a.patient_id===patient.id?render(a):<Warning error="This appointment belongs to a different practitioner or patient."/>}</Result>
   return render(null)
 }}</Result>
}
