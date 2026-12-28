import SlideGroup from '../components/SelectionMotion'
import {useId,useState} from 'react'
import {Search,X} from 'lucide-react'
import {patientMatcher} from '../lib/practice'
import {IconButton} from '../components/UI'

// Keep one search control for scheduling, notes, payments and communications.
// Phone is included to disambiguate patients who share a name.
export default function PatientPicker({people,value=null,onChange,locked=false,label='Patient',required=true}){
 const [query,set]=useState('')
 const [open,toggle]=useState(false)
 const [selected,highlight]=useState(0)
 const id=useId()
 const who=people.find(p=>p.id===value)
 const choices=people.filter(patientMatcher(query)).slice(0,12)
 const choose=p=>{onChange(p);set('');toggle(false);highlight(0)}
 function handle(e){
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();toggle(true)
    const index=Math.max(0,Math.min(choices.length-1,selected+(e.key==='ArrowUp'?-1:1)))
    highlight(index)
    document.getElementById(id+'-'+index)?.scrollIntoView({block:'nearest'})
  }
  if(e.key==='Enter'&&open){e.preventDefault();if(choices[selected])choose(choices[selected])}
  if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();toggle(false)}
 }
 return <div className="field patient-lookup" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))toggle(false)}}>
 {who?<span className="picker-label" id={id+'-label'}>{label}</span>:<label htmlFor={id}>{label}</label>}
 {who?<div className="patient-picked" role="group" aria-labelledby={id+'-label'}><span className="row-detail"><strong>{who.name}</strong><small>{who.phone||'No phone recorded'}</small></span>
 {!locked&&<IconButton label="Change patient" onClick={()=>{choose(null);requestAnimationFrame(()=>document.getElementById(id)?.focus())}}><X size={17}/></IconButton>}</div>:
 <><div className="pm-query"><Search size={15}/><input className="pm-search" autoComplete="off" value={query} type="search" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open?id+'-list':undefined} aria-activedescendant={open&&choices[selected]?id+'-'+selected:undefined} required={required} id={id} disabled={locked} onKeyDown={handle} onClick={()=>toggle(true)} onFocus={()=>toggle(true)} placeholder="Search by name or phone" onChange={e=>{set(e.target.value);highlight(0);toggle(true)}}/></div>
 {open&&<div className="lookup-list"><SlideGroup value={selected} variant="list" id={id+'-list'} role="listbox" aria-label="Matching patients">
 {choices.map((p,i)=><button type="button" id={id+'-'+i} key={p.id} tabIndex={-1} role="option" aria-selected={i===selected} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(p)}><span>{p.name}</span><small>{p.phone||'No phone'}</small></button>)}
 </SlideGroup>{!choices.length&&<p role="status">No matches. Check the phone or register the patient first.</p>}
 </div>}</>}
 </div>
}
