import {useValueSlide} from '../components/useSelectionMotion'
import {useId,useState} from 'react'
import {Check, ChevronDown, Globe2} from 'lucide-react'
import {Dialog} from '../components/UI'

const display=zone=>zone.replaceAll('_',' ')
const normalize=label=>label.trim().toLowerCase().replace(/[_/\s]+/g,' ')

function ZoneList({value,close,choose}){
 const [q,search]=useState('')
 const [limit,more]=useState(36)
 const [zones]=useState(()=>Array.from(new Set([value,Intl.DateTimeFormat().resolvedOptions().timeZone,'UTC','Asia/Beirut',...(Intl.supportedValuesOf?.('timeZone')||[])].filter(Boolean))))
 const options=zones.filter(z=>normalize(z).includes(normalize(q)))
 function handle(event){
  if(event.nativeEvent.isComposing)return
  if(event.key==='Enter'){
   event.preventDefault()
   if(options.length===1)choose(options[0])
  }
  if(event.key==='ArrowDown'){
   event.preventDefault()
   event.currentTarget.closest('dialog').querySelector('.zone-results button')?.focus()
  }
 }
 return <Dialog title="Clinic time zone" className="zone-dialog" onClose={close}>
  <div className="field" onChange={e=>e.stopPropagation()}>
   <input autoComplete="off" aria-label="Find a time zone" type="search" placeholder="City or region" value={q}
    onKeyDown={handle} onChange={e=>{search(e.target.value);more(36)}}/>
  </div>
  <div className="zone-results" key={q} onKeyDown={event=>{
   if(!['ArrowUp','ArrowDown'].includes(event.key))return
   event.preventDefault()
   if(!(event.target instanceof Element))return
   const next=event.key==='ArrowUp'?event.target.previousElementSibling:event.target.nextElementSibling
   if(next instanceof HTMLElement)next.focus()
   else if(event.key==='ArrowUp')event.currentTarget.closest('dialog').querySelector('input')?.focus()
  }}>
   {options.slice(0,limit).map(zone=><button type="button" key={zone} aria-pressed={zone===value} onClick={()=>choose(zone)}>
    <span>{display(zone)}</span>{zone===value&&<Check size={17}/>}
   </button>)}
   {options.length>limit&&<button type="button" className="text-link" onClick={()=>more(limit+36)}>Show more time zones</button>}
   {!options.length&&<p role="status" className="hint">No matches. Search for a nearby city in the same time zone.</p>}
  </div>
 </Dialog>
}

export default function Zone({value,onChange}){
 const id=useId()
 const [open,toggle]=useState(false)
 const slidingLabel=useValueSlide(value)
 const close=()=>toggle(false)
 const choose=zone=>{if(zone!==value)onChange(zone);close()}
 return <>
  <div className="field">
   <label htmlFor={id}>Clinic time zone</label>
   <button type="button" id={id} className="select-trigger zone-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={()=>toggle(true)}>
    <Globe2 size={16}/><span ref={slidingLabel}>{display(value)}</span><ChevronDown size={17}/>
   </button>
  </div>
  {open&&<ZoneList value={value} close={close} choose={choose}/>}
 </>
}
