import SlideGroup from '../components/SelectionMotion'
import {useState} from 'react'
import {ArrowLeft,ChevronDown,ClipboardCopy,ClipboardCheck,FilePenLine} from 'lucide-react'
import {Dialog,Field} from '../components/UI'
import FieldAIHelp from '../components/FieldAIHelp'
import {ObservationEditor} from '../components/Recovery'
import {dayLabel,previousVisit} from '../lib/practice'
import {dateKey} from '../lib/dates'
import {observationsForSave} from '../lib/recovery'
import {carryForward,initialPayment,noteFields,pricePayload,quickFillFields,recordUrl} from '../lib/visits'
import {usePractice,useResource,useGuard,useAction,go} from './context'
import {PageTitle,Warning} from './Common'
import ExercisePlan from './ExercisePlan'
import ProgramEditor from './ProgramEditor'
import PaymentFields from './PaymentFields'
import DatePicker from '../components/DatePicker'
import './visits.css'

function QuickFill({draft,previous,patient,apply,close}){
 const [keys,set]=useState([])
 const options=quickFillFields(previous,patient,draft)
 return <Dialog title="Quick Fill" subtitle={'From '+dayLabel(previous.session_date)} onClose={close} focusField={false}>
 <section className="stack quick-fill">
 <p className="hint">Select only what applies today. Existing entries, scores, measurements and the previous response stay untouched.</p>
 {options.map(([id,name,text])=><label key={id} className="tick"><input type="checkbox" checked={keys.includes(id)} onChange={e=>set(e.target.checked?[...keys,id]:keys.filter(k=>k!==id))}/><span><strong>{name}</strong><br/>{text}</span></label>)}
 <button className="button primary" disabled={!keys.length} onClick={()=>apply(carryForward(previous,patient,draft,keys))}>Use selected details</button>
 </section></Dialog>
}
function Context({patient,previous}){
 const clinical=[['Diagnosis',patient.condition],['Symptoms',patient.symptoms],['Medical background',patient.underlying_conditions],['Relevant history',patient.history],['Medication',patient.medication],['Imaging findings',patient.imaging_findings],['Assessment',patient.assessment],['Pain management plan',patient.pain_management],['Treatment goals',patient.goals]].filter(([,v])=>v)
 const answers=patient.intake?.tabs?.map(t=>[t.title,t.questions.filter(q=>patient.intake.answers[q.id]!=null&&patient.intake.answers[q.id]!=='')]).filter(([,q])=>q.length)
 return <aside className="sheet context-panel stack" aria-label="Visit history">
 {previous&&<details className="previous-care" open={window.matchMedia('(min-width:1121px)').matches}>
 <summary>Last visit, {dayLabel(previous.session_date)}{previous.pain_score!=null?', Pain '+previous.pain_score+'/10':''}<ChevronDown size={16}/></summary>
 <dl className="record-fields">
 {[['Response',previous.progress],['Assessment',previous.assessment],['Treatment',previous.treatment],['Notes',previous.notes]].map(([label,v])=>v&&<div key={label}><dt>{label}</dt><dd>{v}</dd></div>)}
 </dl>
 </details>}
 <details open={!previous&&clinical.length<=3&&!!clinical.length&&window.matchMedia('(min-width:761px)').matches}><summary>Patient background <ChevronDown size={16}/></summary>
 <dl className="record-fields">{clinical.map(([label,v])=><div key={label}><dt>{label}</dt><dd>{v}</dd></div>)}</dl>
 {!clinical.length&&<small>No background recorded.</small>}</details>
 {!!answers?.length&&<details><summary>Assessment answers <ChevronDown size={16}/></summary>
 {answers.map(([title,questions])=><section key={title}><h3>{title}</h3><dl className="record-fields">{questions.map(q=><div key={q.id}><dt>{q.label}</dt><dd>{typeof patient.intake.answers[q.id]==='boolean'?patient.intake.answers[q.id]?'Yes':'No':patient.intake.answers[q.id]}</dd></div>)}</dl></section>)}
 </details>}
 </aside>
}
function Pain({value,change}){
 return <div className="pain-input" role="group" aria-label="Pain score">
 <div className="actions"><strong>Pain score</strong><small>{value==null?'Not recorded':value+' / 10'}</small>{value!=null&&<button className="text-link" type="button" onClick={()=>change(null)}>Clear</button>}</div>
 <SlideGroup variant="ring" value={value}>{Array.from({length:11},(_,n)=><button aria-label={'Pain '+n+' out of 10'} type="button" key={n} aria-pressed={value===n} onClick={()=>change(n)}>{n}</button>)}</SlideGroup>
 <div><small>No pain</small><small>Worst pain</small></div>
 </div>
}
export default function VisitEditor({patient,record,appointment,sessions}){
 const {member,practice,now,rights,notify,revision}=usePractice()
 const today=dateKey(now,practice.zone)
 const [form,set]=useState(()=>({
  ...Object.fromEntries(noteFields.map(([k])=>[k,''])),pain_score:null,follow_up:null,observations:null,
  patient_id:patient.id,appointment_id:appointment?.id||null,session_date:appointment?dateKey(appointment.starts_at,practice.zone):today,...record
 }))
 const [dirty,mark]=useState(false)
 const [fee,setFee]=useState(()=>initialPayment(record,today))
 const [feeChanged,price]=useState(false)
 const account=useResource(rights.payments&&form.appointment_id&&record?.status!=='complete'?'/payments?patient_id='+patient.id:null,revision)
 const billed=record?.payment_count>0||account.value?.charges.some(c=>c.appointment_id===form.appointment_id)
 const [entry,setEntry]=useState(null)
 const [fill,open]=useState(false)
 const [copied,review]=useState([])
 const [verified,verify]=useState(false)
 const act=useAction()
 const clear=useGuard(dirty)
 const previous=previousVisit(sessions,form)
 const canCopy=quickFillFields(previous,patient,form).length>0
 const back=record?recordUrl(record):'/patients/'+patient.id
 const update=(k,v)=>{mark(true);set(old=>({...old,[k]:typeof v==='function'?v(old[k]):v}))}
 const field=k=>({value:form[k]??'',onChange:e=>update(k,e.target.value)})
 const ai=mode=><FieldAIHelp patient={patient} sessions={sessions} draft={form} mode={mode}/>
 const input=(key,rows=2,extra={})=><Field label={noteFields.find(([id])=>id===key)[1]} action={['treatment','assessment'].includes(key)?ai(key):null}><textarea maxLength={10000} rows={rows} {...field(key)} {...extra}/></Field>
 function apply(values){
  mark(true);verify(false);review([...new Set([...copied,...Object.keys(values)])]);set({...form,...values});open(false)
 }
 async function save(event){
   if(event.target!==event.currentTarget)return
   event.preventDefault()
   const status=event.nativeEvent.submitter?.value==='draft'?'draft':'complete'
   if(record?.status==='complete'&&record?.program&&!confirm('Any existing exercise link will close when this visit changes. Save this revision?'))return
   const result=await act.run(async()=>{
    if(!form.treatment.trim()&&status==='complete')throw Error('Add treatment performed or keep the visit as a draft.')
    if(copied.length&&!verified)throw Error('Review the details from Quick Fill before saving.')
    if(status==='draft'&&feeChanged&&fee.amount!=='')throw Error('To save a draft, leave the amount blank. Record payment on completion.')
    const body={...Object.fromEntries(noteFields.map(([k])=>[k,form[k]])),
     patient_id:patient.id,session_date:form.session_date,appointment_id:form.appointment_id,follow_up:form.follow_up||null,status,
     pain_score:form.pain_score,observations:form.observations?observationsForSave(form.observations):null,
     ...(rights.prescribe?{program:form.program||null}:{}),
     ...(record?{version:form.version}:{}),
     ...(member.job!=='junior'&&feeChanged&&status==='complete'?{payment:pricePayload(fee,form.charge_version)}:{})}
    if(billed&&feeChanged)throw Error('A separate payment has been registered. Reopen the visit before editing the price.')
    return act.save(record?recordUrl(record):'/visits',{method:record?'PUT':'POST',body})
   },status==='draft'?'Draft saved':'Visit saved')
   if(result){clear();mark(false);go(recordUrl(result))}
 }
 return <div className="stack visit-entry">
 <a className="back-action" href={'#'+back}><ArrowLeft size={17}/>{record?'Visit details':'Patient record'}</a>
 <PageTitle description={[patient.name,patient.condition].filter(Boolean).join(', ')} actions={canCopy&&<button className="button secondary" type="button" onClick={()=>open(true)}><ClipboardCopy size={17}/>Quick Fill</button>}>{record?(record.status==='draft'?'Continue note':'Edit visit'):'Record visit'}</PageTitle>
 {previous?.plan&&<div className="reminder"><strong>Next session reminder</strong><p>{previous.plan}</p></div>}
 <div className="visit-spread">
 <Context patient={patient} previous={previous}/>
 <form className="visit-form stack" onSubmit={save}>
 <section className="sheet stack">
 <div className="visit-fields"><h2>Assessment</h2><Field label="Visit date"><DatePicker caption="Visit date" required max="2199-12-31" min="1900-01-01" disabled={!!form.appointment_id} {...field('session_date')}/></Field></div>
 {input('symptoms')}
 <Pain value={form.pain_score} change={v=>update('pain_score',v)}/>
 {input('msk_ultrasound')}
 {input('assessment',3)}
 {input('pain_management')}
 <ObservationEditor onExercise={rights.prescribe?item=>{
   if(form.program?.items.length>=30){notify('Remove an exercise before adding more.');return false}
   setEntry({index:-1,value:item})
   requestAnimationFrame(()=>document.getElementById('program-editor')?.scrollIntoView({block:'center'}))
   return true
 }:undefined} draft={form} update={update} sessions={sessions}/>
 </section>
 <section className="sheet stack">
 <h2>Treatment and response</h2>
 {input('treatment',3,{placeholder:'What was done during this visit?'})}
 {input('progress',2,{placeholder:'Response to treatment and change since the last visit'})}
 {input('notes')}
 </section>
 {!rights.prescribe&&record?.program&&<section className="sheet stack"><h2>Assigned exercises</h2><p className="hint">Only a prescriber can change this program.</p><ExercisePlan program={record.program}/></section>}
 {rights.prescribe&&<ProgramEditor program={form.program} entry={entry} setEntry={setEntry} previous={previous?.program} change={v=>update('program',v)}/>}
 <section className="sheet stack">
 <h2>Next steps</h2>
 {input('plan',3)}
 <Field label="Follow-up date" hint="If there is no next appointment, this date flags the patient in My Day."><DatePicker min={form.session_date} {...field('follow_up')}/></Field>
 </section>
 {member.job!=='junior'&&<section className="sheet stack"><h2>Payment</h2>
 {billed?<p className="hint">Payment already recorded. <a className="text-link" href={'#/payments/patient/'+patient.id}>Review in Payments</a></p>:
 <PaymentFields value={fee} update={v=>{setFee(v);price(true);mark(true)}} today={today} unknown={record?.payment_received==null&&record?.amount_cents>0}/>}
 </section>}
 <div className="visit-save">
 {copied.length>0&&<label className="tick"><input type="checkbox" checked={verified} onChange={e=>{verify(e.target.checked);act.setError('')}}/>I reviewed the {copied.length} copied {copied.length===1?'field':'fields'} and verified what was done today.</label>}
 <Warning error={act.error}/>
 <div className="form-end">
 {record?.status!=='complete'&&<button type="submit" value="draft" className="button secondary" disabled={act.busy}><FilePenLine size={16}/>Save draft</button>}
 <button type="submit" value="complete" className="button primary" disabled={act.busy}><ClipboardCheck size={16}/>{record?.status==='complete'?'Save changes':'Complete visit'}</button>
 </div>
 </div>
 </form>
 </div>
 {fill&&<QuickFill draft={form} previous={previous} patient={patient} apply={apply} close={()=>open(false)}/>}
 </div>
}
