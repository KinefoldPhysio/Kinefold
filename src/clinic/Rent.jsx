import DatePicker from '../components/DatePicker'
import {useState} from 'react'
import {ChevronLeft,ChevronRight,Check,ArrowRight} from 'lucide-react'
import {api} from '../lib/api'
import {Dialog,Field,IconButton} from '../components/UI'
import Select from '../components/Select'
import {dateKey,formatDate} from '../lib/dates'
import {dayLabel} from '../lib/practice'
import {shiftMonth} from '../lib/operations'
import {usd} from '../lib/revenue'
import {methodLabels} from '../lib/visits'
import {options} from './options'
import {useAction,usePractice,usePeriodResource} from './context'
import {Result,Row,Submit,Warning} from './Common'
import './operations.css'

const monthName=m=>formatDate(m,{year:'numeric',day:undefined})
const labels={confirmed:'Confirmed',declined:'Declined',withdrawn:'Withdrawn',pending:'Awaiting confirmation'}
export default function Rent({link:a,close}){
 const {practice,member,revision,now}=usePractice()
 const payer=member.id===a.practitioner,percentage=a.terms==='percentage'
 const today=dateKey(now,practice.zone)
 const current=today.slice(0,7)+'-01',start=dateKey(a.started_at,practice.zone)
 const [month,choose]=useState(current)
 const [method,setMethod]=useState('transfer')
 const [date,setDate]=useState(today)
 const path='/agreements/'+a.id
 const state=usePeriodResource(path+'/rent','month='+month,revision)
 const shown=state.previous?state.path.split('month=')[1]:month
 const action=useAction()
 async function submit(e,amount){
  e.preventDefault()
  if(state.previous)return
  if(!confirm('Share this rent payment with '+a.clinic+' for confirmation?'))return
  await action.run(()=>api(path+'/rent',{method:'POST',body:{amount_cents:amount,month,paid_on:date,method}}),'Sent for rent confirmation')
 }
 async function review(row,status){
  const verb={confirmed:'Confirm receipt of',withdrawn:'Withdraw the entry for',declined:'Decline'}[status]
  if(!confirm(verb+' '+usd(row.amount_cents)+' for '+monthName(row.month)+'?'))return
  await action.run(()=>api(path+'/rent/'+row.id,{method:'PATCH',body:{state:status}}),labels[status])
 }
 async function unlink(){
  if(!confirm('End this agreement? Access to shared resources will end. Private practice records stay separate.'))return
  if(await action.run(()=>api(path,{method:'DELETE'}),'Agreement ended'))close()
 }
 return <Dialog title={payer?a.clinic:a.name} subtitle={percentage?a.rate/100+'% of dated collections':usd(a.rate)+' per month'} onClose={close} focusField={false}>
 <Result state={state} label="Reviewing rent">{({quote,history})=>{
 const submitted=history.find(h=>h.month===shown&&['pending','confirmed'].includes(h.state))
 return <div className="stack rent">
 {payer?<section className="stack">
 <div className="op-month">
 <IconButton label="Previous rental month" onClick={()=>choose(shiftMonth(month,-1))} disabled={month<=start.slice(0,7)+'-01'}><ChevronLeft size={18}/></IconButton>
 <span>{monthName(shown)}</span>
 <IconButton label="Next rental month" onClick={()=>choose(shiftMonth(month,1))} disabled={month>=current}><ChevronRight size={18}/></IconButton>
 </div>
 <div inert={state.previous} aria-busy={state.previous}>
 {submitted?<p className="hint">{labels[submitted.state]}, {usd(submitted.amount_cents)}</p>:!quote?<p className="hint">No rent amount for this month.</p>:<form className="stack" onSubmit={e=>submit(e,quote)}>
 <div><h2>Record rent, {usd(quote)}</h2>
 <p className="hint">{percentage?'Based on your dated collections in this month since the agreement began. Check that all receipts are in before submitting.':'Fixed monthly amount. Check the first month with your host.'}</p></div>
 <div className="op-fields">
 <Field label="Paid on"><DatePicker caption="Paid on" min={month>start?month:start} max={today} required value={date} onChange={e=>setDate(e.target.value)}/></Field>
 <Field label="Payment method"><Select value={method} onChange={e=>setMethod(e.target.value)}>{options(methodLabels)}</Select></Field></div>
 <p className="hint">Record a payment you already made. Your host receives the rent, month, date and method. {percentage&&'The host can estimate your collections from the percentage. '}No money is transferred here.</p>
 <Submit action={action}>Submit payment <ArrowRight size={16}/></Submit>
 </form>}
 </div>
 </section>:<p className="hint">Confirm only payments received. Confirmation records rental income here and a rent expense in the practitioner’s practice.</p>}
 <section className="rows"><h3>Payment history</h3>
 {!history.length&&<p>No rent recorded yet.</p>}
 {history.map(h=><div className="rent-row" key={h.id}>
 <Row title={monthName(h.month)+', '+usd(h.amount_cents)} sub={dayLabel(h.paid_on)+', '+methodLabels[h.method]+', '+labels[h.state]}/>
 {h.state==='pending'&&<div className="actions">{payer?<button className="button secondary" disabled={action.busy} onClick={()=>review(h,'withdrawn')}>Withdraw</button>:<>
 <button className="button primary" disabled={action.busy} onClick={()=>review(h,'confirmed')}><Check size={16}/>Confirm receipt</button>
 <button className="button secondary" disabled={action.busy} onClick={()=>review(h,'declined')}>Decline</button>
 </>}</div>}
 </div>)}
 </section>
 {(!payer||submitted||!quote)&&<Warning error={action.error}/>}
 <button className="text-link op-negative" onClick={unlink} disabled={action.busy}>End agreement</button>
 </div>
 }}</Result>
 </Dialog>
}
