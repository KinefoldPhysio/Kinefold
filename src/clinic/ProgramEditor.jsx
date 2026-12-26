import {useState} from 'react'
import {createPortal} from 'react-dom'
import {Plus,BookOpen,Dumbbell,Trash2,ChevronUp,ChevronDown,Bookmark,History,CopyPlus} from 'lucide-react'
import {Browser} from '../components/ExerciseLibrary'
import {Dialog,Field} from '../components/UI'
import {usePractice,useAction,useResource} from './context'
import {Result,Warning} from './Common'
import {drafted,parseExercise,dose} from '../lib/prescriptions'
import {api} from '../lib/api'
import ExercisePlan,{ExerciseSteps} from './ExercisePlan'
import './programs.css'

const MAX=30
function ExerciseForm({entry,close,apply}){
 const [form,set]=useState(()=>drafted(entry.value))
 const [error,warn]=useState('')
 const [preview,show]=useState(false)
 const input=k=>({value:form[k],onChange:e=>{warn('');set({...form,[k]:e.target.value})}})
 function save(e){
   e.preventDefault()
   try{apply(parseExercise(form))}catch(err){warn(err.message)}
 }
 return <Dialog title={entry.index>=0?'Edit exercise':'Add exercise'} onClose={close} focusField={false} className="prescribe-dialog">
 <form className="stack" onSubmit={save}>
 {form.reference?<div className="selected-exercise">
 <h3>{form.name}</h3><button type="button" className="back-action" aria-expanded={preview} onClick={()=>show(!preview)}>Demo <ChevronDown size={16}/></button>
 </div>:<Field label="Exercise name"><input {...input('name')} required maxLength={110}/></Field>}
 {preview&&<ExerciseSteps item={{...form,cue:'',video:''}}/>}
 <div className="dose-fields">
 <Field label="Sets"><input {...input('sets')} type="number" min="1" max="100" required inputMode="numeric"/></Field>
 <Field label="Reps"><input {...input('reps')} type="number" min="1" max="1000" inputMode="numeric"/></Field>
 <Field label="Seconds"><input {...input('seconds')} type="number" min="1" max="86400" inputMode="numeric"/></Field>
 </div>
 <p className="hint">Specify repetitions or duration. With both, seconds apply to each rep.</p>
 <div className="paired">
 <Field label="Frequency"><input {...input('frequency')} required maxLength={150} placeholder="When and how often"/></Field>
 <Field label="Resistance"><input {...input('resistance')} maxLength={150} placeholder="If applicable"/></Field>
 </div>
 <Field label="Instructions"><textarea {...input('cue')} rows={4} required maxLength={1400} placeholder="Explain the setup, movement and side."/></Field>
 <Field label="YouTube link" hint="Optional. Verify the source and movement first. Written instructions are always included."><input {...input('video')} type="url" inputMode="url" maxLength={400} placeholder="https://youtu.be/…"/></Field>
 <Warning error={error}/>
 <div className="form-end"><button type="submit" className="button primary">{entry.index>=0?'Update exercise':'Add to program'}</button></div>
 </form>
 </Dialog>
}

function Templates({items,mode,close,apply}){
 const {member,rights,revision}=usePractice()
 const [title,name]=useState('')
 const [review,check]=useState(false)
 const [selected,pick]=useState(null)
 const resource=useResource('/exercise-templates',revision)
 const action=useAction()
 const allowed=r=>r.author===member.id||rights.admin
 async function share(e){
   e.preventDefault()
   const body={title,items,...(selected?{version:selected.version}:{})}
   const path='/exercise-templates'+(selected?'/'+selected.id:'')
   if(selected&&!confirm('Replace this clinic template? Already assigned exercises will stay the same.'))return
   if(await action.run(()=>api(path,{method:selected?'PUT':'POST',body}),'Clinic template saved'))close()
 }
 async function remove(row){
  if(!confirm('Delete “'+row.title+'” from the clinic library? Existing visits will keep the exercises.'))return
  if(await action.run(()=>api('/exercise-templates/'+row.id,{method:'DELETE',body:{version:row.version}}),'Template removed'))pick(null)
 }
 return <Dialog onClose={close} title={mode==='save'?'Save as clinic template':'Clinic programs'} focusField={false}>
 <Result state={resource} label="Loading clinic programs">{list=>mode==='save'?
 <form className="stack" onSubmit={share}>
 <Field label="Template name"><input required value={title} maxLength="90" onChange={e=>name(e.target.value)}/></Field>
 {list.some(allowed)&&<details><summary className="expand-line">Replace a template <ChevronDown size={16}/></summary>
 {list.filter(allowed).map(r=><button type="button" className="pm-row" key={r.id} onClick={()=>{pick(r);name(r.title)}}>{r.title}</button>)}</details>}
 {selected&&<button type="button" className="back-action" onClick={()=>{pick(null);name('')}}>Cancel replacing {selected.title}</button>}
 <p className="hint">The care team can reuse these exercises and doses. The note to this patient stays on the visit.</p>
 <ExercisePlan program={{items}}/>
 <label className="tick"><input type="checkbox" required checked={review} onChange={e=>check(e.target.checked)}/>I checked the exercise instructions and removed patient details.</label>
 <Warning error={action.error}/>
 <div className="form-end"><button className="button primary" disabled={!review||action.busy} type="submit">{selected?'Replace template':'Save template'}</button></div>
 </form>:
 <div className="stack template-select">
 {!list.length&&<p className="hint">Add exercises to a visit, then choose Save template to reuse a program here.</p>}
 {list.map(r=><details key={r.id}>
 <summary>{r.title}<small>{r.items.length}</small><ChevronDown size={16}/></summary>
 <ExercisePlan program={r}/>
 <div className="form-end">
 {allowed(r)&&<button type="button" disabled={action.busy} className="icon-button danger" aria-label={'Delete '+r.title} onClick={()=>remove(r)}><Trash2 size={17}/></button>}
 <button type="button" className="button primary" onClick={()=>apply(r.items)}>Add program</button>
 </div></details>)}
 <Warning error={action.error}/>
 </div>}</Result>
 </Dialog>
}
export default function ProgramEditor({program,change,previous,entry,setEntry}){
 const [browse,open]=useState(false)
 const [template,templates]=useState('')
 const [error,warn]=useState('')
 const {notify}=usePractice()
 const {items=[],instructions=''}=program||{}
 function update(next,note=instructions){
  if(next.length>MAX){warn('A visit can contain up to 30 exercises. Remove an item before adding this program.');return false}
  warn('')
  change(next.length?{items:next,instructions:note}:null)
  return true
 }
 function addMany(list){
  const duplicate=list.some(a=>items.some(b=>b.name===a.name))
  if(duplicate&&!confirm('This program repeats an exercise already here. Add it again?'))return
  if(update([...items,...list]))notify('Exercises added. Check today’s dose.')
  templates('')
 }
 function finish(item){
   const next=[...items]
   if(entry.index<0)next.push(item)
   else next[entry.index]=item
   if(update(next))setEntry(null)
   else throw Error('Remove another exercise from this program before adding more.')
 }
 function move(i,direction){
   const next=[...items]
   const j=i+direction
   next.splice(j,0,...next.splice(i,1))
   update(next)
 }
 return <section className="sheet stack program-editor" id="program-editor">
 <div className="selected-exercise"><h2>Home exercises</h2>
 {items.length>0&&<button type="button" className="back-action" onClick={()=>templates('save')}><Bookmark size={16}/>Save template</button>}</div>
 <div className="actions">
 <button className="button secondary" type="button" disabled={items.length>=MAX} onClick={()=>open(true)}><BookOpen size={16}/>Exercise library</button>
 <button className="button secondary" type="button" onClick={()=>templates('pick')}><CopyPlus size={16}/>Templates</button>
 <button className="back-action" type="button" disabled={items.length>=MAX} onClick={()=>setEntry({index:-1})}><Plus size={16}/>Custom</button>
 </div>
 {!items.length&&previous&&<button type="button" className="back-action" onClick={()=>addMany(previous.items)}><History size={16}/>Reuse previous exercises ({previous.items.length})</button>}
 {!!items.length&&<div>
 {items.map((item,i)=><div className="ordered-exercise" key={i}>
 <button type="button" className="exercise-edit" onClick={()=>setEntry({index:i,value:item})}><Dumbbell size={17}/><span><strong>{item.name}</strong><small>{dose(item)}</small></span></button>
 <div>
 {items.length>1&&<><button type="button" className="icon-button" aria-label={'Move '+item.name+' earlier'} disabled={!i} onClick={()=>move(i,-1)}><ChevronUp size={17}/></button>
 <button type="button" className="icon-button" aria-label={'Move '+item.name+' later'} disabled={i===items.length-1} onClick={()=>move(i,1)}><ChevronDown size={17}/></button></>}
 <button type="button" className="icon-button danger" aria-label={'Remove '+item.name} onClick={()=>{if(confirm('Remove '+item.name+' from the program?'))update(items.filter((_,j)=>j!==i))}}><Trash2 size={16}/></button>
 </div></div>)}</div>}
 {!!items.length&&<Field label="Note to patient" hint="Only your exercise instructions and this note appear on a shared link."><textarea rows={2} maxLength={1400} value={instructions} onChange={e=>update(items,e.target.value)}/></Field>}
 <Warning error={error}/>
 {browse&&<Browser close={()=>open(false)} chooseEntry={item=>{open(false);setEntry({index:-1,value:item})}}/>}
 {entry&&createPortal(<ExerciseForm entry={entry} close={()=>setEntry(null)} apply={finish}/>,document.body)}
 {template&&createPortal(<Templates items={items} mode={template} close={()=>templates('')} apply={addMany}/>,document.body)}
 </section>
}
