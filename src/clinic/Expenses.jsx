import DatePicker from '../components/DatePicker'
import SlidingPanel from '../components/SlidingPanel'
import {useState} from 'react'
import {CalendarClock,ArrowRight,ChevronLeft,ChevronRight,Plus,Repeat2,ReceiptText,Pencil} from 'lucide-react'
import {Dialog,Field,Empty,IconButton} from '../components/UI'
import Select from '../components/Select'
import {useAction,usePractice,usePeriodResource,go} from './context'
import {PageTitle,Choice,Result,Submit,Warning,Row} from './Common'
import {bind,dollars,costValue} from '../lib/cost-fields'
import {options} from './options'
import {PaidFields} from './CostFields'
import {categories,cadences,shiftMonth,advanceDue} from '../lib/operations'
import {formatDate,dateKey} from '../lib/dates'
import {dayLabel} from '../lib/practice'
import {usd} from '../lib/revenue'
import {methodLabels} from '../lib/visits'
import {api} from '../lib/api'
import './operations.css'

const monthTitle=m=>formatDate(m,{year:'numeric',day:undefined})
const add=(sum,e)=>sum+e.amount_cents
function Budget({budget,month,spent,close}){
 const [original]=useState(budget)
 const [amount,set]=useState(()=>dollars(original?.amount_cents))
 const action=useAction()
 async function save(e){
  e.preventDefault()
  const result=await action.run(()=>api('/costs/budget',{method:'PUT',body:{month,amount_cents:costValue(amount,true),version:original?.version||null}}),'Marketing budget saved')
  if(result)close()
 }
 return <Dialog title="Marketing budget" subtitle={monthTitle(month)} onClose={close}>
 <form className="stack" onSubmit={save}>
 <Field label="Monthly limit (USD)" hint={'Marketing expenses so far, '+usd(spent)}><input inputMode="decimal" maxLength={10} required value={amount} onChange={e=>set(e.target.value)} placeholder="0.00"/></Field>
 <Submit action={action}>Save budget</Submit>
 </form></Dialog>
}

function ExpenseEditor({record,close,today,paid}){
 const [s]=useState(record)
 const [submission]=useState(()=>crypto.randomUUID())
 const [form,set]=useState(()=>({title:s?.title||'',vendor:s?.vendor||'',category:s?.category||'rent',amount:dollars(s?.amount_cents),method:s?.method||'cash',notes:s?.notes||'',paid_on:s?.paid_on||today,first_due:today,cadence:s?.cadence||'month'}))
 const [mode,change]=useState(s?.cadence?'schedule':'paid')
 const input=bind(form,set),action=useAction()
 const recurring=mode==='schedule'
 async function save(e){
  e.preventDefault()
  const result=await action.run(()=>{
   const {title,vendor,category,paid_on,method,notes,cadence,first_due}=form
   const desc={title,vendor,category,amount_cents:costValue(form.amount)}
   const values=recurring?s?desc:{...desc,cadence,first_due}:{...desc,paid_on,method,notes,...(!s?{submission_id:submission}:{})}
   const path=recurring?'/cost-schedules':'/costs'
   return action.save(s?path+'/'+s.id:path,{method:s?'PATCH':'POST',body:s?{...values,action:'edit',version:s.version}:values})
  },recurring?s?'Schedule updated':'Recurring reminder added':s?'Expense updated':'Expense recorded')
  if(result){
   close()
   if(!recurring)paid(form.paid_on)
   else go('/expenses/due')
  }
 }
 async function voidCost(){
  if(!confirm('Void this expense? It will stay in the history and be excluded from totals.'+(s.movement_id?' Stock remains unchanged.':'')))return
  if(await action.run(()=>action.save('/costs/'+s.id,{method:'PATCH',body:{action:'void',version:s.version}}),'Expense voided'))close()
 }
 const linked=s?.movement_id||s?.settlement_id
 return <Dialog title={s?recurring?'Edit recurring expense':'Expense details':'Add expense'} onClose={close} focusField={false}>
 {s?.voided||s?.settlement_id?<div className="stack">
 <h3>{s.title}, {usd(s.amount_cents)}</h3>
 <p>{[s.vendor,dayLabel(s.paid_on),methodLabels[s.method],s.notes].filter(Boolean).join(', ')}</p>
 <p className="hint">{s.voided?'Voided, Excluded from totals':'Recorded through the rental agreement.'}</p>
 </div>:<form className="stack" onSubmit={save}>
 {!s&&<Choice value={mode} label="Expense type" onChange={change} items={[['paid','Paid expense'],['schedule','Recurring']]}/>}
 {linked?<Row title={s.title} sub={categories[s.category]+', Linked to inventory'}/>:<>
 <Field label="Description"><input required {...input('title')} maxLength={120} placeholder="e.g. Clinic rent"/></Field>
 <div className="op-fields">
 <Field label="Category"><Select {...input('category')}>{options(categories)}</Select></Field>
 <Field label="Vendor"><input maxLength={120} {...input('vendor')}/></Field>
 </div>
 </>}
 {linked&&<Field label="Vendor"><input maxLength={120} {...input('vendor')}/></Field>}
 {recurring?<div className="op-fields">
 <Field label="Expected amount (USD)"><input inputMode="decimal" required maxLength={10} {...input('amount')}/></Field>
 {!s?<><Field label="Repeat"><Select {...input('cadence')}>{options(cadences)}</Select></Field>
 <Field label="First due"><DatePicker caption="First due" required {...input('first_due')}/></Field></>:<p className="hint">{cadences[s.cadence]}, Due {dayLabel(s.next_due)}</p>}
 <p className="hint op-wide">You’ll see a reminder on My Day. The expense counts toward spending when you record payment.</p>
 </div>:<>
 <div className="op-fields">
 <PaidFields value={form} set={set}/>
 <Field label="Paid on"><DatePicker caption="Paid on" required max={today} {...input('paid_on')}/></Field>
 {s?.due_on&&<small>Originally due {dayLabel(s.due_on)}</small>}
 </div>
 <Field label="Note"><textarea rows={2} maxLength={500} {...input('notes')}/></Field>
 </>}
 <Submit action={action} secondary={s&&!recurring&&<button className="button secondary op-negative" type="button" onClick={voidCost} disabled={action.busy}>Void expense</button>}>{s?'Save changes':recurring?'Create reminder':'Record expense'}</Submit>
 </form>}</Dialog>
}
function Due({rule,today,close,paid}){
 const [s]=useState(rule)
 const [edit,show]=useState(false)
 const [form,set]=useState(()=>({amount:dollars(s.amount_cents),method:'transfer',paid_on:today,notes:''}))
 const input=bind(form,set),action=useAction()
 async function update(type){
  if(type!=='pay'&&!confirm(type==='skip'?'Skip this occurrence and advance the due date?':'Stop future reminders? Recorded expenses will be kept.'))return
  const result=await action.run(()=>action.save('/cost-schedules/'+s.id,{method:'PATCH',body:{
   action:type,version:s.version,...(type==='pay'?{amount_cents:costValue(form.amount),paid_on:form.paid_on,method:form.method,notes:form.notes}:{})}}),{pay:'Expense recorded',skip:'Due date advanced',stop:'Recurring reminder stopped'}[type])
  if(result){close();if(type==='pay')paid(form.paid_on)}
 }
 if(edit)return <ExpenseEditor record={s} today={today} close={close} paid={paid}/>
 return <Dialog title={s.title} subtitle={cadences[s.cadence]+', Due '+dayLabel(s.next_due)} onClose={close} focusField={false}>
 <form className="stack" onSubmit={e=>{e.preventDefault();update('pay')}}>
 <div className="op-toolbar"><p>{[categories[s.category],s.vendor].filter(Boolean).join(', ')}</p><button type="button" className="text-link" onClick={()=>show(true)}>Edit schedule</button></div>
 <div className="op-fields">
 <PaidFields value={form} set={set}/>
 <Field label="Paid on"><DatePicker caption="Paid on" required max={today} {...input('paid_on')}/></Field>
 </div>
 <Field label="Note"><textarea rows={2} maxLength={500} {...input('notes')}/></Field>
 <p className="hint">Recording this payment moves the next reminder to {dayLabel(advanceDue(s))}.</p>
 <Submit action={action} secondary={<button type="button" className="button secondary" disabled={action.busy} onClick={()=>update('skip')}>Skip this time</button>}>Record payment</Submit>
 <button type="button" className="text-link op-negative" disabled={action.busy} onClick={()=>update('stop')}>Stop recurring expense</button>
 </form></Dialog>
}
function Costs({ledger:{expenses,budget,schedule},month,move,today,updating}){
 const {route}=usePractice()
 const [,mode,rid]=route.split('/')
 const [editor,open]=useState(null)
 const [query,search]=useState('')
 const [filter,choose]=useState('all')
 const paidExpenses=expenses.filter(s=>!s.voided)
 const spent=paidExpenses.filter(s=>s.category==='marketing').reduce(add,0)
 const over=budget&&spent>budget.amount_cents
 const left=budget&&Math.abs(budget.amount_cents-spent)
 const due=schedule.filter(r=>r.next_due<=today)
 const selected=mode==='due'&&schedule.find(s=>s.id===rid)
 const close=()=>{open(null);if(rid)go('/expenses/due')}
 const recurring=mode==='due'
 const list=expenses.filter(e=>[e.title,e.vendor,categories[e.category]].join(' ').toLowerCase().includes(query.trim().toLowerCase())&&(filter==='all'||filter==='voided'&&e.voided||!e.voided&&filter===e.category))
 const paid=day=>{move(day.slice(0,7)+'-01');go('/expenses')}
 return <div className="stack operations">
 <PageTitle actions={<button className="button primary" onClick={()=>open('new')}><Plus size={17}/>Add expense</button>} description="Spending and upcoming costs, USD">Expenses</PageTitle>
 <div className="op-toolbar">
 <Choice label="Expense view" items={[['paid','Expenses'],['due',due.length?'Recurring, '+due.length+' due':'Recurring']]} value={recurring?'due':'paid'} onChange={value=>go('/expenses'+(value==='due'?'/due':''))}/>
 {!recurring&&<div className="op-month">
 <IconButton label="Previous month" onClick={()=>move(shiftMonth(month,-1))}><ChevronLeft size={18}/></IconButton>
 <span>{monthTitle(month)}</span>
 <IconButton label="Next month" onClick={()=>move(shiftMonth(month,1))}><ChevronRight size={18}/></IconButton>
 </div>}
 </div>
 <div className="expense-period" aria-busy={updating} inert={updating}>
 <SlidingPanel  contentClass="stack" value={recurring?'due':'paid'} order={['paid','due']} select={value=>go('/expenses'+(value==='due'?'/due':''))}>{current=>{
 const recurring=current==='due'
 return <>

 {recurring?<section className="sheet rows">
 {schedule.length?schedule.map(r=><Row key={r.id} icon={r.next_due<=today?CalendarClock:Repeat2} title={r.title} sub={[cadences[r.cadence],r.vendor,'Due '+dayLabel(r.next_due)].filter(Boolean).join(', ')} onClick={()=>open({rule:r})}><span className={r.next_due<=today?'op-alert':''}>{usd(r.amount_cents)}</span></Row>):<Empty icon={Repeat2} title="No recurring expenses">Add a recurring expense for rent, utilities or subscriptions. You can confirm the actual cost each time.</Empty>}
 </section>:<>
 <div className="sheet op-cost-summary">
 <span><small>Paid in {monthTitle(month)}</small><strong key={month}>{usd(paidExpenses.reduce(add,0))}</strong><small>{paidExpenses.length} recorded</small></span>
 <button onClick={()=>open('budget')} className="op-plan">
 <small>Marketing {budget?'budget':''}<Pencil size={13}/></small>
 <strong>{usd(spent)}{budget&&<span> / {usd(budget.amount_cents)}</span>}</strong>
 {budget?<><span className="op-meter"><span style={{width:Math.min(100,spent*100/Math.max(1,budget.amount_cents))+'%'}}/></span><small className={over?'op-alert':''}>{usd(left)} {over?'over budget':'left'}</small></>:<small>Set a budget <ArrowRight size={14}/></small>}
 </button>
 </div>
 <div className="op-toolbar op-search-costs">
 <input className="pm-search" aria-label="Search expenses" placeholder="Expense or vendor" type="search" value={query} onChange={e=>search(e.target.value)}/>
 <div className="op-filter"><Select value={filter} onChange={e=>choose(e.target.value)} aria-label="Filter category"><option value="all">All categories</option>{options(categories)}<option value="voided">Voided</option></Select></div>
 </div>
 <section className="sheet rows">
 {list.length?list.map(e=><Row key={e.id} title={e.title} sub={[formatDate(e.paid_on,{month:'short'}),categories[e.category],e.vendor,methodLabels[e.method],e.rule_id?'Recurring':e.movement_id?'Inventory':''].filter(Boolean).join(', ')} onClick={()=>open({expense:e})}>
 <span className="op-cost">{e.voided&&<small>Voided</small>} {usd(e.amount_cents)}</span></Row>):<Empty icon={ReceiptText} title={expenses.length?'No matches':'No expenses this month'}>{expenses.length?'Try another search or category.':'Record a payment or add the cost of an item in Inventory.'}</Empty>}
 </section>
 </>}

 </>}}</SlidingPanel>
 </div>
 {editor==='budget'?<Budget budget={budget} month={month} spent={spent} close={close}/>:selected||editor?.rule?<Due rule={selected||editor.rule} today={today} close={close} paid={paid}/>:editor?<ExpenseEditor record={editor.expense} today={today} paid={paid} close={close}/>:rid&&<Warning error="This reminder is no longer active."/>}
 </div>
}
export default function Expenses(){
 const {practice,now,revision,route}=usePractice()
 const today=dateKey(now,practice.zone)
 const initial=route.split('/')[1]==='month'?route.split('/')[2]:''
 const [month,move]=useState(/^\d{4}-(0[1-9]|1[0-2])-01$/.test(initial)?initial:today.slice(0,7)+'-01')
 const state=usePeriodResource('/costs','month='+month,revision)
 const shown=state.previous?state.path.split('month=')[1]:month
 return <Result state={state} label="Checking expenses">{ledger=><Costs ledger={ledger} month={shown} move={move} today={today} updating={state.previous}/>}</Result>
}
