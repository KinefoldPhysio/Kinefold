import DatePicker from '../components/DatePicker'
import SlidingPanel from '../components/SlidingPanel'
import {useState} from 'react'
import {ChevronLeft,ChevronRight,PackageOpen,Plus,Pencil,ArrowDownLeft,ArrowUpRight,History,Wrench} from 'lucide-react'
import {Dialog,Field,Empty} from '../components/UI'
import {useAction,usePractice,useResource,go} from './context'
import {PageTitle,Choice,Result,Submit,Warning,Row} from './Common'
import {bind,costValue} from '../lib/cost-fields'
import {PaidFields} from './CostFields'
import {stockStatus,reasons,nextBalance,stockLimit} from '../lib/operations'
import {dateKey} from '../lib/dates'
import {dayLabel} from '../lib/practice'
import {usd} from '../lib/revenue'
import './operations.css'

const pack=n=>n.quantity.toLocaleString('en-US')+' '+n.unit
/** @type {import('react').InputHTMLAttributes<HTMLInputElement>} */
const whole={type:'number',step:1,inputMode:'numeric',min:0,max:stockLimit,required:true}
const tags=s=>[s.location,s.lot].filter(Boolean).join(', ')
const optionalCost=v=>costValue(v.amount,true)?{amount_cents:costValue(v.amount),method:v.method}:null
const initDetails=s=>({name:s.name,location:s.location,supplier:s.supplier,lot:s.lot,reorder_at:s.reorder_at,expires_on:s.expires_on||null,service_due:s.service_due||null})
function ItemFields({item:s=null,today,close}){
 const [form,set]=useState(()=>({kind:s?.kind||'supply',unit:s?.unit||'units',quantity:'',reorder_at:0,recorded_on:today,method:'cash',...(s?initDetails(s):{})}))
 const input=bind(form,set)
 const equipment=(s?.kind||form.kind)==='equipment'
 const action=useAction()
 async function save(e){
  e.preventDefault()
  if(await action.run(()=>{
    const details={...initDetails(form),reorder_at:Number(form.reorder_at),expires_on:equipment?null:form.expires_on||null,service_due:equipment?form.service_due||null:null}
    if(s)return action.save('/stock/'+s.id,{method:'PATCH',body:{...details,version:s.version,archived:s.archived}})
    return action.save('/stock',{method:'POST',body:{...details,unit:form.unit,kind:form.kind,quantity:Number(form.quantity),recorded_on:form.recorded_on,cost:Number(form.quantity)>0?optionalCost(form):null}})
  },s?'Item updated':'Item added'))close()
 }
 return <form className="stack" onSubmit={save}>
 {!s&&<Choice label="Item type" value={form.kind} items={[['supply','Supplies'],['equipment','Equipment']]} onChange={kind=>set({...form,kind})}/>}
 <Field label="Item name"><input {...input('name')} required maxLength={120} placeholder={equipment?'e.g. Treatment table':'e.g. Kinesiology tape'}/></Field>
 <div className="op-fields">
 {!s&&<>
 <Field label="Opening quantity"><input {...whole} {...input('quantity')}/></Field>
 <Field label="Unit"><input {...input('unit')} maxLength={24} required placeholder="rolls, boxes…"/></Field>
 </>}
 <Field label="Alert at or below"><input {...whole} {...input('reorder_at')}/></Field>
 {equipment?<Field label="Service due"><DatePicker caption="Service due" {...input('service_due')}/></Field>:<Field label="Expiry date"><DatePicker caption="Expiry date" {...input('expires_on')}/></Field>}
 <Field label="Storage location"><input maxLength={80} {...input('location')}/></Field>
 <Field label={equipment?'Asset number':'Lot number'}><input maxLength={80} {...input('lot')}/></Field>
 <Field label="Supplier"><input maxLength={120} {...input('supplier')}/></Field>
 {!s&&<Field label="Opening date"><DatePicker caption="Opening date" max={today} required {...input('recorded_on')}/></Field>}
 {!s&&Number(form.quantity)>0&&<PaidFields optional value={form} set={set}/>}
 </div>
 <Submit action={action}>{s?'Save details':'Add item'}</Submit>
 </form>
}

function Movement({item:s,reason,today,close}){
 const [form,set]=useState({units:reason==='count'?'':'1',recorded_on:today,notes:'',amount:'',method:'cash',next_service:''})
 const action=useAction(),input=bind(form,set)
 const service=reason==='maintenance',receiving=reason==='received',count=reason==='count'
 const result=service?s.quantity:form.units===''?null:nextBalance(s.quantity,reason,Number(form.units))
 async function save(e){
  e.preventDefault()
  if(await action.run(()=>{
    if(result==null)throw new Error('Check the available quantity.')
    return action.save('/stock/'+s.id+'/moves',{method:'POST',body:{
      action:reason,version:s.version,amount:service?0:Number(form.units),recorded_on:form.recorded_on,
      next_service:form.next_service||null,notes:form.notes,cost:service||receiving?optionalCost(form):null}})
  },service?'Service recorded':'Stock updated'))close()
 }
 return <form className="stack" onSubmit={save}>
 <div className="op-fields">
 {!service&&<Field label={count?'New count':'Quantity'}><input {...whole} {...input('units')} min={count?0:1} max={count||receiving?stockLimit:s.quantity}/></Field>}
 <Field label={service?'Serviced on':'Recorded on'}><DatePicker caption={service?'Serviced on':'Recorded on'} required max={today} {...input('recorded_on')}/></Field>
 {service&&<Field label="Next service"><DatePicker caption="Next service" {...input('next_service')}/></Field>}
 {!service&&<div className="op-wide op-balance" role="status">{result==null?'Check the quantity':pack(s)+' → '+pack({...s,quantity:result})}</div>}
 {(receiving||service)&&<PaidFields value={form} set={set} optional/>}
 </div>
 <Field label="Note"><textarea rows={2} maxLength={500} {...input('notes')}/></Field>
 <Submit action={action}>{service?'Record service':count?'Update count':'Save movement'}</Submit>
 </form>
}
function Journal({item:s}){
 const {team,revision}=usePractice()
 const state=useResource('/stock/'+s.id+'/moves',revision)
 return <Result label="Checking stock history" state={state}>{moves=><div className="rows">
 {moves.map(m=>{
  const detail=[dayLabel(m.recorded_on),team.find(x=>x.id===m.actor)?.name,m.notes,m.next_service?'Next service '+dayLabel(m.next_service):'',m.amount_cents?(m.voided?'Voided, ':'')+usd(m.amount_cents):''].filter(Boolean).join(', ')
  return <Row key={m.id} title={reasons[m.action]} sub={detail}><span>{m.previous+' → '+m.quantity}</span></Row>
 })}
 </div>}</Result>
}
function Detail({item,today,close}){
 const [s]=useState(item)
 const [mode,show]=useState('item')
 const action=useAction()
 const state=stockStatus(s,today)
 const expiry=s.expires_on?dayLabel(s.expires_on):null
 const service=s.service_due?dayLabel(s.service_due):null
 const title=mode==='edit'?'Edit item':mode==='log'?'Movement history':reasons[mode]
 async function archive(){
  if(!s.archived&&!confirm('Archive this item and keep its movement history?'))return
  if(await action.run(()=>action.save('/stock/'+s.id,{method:'PATCH',body:{...initDetails(s),archived:!s.archived,version:s.version}}),s.archived?'Item restored':'Item archived'))close()
 }
 return <Dialog key={mode} title={title||s.name} subtitle={title?s.name+', '+pack(s):tags(s)} onClose={close} onBack={mode==='item'?close:()=>show('item')} focusField={false}>
 {mode!=='item'&&<button className="text-link op-back" onClick={()=>show('item')}><ChevronLeft size={16}/>Back to item</button>}
 {mode==='item'?<div className="stack">
 {s.version!==item.version&&<Warning error="Stock changed while you were reviewing it. Close and reopen this item before editing."/>}
 <div className="op-info">
 <span><small>On hand</small><strong>{pack(s)}</strong></span>
 <span><small>Alert at</small><strong>{s.reorder_at}</strong></span>
 {(service||expiry)&&<span><small>{service?'Service due':'Expiry'}</small><strong>{service||expiry}</strong></span>}
 </div>
 {state.attention&&<p className="op-alert">{state.alerts.join(', ')}</p>}
 {s.supplier&&<p className="hint">Supplier, {s.supplier}</p>}
 {!s.archived&&<div className="actions">
 {s.kind==='supply'&&s.quantity>0&&state.expiry!=='Expired'&&<button className="button primary" onClick={()=>show('used')}><ArrowUpRight size={16}/>Use stock</button>}
 {s.kind==='equipment'&&s.quantity>0&&<button className="button primary" onClick={()=>show('maintenance')}><Wrench size={16}/>Service</button>}
 <button className={'button '+(s.quantity?'secondary':'primary')} onClick={()=>show('received')}><ArrowDownLeft size={16}/>Restock</button>
 </div>}
 <div className="rows">
 <Row icon={History} title="Movement history" onClick={()=>show('log')}/>
 {!s.archived&&<>
 <Row icon={Pencil} title="Edit details" onClick={()=>show('edit')}/>
 <Row title="Correct count" onClick={()=>show('count')}/>
 {s.quantity>0&&<Row title={s.kind==='equipment'?'Retire equipment':'Discard'} onClick={()=>show('discarded')}/>}
 </>}
 {!s.quantity&&<Row title={s.archived?'Restore item':'Archive item'} onClick={archive}/>}
 </div>
 <Warning error={action.error}/>
 </div>:mode==='log'?<Journal item={s}/>:mode==='edit'?<ItemFields item={s} today={today} close={close}/>:<Movement item={s} today={today} reason={mode} close={close}/>}
 </Dialog>
}

function StockList({rows,today}){
 const {route}=usePractice()
 const id=route.split('/')[1]
 const [query,search]=useState('')
 const [mode,filter]=useState('current')
 const active=rows.filter(s=>!s.archived)
 const count=active.filter(s=>stockStatus(s,today).attention).length
 const itemsFor=mode=>rows.filter(s=>(mode==='archived'?s.archived:!s.archived&&(mode==='current'||s.kind===mode||mode==='alerts'&&stockStatus(s,today).attention))&&[s.name,s.supplier,s.lot,s.location].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
 const selected=rows.find(s=>s.id===id)
 const close=()=>go('/inventory')
 return <div className="stack operations">
 <PageTitle description="Supplies, equipment and servicing" actions={<a href="#/inventory/new" className="button primary"><Plus size={16}/>Add item</a>}>Inventory</PageTitle>
 <div className="op-toolbar">
 <input className="pm-search" type="search" value={query} onChange={e=>search(e.target.value)} aria-label="Search inventory" placeholder="Item, supplier, lot or location"/>
 <Choice label="Show inventory" items={[['current','All'],['alerts',count?'Alerts, '+count:'Alerts'],['supply','Supplies'],['equipment','Equipment'],['archived','Archived']]} value={mode} onChange={filter}/>
 </div>
 <SlidingPanel className="sheet rows op-list" value={mode} order={['current','alerts','supply','equipment','archived']} select={filter}>{current=>{
 const mode=current,list=itemsFor(mode)
 return <>

 {list.length?<><div className="op-line op-labels"><small>Item</small><small>On hand</small><small>Expiry or service</small><small>Location</small></div>
 {list.map(s=>{
  const status=stockStatus(s,today)
  return <a className="op-line" href={'#/inventory/'+s.id} key={s.id}>
  <span className="row-detail"><strong>{s.name}</strong><small>{[s.kind==='equipment'?'Equipment':'Supply',s.lot,s.supplier].filter(Boolean).join(', ')}</small></span>
  <span className="row-detail op-count"><strong>{pack(s)}</strong>{status.reorder&&<small className="op-alert">{s.quantity?'Low stock':'Out of stock'}</small>}</span>
  <span className={'op-date'+(!s.expires_on&&!s.service_due?' op-blank':'')+(status.expiry||status.service?' op-alert':'')}>{s.expires_on?(status.expiry||'Expires')+', '+dayLabel(s.expires_on):s.service_due?(status.service||'Service')+', '+dayLabel(s.service_due):'No date'}</span>
  <span className={s.location?'op-location':'op-location op-blank'}>{s.location||'No location'}</span><ChevronRight size={16}/>
  </a>
 })}</>:<Empty title={!rows.length?'Start with your first item':mode==='alerts'&&!query?'Stock is up to date':'No matching items'} icon={PackageOpen}>{!rows.length?'Set a low-stock level or service date to see reminders on My Day.':mode==='alerts'&&!query?'You’ll see low stock, expiry and servicing reminders here.':'Change the search or filter.'}</Empty>}

 </>}}</SlidingPanel>
 {id==='new'?<Dialog title="Add item" onClose={close} focusField={false}><ItemFields today={today} close={close}/></Dialog>:selected?<Detail key={selected.id} item={selected} today={today} close={close}/>:id?<Warning error="This item is no longer available."/>:null}
 </div>
}
export default function Inventory(){
 const {revision,practice,now}=usePractice()
 const items=useResource('/stock',revision)
 return <Result state={items} label="Checking stock">{rows=><StockList rows={rows} today={dateKey(now,practice.zone)}/>}</Result>
}
