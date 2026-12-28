import {lazy,useState} from 'react'
import {ArrowRight,Eye,EyeOff} from 'lucide-react'
import {usbReview} from '../platform/runtime'
import {Field} from './UI'
import {Welcome,EntryPage,PatientAccess} from './Entry'

const roleKey='kinefold-entry'
function lastEntry(){
 try{return sessionStorage.getItem(roleKey)==='clinic'?'clinic':''}catch{return ''}
}
import {supabase,beginRecovery,hostedAuth} from '../lib/supabase'

const Authenticator=lazy(()=>import('./Authenticator'))
const stages={
 login:['Welcome back','Sign in to your clinic workspace.','Sign in'],
 register:['Create your account','Use your invited email to join a clinic, or start your own practice.','Create account'],
 reset:['Recover access','Request a one-time recovery code by email.','Send code'],
 verify:['Check your inbox','Enter the recovery code from your email.','Verify code'],
 replace:['Reset your password','Choose a new password for your clinic account.','Update password'],
 confirm:['Check your inbox','Enter the confirmation code from your email.','Verify email']
}
function messageFor(error,mode){
 if(!navigator.onLine)return 'You’re offline. Reconnect and try again.'
 if(error.status===429)return 'Too many attempts. Please wait a moment and try again.'
 if(error.code==='weak_password')return 'Choose a longer, unique password that meets your clinic’s security requirements.'
 if(mode==='login')return 'Check your email, password and internet connection.'
 if(mode==='register')return 'Unable to create this account. Check your email and password or sign in if already registered.'
 if(mode==='reset')return 'Unable to request a code. Try again shortly.'
 if(mode==='replace')return 'Try a different password. If the code has expired, restart recovery.'
 return 'Check your code or request a new one.'
}
export default function SignIn({expired}){
 const [role,setRole]=useState(()=>expired?'clinic':lastEntry())
 const [mode,setMode]=useState('login')
 const [email,setEmail]=useState('')
 const [recovery,setRecovery]=useState(null)
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState(expired)
 const [notice,setNotice]=useState('')
 const [visible,setVisible]=useState(false)
 const local=import.meta.env.CLINIC_LOCAL
 const address=email.trim().toLowerCase()
 const code=['verify','confirm'].includes(mode)
 const password=['login','register','replace'].includes(mode)
 function switchTo(value,info=''){setMode(value);setVisible(false);setMessage('');setNotice(info)}
 function back(){
   if(recovery)void recovery.cancel()
   setRecovery(null)
   switchTo('login')
 }
 async function send(event){
   event.preventDefault()
   if(busy)return
   setBusy(true);setMessage('');setNotice('')
   const form=new FormData(event.currentTarget)
   const credentials={email:address,password:String(form.get('password')??'')}
   try {
     if(mode==='verify'){
       const reset=await beginRecovery(address,String(form.get('code')??'').trim())
       setRecovery(reset)
       switchTo(reset.challenge?'challenge':'replace')
       return
     }
     if(mode==='replace'){
       await recovery.finish(credentials.password)
       setRecovery(null)
       switchTo('login','Password updated. Please sign in.')
       return
     }
     const auth=supabase.auth
     const result=mode==='login'?await auth.signInWithPassword(credentials):mode==='register'?await auth.signUp(credentials):mode==='reset'?await hostedAuth().resetPasswordForEmail(address):await hostedAuth().verifyOtp({email:address,token:String(form.get('code')??'').trim(),type:'email'})
     if(result.error)throw result.error
     if(mode==='register'&&(!result.data||!('session' in result.data)||!result.data.session))switchTo('confirm')
     if(mode==='reset')switchTo('verify')
   }catch(error){
     if(error.code==='email_not_confirmed')switchTo('confirm')
     else setMessage(local&&error.message&&(usbReview||navigator.onLine)?error.message:messageFor(error,mode))
   }finally{setBusy(false)}
 }
 async function resend(){
  if(busy)return
  setBusy(true);setMessage('');setNotice('')
  try{
    const result=mode==='confirm'?await hostedAuth().resend({type:'signup',email:address}):await hostedAuth().resetPasswordForEmail(address)
    if(result.error)throw result.error
    setNotice('Check your inbox for the latest code.')
  }catch(error){setMessage(messageFor(error,'reset'))}
  finally{setBusy(false)}
 }
 function choose(next){
   try{if(next==='clinic')sessionStorage.setItem(roleKey,'clinic');else sessionStorage.removeItem(roleKey)}catch{/* current component only */}
   back()
   setEmail('')
   setRole(next)
 }
 if(!role)return <Welcome choose={choose}/>
 if(role==='patient')return <PatientAccess leave={()=>choose('')}/>
 if(mode==='challenge')return <Authenticator auth={recovery.auth} recovery cancel={back} after={()=>switchTo('replace')}/>
 const [title,subtitle,submit]=stages[mode]
 return <EntryPage leave={()=>choose('')} busy={busy}>
 <form className="entry-form stack" key={mode} onSubmit={send}>
 <header><h1>{title}</h1><p>{subtitle}</p></header>
 {local&&<p className="sandbox-note">{usbReview?'USB preview · Use fictional details only. Keep the cable connected.':'Local practice · Use fictional details only'}</p>}
 <Field label="Email address"><input required type="email" autoComplete="username" spellCheck="false" autoCapitalize="none" readOnly={code||mode==='replace'} value={email} onChange={e=>setEmail(e.target.value)}/></Field>
 {code&&<Field label="Email code"><input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,10}" maxLength={10} name="code" required/></Field>}
 {password&&<div className="password-field">
 <Field label={mode==='replace'?'New password':'Password'} hint={mode==='login'?null:'Use at least 12 characters.'}><input name="password" required type={visible?'text':'password'} minLength={mode==='login'?1:12} maxLength={256} autoComplete={mode==='login'?'current-password':'new-password'}/></Field>
 <button className="icon-button" type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>
 </div>}
 {message&&<p className="inline-warning" role="alert">{message}</p>}
 {notice&&<p role="status">{notice}</p>}
 <button className="button primary" disabled={busy}>{busy?'Please wait…':submit}<ArrowRight size={17}/></button>
 <div className="entry-links">
 {mode==='login'&&!local&&<button type="button" disabled={busy} onClick={()=>switchTo('reset')}>Forgot password?</button>}
 <button type="button" disabled={busy} onClick={mode==='login'?()=>switchTo('register'):back}>{mode==='login'?'Create account':'Back to sign in'}</button>
 {code&&<button type="button" disabled={busy} onClick={resend}>Resend code</button>}
 </div>
 </form>
 </EntryPage>
}
