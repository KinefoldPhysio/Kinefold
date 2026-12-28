import {useEffect,useMemo,useRef,useState} from 'react'
import {guideFor,guideKey,readGuide} from '../lib/guide'

export function useGuide({member,agreements,route,navigate,open,notify}){
 const renting=agreements?.some(a=>a.practitioner===member.id)
 const {id,job,org_id,prescribe}=member
 const guide=useMemo(()=>guideFor({id,job,prescribe},renting?[{practitioner:id}]:[]),[id,job,prescribe,renting])
 const [saved,set]=useState(null)
 const {steps,scope}=guide
 const key=useRef(null)
 const state=saved?.guide===guide?saved:null
 useEffect(()=>{
   let live=true
   key.current=null
   const load=(name=null)=>{
     if(!live)return
     key.current=name
     let code
     try{if(name)code=localStorage.getItem(name)}catch{/* This session only. */}
     set(s=>s?.guide===guide?s:{guide,...readGuide(code,steps.length)})
   }
   guideKey({id,org_id,job,prescribe},scope).then(load,()=>load())
   return ()=>{live=false}
 },[guide,steps,id,job,org_id,prescribe,scope])
 const index=state?.index??0
 const status=state?.status
 const current=steps[index]
 const running=status==='active'&&route===current.path
 const returning=status==='paused'||(status==='active'&&!running)
 function update(status,index=0){
   set({status,index,guide})
   // Restoring a page must never redirect someone in the middle of a task.
   const progress={index,status:status==='active'?'paused':status}
   try{if(key.current)localStorage.setItem(key.current,JSON.stringify(progress))}catch{/* In memory. */}
 }
 function start(i){
   const step=steps[i]
   if(!step||!navigate(step.path))return
   update('active',i)
   open('')
 }
 function pause(){update('paused',index);notify('Guide paused. Resume it from Help.')}
 function hide(){update('hidden');open('');notify('You can reopen the guide from Help.')}
 function finish(){update('finished');notify('Walkthrough complete. Find shortcuts in Help.')}
 function shortcut(path){
   if(path==='search'){open('search');return}
   if(navigate(path))open('')
 }
 return {...guide,index,current,status,running,returning,start,pause,hide,finish,shortcut,show:()=>open('guide')}
}

