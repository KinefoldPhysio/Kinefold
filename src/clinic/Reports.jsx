import DatePicker from '../components/DatePicker'
import {useState,useRef} from 'react'
import {SlidersHorizontal,ArrowLeft,ArrowRight,Download,Printer,Table2} from 'lucide-react'
import {Field,Dialog,IconButton} from '../components/UI'
import Select from '../components/Select'
import {dateKey,formatDate} from '../lib/dates'
import {movePeriod} from '../lib/schedule'
import {reportCsv,reportDates,dateRange,reportTitles} from '../lib/reporting'
import {printPaper} from '../platform/print'
import {native,shareTextFile} from '../platform/runtime'
import {usePractice,useAction,usePeriodResource,go} from './context'
import {Choice,PageTitle,Result,Warning} from './Common'
import {ActivityReport,ClinicalReport,FinanceReport} from './ReportSections'
import './reports.css'

const screens={activity:ActivityReport,clinical:ClinicalReport,finance:FinanceReport}
function DownloadReport({report:r,section,close,scope}){
 const action=useAction()
 const paper=useRef(null)
 const {practice}=usePractice()
 const [columns,...rows]=native?reportCsv(r,section).trim().split('\r\n').map(line=>line.split(',')):[]
 async function exportDaily(){
  if(await action.run(async()=>{
   const text=reportCsv(r,section)
   const file=new Blob([text],{type:'text/csv;charset=utf-8;'})
   const filename='kinefold-'+section+'-'+r.start+'-'+r.end+'.csv'
   if(native)return shareTextFile(file,filename,'Daily totals')
   const a=document.createElement('a')
   const url=URL.createObjectURL(file)
   a.href=url
   a.download=filename
   document.body.appendChild(a)
   a.click()
   a.remove()
   window.setTimeout(()=>URL.revokeObjectURL(url),3000)
  },null,false))close()
 }
 function print(){
  if(native)return action.run(()=>printPaper(paper.current,'report'),null,false)
  close()
  requestAnimationFrame(()=>requestAnimationFrame(()=>window.print()))
 }
 return <Dialog title="Export report" subtitle={reportTitles[section]+', '+dateRange(r)} onClose={close}>
 <div className="stack">
 <p className="hint">The CSV contains daily totals without patient names or notes. Keep exported reports in a secure location.</p>
 <div className="actions">
 <button onClick={exportDaily} className="button primary" disabled={action.busy}><Table2 size={17}/>{native?'Share daily CSV':'Download daily CSV'}</button>
 <button onClick={print} className="button secondary" disabled={action.busy}><Printer size={17}/>{native?'Print daily totals':'Print or save PDF'}</button>
 {native&&<section className="pm-paper paper-report" hidden ref={paper}>
  <header><span className="paper-brand">Kinefold</span><h1>{practice.name}</h1><p>{scope}, {practice.zone}</p></header>
  <h2>{reportTitles[section]}, Daily totals</h2><p>{dateRange(r)}{r.partial?', Period to date':''}</p>
  <table><thead><tr>{columns.map(c=><th key={c}>{c}</th>)}</tr></thead>
  <tbody>{rows.map(row=><tr key={row[0]}>{row.map((cell,i)=><td key={i}>{cell||'Not recorded'}</td>)}</tr>)}</tbody></table>
  <p>Not recorded means the source data was unavailable.</p>
 </section>}
 </div>
 <Warning error={action.error}/>
 </div></Dialog>
}
function ReportPanel({report,section,practitioner,change,exporting,close}){
 const {practice,rights,team}=usePractice()
 const View=screens[section]
 const title=reportTitles[section]
 const current=team.find(p=>p.id===report.practitioner)
 const scope=current?.name||'All practitioners'
 return <>
 <header className="report-print"><span className="paper-brand">Kinefold</span>
 <h1>{practice.name}</h1><h2>{title}, {scope}</h2>
 <p>{practice.zone}, Prepared {formatDate(report.today,{year:'numeric'})}</p>
 </header>
 <p className="rep-comparison">
 {practitioner&&rights.desk&&<b className="rep-filter-name">{scope}, </b>} {report.partial?'Period to date':'Selected period'}, {dateRange(report)} <span>compared with {dateRange(report.previous)}</span>
 </p>
 <View report={report} filter={rights.desk&&!practitioner?change:null}/>
 {exporting&&<DownloadReport section={section} report={report} scope={scope} close={close}/>}
 </>
}
export default function Reports(){
 const {rights,practice,now,team,route,revision}=usePractice()
 const today=dateKey(now,practice.zone)
 const [period,setPeriod]=useState('month')
 const [anchor,move]=useState(today)
 const [practitioner,change]=useState('')
 const [custom,dates]=useState({from:today.slice(0,7)+'-01',to:today})
 const [exporting,open]=useState(false)
 const [expanded,toggle]=useState(false)
 const sections=Object.entries(reportTitles).filter(([id])=>id==='activity'||(id==='clinical'?rights.clinical:rights.admin))
 const section=sections.find(([k])=>k===route.split('/')[1])?.[0]||'activity'
 const filters={period,...(period==='custom'?custom:{anchor}),...(practitioner?{practitioner}:{})}
 const range=reportDates(filters,today)
 const data=usePeriodResource('/reports',range.error?null:new URLSearchParams(filters),revision)
 const shiftAmount=amount=>movePeriod(range.start,period,amount)
 const updatePeriod=value=>{
  if(value===period)return
  if(value==='custom'&&!range.error)dates({from:range.start,to:range.end})
  else move(today)
  setPeriod(value)
 }
 const label=range.error?'Choose dates':period==='month'?formatDate(range.start,{day:undefined,year:'numeric'}):dateRange(range)
 return <div className={'stack pm-reports'+(expanded?' rep-expanded':'')}>
 <PageTitle actions={<><button className="button secondary report-filter-toggle" aria-expanded={expanded} onClick={()=>toggle(!expanded)}><SlidersHorizontal size={16}/>{expanded?'Done':'Filters'}</button><button onClick={()=>open(true)} className="button secondary" disabled={data.loading||!data.value||!!data.error||!!range.error}><Download size={16}/>Export</button></>}>Reports</PageTitle>
 <div className="report-controls">
 {sections.length>1&&<Choice label="Report type" items={sections} value={section} onChange={s=>go('/reports/'+s)}/>}
 {rights.desk&&<div className="rep-select">
 <Select aria-label="Report practitioner" value={practitioner} onChange={e=>change(e.target.value)}><option value="">All practitioners</option>
 {team.filter(p=>p.job!=='secretary').map(m=><option key={m.id} value={m.id}>{m.name}{m.suspended?' (inactive)':''}</option>)}
 </Select>
 </div>}
 </div>
 <div className="rep-filter">
 <Choice label="Report period" items={[['day','Day'],['week','Week'],['month','Month'],['custom','Custom']]} value={period} onChange={updatePeriod}/>
 {period==='custom'?<div className="rep-dates">
 <Field label="Start date"><DatePicker required caption="Start date" min="1900-01-01" max={today} value={custom.from} onChange={e=>dates({...custom,from:e.target.value})}/></Field>
 <Field label="End date"><DatePicker required caption="End date" min={custom.from} max={today} value={custom.to} onChange={e=>dates({...custom,to:e.target.value})}/></Field>
 </div>:<div className="rep-arrows">
 <IconButton label="Previous period" disabled={range.start<='1900-01-01'} onClick={()=>move(shiftAmount(-1))}><ArrowLeft size={17}/></IconButton>
 <button className="rep-jump" title="Go to current period" onClick={()=>move(today)}>{label}</button>
 <IconButton label="Next period" disabled={range.error||range.end>=today} onClick={()=>move(shiftAmount(1))}><ArrowRight size={17}/></IconButton>
 </div>}
 </div>
 {range.error?<Warning error={range.error}/>:<Result label="Preparing report" state={data}>{report=><div className="stack rep-results" aria-busy={data.previous} inert={data.previous}>
 <ReportPanel report={report} section={section} practitioner={report.practitioner} change={change} exporting={exporting&&!data.previous} close={()=>open(false)}/></div>}</Result>}
 </div>
}
