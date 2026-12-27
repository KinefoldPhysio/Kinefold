import {useState,useEffect} from 'react'
import {ArrowRight,ShieldCheck,ChevronDown} from 'lucide-react'
import {Brand,Field,Dialog} from './UI'
import Select from './Select'
import {signOutDevice,hostedAuth} from '../lib/supabase'
import './Authenticator.css'

function useFactors(auth) {
 const [data,set]=useState(null)
 const [version,bump]=useState(0)
 useEffect(()=>{
   let active=true
   auth.mfa.listFactors().then(({data,error})=>{
     if(active)set(error?{error:true}:{totp:data.totp,other:data.all.some(f=>f.status==='verified'&&f.factor_type!=='totp')})
   }).catch(()=>{if(active)set({error:true})})
   return ()=>{active=false}
 },[auth,version])
 return {data,reload:()=>{set(null);bump(v=>v+1)}}
}

function Code({auth,factors,after,label='Verify code',cancel=null,disabled=false}){
 const [selection,select]=useState(factors[0]?.id)
 const [error,showError]=useState('')
 const [busy,setBusy]=useState(false)
 async function verify(event){
  event.preventDefault()
  if(busy||disabled)return
  const field=event.currentTarget.elements.namedItem('authenticator')
  const code=field.value
  setBusy(true)
  showError('')
  try{
    const {error,data}=await auth.mfa.challengeAndVerify({factorId:selection,code})
    if(error||!data?.access_token)throw Error()
    await after?.(data)
  }catch{
    field.value=''
    field.focus()
    showError('Unable to verify. Check the latest six-digit code and try again.')
  }finally{setBusy(false)}
 }
 return <form className="stack" onSubmit={verify}>
 {factors.length>1&&<Field label="Authenticator"><Select value={selection} onChange={e=>select(e.target.value)}>
 {factors.map((f,i)=><option key={f.id} value={f.id}>{f.friendly_name||'Device '+(i+1)}</option>)}
 </Select></Field>}
 <Field label="Authenticator code"><input required className="verification-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" name="authenticator" maxLength={6} placeholder="6 digits"/></Field>
 {error&&<div role="alert" className="inline-warning">{error}</div>}
 <div className="actions">
 {cancel&&<button type="button" className="button secondary" disabled={busy||disabled} onClick={cancel}>Cancel</button>}
 <button type="submit" className="button primary" disabled={busy||disabled}>{busy?'Checking…':label}<ArrowRight size={16}/></button>
 </div>
 </form>
}

export default function Authenticator({auth=hostedAuth(),after=null,cancel=signOutDevice,recovery=false}){
 const {data,reload}=useFactors(auth)
 return <main className="entry-screen">
 <div className="entry-wrap">
 <Brand/>
 <section className="entry-form stack">
 <header><h1>Two-step verification</h1><p>Enter the current code from your authenticator app.</p></header>
 {!data?<p role="status">Checking your devices…</p>:data.error?
 <div className="stack"><p role="alert">Couldn’t check your devices. Reconnect and try again.</p><button type="button" className="button secondary" onClick={reload}>Retry</button></div>
 :data.totp.length?<Code auth={auth} factors={data.totp} after={after}/>:<p role="alert">No supported authenticator is available. Contact your clinic’s account administrator for help.</p>}
 <details className="factor-help"><summary>Lost your authenticator? <ChevronDown size={16}/></summary>
 <p>Contact the clinic’s account administrator to verify your identity and arrange access recovery. Never send a code or setup key in a message.</p></details>
 <button className="text-link" onClick={cancel}>{recovery?'Back to sign in':'Sign out'}</button>
 </section></div></main>
}

export function SecuritySettings({notify}){
 const auth=hostedAuth()
 const {data,reload}=useFactors(auth)
 const [setup,configure]=useState(null)
 const [remove,choose]=useState(null)
 const [busy,mark]=useState(false)
 const [error,warn]=useState('')
 async function begin(){
  if(busy)return
  mark(true);warn('')
  try{
    const {error,data:factor}=await auth.mfa.enroll({factorType:'totp',issuer:'Physio Manager'})
    if(error||!factor?.totp?.qr_code||!factor?.totp?.secret)throw Error()
    configure(factor)
  }catch{warn('Couldn’t add an authenticator. Check your connection and that your provider supports verification.')}
  finally{mark(false)}
 }
 async function close(){
  if(busy)return
  const id=setup?.id
  configure(null)
  choose(null)
  if(id){
    mark(true)
    try{
      const factors=await auth.mfa.listFactors()
      if(factors.data?.all?.some(f=>f.id===id&&f.status==='unverified'))await auth.mfa.unenroll({factorId:id})
    }catch{ /* Unverified enrollments cannot be used to sign in. */ }
    finally{mark(false);reload()}
  }
 }
 function enrolled(){
   configure(null)
   reload()
   notify('Two-step verification enabled')
 }
 async function disable(){
  mark(true)
  try{
    const result=await auth.mfa.unenroll({factorId:remove.id})
    if(result.error)throw result.error
    choose(null)
    const fresh=await auth.refreshSession()
    if(fresh.error)await signOutDevice()
    else notify('Authenticator removed')
  }catch{
    choose(null)
    warn('Couldn’t confirm removal. Check the current devices before trying again.')
  }finally{mark(false);reload()}
 }
 return <div className="security-row">
 <div className="security-title"><ShieldCheck size={20}/><h3>Two-step verification</h3></div>
 {!data?<p className="hint" role="status">Checking your devices…</p>:data.error?
 <p role="alert">Couldn’t check verification. <button type="button" className="text-link" onClick={reload}>Retry</button></p>
 :data.totp.length?<>{data.totp.map((f,i)=><div className="security-detail" key={f.id}>
 <span>{f.friendly_name||'Authenticator '+(i+1)} · Enabled</span>
 <button type="button" className="text-link" disabled={busy} onClick={()=>{choose(f);warn('')}}>Remove</button></div>)}</>
 :<div className="security-detail"><p className="hint">Require an authenticator code at sign-in.</p><button className="button secondary" type="button" disabled={busy} onClick={begin}>Set up</button></div>}
 {error&&<p className="inline-warning" role="alert">{error}</p>}
 {setup&&<Dialog title="Set up an authenticator" focusField={false} onClose={close}>
 <div className="stack">
 <p>Scan this code with your authenticator app. If you’re on the same phone, enter the setup key manually.</p>
 <img className="factor-qr" width="176" height="176" src={setup.totp.qr_code} alt="Authenticator setup QR code"/>
 <details className="factor-help"><summary>Show setup key <ChevronDown size={16}/></summary><code>{setup.totp.secret}</code><p>Keep this key private.</p></details>
 <Code auth={auth} factors={[setup]} after={enrolled} label="Enable" cancel={close}/>
 </div></Dialog>}
 {remove&&<Dialog title="Remove this authenticator?" onClose={close}>
 <div className="stack">
 <p>Verify with the device you’re removing. If this is your only verified device, signing in will require just your password.</p>
 <Code auth={auth} factors={[remove]} after={disable} label="Verify and remove" cancel={close} disabled={busy}/>
 </div></Dialog>}
 </div>
}
