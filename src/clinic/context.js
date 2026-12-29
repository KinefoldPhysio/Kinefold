import {createContext,useContext,useEffect,useRef,useState,useCallback} from 'react'
import {api} from '../lib/api'
export const Practice=createContext(null)
export const usePractice=()=>useContext(Practice)
export function go(path){location.hash=path}
// Keep only the last successful period in this mounted workspace. Callers
// must keep its dates visible and block actions until the new response arrives.
// Patient, conversation and access lookups never use this path.
export function usePeriodResource(endpoint,query,version){
 return useResource(query?endpoint+'?'+query:null,version,endpoint)
}
export function useResource(path,version=0,periodScope='',prepared=null){
 const parent=usePractice()
 const landing=prepared??parent?.landing
 /** @typedef {{ticket?:symbol,periodScope?:string,path?:string, version?:number, nonce?:number, value?:Awaited<ReturnType<typeof api>>, error?:string}} Resource */
 const [state,set]=useState(/** @type {Resource} */ ({}))
 const [nonce,retry]=useState(0)
 const ticket=landing?.id
 const seed=landing?.revision===version&&state.ticket!==ticket?landing?.results.get(path):null
 const pending=!seed&&(state.periodScope!==periodScope||state.path!==path||state.version!==version||state.nonce!==nonce)
 // Adopt the page's request exactly once, before the screen is painted.
 // Returning to the initial period later must fetch a fresh value.
 if(seed)set({ticket,periodScope,path,version,nonce,...seed})
 useEffect(()=>{
   if(!path||!pending)return
   let active=true
   const controller=new AbortController()
   api(path,{signal:controller.signal}).then(value=>{if(active)set({ticket,periodScope,path,version,nonce,value})},err=>{
     if(active)set(s=>({ticket,periodScope,path,version,nonce,value:s.periodScope===periodScope&&s.path===path&&![401,403,404,423,428].includes(err.status)?s.value:null,error:err.message}))
   })
   return ()=>{active=false;controller.abort()}
 },[path,version,nonce,periodScope,ticket,pending])
 const same=state.periodScope===periodScope&&state.path===path
 const previous=!!(path&&periodScope&&state.periodScope===periodScope&&!same&&pending&&state.value&&!state.error)
 const current=seed||(same||previous?state:{})
 return {...current,previous,loading:!!path&&pending,retry:useCallback(()=>retry(n=>n+1),[])}
}
export function useAction(){
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const lock=useRef(false)
 // Keep just a random operation key while this form is open. A disconnected
 // response can be checked by explicitly submitting the same form again.
 const submission=useRef(null)
 async function save(path,options){
   const target=options.method+' '+path
   if(submission.current?.target!==target)
     submission.current={target,id:options.body?.submission_id||crypto.randomUUID()}
   const result=await api(path,{...options,attempt:submission.current.id})
   submission.current=null
   return result
 }
 const ctx=usePractice()
 async function run(fn,notice,refresh=true){
   if(lock.current)return
   lock.current=true;setBusy(true);setError('')
   try{
     const result=await fn()
     if(refresh)ctx?.refresh()
     if(notice)ctx?.notify(notice)
     return result??true
   }catch(e){setError(e.message||'Please try again.')}
   finally{lock.current=false;setBusy(false)}
 }
 return {busy,error,run,save,setError}
}
export function useGuard(dirty){
 const ctx=usePractice()
 const guards=ctx?.guards
 const key=useRef({})
 useEffect(()=>{
   if(!dirty||!guards)return
   const token=key.current
   guards.add(token)
   const leave=e=>{if(guards.has(token)){e.preventDefault();e.returnValue=''}}
   window.addEventListener('beforeunload',leave)
   return ()=>{guards.delete(token);window.removeEventListener('beforeunload',leave)}
 },[dirty,guards])
 return ()=>guards?.delete(key.current)
}
