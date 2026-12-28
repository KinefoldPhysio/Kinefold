import {useState,useEffect,useCallback,useRef} from 'react'
import {RefreshCw,LockKeyhole,Check} from 'lucide-react'
import {apiOrigin} from '../platform/runtime'
import {formatDate} from '../lib/dates'
import Loading from '../components/Loading'
import '../App.css'
import './style.css'
import ExercisePlan from './ExercisePlan'
import './programs.css'

async function readHandout(token,body,signal){
 const response=await fetch((apiOrigin||'')+'/api/program',{method:'POST',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
 headers:{Authorization:'Program '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal})
 if(response.status===404)return null
 if(!response.ok)throw Error()
 return response.json()
}
function Page({token,close}){
 /** @typedef {{practice:string,today:string,expires:string,done:number[],program:{items:object[]}}} Handout */
 const [plan,update]=useState(/** @type {Handout|null|undefined} */ (undefined))
 const [error,warn]=useState('')
 const [busy,pending]=useState(false)
 const request=useRef(null)
 const refresh=useCallback(async(body={})=>{
   if(!/^[A-Za-z0-9_-]{43}$/.test(token)){update(null);return}
   if(request.current)return
   const controller=new AbortController()
   request.current=controller
   const timer=setTimeout(()=>controller.abort(),15000)
   pending(true);warn('')
   try{
    const value=await readHandout(token,body,controller.signal)
    if(request.current===controller)update(value)
   }catch{
     if(request.current===controller)warn(body.index!=null?'We couldn’t verify that change. Reconnect and refresh before trying again.':'Couldn’t refresh your plan. Check your internet connection.')
   }finally{
     clearTimeout(timer)
     if(request.current===controller){request.current=null;pending(false)}
   }
 },[token])
 useEffect(()=>{
   const reload=()=>{if(!document.hidden)void refresh()}
   const timer=setInterval(reload,60000)
   const initial=setTimeout(reload,0)
   window.addEventListener('online',reload)
   window.addEventListener('pageshow',reload)
   document.addEventListener('visibilitychange',reload)
   return ()=>{
    request.current?.abort();request.current=null
    clearTimeout(initial)
    clearInterval(timer)
    window.removeEventListener('online',reload)
    window.removeEventListener('pageshow',reload)
    document.removeEventListener('visibilitychange',reload)
   }
 },[refresh])
 useEffect(()=>{
  if(!plan)return
  const left=Date.parse(plan.expires)-Date.now()
  if(left>2147483647)return
  const timer=setTimeout(()=>update(null),Math.max(0,left))
  return ()=>clearTimeout(timer)
 },[plan])
 const total=plan?.program.items.length
 return <main className="handout">
 <header><img src="/app-icon.svg" width="31" height="31" alt=""/>{plan?.practice||'Kinefold'}{close&&<button type='button' className='leave-handout' onClick={close}>Close plan</button>}</header>
 {plan===undefined&&!error&&<Loading label="Opening your exercises"/>}
 {error&&<div className="handout-error" role="alert">{error}<button type="button" onClick={()=>refresh()}><RefreshCw size={17}/>Refresh</button></div>}
 {plan===null&&<div className="sheet stack">
 <LockKeyhole size={25}/><h1>Link unavailable</h1><p>Ask your practitioner for a new exercise link.</p></div>}
 {plan&&<>
 <div className="handout-top">
 <div><h1>Your exercises</h1><p>{formatDate(plan.today,{weekday:'long',month:'short'})} · Clinic time</p></div>
 <div role="status" className="handout-count">{plan.done.length===total&&<Check size={19}/>} {plan.done.length} of {total} done</div>
 </div>
 <progress value={plan.done.length} max={total} aria-label="Exercises completed today"/>
 <ExercisePlan program={plan.program} done={plan.done} busy={busy||!!error} change={(index,checked)=>refresh({index,checked})}/>
 <footer>Your practitioner can see the exercises you mark done. Keep this link private.<br/>Access ends {new Date(plan.expires).toLocaleDateString()}.</footer>
 </>}
 </main>
}
export default function PatientProgram({grant='',close=null}){
 const [token,change]=useState(location.hash.slice(1))
 useEffect(()=>{
    const original=document.title
    const swap=()=>change(location.hash.slice(1))
    window.addEventListener('hashchange',swap)
    document.title='Home exercises · Kinefold'
    return ()=>{window.removeEventListener('hashchange',swap);document.title=original}
 },[])
 return <Page key={grant||token} token={grant||token} close={close}/>
}
