import {useChartEntrance} from './useChartEntrance'
import {ArrowUpRight,ChevronDown} from 'lucide-react'
import {days} from '../lib/roles'
import {hours,percent,rate} from '../lib/reporting'
import {usd} from '../lib/revenue'
import {methodLabels} from '../lib/visits'
import {categories} from '../lib/operations'
import {usePractice} from './context'
import ReportChart from './ReportChart'

const count=n=>n==null?'Not available':n.toLocaleString('en-US')
const display=(n,format)=>n==null?'Not available':format(n)
const openRange=(route,r)=>'#/'+route+'/'+r.start+'/'+r.end+(r.practitioner?'/'+r.practitioner:'')
function Figure({value}){
 return <span className="rep-figure" key={value}>{value}</span>
}
function Stats({rows}){
 return <dl className="rep-stats">{rows.map(([label,n,previous,format=count,sub])=><div key={label}>
 <dt>{label}</dt><dd><Figure value={display(n,format)}/>
 <small><Figure value={sub||('Prior '+display(previous,format))}/></small></dd>
 </div>)}</dl>
}
function line(label,amount,description){
 return <div className="rep-line" key={label}><span>{label}{description&&<small>{description}</small>}</span><strong><Figure value={amount}/></strong></div>
}
function LabeledList({title,empty,rows,labels=null,select=null}){
 const chart=useChartEntrance()
 const peak=Math.max(1,...rows.map(r=>r.total))
 return <section ref={chart} className="sheet report-block">
 <h2>{title}</h2>
 {!rows.length?<p className="hint">{empty}</p>:rows.map(({name,total,id})=>{
  const T=select?'button':'div'
  return <T className="rep-category" key={id||name} {...(select?{onClick:()=>select(id)}:{})}>
   <span><span>{labels&&Object.hasOwn(labels,name)?labels[name]:name}</span><b><Figure value={usd(total)}/></b></span>
   <span className="rep-scale"><span style={{width:Math.max(0,total/peak*100)+'%'}}/></span>
  </T>
 })}
 </section>
}
function Action({href,children}){
 return <a href={href} className="report-link">{children}<ArrowUpRight size={15}/></a>
}
function Guide({children}){
 return <details className="rep-guide">
 <summary>How these figures are calculated <ChevronDown size={16}/></summary>
 <div>{children}</div>
 </details>
}
function ClinicNotes({current:a,previous:p}){
 const gap=a.visits>=5&&a.byDay.filter(d=>d.dates>=3&&d.utilization!=null&&d.capacity>=360&&d.utilization<35).sort((l,r)=>l.utilization-r.utilization)[0]
 const rise=a.resolved>=5&&p.resolved>=5&&a.cancellations>=p.cancellations+10
 if(!a.visits)return <div className="rep-observe"><p>No patient appointments in this period. Check your dates or <Action href="#/calendar">open the calendar</Action></p></div>
 if(!rise&&!gap&&!a.overdue)return null
 return <div className="rep-observe"><h3>Worth a look</h3>
 {a.overdue>0&&<p>{a.overdue} past {a.overdue===1?'appointment still needs':'appointments still need'} an attendance status. <Action href="#/day">My Day</Action></p>}
 {rise&&<p>Cancellations rose from {percent(p.cancellations)} of {p.resolved} resolved appointments to {percent(a.cancellations)} of {a.resolved}. <Action href="#/messages">Check confirmations</Action></p>}
 {gap&&<p>{days[gap.index]}s used {percent(gap.utilization)} of {hours(gap.capacity)} available across {gap.dates} dates. Consider offering this time for follow-ups.</p>}
 </div>
}
function TeamTable({rows,clinical=false,select=null}){
 if(!rows.length)return <p className="hint">There are no records for these dates.</p>
 return <div className="rep-table">
 <div className="rep-table-head">{(clinical?['Practitioner','Complete','Drafts','Missing']:['Practitioner','Visits','Time','Use']).map(h=><small key={h}>{h}</small>)}</div>
 {rows.map(s=>{
   const T=select?'button':'div'
   return <T key={s.id} {...(select?{onClick:()=>select(s.id)}:{})}>
   <span>{select&&<span className="visually-hidden">Filter by </span>}{s.name}</span>
   {clinical?<><span>{s.signed}</span><span>{s.drafts}</span><span>{s.missing}</span></>:<>
   <span>{s.visits}</span><span>{hours(s.used)}</span><span>{percent(s.utilization)}</span></>}
   </T>
 })}
 </div>
}
export function ActivityReport({report:r,filter}){
 const a=r.activity,p=r.previous.activity
 return <div className="stack report-body">
 <section className="sheet rep-top">
 <Stats rows={[
 ['Appointments',a.visits,p.visits],
 ['Completed',a.done,p.done],
 ['Completion',a.completion,p.completion,percent],
 ['Time booked',a.utilization,p.utilization,percent]]}/>
 <div className="rep-split">
 <ReportChart report={r} section="activity"/>
 <section className="rep-aside">
 <h2>Attendance</h2>
 {line('Completed',percent(a.completion),a.done+(a.done===1?' visit':' visits'))}
 {line('Cancelled',percent(a.cancellations),a.cancelled+', Prior '+percent(p.cancellations))}
 {line('No-show',percent(a.missed),a.noShow+', Prior '+percent(p.missed))}
 {line('Still open',a.open)}
 <Action href={'#/calendar/'+r.start}>Open calendar</Action>
 </section>
 </div>
 <ClinicNotes current={a} previous={p}/>
 </section>
 <div className="rep-pair">
 <section className="sheet report-block">
 <h2>Patient return</h2>
 {line('New patients',a.initial,'First completed appointment')}
 {line('Returning patients',a.returning,'Previously attended')}
 {line('Return from prior period',percent(a.retention),a.prior?a.retained+' of '+a.prior+' returned':'No earlier attendances')}
 <p className="hint">Based on attended appointments. A patient counts once per period.</p>
 </section>
 <section className="sheet report-block">
 <h2>Practitioner workload</h2>
 <TeamTable rows={a.staff} select={filter}/>
 <p className="hint">{a.invalid?'Some bookings fall outside current capacity. The affected percentages are unavailable.':'Estimated from current working hours less blocked time. '+hours(a.used)+' booked'+(a.capacity?' of '+hours(a.capacity)+' available.':'.')}</p>
 </section>
 </div>
 <Guide>
 <p>Scheduled volume counts patient appointments, including cancellations. Blocked time and external overlays are excluded. Completion, cancellation and no-show rates use only the {a.resolved} appointments with final attendance recorded.</p>
 <p>Utilization uses scheduled duration excluding cancellations and no-shows. Working hours reflect today’s settings. Past schedule changes and staff departures can affect this estimate.</p>
 <p>Patient return compares distinct people with a completed appointment in both periods. When filtered, new and returning patients refer to this practitioner. Standalone notes do not count as appointments.</p>
 </Guide>
 </div>
}
export function ClinicalReport({report:r,filter}){
 const {member}=usePractice()
 const c=r.clinical,p=r.previous.clinical,o=c.outcomes
 const personal=!r.practitioner||member.id===r.practitioner
 const mine=c.practitioners.find(item=>item.id===member.id)
 return <div className="stack report-body">
 <section className="sheet rep-top">
 <Stats rows={[
 ['Notes complete',c.signed,p.signed],
 ['Completion',c.coverage,p.coverage,percent],
 ['Linked drafts',c.drafts,p.drafts],
 ['Missing',c.missing,p.missing]]}/>
 <div className="rep-split">
 <ReportChart report={r} section="clinical"/>
 <section className="rep-aside">
 <h2>Documentation</h2>
 <p className="hint">{c.completed?c.signed+' of '+c.completed+' attended appointments have a completed note.':'No completed appointments in scope.'}</p>
 <TeamTable rows={c.practitioners} clinical select={filter}/>
 {personal&&mine?.missing>0&&<Action href={openRange('visits/pending',r)}>My missing notes</Action>}
 {personal&&(mine?.drafts>0||c.standaloneDrafts>0)&&<Action href={openRange('visits/drafts',r)}>Review drafts</Action>}
 </section>
 </div>
 {c.followup>0&&<div className="rep-observe"><p>{c.followup} {c.followup===1?'patient has':'patients have'} a follow-up due now without a future appointment. <Action href="#/day">My Day</Action></p></div>}
 </section>
 <div className="rep-pair">
 <section className="sheet report-block">
 <h2>Patients in your care</h2>
 <p className="hint">Limited to clinical records you can open.</p>
 {line('Visits per patient',count(c.frequency),c.sessions+' visits, '+c.patients+' patients')}
 {line('Standalone notes',o?.standalone||0,c.standaloneDrafts+' additional drafts')}
 {line('Measurements recorded',o?.measures||0)}
 <Action href={openRange('visits/complete',r)}>Review visits</Action>
 </section>
 <section className="sheet report-block">
 <h2>Recorded outcomes</h2>
 {o?.paired?<><div className="rep-pain">
 <strong>{o.initial} → {o.latest}</strong><span>Mean pain score / 10</span></div>
 <p className="hint">First and latest scores across {o.paired} {o.paired===1?'patient':'patients'} with readings on different days.</p>
 {line('Lower, Unchanged, Higher',[o.lower,o.paired-o.lower-o.higher,o.higher].join(', '))}</>:<p className="hint">Pain comparisons need scores recorded on at least two dates for the same patient.</p>}
 {line('Reported adherence',percent(o?.adherence),o?.reporting?o.reporting+' patients reporting':'No self-reported values')}
 <Action href="#/patients">Patient progress</Action>
 </section>
 </div>
 <Guide>
 <p>Completion is the percentage of completed appointments with a completed visit note. A draft is counted separately from a missing note. Clinic administrators can see team counts without being able to read unassigned notes.</p>
 <p>Visits per patient includes standalone completed notes. Clinical outcomes and adherence use available measurements from completed records you can access. Each patient contributes one paired pain change and one average adherence value at most. These observations alone cannot establish treatment effectiveness.</p>
 </Guide>
 </div>
}
export function FinanceReport({report:r,filter}){
 const f=r.finance,p=r.previous.finance,clinic=!r.practitioner
 const over=clinic&&f.budget!=null&&f.marketing>f.budget
 const rising=clinic&&p.expenses>0&&f.expenses>=p.expenses*1.25
 return <div className="stack report-body">
 <section className="sheet rep-top">
 <Stats rows={clinic?[
 ['Income',f.income,p.income,usd],['Expenses',f.expenses,p.expenses,usd],['Net cash',f.net,p.net,usd],['Outstanding',f.due,null,usd,'Current balance']]:[
 ['Collected',f.receipts,p.receipts,usd],['Billed',f.billed,p.billed,usd],['Outstanding',f.due,null,usd,'Current balance'],['Unpriced',f.unpriced,p.unpriced]]}/>
 <div className="rep-split">
 <ReportChart report={r} section="finance"/>
 <section className="rep-aside">
 <h2>Payments</h2>
 {line('Received',usd(f.receipts),'By collection date')}
 {clinic&&line('Room rent',usd(f.rental))}
 {line('Services priced',usd(f.billed),f.priced+' charges by service date')}
 {line('Still unpaid',usd(f.due),f.unpaid+(f.unpaid===1?' open balance':' open balances'))}
 <Action href={openRange('payments/pending',r)}>Outstanding payments</Action>
 </section>
 </div>
 {!f.priced&&!f.unpriced&&!f.receipts&&!f.rental&&!f.expenses&&<div className="rep-observe"><p>No services or cash activity recorded for this selection.</p></div>}
 {(f.unknown>0||f.undated>0||f.unpriced>0||over||rising)&&<div className="rep-observe">
 {f.unpriced>0&&<p>{f.unpriced} {f.unpriced===1?'service needs':'services need'} a price. <Action href={openRange('payments/new',r)}>Review charges</Action></p>}
 {f.unknown>0&&<p>{usd(f.unknown)} has no confirmed payment status and is excluded from outstanding and collected amounts. <Action href={openRange('payments/pending',r)}>Check status</Action></p>}
 {f.undated>0&&<p>{usd(f.undated)} received without a date is excluded from cash totals. <Action href={openRange('payments/all',r)}>Check dates</Action></p>}
 {over&&<p>Marketing is {usd(f.marketing-f.budget)} above this month’s budget.</p>}
 {rising&&<p>Paid expenses rose from {usd(p.expenses)} to {usd(f.expenses)}. {f.byCategory.length>0&&categories[f.byCategory[0].name]+' was the largest cost.'} <Action href="#/expenses">Review expenses</Action></p>}
 </div>}
 </section>
 <div className="rep-pair">
 <LabeledList title="Collections by service" rows={f.services} empty="No dated patient payments."/>
 {clinic?<LabeledList title="Collections by practitioner" rows={f.clinicians} empty="No dated patient payments." select={filter}/>:<LabeledList title="Payment methods" rows={f.methods} labels={{...methodLabels,unspecified:'Unspecified'}} empty="No dated payments."/>}
 </div>
 {clinic&&<div className="rep-pair">
 <LabeledList title="Paid expenses" rows={f.byCategory} labels={categories} empty="No paid expenses recorded."/>
 <section className="sheet report-block"><h2>Marketing spend</h2>
 {line('Paid in period',usd(f.marketing))}
 {f.budget==null?<p className="hint">Choose a month with a saved marketing budget for a comparison.</p>:<>
 {line('Monthly budget',usd(f.budget))}
 {line(over?'Over budget':'Remaining',usd(Math.abs(f.marketing-f.budget)),f.budget?percent(rate(f.marketing,f.budget))+' used':'Zero budget')}
 </>}
 <Action href={'#/expenses/month/'+r.start.slice(0,7)+'-01'}>Open expenses</Action></section>
 </div>}
 {clinic&&<div className="rep-pair">
 <LabeledList title="Patient payment methods" rows={f.methods} labels={{...methodLabels,unspecified:'Unspecified'}} empty="No dated payments."/>
 <section className="sheet report-block"><h2>Cash margin</h2>
 {line('Income after paid expenses',usd(f.net))}
 {line('Share of income remaining',percent(rate(f.net,f.income)),f.income?'Net cash divided by income':'No income recorded')}
 {line('Prior cash margin',percent(rate(p.net,p.income)))}
 </section></div>}
 <Guide>
 <p>All amounts are USD. Income includes patient receipts and confirmed rent on the date paid. Net cash subtracts paid expenses, including stock and servicing, excluding voids and unpaid reminders. Accounting profit and tax reporting require separate records.</p>
 <p>Service amounts and outstanding balances use service dates in the selected range and the latest payment status. A later collection can reduce a balance without changing earlier cash totals. Practitioner filters exclude clinic overhead and rental income.</p>
 </Guide>
 </div>
}
