import SlideGroup from '../components/SelectionMotion'
import {ChevronRight,AlertCircle} from 'lucide-react'
import Loading from '../components/Loading'
export function PageTitle({children,description=null,actions=null}){
 return <div className="pm-title"><div><h1>{children}</h1>{description&&<p>{description}</p>}</div><div className="actions">{actions}</div></div>
}
export function Warning({error=null,retry=null}){
 return error?<div role="alert" className="inline-warning"><AlertCircle size={17}/><span>{error}</span>{retry&&<button className="text-link" onClick={retry} type="button">Retry</button>}</div>:null
}
export function Result({state,label,children}){
 if(!state.value)return state.error?<Warning {...state}/>:<Loading label={label}/>
 return <><Warning {...state}/>{children(state.value)}</>
}
export function Choice({items,value,onChange,label,guideTarget=false}){
 return <SlideGroup className="choice" value={value} role="group" aria-label={label} data-guide-anchor={guideTarget||undefined} tabIndex={guideTarget?-1:undefined}>
 {items.map(([key,title])=><button key={key} type="button" aria-pressed={value===key} onClick={()=>onChange(key)}>{title}</button>)}
 </SlideGroup>
}
export function Row({icon:Icon=null,title,sub=null,children=null,onClick=null,href=null}){
 const T=href?'a':onClick?'button':'div'
 return <T className="pm-row" {...(href?{href}:onClick?{onClick,type:'button'}:{})}>{Icon&&<Icon size={19}/>}<span className="row-detail"><strong>{title}</strong>{sub&&<small>{sub}</small>}</span>{children}{(href||onClick)&&<ChevronRight size={17}/>}</T>
}
export function Submit({action,children,secondary=null}){
 return <><Warning error={action.error}/><div className="form-end">{secondary}<button type="submit" className="button primary" disabled={action.busy}>{action.busy?'Saving…':children}</button></div></>
}
