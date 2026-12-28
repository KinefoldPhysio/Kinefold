import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,BookOpen,Check,ChevronDown,ChevronRight,CircleHelp,Locate,Pause,X} from 'lucide-react'
import {Dialog} from '../components/UI'
import {Choice} from './Common'
import {usePractice} from './context'
import './guide.css'

export function GuideButton(){
 const {guide}=usePractice()
 return <button type="button" className="pm-help" title="Help and quick guide" aria-label="Help and quick guide" onClick={guide.show}>
  <CircleHelp size={18}/><span>Help</span>
  {guide.returning&&<span className="guide-count">{guide.index+1}/{guide.steps.length}</span>}
 </button>
}

export function GuideInvite(){
 const {guide}=usePractice()
 if(!guide.returning&&guide.status!=='new')return null
 const {current,index,steps,returning,hide,show,start}=guide
 return <section className="guide-invite" aria-label="Getting started">
  <BookOpen size={20} strokeWidth={1.7}/>
  <div>
   <strong>{returning?current.title:'Welcome to Kinefold'}</strong>
   <small>{returning?'Step '+(index+1)+' of '+steps.length+' · '+guide.title:guide.summary}</small>
  </div>
  <button type="button" className="text-link guide-begin" onClick={returning?()=>start(index):show}>{returning?'Resume guide':'Quick guide'} <ArrowRight size={15}/></button>
  <button type="button" className="icon-button guide-dismiss" onClick={hide} aria-label="Skip guide" title="Skip guide"><X size={17}/></button>
 </section>
}

export function GuideDialog({close}){
 const {guide}=usePractice()
 const [tab,choose]=useState(guide.status==='finished'?'tips':'tour')
 const touring=tab==='tour'
 const items=touring?guide.steps:guide.tips
 return <Dialog title="Kinefold guide" onClose={close} className="guide-dialog" focusField={false}>
   <Choice label="Guide mode" value={tab} items={[['tour','Walkthrough'],['tips','Shortcuts']]} onChange={choose}/>
   <div className="guide-contents" key={tab}>
   <div className="guide-intro">
    <h3>{guide.title}</h3>
    <p>{touring?'Choose a step to explore the workspace. You decide when to save changes.':'Jump straight to the tools you use most.'}</p>
   </div>
   <div className="guide-index">
    {items.map((item,i)=>{
     const active=touring&&['paused','active'].includes(guide.status)&&i===guide.index
     return <button type="button" key={item.path} aria-current={active?'step':undefined}
       onClick={()=>touring?guide.start(i):guide.shortcut(item.path)}>
       {touring&&<span className="guide-number">{i+1}</span>}
       <span>{item.title}{!touring&&<small>{item.text}</small>}</span><ChevronRight size={16}/>
     </button>
    })}
   </div>
   </div>
   {touring&&<div className="guide-dialog-end">
    {guide.status==='new'&&<button type="button" className="text-link" onClick={guide.hide}>Skip guide</button>}
    <button type="button" className="button primary" onClick={()=>guide.start(guide.status==='finished'?0:guide.index)}>
     {guide.status==='finished'?'Restart walkthrough':guide.status==='new'?'Start walkthrough':'Resume walkthrough'}<ArrowRight size={16}/>
    </button>
   </div>}
 </Dialog>
}


function LocateControl({main,path,bar}){
 const [target,setTarget]=useState(null)
 useLayoutEffect(()=>{
   const page=main.current
   const find=()=>{
     // Suspense can retain a hidden previous screen while the next one loads.
     const control=page.querySelector('[data-guide-anchor]')
     setTarget(control?.getClientRects().length?control:null)
   }
   find()
   const changes=new MutationObserver(find)
   changes.observe(page,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','style']})
   return ()=>changes.disconnect()
 },[main,path])
 useEffect(()=>{
   if(!target)return
   const clear=()=>target.classList.remove('guide-focus')
   target.addEventListener('blur',clear)
   return ()=>{target.removeEventListener('blur',clear);clear()}
 },[target])
 function locate(){
   if(!target?.isConnected||!main.current.contains(target))return
   const {top,bottom,height}=target.getBoundingClientRect()
   const screenTop=bar.current.getBoundingClientRect().bottom+18
   const dock=document.querySelector('.pm-dock')?.getBoundingClientRect()
   const screenBottom=(dock?.height?dock.top:innerHeight)-16
   const available=screenBottom-screenTop
   target.classList.add('guide-focus')
   target.focus({preventScroll:true})
   // Keep the page still for actions that are already in reach. For long
   // sections, reveal the first row, including the heading and its context.
   if(top>=screenTop&&bottom<=screenBottom)return
   target.scrollIntoView({
     block:height>available?'start':'center',
     behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'
   })
 }
 return <button type="button" className="text-link guide-locate" disabled={!target} onClick={locate}>
   <Locate size={16}/>Show me
 </button>
}

// Observe the real sticky surfaces. Zooming, rotated devices, wrapping text and
// the offline banner can all change how much of a page is actually visible.
function useGuideInsets(bar){
 useLayoutEffect(()=>{
   const root=document.documentElement
   const el=bar.current
   const measure=()=>root.style.setProperty('--guide-height',el.offsetHeight+'px')
   const sizes=new ResizeObserver(measure)
   sizes.observe(el)
   measure()
   return ()=>{
    sizes.disconnect()
    root.style.removeProperty('--guide-height')
   }
 },[bar])
}

export function GuideStep({main}){
 const {guide}=usePractice()
 const {steps,current,index,start,finish,pause,show}=guide
 const [folded,fold]=useState(false)
 const bar=useRef(null)
 const origin=useRef(null)
 const title=useRef(null)
 const end=index===steps.length-1
 useGuideInsets(bar)
 useLayoutEffect(()=>{
   const panel=bar.current
   // A mobile header that has already scrolled away should not jump back
   // above the controls. Cancel any unfinished 'Show me' scroll on a step.
   const offset=origin.current.getBoundingClientRect().top-parseFloat(getComputedStyle(panel).top)
   window.scrollTo({top:Math.max(0,scrollY+Math.min(offset,0)),behavior:'instant'})
   if(!panel.contains(document.activeElement))title.current?.focus({preventScroll:true})
 },[index])
 return <>
 <div ref={origin} aria-hidden="true"/>
 <section ref={bar} className="guide-live" aria-label="Walkthrough">
  <div className="guide-bar">
    <button type="button" className="guide-steps" onClick={show} aria-label="See all steps" title="See all steps">
     <BookOpen size={16}/><span>Step {index+1} of {steps.length}</span>
    </button>
    <div className="guide-title">
     <h2>
      <button type="button" ref={title} aria-controls="guide-tip" aria-expanded={!folded}
       onClick={()=>fold(v=>!v)} title={folded?'Show instructions':'Hide instructions'}>
       <span key={current.path}>{current.title}</span><ChevronDown size={16}/>
      </button>
     </h2>
    </div>
    <button type="button" className="icon-button guide-pause" onClick={pause} title="Pause guide" aria-label="Pause guide"><Pause size={16}/></button>
    <div id="guide-tip" className="guide-tip" aria-hidden={folded}>
     <div><p key={current.path}>{current.text}</p></div>
    </div>
    <div className="guide-buttons">
     <LocateControl path={current.path} main={main} bar={bar}/>
     <button type="button" className="icon-button" disabled={!index} aria-label="Previous step" onClick={()=>start(index-1)}><ArrowLeft size={18}/></button>
     <button type="button" className="button primary" onClick={end?finish:()=>start(index+1)}>
      {end?'Finish guide':'Next step'}{end?<Check size={16}/>:<ArrowRight size={16}/>}
     </button>
    </div>
    <span className="visually-hidden" aria-live="polite" aria-atomic="true">Step {index+1} of {steps.length}. {current.title}. {folded?'':current.text}</span>
    <div className="guide-progress" aria-hidden="true"><div style={{transform:'scaleX('+(index+1)/steps.length+')'}}/></div>
  </div>
 </section>
 </>
}
