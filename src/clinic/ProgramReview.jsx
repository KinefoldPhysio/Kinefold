import {useState} from 'react'
import {Clipboard,Printer,MessageCircle,Share2,Link2Off,ChevronDown,ShieldCheck} from 'lucide-react'
import {Dialog,Field} from '../components/UI'
import {dayLabel} from '../lib/practice'
import {api} from '../lib/api'
import {native} from '../platform/runtime'
import {useAction,usePractice,useResource} from './context'
import {Result,Warning} from './Common'
import ExercisePlan from './ExercisePlan'
import ProgramPrint from './ProgramPrint'

function ShareDialog({path,visit,patient,grant,close}){
 const action=useAction()
 const [days,change]=useState('14')
 const [consent,check]=useState(false)
 const [issued,set]=useState(null)
 const [copied,copy]=useState(false)
 const phone=patient.phone?.replace(/[\s.()-]/g,'')
 const wa=phone&&/^\+[1-9]\d{6,14}$/.test(phone)?'https://wa.me/'+phone.slice(1):'https://wa.me/'
 async function create(e){
   e.preventDefault()
   const data=await action.run(()=>api(path,{method:'POST',body:{version:visit.version,consent,days:Number(days),replace_id:grant?.id||null}}))
   if(data)set(data)
 }
 function clipboard(){
   return action.run(async()=>{
    if(!navigator.clipboard)throw Error('Select the private link and copy it manually.')
    await navigator.clipboard.writeText(issued.link)
    copy(true)
   },null,false)
 }
 async function share(){
   const title='Home exercises'
   try{
     if(native){
       const {Share}=await import('@capacitor/share')
       await Share.share({url:issued.link,title})
     }else await navigator.share({url:issued.link,title})
   }catch(e){if(e.name!=='AbortError')action.setError('Sharing unavailable. Copy the link and send it directly.')}
 }
 return <Dialog title="Share home exercises" focusField={false} onClose={close} className="share-program">
 {issued?<div className="stack">
 <p>Share only with {patient.name}. This private link is shown once and expires {new Date(issued.expires_at).toLocaleDateString()}.</p>
 <Field label="Private link"><input readOnly value={issued.link} onFocus={e=>e.target.select()}/></Field>
 <div className="actions">
 <button className="button secondary" type="button" onClick={clipboard}><Clipboard size={17}/>{copied?'Copied':'Copy link'}</button>
 {(native||navigator.share)&&<button type="button" className="button primary" onClick={share}><Share2 size={17}/>Share…</button>}
 {copied&&<a className="button secondary" target="_blank" rel="noopener noreferrer" href={wa}><MessageCircle size={17}/>Open WhatsApp</a>}
 </div>
 <p className="hint">{copied?'Check the recipient in WhatsApp, then paste and send.':'To use WhatsApp, copy the link first or select WhatsApp from the share menu.'}</p>
 <Warning error={action.error}/>
 <button type="button" className="button secondary" onClick={close}>Done</button>
 </div>:<form className="stack" onSubmit={create}>
 <p>Anyone with this link can read the assigned exercises and mark them done. No other visit details will be shared.</p>
 <ExercisePlan program={visit.program}/>
 <Field label="Days until expiry"><input required type="number" min="1" max="90" value={days} onChange={e=>change(e.target.value)}/></Field>
 {grant&&<p>Creating this link will immediately end access through the previous link.</p>}
 <label className="tick"><input type="checkbox" required checked={consent} onChange={e=>check(e.target.checked)}/>I reviewed the instructions, verified the recipient and have permission to share this program.</label>
 <Warning error={action.error}/>
 <div className="form-end"><button type="submit" className="button primary" disabled={!consent||action.busy}>{grant?'Replace link':'Create private link'}</button></div>
 </form>}
 </Dialog>
}
function Access({visit,patient}){
 const {rights,member,revision}=usePractice()
 const action=useAction()
 const [open,show]=useState(false)
 const [printing,preview]=useState(false)
 const path='/visits/'+visit.id+'/sharing'
 const access=useResource(path,revision)
 async function revoke(id){
   if(!confirm('End access to this exercise link now?'))return
   await action.run(()=>api(path,{method:'DELETE',body:{id}}),'Access ended')
 }
 return <Result state={access} label="Checking exercise access">{({grant,days})=><>
 {grant&&<p className="grant-active"><ShieldCheck size={16}/>Link active until {new Date(grant.expires_at).toLocaleDateString()}</p>}
 {rights.prescribe&&<div className="actions">
 {member.id===visit.practitioner&&!patient.archived&&<button type="button" className="button secondary" onClick={()=>show(true)}><Share2 size={16}/>{grant?'Replace link':'Share exercises'}</button>}
 {member.id===visit.practitioner&&!patient.archived&&<button type="button" className="button secondary" onClick={()=>preview(true)}><Printer size={16}/>Print exercises</button>}
 {grant&&<button type="button" className="button secondary danger" onClick={()=>revoke(grant.id)} disabled={action.busy}><Link2Off size={16}/>Revoke</button>}
 </div>}
 <Warning error={action.error}/>
 {days.length>0&&<details className="response-review">
 <summary>Reported activity · {days.length} {days.length===1?'day':'days'} <ChevronDown size={16}/></summary>
 <p className="hint">Recent days with checkmarks on this version. An unmarked exercise does not prove it was missed.</p>
 {days.map(d=><div key={d.day} className="pm-row"><span className="row-detail"><strong>{dayLabel(d.day)}</strong><small>{d.done.map(i=>visit.program.items[i].name).join(', ')}</small></span>{d.done.length} / {visit.program.items.length}</div>)}
 </details>}
 {printing&&rights.prescribe&&member.id===visit.practitioner&&!patient.archived&&<ProgramPrint day={visit.session_date} program={visit.program} close={()=>preview(false)}/>}
 {open&&<ShareDialog path={path} visit={visit} patient={patient} grant={grant} close={()=>show(false)}/>}
 </>}</Result>
}
export default function ProgramReview({program,visit,patient}){
 return <section className="stack program-review">
 <h3>Home exercises</h3><ExercisePlan program={program}/>
 {visit.status==='complete'&&patient&&<Access visit={visit} patient={patient}/>}
 </section>
}
