import SlidingPanel from '../components/SlidingPanel'
import {useCallback,useState} from 'react'
import {CalendarPlus,Archive,ArrowLeft,ChevronDown,ChevronRight,FileClock,MessageCircle,Pencil,Wallet,CalendarDays,Phone,Plus,Search,Trash2,Users} from 'lucide-react'
import {canRead,clinicianList} from '../lib/roles'
import PatientVisits from './PatientVisits'
import {newVisit} from '../lib/visits'
import {usd,paymentSummary,paymentLabel,balanceDue} from '../lib/revenue'
import {api} from '../lib/api'
import {possibleDuplicates,directoryRows} from '../lib/practice'
import {patientProgress} from '../lib/patient-progress'
import {dateKey,formatDate} from '../lib/dates'
import {statusLabels,timeOf,ampm} from '../lib/schedule'
import {Field,Avatar,Empty,Dialog} from '../components/UI'
import Select from '../components/Select'
import PatientEditor from '../components/PatientEditor'
import {PatientIntakeForm,IntakeProfile} from '../components/PatientIntake'
import {useAction,useGuard,useResource,usePractice,go} from './context'
import {PageTitle,Choice,Result,Submit,Warning} from './Common'
import Loading from '../components/Loading'
import PhoneField from '../components/PhoneField'
import './patients.css'

const clinicalFields=[
 ['condition','Diagnosis'],['pain_management','Pain management plan'],['underlying_conditions','Relevant history'],
 ['medication','Medication'],['symptoms','Symptoms'],['imaging_findings','Imaging findings'],['assessment','Clinical assessment'],
 ['history','Earlier medical notes'],['goals','Treatment goals'],['referred_by','Referred by']
]
function emptyClinical(){return {...Object.fromEntries(clinicalFields.map(([k])=>[k,''])),intake:{tabs:[],answers:{},summary:''}}}
const recordPath=p=>'/patients/'+p.id

function Editor({patient,data}){
 const ctx=usePractice()
 const {member,rights,team}=ctx
 const staff=clinicianList(team)
 const [form,set]=useState(()=>({...emptyClinical(),name:'',phone:'',age:null,practitioner:rights.clinical?member.id:staff[0]?.id||'',cover:null,contact_allowed:false,...patient}))
 const [dirty,mark]=useState(false)
 const clear=useGuard(dirty)
 const action=useAction()
 const back=()=>go(patient?recordPath(patient):'/patients')
 const medical=canRead(form,ctx)&&(!patient||canRead(patient,ctx))
 const update=useCallback((key,value,changed=true)=>{
   if(changed)mark(true)
   set(old=>{
     const next={...old,[key]:typeof value==='function'?value(old[key]):value}
     if(clinicalFields.some(([k])=>k===key)||key==='age')next.intake={...old.intake,summary:''}
     return next
   })
 },[])
 const duplicates=possibleDuplicates(form,data.patients)
 const input=k=>({value:form[k]??'',onChange:e=>update(k,e.target.value)})
 async function save(event){
   event.preventDefault()
   const body={name:form.name,phone:form.phone,age:form.age==null||form.age===''?null:Number(form.age),contact_allowed:form.contact_allowed,practitioner:form.practitioner,cover:form.cover}
   if(patient)body.version=form.version
   if(medical)for(const k of Object.keys(emptyClinical()))body[k]=form[k]
   const result=await action.run(()=>action.save(patient?recordPath(form):'/patients',{method:patient?'PATCH':'POST',body}),patient?'Patient saved':'Patient registered')
   if(result){clear();mark(false);go(recordPath(result))}
 }
 function assignment(key,id){
   const next={...form,[key]:id||null}
   if(medical&&!canRead(next,ctx)&&dirty&&!confirm('This assignment would remove your clinical access. Unsaved clinical fields will be discarded. Continue?'))return
   update(key,id||null)
 }
 const demographics=<div className="pm-grid">
  <Field label="Full name *"><input autoComplete="off" required maxLength={160} {...input('name')}/></Field>
  <Field label="Age"><input type="number" min={0} max={130} step={1} {...input('age')}/></Field>
  <Field label="Phone number" hint="Choose a country code. The saved number uses international format."><PhoneField maxLength={24} autoComplete="tel" {...input('phone')}/></Field>
  {medical&&<Field label="Referred by"><input maxLength={300} {...input('referred_by')}/></Field>}
  {((!patient&&rights.desk)||rights.admin)&&<Field label="Physiotherapist"><Select required value={form.practitioner} onChange={e=>assignment('practitioner',e.target.value)}><option value="">Select therapist</option>{staff.filter(m=>m.id!==form.cover).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>}
  {rights.admin&&staff.length>1&&<Field label="Additional clinician" hint="Optional. Grants this clinician access to the chart."><Select value={form.cover||''} onChange={e=>assignment('cover',e.target.value)}><option value="">None</option>{staff.filter(m=>m.id!==form.practitioner).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>}
  <label className="tick"><input type="checkbox" checked={form.contact_allowed} onChange={e=>update('contact_allowed',e.target.checked)}/>Patient agreed to appointment messages</label>
  {patient&&!medical&&canRead(form,ctx)&&<p>Save the new assignment first. Reopen the record to view or edit clinical information.</p>}
 {duplicates.length>0&&<aside className="duplicate-note"><strong>Check for a duplicate</strong>{duplicates.slice(0,4).map(p=><a key={p.id} href={'#'+recordPath(p)}>{p.name}, {p.phone||'No phone'}{p.archived?', Archived':''}</a>)}</aside>}
 </div>
 const sessions=data.sessions.filter(s=>s.patient_id===form.id)
 return <PatientEditor title={patient?'Edit patient':'New patient'} subtitle={medical?'Record the essentials first. Add findings as you assess the patient.':'Registration and contact details only.'} onClose={back}>
 <form onSubmit={save}>
 {medical?<PatientIntakeForm draft={form} update={update} sessions={sessions}>
 {demographics}
 <section className="clinical-fields"><h2>Clinical background</h2><div className="pm-grid">{clinicalFields.slice(0,8).filter(([k])=>k!=='history'||form.history).map(([k,label])=><Field key={k} label={label}>{k==='condition'?<input {...input(k)} maxLength={300}/>:<textarea {...input(k)} rows={2} maxLength={10000}/>}</Field>)}</div></section>
 </PatientIntakeForm>:demographics}
 <div className="edit-footer"><Submit action={action} secondary={<button type="button" className="button secondary" onClick={back}>Cancel</button>}>Save patient</Submit></div>
 </form></PatientEditor>
}
function Directory({data}){
 const {member,team,rights,searchState,search}=usePractice()
 const {q='',archived='active',sort='name'}=searchState
 const limit=searchState.limit||60
 return <div className="stack">
 <PageTitle description={rights.desk?'Registration, contact details and care assignments.':'Patients assigned to your care.'} actions={member.job!=='junior'&&<a className="button primary" href="#/patients/new"><Plus size={17}/>New patient</a>}>Patients</PageTitle>
 <div className="directory-tools">
 <div className="pm-query" data-guide-anchor tabIndex={-1}><Search size={17}/><input type="search" className="pm-search" aria-label="Search patients" placeholder={rights.clinical?'Name, phone or diagnosis':'Name or phone number'} value={q} onChange={e=>search({...searchState,q:e.target.value})}/></div>
 <Choice label="Patient status" value={archived} onChange={archived=>search({...searchState,archived})} items={[['active','Active'],['archive','Archived']]}/>
 {rights.clinical&&<Field label="View"><Select value={sort} onChange={e=>search({...searchState,sort:e.target.value})}><option value="name">Name</option><option value="latest">Most recent</option><option value="new">No visits</option>{rights.payments&&<option value="pending">Unpaid visits</option>}</Select></Field>}
 </div>
 <SlidingPanel className="sheet directory" value={archived} order={['active','archive']} select={archived=>search({...searchState,archived})}>{current=>{
 const rows=directoryRows(data.patients,data.sessions,q,current==='archive',sort)
 const archived=current
 return <>

 {!rows.length?<Empty icon={Users} title={q?'No matching patients':archived==='archive'?'No archived patients':sort==='name'?'No patients yet':'No patients in this view'}>{q?'Search by name or phone.':member.job==='junior'?'Your assigned patients will appear here.':'New registrations and assignments appear here.'}</Empty>:<>
 <div className="directory-head"><span>Patient</span><span>Phone</span><span>Practitioner</span>{rights.clinical&&<span>Last visit</span>}</div>
 {rows.slice(0,limit).map(({person:p,lastVisit},i)=><a href={'#'+recordPath(p)} className="person" key={p.id}>
 <div><Avatar name={p.name} index={i}/><div className="row-detail"><strong>{p.name}</strong><small>{p.condition||p.phone||'No phone recorded'}</small></div></div>
 <span>{p.phone||'No phone'}</span><span>{team.find(m=>m.id===p.practitioner)?.name||'Inactive'}</span>
 {rights.clinical&&<span>{!canRead(p,{rights,member})?'Registration':lastVisit?formatDate(lastVisit,{month:'short',year:'numeric'}):'No visits'}</span>}
 </a>)}
 {rows.length>limit&&<button className="button secondary" onClick={()=>search({...searchState,limit:limit+60})}>Show more patients</button>}
 </>}

 </>}}</SlidingPanel>
 </div>
}
function Details({p}){
 return <dl className="record-fields">{clinicalFields.filter(([k])=>p[k]).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{p[key]}</dd></div>)}</dl>
}
function History({p,close}){
 const history=useResource(recordPath(p)+'/history')
 return <Dialog title="Previous assessments" onClose={close} wide><Result state={history} label="Loading previous assessments">{versions=>versions.length?versions.map(v=><details className="sheet" key={v.id}>
 <summary>Replaced {new Date(v.replaced_at).toLocaleString()} <ChevronDown size={16}/></summary>
 <Details p={v.content}/><IntakeProfile patient={v.content}/>
 </details>):<p>Editing clinical information keeps a copy of the previous version here.</p>}</Result></Dialog>
}
// A missing legacy payment status is not evidence that the patient owes money.
function BalanceLabel({balance,unpriced=0}){
 const unconfirmed=balance.pending.reduce((sum,s)=>sum+(s.payment_received==null?balanceDue(s):0),0)
 const remaining=balance.pendingTotal-unconfirmed
 const lines=[
   remaining>0&&usd(remaining)+' pending',
   unconfirmed>0&&usd(unconfirmed)+' to confirm',
   unpriced>0&&unpriced+(unpriced===1?' unpriced visit':' unpriced visits')
 ].filter(Boolean)
 return <span><strong>{lines[0]}</strong>{lines.length>1&&<small>{lines.slice(1).join(', ')}</small>}</span>
}
function Upcoming({booking,zone}){
 const {now}=usePractice()
 const date=dateKey(booking.starts_at,zone)
 const when=formatDate(date,{month:'short',weekday:'short',year:date.slice(0,4)===dateKey(now,zone).slice(0,4)?undefined:'numeric'})
 return <a className="profile-next" href={'#/calendar/'+date+'/'+booking.id}>
  <CalendarDays size={20}/>
  <span><small>Next appointment, {statusLabels[booking.status]}</small>
   <strong>{when}, {ampm(timeOf(booking.starts_at,zone))}</strong>
  </span>
  <ChevronRight size={18}/>
 </a>
}
function Background({p,clinical,show}){
 const [expanded,toggle]=useState(()=>!clinical||matchMedia('(min-width:1121px)').matches)
 return <div className="sheet profile-context">
  <details className="patient-background" open={expanded} onToggle={event=>toggle(event.currentTarget.open)}>
   <summary>Patient information<ChevronDown size={16}/></summary>
   <div className="profile-details">
    {p.phone&&<a href={'tel:'+p.phone.replace(/[^+\d]/g,'')}>{p.phone}</a>}
    <small>{p.contact_allowed?'Appointment messaging enabled':'Appointment messaging off'}</small>
    {clinical&&<Details p={{...p,condition:'',pain_management:''}}/>}
   </div>
  </details>
  {clinical&&<button className="back-action" onClick={show}><FileClock size={16}/>Previous assessments</button>}
 </div>
}
function Profile({p,data}){
 const ctx=usePractice()
 const {rights,team,member}=ctx
 const [history,show]=useState(false)
 const act=useAction()
 const clinical=canRead(p,ctx)
 const sessions=data.sessions.filter(s=>s.patient_id===p.id&&s.status!=='draft')
 const last=patientProgress(sessions).chronological.at(-1)
 const paymentState=useResource(rights.payments?'/payments?patient_id='+p.id:null,ctx.revision)
 const balances=rights.payments?(paymentState.value?.charges||sessions):[]
 const balance=paymentSummary(balances)
 const edit=()=>go(recordPath(p)+'/edit')
 const remove=rights.remove&&p.practitioner===member.id
 const archive=()=>act.run(()=>act.save(recordPath(p),{method:'PATCH',body:{archived:!p.archived,version:p.version}}),p.archived?'Patient restored':'Patient archived')
 async function erase(){
   if(!confirm('Delete this patient and their clinical history permanently? This cannot be undone.'))return
   if(await act.run(()=>api(recordPath(p),{method:'DELETE',body:{version:p.version}}),'Patient deleted'))go('/patients')
 }
 return <div className="stack patient-space">
 <div className="profile-toolbar">
  <a href="#/patients" className="back-action"><ArrowLeft size={16}/>All patients</a>
  <button className="back-action" onClick={edit}><Pencil size={15}/>Edit patient</button>
 </div>
 <div className="pm-title profile-header">
  <div className="patient-title"><Avatar name={p.name} large/><div><h1>{p.name}</h1>
   <p>{[p.archived?'Archived':'',p.age!=null?p.age+' years':'',team.find(m=>m.id===p.practitioner)?.name].filter(Boolean).join(', ')}</p>
  </div></div>
  {!p.archived&&(clinical||rights.desk)&&<div className="actions">
   {clinical&&<a className="button primary" href={'#'+newVisit(p.id)}><Plus size={16}/>Record visit</a>}
   <a className="button secondary" href={'#/calendar/new/'+p.id}><CalendarPlus size={16}/>Appointment</a>
  </div>}
 </div>
 <div className="profile-intro">
  {clinical&&(p.condition||p.pain_management)&&<div className="chief">{p.condition&&<strong>{p.condition}</strong>} {p.pain_management&&<p>Pain management plan, {p.pain_management}</p>}</div>}
  <nav className="profile-contact" aria-label="Contact and payments">
   {p.phone&&<a href={'tel:'+p.phone.replace(/[^+\d]/g,'')}><Phone size={16}/>Call</a>}
   <a href={'#/messages/'+p.id}><MessageCircle size={16}/>Messages</a>
   {rights.payments&&<a href={'#/payments/patient/'+p.id}><Wallet size={16}/>Payments</a>}
  </nav>
 </div>
 <Warning error={paymentState.error} retry={paymentState.retry}/>
 {(last?.plan||data.upcoming||balance.pendingTotal>0||!!paymentState.value?.unpriced.length)&&<div className="profile-priorities">
  {last?.plan&&<div className="reminder"><strong>Next session reminder</strong><p>{last.plan}</p></div>}
  {(data.upcoming||balance.pendingTotal>0||!!paymentState.value?.unpriced.length)&&<div className="sheet profile-timing">
   {data.upcoming&&<Upcoming booking={data.upcoming} zone={ctx.practice.zone}/>}
   {(balance.pendingTotal>0||!!paymentState.value?.unpriced.length)&&<details className="patient-balance">
    <summary><Wallet size={18}/><BalanceLabel balance={balance} unpriced={paymentState.value?.unpriced.length}/><ChevronDown size={17}/></summary>
    {balance.pending.map(s=><a key={s.id} className="pm-row" href={'#/payments/patient/'+p.id}>{formatDate(s.service_date||s.session_date)}, {usd(balanceDue(s))}, {paymentLabel(s)}</a>)}
    {!!paymentState.value?.unpriced.length&&<a className="back-action" href={'#/payments/patient/'+p.id}>Review unpriced visits <ChevronRight size={16}/></a>}
   </details>}
  </div>}
 </div>}
 <div className={'profile-split'+(clinical?' with-visits':'')}>
  <div className="stack">
   {clinical&&<IntakeProfile patient={p} onEdit={edit}/>}
   <Background p={p} clinical={clinical} show={()=>show(true)}/>
  </div>
  {clinical&&<PatientVisits visits={data.sessions.filter(s=>s.patient_id===p.id)}/>}
 </div>
 <Warning error={act.error}/>
 {(rights.admin||remove)&&<div className="record-actions"><button className="button secondary" onClick={archive} disabled={act.busy}><Archive size={16}/>{p.archived?'Restore patient':'Archive patient'}</button>
 {remove&&<button className="button secondary danger" onClick={erase} disabled={act.busy}><Trash2 size={16}/>Delete patient</button>}</div>}
 {history&&<History p={p} close={()=>show(false)}/>}
 </div>
}
export default function Patients(){
 const {records,route,member}=usePractice()
 const [,key,mode]=route.split('/')
 return <Result state={records} label="Loading patients">{data=>{
 if(!key)return <Directory data={data}/>
 const p=data.patients.find(p=>p.id===key)
 const create=key==='new'&&member.job!=='junior'
 if(!p&&!create)return records.loading?<Loading label="Opening patient"/>:<Empty title="Patient unavailable" action={<a className="button secondary" href="#/patients">All patients</a>}>Check the assignment and refresh the directory.</Empty>
 return create||mode==='edit'?<Editor key={key} patient={p} data={data}/>:<Profile key={key} p={p} data={data}/>
 }}</Result>
}
