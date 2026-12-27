import {useState} from 'react'
import {CalendarPlus,RefreshCw,ChevronDown,ArrowUpRight,UserRoundCheck,Check} from 'lucide-react'
import {native,openCalendar} from '../platform/runtime'
import {api} from '../lib/api'
import {canRead} from '../lib/roles'
import {formatDate,dateKey} from '../lib/dates'
import {ampm,timeOf} from '../lib/schedule'
import {useAction,usePractice,useResource} from './context'
import {Result,Warning} from './Common'
import {Dialog,Field} from '../components/UI'
import PatientPicker from './PatientPicker'
import Select from '../components/Select'
import './google.css'

const post=(path,body={})=>api('/google/'+path,{method:'POST',body})
const del=path=>api('/google/'+path,{method:'DELETE'})
const time=(x,zone)=>formatDate(dateKey(x,zone),{month:'short',year:'numeric'})+' · '+ampm(timeOf(x,zone))
function SyncReview({item,close}){
 const {practice,revision}=usePractice()
 const path='sync/'+item.id
 const state=useResource('/google/'+path,revision)
 const act=useAction()
 async function resolve(direction,data){
   if(await act.run(()=>post(path,{choice:{direction,version:data.version,etag:data.etag}}),'Sync checked'))close()
 }
 async function unlink(){
   if(confirm('Keep both records and stop syncing changes?')&&await act.run(()=>del(path),'Sync stopped'))close()
 }
 return <Dialog title="Compare appointment times" onClose={close} focusField={false}>
 <div className="stack">
 <p>{item.issue||'Only appointment times are kept in sync.'}</p>
 <Result state={state} label="Checking Google">{data=><>{['clinic','google'].map(k=><section className="sync-compare" key={k}>
 <h3>{k==='clinic'?'Clinic':'Google Calendar'}</h3>
 <div>{data[k]?time(data[k][0],practice.zone)+' – '+ampm(timeOf(data[k][1],practice.zone)):'Event unavailable'}</div>
 {data.editable&&item.status==='review'&&<button disabled={act.busy} className="button secondary" onClick={()=>resolve(k,data)}>Use {k==='clinic'?'clinic':'Google'} time</button>}
 </section>)}</>}</Result>
 <Warning error={act.error}/><button className="button secondary danger" disabled={act.busy} onClick={unlink}>Stop syncing</button>
 </div></Dialog>
}
export function GoogleSettings(){
 const {google,route,guards,notify}=usePractice()
 const [write,allow]=useState(false)
 const [review,show]=useState(null)
 const act=useAction()
 async function connect(){
  if(guards.size){act.setError('Save your settings before connecting a calendar.');return}
  await act.run(async()=>openCalendar((await post('connect',{write,native})).url),null,false)
 }
 async function disconnect(a){
   if(!confirm('Disconnect this Google account? Google events and clinic bookings will remain, without further synchronization.'))return
   const result=await act.run(()=>del('accounts/'+a.id))
   if(result)notify(result.revoked?'Disconnected':'Removed locally. Revoke access in your Google account too.')
 }
 return <section className="sheet stack google-settings" id="settings-connections" tabIndex={-1}><h2>Google Calendar</h2>
 <Result state={google} label="Checking connections">{({configured,accounts,calendars,bindings})=><>
 {!configured&&<p className="hint">Google Calendar needs server setup. Your clinic calendar is ready to use independently.</p>}
 {route==='settings/google-connected'&&accounts.length>0&&<p role="status">Calendar connected. Choose which calendars to display.</p>}
 {route==='settings/google-failed'&&<Warning error="Google did not grant the requested access. Choose an account and allow the requested permissions."/>}
 {accounts.map(a=><div key={a.id} className="connected-google">
 <h3>{a.principal}</h3><small>{a.allow_write?'Read and sync selected visits':'Read only'} · Visible only to you</small>
 {calendars.filter(c=>c.account_id===a.id).map(c=><label key={c.id} className="tick"><input type="checkbox" checked={c.visible} disabled={act.busy} onChange={()=>act.run(()=>api('/google/calendars/'+c.id,{method:'PUT',body:{visible:!c.visible}}))}/><span className="row-detail">{c.name}<small>{c.writable?'Can sync':'Read only'}</small></span></label>)}
 <div className="actions"><button className="button secondary" disabled={act.busy} onClick={()=>act.run(()=>post('accounts/'+a.id+'/refresh'),'Calendar list refreshed')}><RefreshCw size={15}/>Refresh list</button>
 <button className="button secondary danger" onClick={()=>disconnect(a)} disabled={act.busy}>Disconnect</button></div>
 </div>)}
 {bindings.filter(b=>b.issue).map(b=><button key={b.id} className="button secondary" onClick={()=>show(b)}>{b.issue} Review</button>)}
 {configured&&<div className="stack">
 <label className="tick"><input type="checkbox" checked={write} onChange={e=>allow(e.target.checked)}/>Allow two-way appointment sync</label>
 <p className="hint">{write?'You choose which appointments to link. New Google events use the title “Appointment” with no patient or clinical details. Shared calendars still follow Google’s permissions.':'Read events from calendars that Google lets you access. Choose which ones appear in your calendar.'}</p>
 <div><button className="button secondary" disabled={act.busy} onClick={connect}><CalendarPlus size={17}/>{accounts.length?'Connect another account':'Connect Google Calendar'}</button></div></div>}
 </>}</Result>
 <Warning error={act.error}/>
 {review&&<SyncReview item={review} close={()=>show(null)}/>}
 </section>
}
export function SyncAppointment({appointment}){
 const {google,member,records,rights}=usePractice()
 const [id,set]=useState('')
 const [review,show]=useState(false)
 const act=useAction()
 const person=records.value?.patients.find(p=>p.id===appointment.patient_id)
 const item=google.value?.bindings.find(b=>b.appointment_id===appointment.id)
 const choices=google.value?.calendars.filter(c=>c.writable)||[]
 if(!person||!canRead(person,{member,rights})||appointment.practitioner!==member.id||(!item&&(!choices.length||['cancelled','no_show'].includes(appointment.status))))return null
 return <details className="change-status" open={item?.status==='review'||undefined}>
 <summary>Google Calendar {item?'· '+({review:'Review needed',retry:'Retry scheduled',synced:'Synced',queued:'Pending'})[item.status]:''}<ChevronDown size={16}/></summary>
 <div className="stack">
 {item?<><p className="hint">{item.issue||'Changes to the appointment time will sync in both directions.'}</p>
 <div className="actions"><button className="button secondary" onClick={()=>show(true)}>Review link</button><button disabled={act.busy} className="button secondary" onClick={()=>act.run(()=>post('sync/'+item.id),'Sync checked')}><RefreshCw size={14}/>Sync now</button></div>
 {review&&<SyncReview item={item} close={()=>show(false)}/>}</>:<>
 <Field label="Sync to calendar"><Select value={id} onChange={e=>set(e.target.value)}><option value="">Select calendar</option>{choices.map(c=><option key={c.id} value={c.id}>{c.name+' · '+google.value.accounts.find(a=>a.id===c.account_id)?.principal}</option>)}</Select></Field>
 <p className="hint">Adds a private “Appointment” event with only the time. Moving it updates both calendars. Cancelling here removes the Google event created here.</p>
 <button className="button secondary" disabled={!id||act.busy} onClick={()=>act.run(()=>post('sync',{appointment:appointment.id,calendar:id}),'Sync requested')}>Start two-way sync</button>
 </>}
 <Warning error={act.error}/>
 </div></details>
}
export function CalendarSelector({range,refresh}){
 const {google}=usePractice()
 const act=useAction()
 const [report,set]=useState('')
 const calendars=google.value?.calendars||[]
 if(!google.value?.configured)return null
 async function match(){
   const r=await act.run(()=>post('match',range))
   if(r){set(r.matched+' linked. Uncertain names need review.'+(r.failed.length?' Some calendars were unavailable.':''));refresh()}
 }
 return <div className="google-choices">
 {calendars.map(c=><button type="button" aria-pressed={c.visible} key={c.id} disabled={act.busy} style={{'--tint':c.color}} onClick={()=>act.run(()=>api('/google/calendars/'+c.id,{method:'PUT',body:{visible:!c.visible}}))}><i>{c.visible&&<Check size={11}/>}</i>{c.name}</button>)}
 {!!calendars.some(c=>c.visible)&&<><button className="button secondary" disabled={act.busy} onClick={match}><UserRoundCheck size={16}/>Match patient names</button><button className="button secondary" disabled={act.busy} onClick={refresh}><RefreshCw size={16}/>Refresh events</button>
 <p className="hint">Matching links clear name matches in this view only. Review the identity before opening a record. Existing manual links are preserved.</p></>}
 <a className="compact-link" href="#/settings">Calendar settings <ArrowUpRight size={15}/></a>
 {report&&<p role="status">{report}</p>}<Warning error={act.error}/>
 </div>
}
export function GoogleEvent({item,close}){
 const ctx=usePractice()
 const {records,practice}=ctx
 const body={calendar:item.calendar,event:item.event_id}
 const [person,change]=useState(item.patient_id||null)
 const [preview,set]=useState(null)
 const [working,setWorking]=useState(false)
 const patients=(records.value?.patients||[]).filter(p=>!p.archived&&canRead(p,ctx))
 const selected=patients.find(p=>p.id===person)
 const act=useAction()
 const [approved,approve]=useState(false)
 async function options(){
   const result=await act.run(()=>post('event',{...body,action:'preview'}),null,false)
   if(result){set(result);setWorking(true)}
 }
 async function save(action,chosen=person){
  if(await act.run(()=>post('event',{...body,action,expected:item.title,etag:preview.etag,patient_id:chosen}),action==='link'?'Link updated':'Appointment added'))close()
 }
 return <Dialog title={item.title} subtitle={item.provider+' · Google Calendar'} onClose={close} focusField={false}>
 <div className="stack">
 <p>{item.allDay?formatDate(item.start):time(item.start,practice.zone)+' – '+ampm(timeOf(item.end,practice.zone))}</p>
 {item.link&&<a href={item.link} className="compact-link" target="_blank" rel="noopener noreferrer">Open in Google Calendar <ArrowUpRight size={16}/></a>}
 {item.source==='automatic'&&<p className="hint">Matched by name. Confirm the patient’s identity before using this link.</p>}
 {!working&&selected&&<a className="button secondary" href={'#/patients/'+selected.id}>Open {selected.name} · {selected.phone||'No phone'}</a>}
 {working?<>{preview.candidates.length>0&&!selected&&<div><h3>Review possible matches</h3>{preview.candidates.map(c=><button className="pm-row" key={c.patient_id} onClick={()=>change(c.patient_id)}><span className="row-detail"><strong>{c.name} · {patients.find(p=>p.id===c.patient_id)?.phone||'No phone'}</strong><small>{c.reason}</small></span></button>)}</div>}
 <PatientPicker people={patients} value={person} onChange={p=>{change(p?.id||null);approve(false)}} required={false}/>
 <div className="actions"><button className="button secondary" disabled={!selected||act.busy} onClick={()=>save('link')}>Save link</button><button className="button secondary" disabled={act.busy} onClick={()=>save('link',null)}>Keep unlinked</button></div>
 {selected&&!item.allDay&&<><p className="hint">Adding this visit to the clinic makes the patient and appointment time visible to reception. The Google title stays private.</p>
 {item.syncable&&<label className="tick"><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/>Keep times in sync both ways</label>}
 <button className="button primary" disabled={act.busy} onClick={()=>save(approved?'sync':'record')}>Add to clinic calendar</button></>}
 </>:<button className="button secondary" disabled={act.busy} onClick={options}>{selected?'Manage link or add appointment':'Link to patient'}</button>}
 <Warning error={act.error}/>
 </div></Dialog>
}
