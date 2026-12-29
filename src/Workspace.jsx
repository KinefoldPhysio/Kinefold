import {lazy,useCallback,useEffect,useLayoutEffect,useRef,useState,useTransition,Suspense} from 'react'
import {Settings2,UsersRound,Search,Ellipsis,LogOut,CheckCircle2,X} from 'lucide-react'
import {Brand,Dialog,Avatar} from './components/UI'
import Loading,{BootScreen,RefreshIndicator} from './components/Loading'
import {initials} from './lib/dates'
import PageMotion from './components/PageMotion'
import Rail from './clinic/Rail'
import More from './clinic/More'
import {preparePage} from './clinic/navigation'
import {useTabSwipe} from './clinic/useTabSwipe'
import {GuideButton,GuideDialog,GuideStep} from './clinic/Guide'
import {useGuide} from './clinic/useGuide'
import {usePractice,useResource,Practice,go} from './clinic/context'
import {StartPractice,Team,Settings} from './clinic/Team'
import {Warning} from './clinic/Common'
import {permissions} from './lib/roles'
import {signOutDevice} from './lib/supabase'
import {tap} from './platform/runtime'
import './clinic/booking.css'
import './clinic/shell.css'
import './clinic/surfaces.css'
import './clinic/rail.css'

// Intent preloading resolves application code only. No data is requested
// on hover or while a keyboard user is moving through the menu.
/** @param {() => Promise<{default: import('react').ComponentType}>} load */
function screen(load){
  return Object.assign(lazy(load),{prepare(){void load().catch(()=>{})}})
}
const Reports=screen(()=>import('./clinic/Reports'))
const Inventory=screen(()=>import('./clinic/Inventory'))
const Expenses=screen(()=>import('./clinic/Expenses'))
const Payments=screen(()=>import('./clinic/Payments'))
const Inbox=screen(()=>import('./clinic/Inbox'))
const Visits=screen(()=>import('./clinic/Visits'))
const Day=screen(()=>import('./clinic/Day'))
const Calendar=screen(()=>import('./clinic/Calendar'))
const Patients=screen(()=>import('./clinic/Patients'))
const Forms=screen(()=>import('./clinic/Forms'))
import {ChartNoAxesCombined,PackageOpen,ReceiptText,Users,Banknote,MessageSquare,NotebookPen,ClipboardList,CalendarDays,Sun} from 'lucide-react'
import {recordsPath} from './lib/record-scope'
import {patientMatcher} from './lib/practice'
function pages(rights){
 /** @type {[string,string,import('lucide-react').LucideIcon,import('react').ComponentType][]} */
 const routes=[
 ['day','My Day',Sun,Day],
 ['calendar','Calendar',CalendarDays,Calendar],
 ['patients','Patients',Users,Patients],
 rights.clinical&&['visits','Visits',NotebookPen,Visits],
 rights.payments&&['payments','Payments',Banknote,Payments],
 ['messages','Messages',MessageSquare,Inbox],
 ['reports','Reports',ChartNoAxesCombined,Reports],
 rights.admin&&['inventory','Inventory',PackageOpen,Inventory],
 rights.admin&&['expenses','Expenses',ReceiptText,Expenses],
 rights.admin&&['assessments','Assessments',ClipboardList,Forms],
 ['team','Team',UsersRound,Team],
 ['settings','Settings',Settings2,Settings]
 ]
 return routes.filter(Boolean)
}
function locationRoute(){return location.hash.slice(2).split('?')[0]||'day'}

function Launcher({links,close}){
 const ctx=usePractice()
 const [q,setQ]=useState('')
 const results=useResource(q.trim()?'/records?view=search':null,ctx.revision)
 const patients=results.value?.patients||[]
 const term=q.trim().toLowerCase()
 const matches=[...links.filter(([,label])=>label.toLowerCase().includes(term)),...(term?patients.filter(patientMatcher(q)).slice(0,8).map(p=>['patients/'+p.id,p.name+', '+(p.phone||'No phone')+(p.archived?', Archived':''),Users]):[])]
 return <Dialog title="Find anything" onClose={close}>
 <input className="pm-search" aria-label="Search workspace" value={q} onChange={e=>setQ(e.target.value)} placeholder="Patient, phone or page" onKeyDown={e=>{if(e.key==='Enter'&&matches.length===1){go('/'+matches[0][0]);close()}}}/>
 <div className="launcher">{results.loading&&<Loading compact label="Searching patients"/>}<Warning error={results.error} retry={results.retry}/>{!results.loading&&!results.error&&matches.length===0&&<p>No matches. Try a shorter search.</p>}{matches.map(([key,label,Icon])=><a href={'#/'+key} key={key} onClick={close}><Icon size={18}/>{label}</a>)}</div>
 </Dialog>
}
function Office({value,context,notice,dismiss,refreshing}){
 const {member,practice}=value
 const rights=permissions(member)
 const [searchState,search]=useState({})
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30000);return ()=>clearInterval(id)},[])
 const links=pages(rights)
 const [{route,landing},setDestination]=useState(()=>({route:locationRoute(),landing:null}))
 const navigation=useRef(null)
 const [pendingTab,indicate]=useState('')
 const [launcher,open]=useState('')
 const [compact,collapse]=useState(()=>{try{return localStorage.getItem('kinefold-menu')==='compact'}catch{return false}})
 useEffect(()=>{try{localStorage.setItem('kinefold-menu',compact?'compact':'expanded')}catch{/* In memory only. */}},[compact])
 const [switching,transition]=useTransition()
 const requested=useRef(route)
 const main=useRef(null)
 const key=route.split('/')[0]
 const selected=key==='more'?/** @type {ReturnType<typeof pages>[number]} */ (['more','More',Ellipsis,More]):links.find(([path])=>path===key)||links[0]
 const [section,title,,Screen]=selected
 const records=useResource(recordsPath(key===section?route:section),context.revision,'',landing)
 const google=useResource(rights.clinical&&['day','calendar','settings'].includes(section)?'/google':null,context.revision,'',landing)
 const dock=links.length>5?links.slice(0,4):links
 const more=dock.length<links.length
 const active=key==='more'?dock.length:links.indexOf(selected)
 const tabs=[...dock.map(item=>item[0]),...(more?['more']:[])]
 const pendingIndex=tabs.indexOf(pendingTab)
 const shortcutKey=navigator.platform?.includes('Mac')?'⌘ K':'Ctrl K'
 const guards=context.guards
 const mayLeave=useCallback(()=>{
   if(guards.size&&!confirm('Leave this page and discard unsaved changes?'))return false
   guards.clear()
   return true
 },[guards])
 const guide=useGuide({
  member,agreements:value.agreements,route,open,notify:context.notify,
  navigate(next){
   if(next===requested.current)return true
   if(!mayLeave())return false
   // Change the page and the current step together. Waiting for hashchange
   // here would briefly unmount the controls on every Next or Back tap.
   requested.current=next
   dismiss()
   navigation.current?.abort()
   indicate('')
   setDestination({route:next,landing:null})
   go('/'+next)
   tap()
   return true
  }
 })
 useTabSwipe(main,route,tabs,switching||guide.running||!!launcher||!!pendingTab)
 useEffect(()=>()=>navigation.current?.abort(),[])
 useLayoutEffect(()=>{
   function change(){
     const next=locationRoute()
     if(next===requested.current)return
     if(!mayLeave()){
       history.replaceState(null,'','#/'+requested.current)
       return
     }
     requested.current=next
     dismiss()
     open('')
     navigation.current?.abort()
     const controller=new AbortController()
     navigation.current=controller
     const component=links.find(([path])=>path===next)?.[3]
     if(component&&'prepare' in component&&typeof component.prepare==='function')component.prepare()
     indicate(next)
     transition(async()=>{
       const landing=component?await preparePage(next,{revision:context.revision,zone:practice.zone,rights},controller.signal):null
       if(controller.signal.aborted||requested.current!==next)return
       transition(()=>{
         setDestination({route:next,landing})
         indicate('')
       })
     })
     tap()
   }
   function shortcut(e){
     if(e.key.toLowerCase()==='k'&&(e.metaKey||e.ctrlKey)&&!document.querySelector('dialog[open]')){
       e.preventDefault();open('search')
     }
   }
   window.addEventListener('hashchange',change)
   window.addEventListener('keydown',shortcut)
   return ()=>{window.removeEventListener('hashchange',change);window.removeEventListener('keydown',shortcut)}
 },[route,mayLeave,dismiss,context.revision,practice.zone,rights,links])
 useEffect(()=>{document.title=title+', Kinefold'},[title])
 /** @param {ReturnType<typeof pages>[number]} link */
 const nav=([path,label,Icon,Component])=>{
 const prepare=()=>{if('prepare' in Component&&typeof Component.prepare==='function')Component.prepare()}
 return <a onPointerEnter={prepare} onFocus={prepare} onPointerDown={prepare} key={path} href={'#/'+path} className={selected[0]===path?'on':''} aria-current={selected[0]===path?'page':undefined} title={label} aria-label={label}><Icon size={19} strokeWidth={1.85}/><span>{label}</span></a>}
 return <Practice.Provider value={{...value,...context,route,landing,links,primaryCount:dock.length,rights,records,guide,searchState,search,now,google}}>
 <div className={'app-shell pm-frame'+(compact?' collapsed':'')}>
 <button className="skip-clinic" onClick={()=>{main.current?.focus();main.current?.scrollIntoView({block:'start'})}}>Skip to workspace</button>
 <Rail links={links} renderLink={nav} active={section} member={member} compact={compact} collapse={collapse}/>
 <div className="pm-body">
 <header className="pm-top">
 <a href="#/day" className="clinic-name"><img src="/app-icon.svg" width="27" height="27" alt="Kinefold"/><span>{practice.name}</span></a>
 <button title="Search workspace" aria-keyshortcuts="Control+K Meta+K" className="pm-find" onClick={()=>open('search')}><Search size={17}/><span>Search</span><kbd>{shortcutKey}</kbd><span className="visually-hidden"> workspace</span></button>
 <GuideButton/>
 <a href="#/settings" aria-label={'Account settings, '+initials(member.name)} className="pm-face" ><Avatar name={member.name}/></a>
 </header>
 {guide.running&&<GuideStep main={main}/>}
 {(refreshing||switching)&&<RefreshIndicator label={switching?'Opening page':'Refreshing records'}/>}
 <main ref={main} tabIndex={-1} aria-label={title} aria-busy={switching} inert={switching}>
 <Suspense fallback={<Loading label={'Opening '+title}/>}>
 <PageMotion route={'/'+route} main={main} tabIndex={active} guided={guide.running}/>
 <Screen key={['calendar','assessments'].includes(key)?route:selected[0]}/>
 </Suspense>
 </main></div>
 <nav aria-label="Mobile menu" className="pm-dock" style={{'--count':dock.length+Number(more),'--index':pendingIndex>=0?pendingIndex:Math.min(active,4)}}>
 {dock.map(nav)}{more&&<a href="#/more" className={active>=dock.length?'on':''} aria-current={key==='more'?'page':undefined}><Ellipsis size={19}/><span>More</span></a>}
 </nav>
 {launcher==='guide'?<GuideDialog close={()=>open('')}/>:launcher&&<Launcher links={links} close={()=>open('')}/>}
 {notice&&<div className="pm-notice" role="status"><CheckCircle2 size={18}/>{notice}<button aria-label="Dismiss" onClick={dismiss}><X size={17}/></button></div>}
 </div></Practice.Provider>
}

export default function Workspace({auth}){
 const [revision,bump]=useState(0)
 const [notice,setNotice]=useState(null)
 const [guards]=useState(()=>new Set())
 const refresh=useCallback(()=>bump(n=>n+1),[])
 const state=useResource('/access',revision)
 const value=state.value
 useEffect(()=>{
  const resume=()=>{if(!document.hidden)refresh()}
  window.addEventListener('online',resume)
  window.addEventListener('focus',resume)
  const interval=setInterval(resume,60000)
  return ()=>{window.removeEventListener('online',resume);window.removeEventListener('focus',resume);clearInterval(interval)}
 },[refresh])
 useEffect(()=>{
  if(!notice)return
  const timeout=setTimeout(()=>setNotice(null),3800)
  return ()=>clearTimeout(timeout)
 },[notice])
 const context={auth,revision,refresh,notify:setNotice,guards}
 if(!value)return state.error?<div className="entry-screen"><div className="stack"><Brand/><Warning {...state}/><button className="button secondary" onClick={signOutDevice}><LogOut size={17}/>Sign out</button></div></div>:<BootScreen/>
 if(!value.member)return <Practice.Provider value={{...context,...value}}><StartPractice/></Practice.Provider>
 return <><Warning error={state.error} retry={state.retry}/><Office key={[value.member.org_id,value.member.job,value.member.prescribe].join('-')} context={context} value={value} notice={notice} dismiss={()=>setNotice(null)} refreshing={state.loading}/></>
}
