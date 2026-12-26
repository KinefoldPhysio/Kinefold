import './patients.css'
import {useState} from 'react'
import {ArrowLeft,Plus,ListChecks,BookOpen} from 'lucide-react'
import {IntakeSettings} from '../components/PatientIntake'
import {Dialog,Field,Empty} from '../components/UI'
import {exampleTemplate} from '../lib/template-transfer'
import {api} from '../lib/api'
import {usePractice,useAction,useResource,useGuard,go} from './context'
import {PageTitle,Result,Row,Submit,Warning} from './Common'
export default function Forms(){
 const ctx=usePractice()
 const key=ctx.route.split('/')[1]
 const state=useResource('/forms',ctx.revision)
 const [dirty,setDirty]=useState(false)
 useGuard(dirty)
 const [newForm,create]=useState(false)
 const act=useAction()
 async function add(name,tabs=[]){
  const item=await act.run(async()=>{
   if(tabs==='original')tabs=(await api('/forms/source')).tabs
   return api('/forms',{method:'POST',body:{name,tabs}})
  })
  if(item){create(false);go('/assessments/'+item.id)}
 }
 return <Result state={state} label="Loading assessment library">{({forms,source})=>{
 const current=forms.find(f=>f.id===key)
 if(current)return <div className="stack"><a href="#/assessments" className="back-action"><ArrowLeft size={16}/>Assessment library</a>
 <section className="sheet"><IntakeSettings key={key} template={current} onDirty={setDirty} afterPublish={()=>{ctx.notify('Published to clinic');ctx.refresh()}}/></section></div>
 return <div className="stack">
 <PageTitle description="Draft privately. Publish questions for your clinical team when ready." actions={<button className="button primary" onClick={()=>create(true)}><Plus size={17}/>New template</button>}>Assessment library</PageTitle>
 {source&&!forms.some(f=>f.name==='Original assessment')&&<div className="sheet source-form"><BookOpen size={20}/><div><h2>Bring in your original questions</h2><p>Review the saved Physio Manager questionnaire as a draft. Existing patient records stay unchanged.</p></div><button className="button secondary" disabled={act.busy} onClick={()=>add('Original assessment','original')}>Load original questions</button></div>}
 <Warning error={act.error}/>
 {forms.length?<div className="sheet rows">{forms.map(f=><Row key={f.id} href={'#/assessments/'+f.id} icon={ListChecks} title={f.name} sub={[f.tabs.length+' sections',f.tabs.flatMap(t=>t.questions).length+' questions',f.published?'Published v'+f.published:'Draft',f.published&&f.published!==f.revision?'Unpublished changes':''].filter(Boolean).join(' · ')}>{f.preferred&&<small>Default</small>}</Row>)}</div>:<div className="sheet"><Empty title="Create a questionnaire" icon={ListChecks}>Start with a blank form or use the original four-question example. Add categories and answer types, then publish.</Empty></div>}
 {newForm&&<Dialog title="New template" onClose={()=>create(false)}><form className="stack" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);add(f.get('title'),f.has('example')?exampleTemplate.tabs:[])}}>
 <Field label="Template name"><input name="title" maxLength={100} required/></Field>
 <label className="tick"><input type="checkbox" name="example"/>Use the initial assessment example</label>
 <Submit action={act}>Create draft</Submit>
 </form></Dialog>}
 </div>
 }}</Result>
}
