import {Component,lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {CloudOff} from 'lucide-react'
import {supabase,signOutDevice,needsAuthenticator} from './lib/supabase'
import {BootScreen} from './components/Loading'
import {usbReview} from './platform/runtime'
import {Brand,Empty} from './components/UI'
import SignIn from './components/SignIn'
import './App.css'
import './clinic/style.css'
const Authenticator=lazy(()=>import('./components/Authenticator'))
const Workspace=lazy(()=>import('./Workspace'))
class Fallback extends Component {
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<div className="access-page"><Brand/><Empty title="Unable to open this page" action={<button className="button primary" onClick={()=>location.reload()}>Reload</button>}>Check the connection and reload your workspace.</Empty></div>:this.props.children}
}
function OfflineStatus(){
 const banner=useRef(null)
 useLayoutEffect(()=>{
   const el=banner.current
   const root=document.documentElement
   const measure=()=>root.style.setProperty('--pm-network-height',el.offsetHeight+'px')
   const observer=new ResizeObserver(measure)
   measure()
   observer.observe(el)
   return ()=>{observer.disconnect();root.style.removeProperty('--pm-network-height')}
 },[])
 return <div className="network-status" ref={banner} role="status"><CloudOff size={17} aria-hidden="true"/>Offline · Reconnect before saving changes</div>
}
function Account(){
 const [session,setSession]=useState(undefined)
 const [online,setOnline]=useState(navigator.onLine)
 const [expired,setExpired]=useState('')
 const [challenge,setChallenge]=useState(false)
 useEffect(()=>{
   if(!supabase)return
   const {data}=supabase.auth.onAuthStateChange((event,next)=>{
     if(event==='SIGNED_OUT')history.replaceState(null,'',location.pathname)
     if(next)setExpired('')
     setSession(next)
     setChallenge(needsAuthenticator(next))
   })
   const requestCode=()=>setChallenge(true)
   window.addEventListener('authenticator-required',requestCode)
   const network=()=>setOnline(navigator.onLine)
   const expire=e=>{setExpired(e.detail||'Session expired. Please sign in again.');setSession(null);void signOutDevice()}
   window.addEventListener('online',network)
   window.addEventListener('offline',network)
   window.addEventListener('session-expired',expire)
   return ()=>{
    data.subscription.unsubscribe()
    window.removeEventListener('authenticator-required',requestCode)
    window.removeEventListener('online',network)
    window.removeEventListener('offline',network)
    window.removeEventListener('session-expired',expire)
   }
 },[])
 if(!supabase)return <div className="access-page"><Brand/><Empty title="Set up your practice">Connect Supabase Auth and the Express server using README.md. For local evaluation with synthetic data use npm run local.</Empty></div>
 if(session===undefined)return <BootScreen/>
 return <>
 {!online&&!usbReview&&<OfflineStatus/>}
 {session&&challenge?<Authenticator/>:session?<Workspace key={session.user.id} auth={session}/>:<SignIn expired={expired}/>}
 </>
}
export default function App(){
 return <Fallback><Suspense fallback={<BootScreen/>}><Account/></Suspense></Fallback>
}
