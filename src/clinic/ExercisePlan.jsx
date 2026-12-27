import {useState} from 'react'
import {Check,ChevronDown,Circle,ExternalLink} from 'lucide-react'
import MovementDemo from '../components/MovementDemo'
import {library} from '../lib/movements'
import {dose,watchLink} from '../lib/prescriptions'
import './programs.css'

const demos=new Map(library.map(m=>[m.id,m]))
export function ExerciseSteps({item}){
 const demo=demos.get(item.reference)
 return <div className="exercise-steps">
 {demo&&<MovementDemo movement={demo} showCue={false}/>}
 <p>{item.cue}</p>
 {item.video&&<a href={watchLink(item.video)} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer">
 <ExternalLink size={16}/>Watch on YouTube</a>}
 </div>
}

export default function ExercisePlan({program,done=[],change=null,busy=false}){
 const [opened,open]=useState(()=>change?0:-1)
 return <div className="assigned-program">
 {program.instructions&&<p className="program-instructions">{program.instructions}</p>}
 <ol>
 {program.items.map((item,i)=>{
   const checked=done.includes(i)
   return <li key={i}>
   <button type="button" className="exercise-summary" aria-expanded={opened===i} onClick={()=>open(opened===i?-1:i)}>
    <span className={'exercise-index'+(checked?' is-done':'')}>{checked?<Check size={18}/>:i+1}</span>
    <span><strong>{item.name}</strong><small>{dose(item)}</small></span>
    <ChevronDown size={19}/>
   </button>
   {opened===i&&<div className="expanded-movement">
    <ExerciseSteps item={item}/>
    {change&&<button type="button" disabled={busy} aria-pressed={checked} className="exercise-done" onClick={()=>change(i,!checked)}>
    {checked?<Check size={19}/>:<Circle size={19}/>}{checked?'Done today · Undo':'Mark as done today'}
    </button>}
    {change&&i+1<program.items.length&&<button type="button" className="exercise-next" onClick={e=>{
      const next=e.currentTarget.closest('li').nextElementSibling?.querySelector('button')
      open(i+1)
      requestAnimationFrame(()=>{next?.focus({preventScroll:true});next?.scrollIntoView({block:'start'})})
    }}>Next exercise</button>}
   </div>}
   </li>
 })}
 </ol>
 </div>
}
