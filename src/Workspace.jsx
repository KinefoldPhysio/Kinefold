import {lazy,useCallback,useEffect,useLayoutEffect,useRef,useState,Suspense} from 'react'
import {Settings2,UsersRound,Search,Ellipsis,LogOut,PanelLeft,CheckCircle2,X} from 'lucide-react'
import {Brand,Dialog,Avatar} from './components/UI'
import Loading,{BootScreen,RefreshIndicator} from './components/Loading'
import {initials} from './lib/dates'
import PageMotion from './components/PageMotion'
import {GuideButton,GuideDialog,GuideStep} from './clinic/Guide'
import {useGuide} from './clinic/useGuide'
import {usePractice,useResource,Practice,go} from './clinic/context'
import {StartPractice,Team,Settings} from './clinic/Team'
import {Warning} from './clinic/Common'
import {permissions,roleNames} from './lib/roles'
import {signOutDevice} from './lib/supabase'
import {tap} from './platform/runtime'
import './clinic/booking.css'
import './clinic/shell.css'
import './clinic/surfaces.css'

const Reports=lazy(()=>import('./clinic/Reports'))
const Inventory=lazy(()=>import('./clinic/Inventory'))
const Expenses=lazy(()=>import('./clinic/Expenses'))
const Payments=lazy(()=>import('./clinic/Payments'))
const Inbox=lazy(()=>import('./clinic/Inbox'))
const Visits=lazy(()=>import('./clinic/Visits'))
const Day=lazy(()=>import('./clinic/Day'))
const Calendar=lazy(()=>import('./clinic/Calendar'))
const Patients=lazy(()=>import('./clinic/Patients'))
const Forms=lazy(()=>import('./clinic/Forms'))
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

function Launcher({links,close,search}){
 const ctx=usePractice()
 const [q,setQ]=useState('')
 const results=useResource(search&&q.trim()?'/records?view=search':null,ctx.revision)
 const patients=results.value?.patients||[]
 const term=q.trim().toLowerCase()
 const matches=[...links.filter(([,label])=>label.toLowerCase().includes(term)),...(term&&search?patients.filter(patientMatcher(q)).slice(0,8).map(p=>['patients/'+p.id,p.name+' · '+(p.phone||'No phone')+(p.archived?' · Archived':''),Users]):[])]
 return <Dialog title={search?'Find anything':'More'} onClose={close} focusField={search}>
 {search&&<input className="pm-search" aria-label="Search workspace" value={q} onChange={e=>setQ(e.target.value)} placeholder="Patient, phone or page" onKeyDown={e=>{if(e.key==='Enter'&&matches.length===1){go('/'+matches[0][0]);close()}}}/>}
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
 const [route,setRoute]=useState(locationRoute)
 const [launcher,open]=useState('')
 const [compact,collapse]=useState(false)
 const main=useRef(null)
 const key=route.split('/')[0]
 const selected=links.find(([path])=>path===key)||links[0]
 const [section,title,,Screen]=selected
 const records=useResource(recordsPath(key===section?route:section),context.revision)
 const google=useResource(rights.clinical&&['day','calendar','settings'].includes(section)?'/google':null,context.revision)
 const dock=links.length>5?links.slice(0,4):links
 const more=dock.length<links.length
 const active=links.indexOf(selected)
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
   if(next===route)return true
   if(!mayLeave())return false
   // Change the page and the current step together. Waiting for hashchange
   // here would briefly unmount the controls on every Next or Back tap.
   dismiss()
   setRoute(next)
   go('/'+next)
   tap()
   return true
  }
 })
 useLayoutEffect(()=>{
   function change(){
     const next=locationRoute()
     if(next===route)return
     if(!mayLeave()){
       history.replaceState(null,'','#/'+route)
       return
     }
     dismiss()
     open('')
     setRoute(next)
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
 },[route,mayLeave,dismiss])
 useEffect(()=>{document.title=title+' · Kinefold'},[title])
 /** @param {ReturnType<typeof pages>[number]} link */
 const nav=([path,label,Icon])=><a key={path} href={'#/'+path} className={selected[0]===path?'on':''} aria-current={selected[0]===path?'page':undefined} title={label} aria-label={label}><Icon size={19} strokeWidth={1.85}/><span>{label}</span></a>
 return <Practice.Provider value={{...value,...context,route,rights,records,guide,searchState,search,now,google}}>
 <div className={'app-shell pm-frame'+(compact?' collapsed':'')}>
 <button className="skip-clinic" onClick={()=>{main.current?.focus();main.current?.scrollIntoView({block:'start'})}}>Skip to workspace</button>
 <aside className="pm-rail">
 <div><Brand/><button className="icon-button" aria-label={compact?'Expand menu':'Collapse menu'} onClick={()=>collapse(v=>!v)}><PanelLeft size={17}/></button></div>
 <nav aria-label="Main menu">{links.map(nav)}</nav>
 <a className="pm-account" href="#/settings" title={member.name}><Avatar name={member.name}/><span>{member.name}<small>{roleNames[member.job]}</small></span></a>
 </aside>
 <div className="pm-body">
 <header className="pm-top">
 <a href="#/day" className="clinic-name"><img src="/app-icon.svg" width="27" height="27" alt="Kinefold"/><span>{practice.name}</span></a>
 <button title="Search workspace" aria-keyshortcuts="Control+K Meta+K" className="pm-find" onClick={()=>open('search')}><Search size={17}/><span>Search</span><kbd>{shortcutKey}</kbd><span className="visually-hidden"> workspace</span></button>
 <GuideButton/>
 <a href="#/settings" aria-label={'Account settings · '+initials(member.name)} className="pm-face" ><Avatar name={member.name}/></a>
 </header>
 {guide.running&&<GuideStep main={main}/>}
 <main ref={main} tabIndex={-1} aria-label={title}>
 {refreshing&&<RefreshIndicator/>}
 <Suspense fallback={<Loading label={'Opening '+title}/>}>
 <PageMotion route={'/'+route} main={main} tabIndex={active} guided={guide.running}/>
 <Screen key={['calendar','assessments'].includes(key)?route:selected[0]}/>
 </Suspense>
 </main></div>
 <nav aria-label="Mobile menu" className="pm-dock" style={{'--count':dock.length+Number(more),'--index':Math.min(active,4)}}>
 {dock.map(nav)}{more&&<button onClick={()=>open('more')} className={active>=4?'on':''}><Ellipsis size={19}/>More</button>}
 </nav>
 {launcher==='guide'?<GuideDialog close={()=>open('')}/>:launcher&&<Launcher links={launcher==='search'?links:links.slice(4)} close={()=>open('')} search={launcher==='search'}/>}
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
