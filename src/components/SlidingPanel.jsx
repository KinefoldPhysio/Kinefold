import {useLayoutEffect, useRef, useState} from 'react'
import {swipeTarget} from '../lib/swipe'
import './SlidingPanel.css'

const rest=key=>({key,peer:null,mode:'idle'})
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const translate=x=>'translate3d('+x+'px,0,0)'

// A single live track. During a change only, a disabled neighbour is rendered
// from the SAME authorized input. No snapshots, hidden routes or cached records.
// Render functions must be pure and use only data the current screen has loaded.
export default function SlidingPanel({value,order,select=null,children,className='',contentClass=''}){
 const windowRef=useRef(null)
 const track=useRef(null)
 const gesture=useRef(null)
 const animation=useRef(null)
 const blockClick=useRef(false)
 const [page,show]=useState(()=>rest(value))

 // Adjust in the same render as a tab click. This avoids painting the new
 // selection with the old list while waiting for a second effect pass.
 if(page.key!==value){
   show(reduce()||typeof Element.prototype.animate!=='function'?rest(value):{key:value,peer:page.key,mode:'switch'})
 }
 const side=Math.sign(order.indexOf(page.peer)-order.indexOf(page.key))
 useLayoutEffect(()=>{
   const belt=track.current
   const frame=windowRef.current
   function stop(){
     animation.current?.cancel()
     animation.current=null
     gesture.current=null
     belt.style.removeProperty('transform')
     frame.style.removeProperty('height')
   }
   const media=matchMedia('(prefers-reduced-motion: reduce)')
   const reset=()=>{stop();show(p=>p.mode==='idle'?p:rest(p.key))}
   media.addEventListener('change',reset)
   window.addEventListener('resize',reset)
   return ()=>{
     media.removeEventListener('change',reset)
     window.removeEventListener('resize',reset)
     stop()
   }
 },[])

 useLayoutEffect(()=>{
   const belt=track.current, frame=windowRef.current
   if(page.mode==='drag')return
   if(page.mode==='switch')gesture.current=null
   // Sample any live offset BEFORE stopping a previous transition. This makes
   // reversing a half-finished swipe continuous, even on very fast taps.
   const offset=animation.current||belt.style.transform?
       new DOMMatrixReadOnly(getComputedStyle(belt).transform==='none'?undefined:getComputedStyle(belt).transform).m41:0
   const interrupted=animation.current||frame.style.height?frame.offsetHeight:null
   animation.current?.cancel()
   animation.current=null
   belt.style.removeProperty('transform')
   frame.style.removeProperty('height')
   if(page.mode==='idle')return
   const direction=page.mode==='switch'?-side:0
   const width=belt.clientWidth
   const start=direction?direction*Math.max(0,Math.min(width,width+direction*offset)):offset
   const from=interrupted??belt.querySelector('[inert]')?.offsetHeight??frame.offsetHeight
   const to=belt.offsetHeight
   const limit=Math.max(200,window.innerHeight-frame.getBoundingClientRect().top+56)
   const timing={duration:Math.round(165+175*Math.min(1,Math.abs(start)/(width||1))),easing:'cubic-bezier(.2,.78,.22,1)'}
   const slide=belt.animate([{transform:translate(start)},{transform:translate(0)}],{...timing,id:'switch-panel'})
   const resize=Math.abs(Math.min(from,limit)-Math.min(to,limit))>1?
     frame.animate([{height:Math.min(from,limit)+'px'},{height:Math.min(to,limit)+'px'}],{...timing,id:'switch-height'}):null
   const current={cancel(){slide.cancel();resize?.cancel()}}
   animation.current=current
   const finish=()=>{
      if(animation.current!==current)return
      animation.current=null
      show(p=>p===page?rest(p.key):p)
   }
   slide.finished.then(finish,finish)
 },[page,side])

 function start(e){
   blockClick.current=false
   if(!select||!e.isPrimary||e.button!==0||page.mode!=='idle'||e.clientX<18||innerWidth-e.clientX<18)return
   if(e.target.closest('input,select,textarea,[contenteditable],dialog,[role=slider],[data-no-swipe]'))return
   gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,lastX:e.clientX,lastT:e.timeStamp,axis:false,peer:null,speed:0}
 }
 function move(e){
   const g=gesture.current
   if(g?.id!==e.pointerId)return
   const dx=e.clientX-g.x,dy=e.clientY-g.y
   if(!g.axis){
      if(Math.max(Math.abs(dx),Math.abs(dy))<8)return
      if(Math.abs(dx)<Math.abs(dy)*1.35){gesture.current=null;return}
      g.axis=true
      blockClick.current=true
      if(e.currentTarget.hasPointerCapture?.(g.id)===false&&e.currentTarget.setPointerCapture){
        try{e.currentTarget.setPointerCapture(g.id)}catch{/* Synthetic pointer in browser tests. */}
      }
   }
   if(e.cancelable)e.preventDefault()
   const elapsed=e.timeStamp-g.lastT
   if(elapsed>=5){
      g.speed=(e.clientX-g.lastX)/elapsed
      g.lastX=e.clientX;g.lastT=e.timeStamp
   }
   const next=order[order.indexOf(value)-Math.sign(dx)]
   const peer=next===value?null:next??null
   if(!g.dragging||g.peer!==peer){
      g.dragging=true
      g.peer=peer
      if(!reduce())show({key:value,peer,mode:'drag'})
   }
   if(reduce())return
   const belt=track.current
   const amount=peer!==null?Math.min(belt.clientWidth,Math.abs(dx)):Math.min(26,Math.sqrt(Math.abs(dx))*2)
   belt.style.transform=translate(Math.sign(dx)*amount)
 }
 function end(e,cancel=false){
   const g=gesture.current
   if(g?.id!==e.pointerId)return
   gesture.current=null
   if(!g.axis)return
   const dx=e.clientX-g.x
   const speed=e.timeStamp-g.lastT<=90?g.speed:0
   const target=swipeTarget(order, value, dx, speed, track.current.clientWidth)
   if(!cancel&&target!==value&&target===g.peer){
     select(target)
     // A route-backed selection can arrive on the following hashchange.
     // Settle back if navigation is declined by an unsaved-changes guard.
     show(p=>p.mode==='drag'?{...p,mode:'settle'}:p)
   }else if(!reduce())show(p=>({...p,mode:'settle'}))
 }
 function clicked(e){
   if(!blockClick.current||e.detail===0)return
   e.preventDefault()
   e.stopPropagation()
   blockClick.current=false
 }
 return <div className="swipe-surface" data-gestures={select?'enabled':undefined}
    onPointerDown={start} onPointerMove={move} onPointerUp={e=>end(e)}
    onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>{if(e.target===e.currentTarget)end(e,true)}}
    onClickCapture={clicked} onDragStart={e=>{if(gesture.current)e.preventDefault()}}>
   <div className={className} data-switch="" data-moving={page.mode!=='idle'?'':undefined} ref={windowRef}>
     <div className="swipe-track" ref={track}>
       {[page.key,page.peer].filter(key=>key!==null).map(key=>{
          const peer=key!==page.key
          return <div className={contentClass} data-switch-content="" key={key}
            inert={peer} aria-hidden={peer||undefined} style={peer?{transform:'translate3d('+side*100+'%,0,0)'}:undefined}>
             {children(key)}
          </div>
       })}
     </div>
   </div>
 </div>
}
