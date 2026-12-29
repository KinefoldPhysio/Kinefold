import {useChartEntrance} from './useChartEntrance'
import SlidingPanel from '../components/SlidingPanel'
import {useState,Suspense,lazy} from 'react'
import {Activity,ChevronDown,FilePenLine} from 'lucide-react'
import {patientProgress} from '../lib/patient-progress'
import {dayLabel} from '../lib/practice'
import {paymentLabel,usd} from '../lib/revenue'
import {recordLink} from '../lib/visits'
import {Choice,Row} from './Common'
import {Empty,Field} from '../components/UI'
import Loading from '../components/Loading'
import Select from '../components/Select'
import './visits.css'

const Compare=lazy(()=>import('../components/Recovery').then(m=>({default:m.RecoveryComparison})))

function PainTrend({scored}){
 if(scored.length<2)return null
 return <PainChart scored={scored}/>
}
function PainChart({scored}){
 const chart=useChartEntrance()
 const recent=scored.slice(-18)
 const x=i=>24+i*362/(recent.length-1)
 const y=v=>112-9.6*v
 return <figure ref={chart} className="pain-trend">
 <figcaption>Recorded pain, {recent.length} visits</figcaption>
 <svg viewBox="0 0 410 133" role="img" aria-label={'Pain scores out of ten, in visit order. '+recent.map(v=>v.pain_score).join(', ')}>
 {[0,5,10].map(v=><g key={v}><line x1="24" y1={y(v)} x2="395" y2={y(v)} stroke="var(--pm-rule)"/><text x="1" y={y(v)+4} fill="var(--pm-dim)" fontSize="11">{v}</text></g>)}
 <polyline pathLength="1" fill="none" stroke="var(--pm-brand)" strokeWidth="2" strokeLinejoin="round" points={recent.map((v,i)=>x(i)+','+y(v.pain_score)).join(' ')}/>
 {recent.map((v,i)=><circle key={v.id} style={{animationDelay:(70+i*300/(recent.length-1))+'ms'}} cx={x(i)} cy={y(v.pain_score)} r="4" fill="var(--pm-paper)" stroke="var(--pm-brand)" strokeWidth="2"><title>{dayLabel(v.session_date)+', '+v.pain_score+'/10'}</title></circle>)}
 </svg>
 <div><small>{dayLabel(recent[0].session_date)}</small><small>{dayLabel(recent.at(-1).session_date)}</small></div>
 </figure>
}
function CompareVisits({sessions}){
 const {chronological,scored}=patientProgress(sessions)
 const [from,choose]=useState('')
 const [to,select]=useState('')
 const first=chronological.find(v=>v.id===from)||chronological[0]
 const last=chronological.find(v=>v.id===to)||chronological.at(-1)
 const step=chronological.indexOf(last)>chronological.indexOf(first)
 return <div className="stack">
 <PainTrend scored={scored}/>
 {sessions.length>1&&<section className="stack">
 <div className="paired comparison-dates">
 {[[first,choose,'Earlier visit'],[last,select,'Later visit']].map(([v,fn,label])=><Field label={label} key={label}><Select value={v.id} onChange={e=>fn(e.target.value)}>{chronological.map((s,i)=><option value={s.id} key={s.id}>{(i+1)+', '+dayLabel(s.session_date)}</option>)}</Select></Field>)}
 </div>
 {step?<Suspense fallback={<Loading compact label="Comparing findings"/>}><Compare a={first} b={last}/></Suspense>:<p className="hint">Choose two different visits in date order.</p>}
 </section>}
 <div>{sessions.map(s=><details key={s.id} className="response-review" open={s.id===last?.id||undefined}>
 <summary>{dayLabel(s.session_date)}, {s.pain_score!=null?'Pain '+s.pain_score+'/10':'No score'} <ChevronDown size={17}/></summary>
 <dl className="record-fields">{[['Assessment',s.assessment],['Pain management',s.pain_management],['Progress and response',s.progress],['Next session plan',s.plan]].map(([label,value])=>value&&<div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
 <a href={'#'+recordLink(s)} className="back-action">Full visit</a>
 </details>)}</div>
 </div>
}
export default function PatientVisits({visits}){
 const [tab,select]=useState('history')
 const sessions=visits.filter(s=>s.status==='complete')
 const drafts=visits.filter(s=>s.status==='draft')
 const {baseline,latest,change}=patientProgress(sessions)
 return <section className="sheet stack patient-visits">
 <h2>Visits and progress</h2>
 <div className="progress-metrics">
 <div><strong>{sessions.length}</strong><small>Completed</small></div>
 <div><strong>{baseline?baseline.pain_score+'/10':'Not recorded'}</strong><small>Initial pain</small></div>
 <div><strong>{latest?latest.pain_score+'/10':'Not recorded'}</strong><small>Latest pain</small></div>
 <div><strong>{change==null?'Not recorded':(change>0?'+':'')+change}</strong><small>Change</small></div>
 </div>
 <Choice label="Patient record" items={[['history','Session history'],['progress','Assessment & pain']]} value={tab} onChange={select}/>
 {!!drafts.length&&<div>{drafts.map(s=><Row icon={FilePenLine} key={s.id} title={dayLabel(s.session_date)} sub="Unfinished note" href={'#'+recordLink(s)}/>)}</div>}
 <SlidingPanel  value={tab} order={['history','progress']} select={select}>{current=>{
 const tab=current
 return <>

 {!sessions.length?<Empty icon={Activity} title="No completed visits yet">Record a visit to track findings, response and pain over time.</Empty>:tab==='history'?
 <div>{sessions.map(s=><Row key={s.id} title={dayLabel(s.session_date)} sub={[s.pain_score!=null?'Pain '+s.pain_score+'/10':'',s.treatment.slice(0,100)+(s.treatment.length>100?'…':'')].filter(Boolean).join(', ')} href={'#'+recordLink(s)}>{s.amount_cents!=null&&<small>{usd(s.amount_cents)}<br/>{paymentLabel(s)}</small>}</Row>)}</div>:<CompareVisits sessions={sessions}/>}

 </>}}</SlidingPanel>
 </section>
}
