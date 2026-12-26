import {useState} from 'react'
import {ArrowRight,Eye,EyeOff} from 'lucide-react'
import {Brand,Field} from './UI'
import {supabase,recover} from '../lib/supabase'
const stages={
 login:['Welcome back','Sign in to your clinic workspace.','Sign in'],
 register:['Create your account','Use your invited email to join a clinic, or start your own practice.','Create account'],
 reset:['Recover access','Request a one-time recovery code.','Send code'],
 verify:['Reset your password','Enter the code sent to your email and choose a new password.','Update password'],
 confirm:['Check your inbox','Enter the confirmation code from your email.','Verify email']
}
export default function SignIn({expired}){
 const [mode,setMode]=useState('login')
 const [email,setEmail]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState(expired)
 const [visible,setVisible]=useState(false)
 const local=import.meta.env.CLINIC_LOCAL
 const [title,subtitle,submit]=stages[mode]
 function switchTo(value,notice=''){setMode(value);setVisible(false);setMessage(notice)}
 async function send(event){
   event.preventDefault()
   if(busy)return
   setBusy(true);setMessage('')
   const form=new FormData(event.currentTarget)
   const credentials={email:email.trim(),password:form.get('password')}
   try {
     if(mode==='verify'){
       await recover(credentials.email,form.get('code'),credentials.password)
       switchTo('login','Password updated. Please sign in.')
       return
     }
     const auth=supabase.auth
     const result=mode==='login'?await auth.signInWithPassword(credentials):mode==='register'?await auth.signUp(credentials):mode==='reset'?await auth.resetPasswordForEmail(credentials.email):await auth.verifyOtp({email:credentials.email,token:form.get('code'),type:'email'})
     if(result.error)throw result.error
     if(mode==='register'&&!result.data.session)switchTo('confirm')
     if(mode==='reset')switchTo('verify')
   }catch(error){
     if(error.code==='email_not_confirmed')switchTo('confirm')
     else setMessage(local?error.message:mode==='login'?'Check your email, password and internet connection.':mode==='register'?'Unable to create the account. Check the address and password or sign in if already registered.':mode==='reset'?'Unable to request a code. Try again shortly.':'Check your code or request a new one.')
   }finally{setBusy(false)}
 }
 return <main className="entry-screen">
 <div className="entry-wrap">
 <Brand/>
 <form className="entry-form stack" key={mode} onSubmit={send}>
 <header><h1>{title}</h1><p>{subtitle}</p></header>
 {local&&<p className="sandbox-note">Local practice · Use fictional details only</p>}
 <Field label="Email address"><input required type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></Field>
 {['verify','confirm'].includes(mode)&&<Field label="Email code"><input autoComplete="one-time-code" inputMode="numeric" name="code" required/></Field>}
 {!['reset','confirm'].includes(mode)&&<div className="password-field">
 <Field label={mode==='verify'?'New password':'Password'} hint={mode==='login'?null:'Use at least 12 characters.'}><input name="password" required type={visible?'text':'password'} minLength={mode==='login'?1:12} maxLength={256} autoComplete={mode==='login'?'current-password':'new-password'}/></Field>
 <button className="icon-button" type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>
 </div>}
 {message&&<p className="inline-warning" role="alert">{message}</p>}
 <button className="button primary" disabled={busy}>{busy?'Please wait…':submit}<ArrowRight size={17}/></button>
 <div className="entry-links">
 {mode==='login'&&!local&&<button type="button" onClick={()=>switchTo('reset')}>Forgot password?</button>}
 <button type="button" onClick={()=>switchTo(mode==='login'?'register':'login')}>{mode==='login'?'Create account':'Back to sign in'}</button>
 {mode==='confirm'&&<button type="button" onClick={async()=>{try{const result=await supabase.auth.resend({type:'signup',email:email.trim()});setMessage(result.error?'Try again later.':'Check your inbox.')}catch{setMessage('Unable to resend.')}}}>Resend code</button>}
 </div>
 </form>
 </div>
 </main>
}
