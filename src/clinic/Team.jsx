import {lazy,Suspense,useState} from 'react'
import {LogOut,Plus,Mail,UserRound,ChevronDown} from 'lucide-react'
import {api} from '../lib/api'
import {roleNames,days,defaultHours} from '../lib/roles'
import {Brand,Dialog,Field} from '../components/UI'
import Select from '../components/Select'
import Rent from './Rent'
import Zone from './Zone'
import PhoneField from '../components/PhoneField'
import './settings.css'
import {usePractice,useAction,useResource,useGuard,go} from './context'
import {PageTitle,Row,Submit,Warning,Result} from './Common'
import {signOutDevice} from '../lib/supabase'
import {usd} from '../lib/revenue'
import {chooseTheme,useTheme} from '../platform/preferences'
import DisclosurePanel from '../components/DisclosurePanel'
const SecuritySettings=lazy(()=>import('../components/Authenticator').then(m=>({default:m.SecuritySettings})))
const termsText=v=>v.terms==='percentage'?v.rate/100+'% of collections':usd(v.rate)+' per month'
const toNumbers=hours=>Object.fromEntries(Object.entries(hours).map(([k,v])=>[Number(k),v]))
function Hours({value,set}){
 return <div className="week-hours">{[1,2,3,4,5,6,0].map(n=>{
 const pair=value[n]
 function change(i,v){const next=[...pair];next[i]=v;set({...value,[n]:next})}
 return <div key={n}>
 <label className="tick"><input type="checkbox" checked={!!pair} onChange={()=>{const next={...value};if(pair)delete next[n];else next[n]=['09:00','17:00'];set(next)}}/>{days[n]}</label>
 {pair?<><input type="time" required aria-label={days[n]+' opens'} value={pair[0]} onChange={e=>change(0,e.target.value)}/><input type="time" required aria-label={days[n]+' closes'} value={pair[1]} onChange={e=>change(1,e.target.value)}/></>:<small>Closed</small>}
 </div>
 })}</div>
}
export function Invitations(){
 const {invitations}=usePractice()
 const act=useAction()
 const respond=(i,accept)=>act.run(()=>api('/invitations/'+i.id+'/respond',{method:'POST',body:{accept}}),accept?'Invitation accepted':'Invitation declined')
 return invitations.length?<div className="stack">{invitations.map(i=><div key={i.id} className="sheet stack"><h2>Join {i.clinic}</h2>
 <p>{roleNames[i.job]}{i.terms?', '+termsText(i):''}</p>
 {i.terms&&<p>Your patients and finances stay in your own practice. The host sees your agreement, shared resource reservations and submitted rent entries. {i.terms==='percentage'&&'Percentage rent lets them estimate your collections.'}</p>}
 <div className="actions"><button className="button primary" disabled={act.busy} onClick={()=>respond(i,true)}>Accept invitation</button><button className="button secondary" disabled={act.busy} onClick={()=>respond(i,false)}>Decline</button></div></div>)}<Warning error={act.error}/></div>:null
}
export function StartPractice(){
 const {auth,invitations}=usePractice()
 const act=useAction()
 const [zone,setZone]=useState(Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Beirut')
 return <main className="entry-screen"><div className="entry-wrap"><Brand/>
 <div className="entry-form stack">
 <header><h1>{invitations.length?'Clinic invitations':'Set up your practice'}</h1><p>{auth.user.email}</p></header>
 <Invitations/>
 {!invitations.length&&<form className="stack" onSubmit={e=>{e.preventDefault();const body={...Object.fromEntries(new FormData(e.currentTarget)),zone};act.run(()=>api('/practice',{method:'POST',body}))}}>
 <Field label="Your name"><input name="name" required maxLength={90}/></Field>
 <Field label="Practice name" hint="Working independently? You can use your own name."><input name="practice" required maxLength={90}/></Field>
 <Zone value={zone} onChange={setZone}/>
 <Submit action={act}>Create practice</Submit>
 <p>Joining a team? Ask the clinic to invite this email and <button type="button" className="text-link" onClick={()=>location.reload()}>check again</button> before creating a practice.</p>
 </form>}
 <button className="text-link" onClick={signOutDevice}>Sign out</button></div></div></main>
}
async function updateAdminRecord(path,body,refresh){
 try{return await api(path,{method:'PUT',body})}
 catch(error){if(error.status===409)refresh(); throw error}
}
function MemberDialog({person,close,reload}){
 const {practice,team,refresh}=usePractice()
 const latest=person&&team.find(m=>m.id===person.id)
 const stale=!!person&&person.revision!==latest?.revision
 const act=useAction()
 const [job,setJob]=useState(person?.job||'senior')
 const [availability,setAvailability]=useState(person?.availability??null)
 const [terms,setTerms]=useState('fixed')
 const [suspended,setSuspended]=useState(person?.suspended||false)
 const editing=!!person
 async function submit(e){
  e.preventDefault()
  if(stale)return
  const form=new FormData(e.currentTarget)
  const body={name:form.get('name'),job}
  if(editing)Object.assign(body,{revision:person.revision,suspended,availability:job==='secretary'?null:availability,prescribe:form.has('prescribe'),color:String(form.get('color')||person.color)})
  else{
   body.email=form.get('email')
   if(job==='independent')Object.assign(body,{terms,rate:Math.round(Number(form.get('rate'))*100)})
  }
  if(await act.run(()=>editing?updateAdminRecord('/members/'+person.id,body,refresh):api('/invitations',{method:'POST',body}),editing?'Staff updated':'Invitation ready. Ask the recipient to sign in with this email.'))close()
 }
 return <Dialog title={editing?'Edit team member':'Invite a colleague'} onClose={close}><form className="stack" onSubmit={submit}>
 <Field label="Full name"><input name="name" required defaultValue={person?.name} maxLength={90}/></Field>
 {!editing&&<Field label="Email address" hint="The invite lasts seven days. Share the Kinefold sign-in address with your colleague. They create their own password using this exact email, so you never handle their credentials."><input type="email" required name="email"/></Field>}
 <Field label="Role"><Select value={job} onChange={e=>setJob(e.target.value)}>{Object.entries(roleNames).filter(([k])=>!editing||k!=='independent').map(([k,v])=><option value={k} key={k}>{v}</option>)}</Select></Field>
 <p className="hint">{({admin:'Manages staff, templates, schedules and finances. Clinical access is limited to assigned patients.',secretary:'Registration, scheduling, payments and administrative messages. No clinical notes.',junior:'Documents assigned patients. Prescribing requires additional authorization.',senior:'Assesses assigned patients, documents visits and prescribes programs.',independent:'Keeps a private practice. Shares only agreed resources and rental arrangements.'})[job]}</p>
 {job==='independent'&&<><Field label="Space rental"><Select value={terms} onChange={e=>setTerms(e.target.value)}><option value="fixed">Fixed monthly</option><option value="percentage">Percentage of collections</option></Select></Field>
 <Field label={terms==='fixed'?'Monthly rent ($)':'Percentage (%)'}><input name="rate" type="number" required min={0} step=".01" max={terms==='fixed'?1000000:100}/></Field></>}
 {editing&&<>
 {job==='junior'&&<label className="tick"><input type="checkbox" name="prescribe" defaultChecked={person.prescribe}/>Allow exercise prescriptions</label>}
 {job!=='secretary'&&<><Field label="Calendar color"><input type="color" name="color" defaultValue={person.color}/></Field><label className="tick"><input type="checkbox" checked={!!availability} onChange={()=>setAvailability(availability?null:toNumbers(practice.hours))}/>Limit working hours</label>{availability&&<Hours value={availability} set={setAvailability}/>}</>}
 <label className="tick"><input type="checkbox" checked={suspended} onChange={e=>setSuspended(e.target.checked)}/>Suspend access</label>
 </>}
 {stale?<div className="stack"><Warning error="This team member’s details changed. Review their current access before editing."/>
 <button type="button" className="button secondary" onClick={()=>latest?reload(latest):close()}>{latest?'Load current details':'Close form'}</button></div>:
 <Submit action={act}>{editing?'Save changes':'Create invitation'}</Submit>}
 </form></Dialog>
}
export function Team(){
 const {team,member,practice,agreements,outgoing,rights,revision,route,guide,notify}=usePractice()
 const privatePractice=guide.scope==='independent'
 const current=agreements.find(a=>a.id===route.split('/')[1])
 const [modal,setModal]=useState(null)
 const act=useAction()
 const [logs,showLogs]=useState(false)
 const activity=useResource(logs?'/activity':null,revision)
 function remove(path,question){
  if(confirm(question))act.run(()=>api(path,{method:'DELETE'}),'Updated')
 }
 async function copyInvite(person){
  const signIn=import.meta.env.VITE_APP_URL||location.origin
  const text=`Kinefold clinic invitation\nSign in or create an account at ${signIn}\nUse this email address: ${person.email}\nThe invitation expires in seven days.`
  try{await navigator.clipboard.writeText(text);notify('Invitation details copied')}
  catch{notify('Copy the sign-in address and invited email manually')}
 }
 return <div className="stack">
 <PageTitle description={practice.name} actions={rights.admin&&<button className="button primary" data-guide-anchor={privatePractice?undefined:true} onClick={()=>setModal({})}><Plus size={17}/>Invite member</button>}>Team</PageTitle>
 <Invitations/>
 <div className="sheet rows">{team.map(m=><Row key={m.id} title={m.name+(member.id===m.id?' (you)':'')} sub={roleNames[m.job]+(m.suspended?', Suspended':'')} onClick={rights.admin&&m.id!==practice.founder&&m.id!==member.id?()=>setModal({person:m}):null} icon={UserRound}/>)}</div>
 {outgoing.length>0&&<section className="sheet rows"><h2>Waiting for acceptance</h2><p>Share the sign-in details with your colleague. They create their own password and must use the invited email.</p>{outgoing.map(i=><Row key={i.id} icon={Mail} title={i.name} sub={i.email+', '+roleNames[i.job]}><div className="actions"><button className="text-link" disabled={act.busy} onClick={()=>copyInvite(i)}>Copy invite</button><button className="text-link" disabled={act.busy} onClick={()=>remove('/invitations/'+i.id,'Withdraw invitation?')}>Withdraw</button></div></Row>)}</section>}
 {agreements.length>0&&<section className="sheet rows" data-guide-anchor={privatePractice||undefined} tabIndex={-1}><h2>Independent agreements</h2>{agreements.map(a=><Row key={a.id} title={a.practitioner===member.id?a.clinic:a.name} sub={termsText(a)} href={'#/team/'+a.id}><small>Rent</small></Row>)}</section>}
 <Warning error={act.error}/>
 {rights.admin&&<section className="sheet rows"><button className="expand-line" aria-expanded={logs} onClick={()=>showLogs(!logs)}>Recent activity <ChevronDown size={17}/></button>
 <DisclosurePanel open={logs} className="team-activity-panel"><Result state={activity} label="Loading activity">{items=><>{items.length===0&&<p>Changes will appear here.</p>}{items.map((i,n)=><Row key={n} title={(team.find(m=>m.id===i.actor)?.name||'System')+', '+i.action.toLowerCase()+', '+i.entity.replaceAll('_',' ')} sub={new Date(i.happened_at).toLocaleString()}/>)}</>}</Result></DisclosurePanel></section>}
 {current&&<Rent link={current} close={()=>go('/team')}/>}
 {modal&&<MemberDialog {...modal} key={modal.person?.revision||'invite'} reload={person=>setModal({person})} close={()=>setModal(null)}/>}
 </div>
}
import {GoogleSettings} from './Google'
import Rooms from './Rooms'
function SettingsIndex({rights}){
 const sections=[
  ['account','Account'],...(rights.clinical?[['connections','Calendars']]:[]),
  ...(rights.admin?[['rooms','Treatment rooms'],['practice','Clinic details'],['hours','Availability'],['reminders','Messages']]:[])
 ]
 function jump(key){
  const section=document.getElementById('settings-'+key)
  if(!section)return
  section.focus({preventScroll:true})
  section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 return sections.length>1?<nav className="settings-index" aria-label="Settings sections">
  {sections.map(([id,label])=><button type="button" key={id} onClick={()=>jump(id)}>{label}</button>)}
 </nav>:null
}
export function Settings(){
 const {member,practice,rights,auth,notify,guide}=usePractice()
 const theme=useTheme()
 // Freeze the exact values being edited across periodic access refreshes.
 const [baseline,capture]=useState(null)
 const current=baseline||practice
 const dirty=!!baseline
 const clear=useGuard(dirty)
 function mark(editing){
  if(!editing)clear()
  capture(editing?current:null)
 }
 return <div className="stack settings-page">
 <PageTitle description={practice.name}>Settings</PageTitle>
 <div className="settings-layout">
 <SettingsIndex rights={rights}/>
 <div className="stack">
 <section className="sheet stack" id="settings-account" tabIndex={-1}>
 <h2>Account</h2>
 <Row title={member.name} sub={auth.user.email}><button className="button secondary" onClick={()=>{if(!dirty||confirm('Discard changes and sign out?')){clear();void signOutDevice()}}}><LogOut size={16}/>Sign out</button></Row>
 <Field label="Appearance"><Select value={theme} onChange={e=>chooseTheme(e.target.value)}><option value="light">Light</option><option value="dark">Dark</option><option value="system">Use device setting</option></Select></Field>
 <Row title="Kinefold guide" sub={guide.title}><button type="button" className="button secondary" onClick={guide.show}>View guide</button></Row>
 {!import.meta.env.CLINIC_LOCAL&&<Suspense fallback={<p role="status">Checking verification…</p>}><SecuritySettings notify={notify}/></Suspense>}
 </section>
 {rights.clinical&&<GoogleSettings/>}
 {rights.admin&&<Rooms/>}
 {rights.admin?<PracticeForm key={current.revision} practice={current} dirty={dirty} mark={mark} stale={current.revision!==practice.revision}/>:<section className="sheet stack"><h2>{practice.name}</h2><p>{[practice.address,practice.phone,practice.zone].filter(Boolean).join(', ')}</p></section>}
 </div></div>
 </div>
}

function PracticeForm({practice,dirty,mark,stale}){
 const action=useAction()
 const [publicPhone,setPublicPhone]=useState(practice.phone||'')
 const [hours,setHours]=useState(practice.hours||defaultHours)
 const [zone,setZone]=useState(practice.zone)
 const {refresh,revision}=usePractice()
 const integrations=useResource('/integrations',revision)
 const [sender,selectSender]=useState('')
 const channel=integrations.value?.whatsapp
 const approved=channel?.options||[]
 const selection=sender||channel?.number||''
 const current=approved.find(option=>option.number===selection)
 const senderStatus=!selection&&!channel?.connected?'Select a business number to activate messaging.':
   (current?.automated??channel?.automated)?'Scheduled reminders and automatic replies are available.':
    'Automatic replies are available. Scheduled reminders need an approved template.'
 async function save(e){
  e.preventDefault()
  if(stale)return
  const f=new FormData(e.currentTarget)
  const body={revision:practice.revision,...Object.fromEntries(f),phone:publicPhone,...(sender?{whatsapp_sender:sender}:{}),zone,hours,reminder_hours:Number(f.get('reminder_hours')),reminders:f.has('reminders')}
  if(await action.run(()=>updateAdminRecord('/practice',body,refresh),'Settings saved')){mark(false)}
 }
 function reset(){
  selectSender('')
  setPublicPhone(practice.phone||'')
  setZone(practice.zone)
  setHours(practice.hours||defaultHours)
  mark(false);action.setError('')
 }
 return <form className="stack settings-form" onSubmit={save} onReset={reset} onChange={()=>mark(true)}>
 <section className="sheet stack" id="settings-practice" tabIndex={-1}>
 <h2>Clinic details</h2><div className="pm-grid">
 <Field label="Practice name"><input name="name" required maxLength={90} defaultValue={practice.name}/></Field>
 <Zone value={zone} onChange={v=>{mark(true);setZone(v)}}/>
 <Field label="Address"><input name="address" defaultValue={practice.address} maxLength={300}/></Field>
 <Field label="Public phone"><PhoneField value={publicPhone} maxLength={50} autoComplete="tel" onChange={event=>{setPublicPhone(event.target.value);mark(true)}}/></Field>
 </div>
 <Field label="Partnership terms" hint="Optional note for administrators only. This does not affect collections or create payouts."><textarea name="partnership" defaultValue={practice.partnership||''} maxLength={1000}/></Field>
 <Field label="Administrative FAQ" hint="Public reply for general inquiries. Keep personal and medical details out."><textarea name="faq" defaultValue={practice.faq} maxLength={1200}/></Field>
 </section>
 <section className="sheet stack" id="settings-hours" data-guide-anchor tabIndex={-1}>
 <h2>Weekly availability</h2>
 <p className="hint">Opening hours in {zone.replaceAll('_',' ')}. A clinician’s own hours can further limit booking times.</p>
 <Hours value={hours} set={next=>{mark(true);setHours(next)}}/>
 </section>
 <section className="sheet stack" id="settings-reminders" tabIndex={-1}>
 <h2>Appointment messages</h2>
 <p className="hint">Patients must agree to messages before the clinic contacts them.</p>
 <div className="integration-status" aria-live="polite">
 {integrations.error?<Warning error="Could not check WhatsApp." retry={integrations.retry}/>:channel&&<>
  {approved.length>1||(approved.length===1&&!channel.number)?
    <Field label="WhatsApp Business number" hint="Only numbers approved for this clinic are listed. Changing numbers requires a new message from the patient before staff can reply.">
      <Select value={selection} onChange={e=>{selectSender(e.target.value);mark(true)}}>
       {!channel.number&&<option value="" disabled>Choose a number</option>}
       {approved.map(option=><option key={option.number} value={option.number}>{option.number}</option>)}
      </Select>
    </Field>:
    <p><strong>WhatsApp Business</strong> {channel.number|| (channel.connected?'Configured':'Not connected')}</p>}
  {approved.length||channel.connected?
   <p>{senderStatus}</p>:
   <p>Ask your service administrator to connect an approved Twilio sender. The public clinic phone is separate.</p>}
  <details className="sender-help"><summary>What does WhatsApp handle?<ChevronDown size={16}/></summary>
   <p>The assistant can share hours, directions, FAQs and upcoming visits. It can confirm a visit or offer new times. Staff approve cancellations and rescheduling in Messages.</p>
   <p>Patients can reply HUMAN for staff or STOP to opt out. Staff replies pause automation for that patient.</p>
  </details>
 </>}
 </div>
 <label className="tick"><input type="checkbox" name="reminders" defaultChecked={practice.reminders}/>Request confirmations for opted-in patients</label>
 <Field label="Hours before the appointment"><input type="number" name="reminder_hours" min="1" max="168" required defaultValue={practice.reminder_hours}/></Field>
 </section>
 {integrations.value?.clinicalAssistant&&<section className="sheet stack">
  <h2>Clinical assistant</h2>
  <p className="hint">{integrations.value.clinicalAssistant.enabled?'Configured for this service.':'Off. Patient details are not sent to Gemini.'}</p>
 </section>}
 <div className={dirty?'settings-save changed':'settings-save'}>
 {stale?<div className="settings-conflict">
 <span role="alert">Clinic settings changed while you were editing. Your draft is still here.</span>
 <button type="reset" className="button secondary">Discard and reload</button></div>:
 <Submit action={action} secondary={dirty&&<button className="button secondary" type="reset" disabled={action.busy}>Discard changes</button>}>Save settings</Submit>}
 </div>
 </form>
}
