import {useChartEntrance} from './useChartEntrance'
import {useState} from 'react'
import {ChevronRight,ChevronLeft} from 'lucide-react'
import {IconButton} from '../components/UI'
import {formatDate} from '../lib/dates'
import {usd} from '../lib/revenue'
import {dateRange,seriesFor} from '../lib/reporting'

const number=n=>n.toLocaleString('en-US')
const series={
 activity:{name:'Appointments',keys:[['Scheduled','visits'],['Completed','done']]},
 clinical:{name:'Documentation',keys:[['Complete','documented'],['Draft or missing','gap']]},
 finance:{name:'Cash movement',keys:[['Income','income'],['Expenses','expenses']]}
}
const tick=(p,unit)=>formatDate(p.start,unit==='month'?{month:'short',day:undefined}:{month:'short'})
export default function ReportChart({section,report}){
 const chart=useChartEntrance()
 const {points,unit}=seriesFor(report.daily)
 const range=report.start+'/'+report.end+'/'+(report.practitioner||'')
 const [cursor,point]=useState(null)
 const position=cursor?.range===range?cursor.index:null
 const set=index=>point({range,index})
 const recent=points.findLastIndex(p=>section==='finance'?p.receipts||p.expenses||p.rental:section==='activity'?p.visits:p.documented||p.missing||p.incomplete)
 const selected=Math.min(position??Math.max(0,recent),points.length-1)
 const finance=section==='finance'
 const {name,keys}=finance&&report.practitioner?{name:'Receipts',keys:[['Patient payments','receipts']]}:series[section]
 const format=finance?usd:number
 for(const p of points){
  p.income=p.receipts+p.rental
  p.gap=p.incomplete+p.missing
 }
 const peak=Math.max(1,...points.flatMap(p=>keys.map(([,k])=>p[k])))
 const hasValues=points.some(p=>keys.some(([,k])=>p[k]>0))
 const chosen=points[selected]
 const change=(offset)=>set(Math.max(0,Math.min(points.length-1,selected+offset)))
 const description=p=>dateRange(p)+'. '+keys.map(([label,k])=>label+' '+format(p[k])).join(', ')
 const onKey=e=>{
  const keys={ArrowRight:1,ArrowUp:1,ArrowDown:-1,ArrowLeft:-1,Home:-points.length,End:points.length}
  if(Object.hasOwn(keys,e.key)){e.preventDefault();change(keys[e.key])}
 }
 return <figure ref={chart} className="trend" aria-label={name+' by '+unit}>
 <figcaption className="report-heading">
 <h2>{name} by {unit}</h2>
 <span className="trend-index">{hasValues?'Peak '+format(peak):'No recorded activity'}</span>
 </figcaption>
 <div className="trend-keys chart-legend">{keys.map(([name,k])=><span key={k}><i/>{name}</span>)}</div>
 <div className="trend-grid" role="slider" aria-label={'Review '+name.toLowerCase()} aria-valuemin={1} aria-valuemax={points.length}
 aria-valuenow={selected+1} aria-valuetext={description(chosen)} tabIndex={0} onKeyDown={onKey}>
 {points.map((p,index)=><div aria-hidden="true" key={index} style={{'--step':Math.min(10,index)}} className={'trend-column'+(selected===index?' chosen':'')}
 onMouseEnter={()=>set(index)} onClick={()=>set(index)}>
 {keys.map(([,k])=><span key={k} style={{height:p[k]/peak*100+'%'}}/>)}
 </div>)}
 </div>
 <div className="trend-dates"><small>{tick(points[0],unit)}</small>{points.length>5&&<small>{tick(points[Math.floor(points.length/2)],unit)}</small>}{points.length>1&&<small>{tick(points.at(-1),unit)}</small>}</div>
 <div className="trend-detail">
 {points.length>1&&<IconButton label="Earlier point" onClick={()=>change(-1)} disabled={!selected}><ChevronLeft size={16}/></IconButton>}
 <div>
 <strong>{dateRange(chosen)}</strong>
 <div className="trend-keys">{keys.map(([text,k])=><span key={k}><i/>{text} <b className="rep-figure" key={format(chosen[k])}>{format(chosen[k])}</b></span>)}</div>
 </div>
 {points.length>1&&<IconButton label="Later point" onClick={()=>change(1)} disabled={selected===points.length-1}><ChevronRight size={16}/></IconButton>}
 </div>
 </figure>
}
