import DatePicker from '../components/DatePicker'
import SlidingPanel from '../components/SlidingPanel'
import {useState,useRef} from 'react'
import {Banknote,ChevronDown,ArrowLeft,History,Printer,ReceiptText,Undo2} from 'lucide-react'
import {balanceDue,collected,parseUsd,usd,paymentLabel} from '../lib/revenue'
import {initialPayment,pricePayload,methodLabels} from '../lib/visits'
import {patientMatcher,dayLabel} from '../lib/practice'
import {dateKey} from '../lib/dates'
import {Field,Dialog,Empty} from '../components/UI'
import Select from '../components/Select'
import {useAction,usePractice,useResource} from './context'
import {PageTitle,Choice,Result,Submit,Warning} from './Common'
import PaymentFields from './PaymentFields'
import {native} from '../platform/runtime'
import {printPaper} from '../platform/print'
import './payments.css'

const label=s=>s.id?paymentLabel(s):'Unpriced'
const method=s=>methodLabels[s.method]||'Method unspecified'
const listOf=s=>s.parts?.length?s.parts:collected(s)?[s]:[]
const itemId=s=>s.id||s.appointment_id||s.visit_id
function changesLabel(s){
 return dayLabel(s.service_date)+', '+usd(s.amount_cents)+', '+label(s)+(collected(s)?', '+usd(collected(s))+' paid':'')
}
function Revisions({charge}){
 const changes=useResource('/payments/'+charge.id+'/history')
 return <Result state={changes} label="Checking changes">{rows=><section className="receipt-changes">
 {rows.length?rows.map(c=><div key={c.content.version} className="pm-row">
 <span className="row-detail"><strong>{changesLabel(c.content)}</strong><small>Replaced {new Date(c.replaced_at).toLocaleString()}</small></span>
 </div>):<p className="hint">There are no previous versions of this payment.</p>}
 </section>}</Result>
}
function PrintReceipt({charge:s,patient,practitioner,paper}){
 const {practice}=usePractice()
 return <section ref={paper} className={native?"pm-paper receipt-print":"receipt-print"} hidden={native}>
 <span className="paper-brand">Kinefold</span><h1>{practice.name}</h1>
 <p>{[practice.address,practice.phone].filter(Boolean).join(', ')}</p>
 <h2>Payment receipt</h2>
 <p>{patient.name}</p>
 <p>{s.service}, {dayLabel(s.service_date)}, {practitioner?.name}</p>
 <p>Visit amount {usd(s.amount_cents)}</p>
 <table><thead><tr><th>Collected</th><th>Method</th><th>Amount (USD)</th></tr></thead>
 <tbody>{listOf(s).map((r,i)=><tr key={i}><td>{r.paid_at?dayLabel(r.paid_at):'Date unavailable'}</td><td>{method(r)}</td><td>{usd(r.amount_cents)}</td></tr>)}</tbody></table>
 <p>Received {usd(collected(s))}, Balance {usd(balanceDue(s))}</p>
 </section>
}
function Details({row:s,person,close,today}){
 const {member,team,practice}=usePractice()
 const paper=useRef(null)
 const [edit,correct]=useState(false)
 const [versions,show]=useState(false)
 const [fee,change]=useState(()=>initialPayment(s,today))
 const [payment,set]=useState({amount:s.id?(balanceDue(s)/100).toFixed(2):'',method:'cash',paid_at:today})
 const action=useAction()
 const input=key=>({value:payment[key],onChange:e=>set({...payment,[key]:e.target.value})})
 const canCorrect=s.id&&!s.parts.length&&member.job!=='secretary'
 const path='/payments/'+s.id
 const part=()=>({amount_cents:parseUsd(payment.amount),method:payment.method,paid_at:payment.paid_at})
 async function submit(e){
  e.preventDefault()
  const result=await action.run(()=>{
   if(!s.id||edit){
    const value=pricePayload(fee,s.version)
    if(!value)throw Error('Enter the service amount in USD.')
    if(edit)return action.save(path,{method:'PATCH',body:{action:'correct',version:s.version,payment:value}})
    return action.save('/payments',{method:'POST',body:{appointment_id:s.appointment_id,visit_id:s.visit_id,payment:value,...(fee.received==='part'?{first:part()}:{})}})
   }
   return action.save(path,{method:'PATCH',body:{action:'collect',version:s.version,receipt:part()}})
  },'Payment register updated')
  if(result)close()
 }
 async function undo(index){
  if(!confirm('Remove this receipt from the balance? Its prior version stays in payment history.'))return
  if(await action.run(()=>action.save(path,{method:'PATCH',body:{version:s.version,action:'undo',index}}),'Receipt corrected'))close()
 }
 const provider=team.find(t=>t.id===s.practitioner)
 const fields=<div className="stack">
 <Field label="Amount received (USD)"><input required placeholder="0.00" inputMode="decimal" {...input('amount')}/></Field>
 <div className="paired">
 <Field label="Payment method"><Select {...input('method')}>{Object.entries(methodLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</Select></Field>
 <Field label="Collection date"><DatePicker caption="Collection date" required max={today} {...input('paid_at')}/></Field>
 </div></div>
 return <Dialog title={person.name} subtitle={dayLabel(s.service_date)+', '+s.service+(provider?', '+provider.name:'')} className="payment-drawer" focusField={false} onClose={close}>
 <div className="stack">
 {s.id&&<div className="charge-totals">
 <div><small>Visit amount</small><strong>{usd(s.amount_cents)}</strong></div>
 <div><small>Received</small><strong>{usd(collected(s))}</strong></div>
 <div><small>Balance</small><strong>{usd(balanceDue(s))}</strong></div>
 </div>}
 {s.id&&s.amount_cents>0&&s.payment_received==null&&<p className="hint">Payment status is unconfirmed. Check earlier records before collecting any money.</p>}
 {collected(s)>0&&<div>
 {listOf(s).map((r,i)=><div key={i} className="pm-row"><ReceiptText size={18}/><span className="row-detail"><strong>{usd(r.amount_cents)}, {method(r)}</strong><small>{r.paid_at?dayLabel(r.paid_at):'No collection date recorded'}</small></span>
 {!!s.parts.length&&member.job!=='secretary'&&<button className="icon-button" aria-label={'Undo receipt '+(i+1)} onClick={()=>undo(i)} disabled={action.busy}><Undo2 size={17}/></button>}</div>)}
 {!!practice&&(native||typeof window.print==='function')&&<><button type="button" disabled={action.busy} className="back-action" onClick={()=>action.run(()=>printPaper(paper.current,'receipt'),null,false)}><Printer size={16}/>Print receipt</button>
 <PrintReceipt paper={paper} patient={person} practitioner={provider} charge={s}/></>}
 </div>}
 {(!s.id||edit||balanceDue(s)>0)?<form className="stack" onSubmit={submit}>
 {!s.id||edit?<><PaymentFields value={fee} update={change} required today={today} allowPart={!s.id}/>
 {fee.received==='part'&&fields}</>:fields}
 <Submit action={action}>{edit?'Save correction':!s.id?'Save charge':'Record payment'}</Submit>
 </form>:<Warning error={action.error}/>}
 {s.id&&<div className="actions">
 {canCorrect&&<button className="back-action" type="button" onClick={()=>{correct(!edit);action.setError('')}}>{edit?'Cancel correction':'Correct amount or status'}</button>}
 <button className="back-action" type="button" onClick={()=>show(!versions)}><History size={15}/>History</button>
 </div>}
 {versions&&<Revisions charge={s}/>}
 </div>
 </Dialog>
}

function amountText(s){
 if(!s.id)return 'Add charge'
 if(balanceDue(s))return usd(balanceDue(s))+' due'
 return usd(s.amount_cents)
}
function Register({patients,charges,unpriced,scope}){
 const {practice,now,route,team}=usePractice()
 const today=dateKey(now,practice.zone)
 const [,view,start,end,actor]=route.split('/')
 const dated=!scope&&start&&end&&[start,end].every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d)))
 const [tab,select]=useState(view==='pending'?'pending':view==='new'?'new':'all')
 const [needle,search]=useState('')
 const [max,more]=useState(80)
 const [item,open]=useState(null)
 const byPatient=new Map(patients.filter(patientMatcher(needle)).map(p=>[p.id,p]))
 const byId=new Map(team.map(t=>[t.id,t]))
 const patient=patients.find(p=>p.id===scope)
 const rows=[...unpriced,...charges].filter(s=>byPatient.has(s.patient_id)&&(!dated||(s.service_date>=start&&s.service_date<=end&&(!actor||actor===s.practitioner)))).sort((a,b)=>b.service_date.localeCompare(a.service_date))
 const filters={all:()=>true,pending:s=>s.id&&balanceDue(s)>0,new:s=>!s.id,paid:s=>s.payment_received}
 const pending=rows.filter(filters.pending)
 return <div className="stack register">
 {scope&&<a href={'#/patients/'+scope} className="back-action"><ArrowLeft size={16}/>{patient?.name||'Patient'}</a>}
 <PageTitle description={scope?'Payment history for this patient.':'Completed visits and appointments, USD'}>Payments</PageTitle>
 {dated&&<div className="entry-links"><span className="hint">{dayLabel(start)} – {dayLabel(end)}{actor?', '+(byId.get(actor)?.name||'Selected clinician'):''}</span><a className="text-link" href="#/payments">Clear filters</a></div>}
 <div className="register-tools">
 {!scope&&<input className="pm-search" placeholder="Search by name or phone" aria-label="Search payments" value={needle} onChange={e=>search(e.target.value)} type="search"/>}
 <Choice guideTarget label="Payment view" items={[['all','All'],['pending','Outstanding'+(pending.length?' '+pending.length:'')],['new','Unpriced'],['paid','Paid']]} value={tab} onChange={select}/>
 </div>
 <SlidingPanel className="sheet rows ledger" value={tab} order={['all','pending','new','paid']} select={select}>{current=>{
 const tab=current,visible=rows.filter(filters[tab])
 return <>

 {!!visible.length&&<div className="register-row register-labels"><small>Patient and service</small><small>Service date</small><small>Status</small><small>Amount</small></div>}
 {visible.slice(0,max).map(s=><button type="button" className="register-row" key={itemId(s)} onClick={()=>open(s)}>
 <span className="row-detail"><strong>{byPatient.get(s.patient_id).name}</strong><small>{[s.service,byId.get(s.practitioner)?.name].filter(Boolean).join(', ')}</small></span>
 <span>{dayLabel(s.service_date)}</span><span className="ledger-status">{label(s)}</span>
 <span className="register-amount">{amountText(s)}<ChevronDown size={15}/></span>
 </button>)}
 {visible.length>max&&<button className="button secondary" onClick={()=>more(n=>n+80)}>Show more payments</button>}
 {!visible.length&&<Empty icon={Banknote} title={needle?'No matching patients':tab==='pending'?'No outstanding balances':tab==='new'?'All visits priced':'No payments in this view'}>Mark an appointment completed or finish a visit to add a charge here.</Empty>}

 </>}}</SlidingPanel>
 {item&&<Details row={item} person={patients.find(p=>p.id===item.patient_id)} close={()=>open(null)} today={today}/>}
 </div>
}
export default function Payments(){
 const {revision,records,route}=usePractice()
 const scope=route.split('/')[1]==='patient'?route.split('/')[2]:null
 const data=useResource('/payments'+(scope?'?patient_id='+encodeURIComponent(scope):''),revision)
 return <Result state={records} label="Opening patients">{({patients})=><Result state={data} label="Checking balances">{s=><Register key={route} {...s} patients={patients} scope={scope}/>}</Result>}</Result>
}
