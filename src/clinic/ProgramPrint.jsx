import {useRef} from 'react'
import {createPortal} from 'react-dom'
import {Printer} from 'lucide-react'
import {Dialog} from '../components/UI'
import {Illustration} from '../components/MovementDemo'
import {framePosition,illustrations} from '../lib/illustrations'
import {dose} from '../lib/prescriptions'
import {dayLabel} from '../lib/practice'
import {useAction,usePractice} from './context'
import {Warning} from './Common'
import {printPaper} from '../platform/print'
import './program-print.css'

function SheetItem({item,number}){
 const id=item.reference
 const illustrated=!!id&&Object.hasOwn(illustrations,id)
 return <article className="paper-exercise">
  <h3><span>{number}.</span> {item.name}</h3>
  <div className="paper-step">
   {illustrated&&<div className="paper-pair">
    {[0,.5].map(phase=><Illustration key={phase} id={id} phase={phase} t={framePosition(id,phase)}/>)}
   </div>}
   <div className="paper-instruction"><strong>{dose(item)}</strong><p>{item.cue}</p></div>
  </div>
 </article>
}

export default function ProgramPrint({program,day,close}){
 const paper=useRef(null)
 const {practice}=usePractice()
 const action=useAction()
 return createPortal(<Dialog title="Print home exercises" onClose={close} className="program-print" focusField={false} wide>
  <section ref={paper} className="pm-paper">
   <header><span className="paper-brand">Kinefold</span><h1>{practice.name}</h1><p>{dayLabel(day)}{practice.phone&&' · '+practice.phone}</p></header>
   <h2>Home exercises</h2>
   {program.instructions&&<p className="paper-lead">{program.instructions}</p>}
   {program.items.map((item,i)=><SheetItem key={i} item={item} number={i+1}/>)}
   <footer><h3>Activity log</h3><p>Note the dates you practiced and anything you’d like to discuss at your next visit.</p>
    <div className="paper-line"/><div className="paper-line"/>
   </footer>
  </section>
  <div className="print-actions">
   <p className="hint">Review the instructions and give the copy only to the intended patient.</p>
   <Warning error={action.error}/>
   <button type="button" className="button primary" disabled={action.busy} onClick={()=>action.run(()=>printPaper(paper.current,'program'),null,false)}><Printer size={17}/>Print plan</button>
  </div>
 </Dialog>,document.body)
}
