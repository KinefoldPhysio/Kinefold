import {apiOrigin,usbReview} from '../platform/runtime'
export function localIdentity(){
 if(!['localhost','127.0.0.1'].includes(location.hostname))throw Error('Local testing is restricted to this device.')
 const listeners=new Set()
 let session=JSON.parse(sessionStorage.getItem('pm-sandbox')||'null')
 const replace=next=>{
   session=next
   if(next)sessionStorage.setItem('pm-sandbox',JSON.stringify(next))
   else sessionStorage.removeItem('pm-sandbox')
   listeners.forEach(fn=>fn(next?'SIGNED_IN':'SIGNED_OUT',session))
 }
 async function login(mode,credentials){
   const response=await fetch(apiOrigin+'/api/local/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000),body:JSON.stringify(credentials)}).catch(()=>{
    throw new Error(usbReview?'Connect your phone by USB, run npm run phone:connect on the computer, then try again.':'Start the local preview again, then retry.')
   })
   const data=await response.json()
   if(!response.ok)return {error:new Error(data.error)}
   replace(data)
   return {data:{session}}
 }
 return {auth:{
  getSession:async()=>({data:{session}}),
  onAuthStateChange(fn){listeners.add(fn);fn('INITIAL_SESSION',session);return {data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}}},
  signInWithPassword:creds=>login('login',creds),
  signUp:creds=>login('register',creds),
  async signOut(){
    const token=session?.access_token
    replace(null)
    if(token)await fetch(apiOrigin+'/api/local/logout',{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6000),method:'POST',headers:{Authorization:'Bearer '+token}}).catch(()=>{})
    return {}
  }
 }}
}
