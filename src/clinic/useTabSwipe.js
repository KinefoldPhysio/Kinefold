import {useEffect} from 'react'
import {swipeTarget} from '../lib/swipe'
import {go} from './context'

// Leave the outer edges to iOS history and Android's system Back gesture.
// Nested swipe panels and horizontally scrolling controls own their gestures.
function ownsGesture(target,root){
 if(!(target instanceof Element)||target.closest('input,textarea,select,dialog,[contenteditable],[role=slider],[role=combobox],[data-no-swipe],[data-slide],.swipe-surface[data-gestures],.body-target,.planner-event,.month-event,.choice'))return true
 for(let node=target;node&&node!==root;node=node.parentElement){
   if(node.scrollWidth>node.clientWidth+2&&/auto|scroll/.test(getComputedStyle(node).overflowX))return true
 }
 return false
}

export function useTabSwipe(main,route,tabs,disabled){
 const order=tabs.join('/')
 useEffect(()=>{
   const root=main.current
   const paths=order.split('/')
   if(!root||disabled||!paths.includes(route))return
   const reduced=matchMedia('(prefers-reduced-motion:reduce)')
   let drag,settle,blockUntil=0
   function reset(){
     drag=null
     root.style.removeProperty('transform')
     root.removeAttribute('data-tab-drag')
   }
   function start(event){
     if(drag||event.touches.length!==1){reset();return}
     const {clientX:x,clientY:y}=event.touches[0]
     if(innerWidth>760||x<28||innerWidth-x<28||document.querySelector('dialog[open]')||
       document.activeElement?.matches('input,textarea,[contenteditable]')||ownsGesture(event.target,root))return
     settle?.cancel()
     drag={x,y,at:event.timeStamp,last:x,lastTime:event.timeStamp,velocity:0,axis:false}
   }
   function move(event){
     if(!drag)return
     if(event.touches.length!==1){reset();return}
     const point=event.touches[0]
     const dx=point.clientX-drag.x,dy=point.clientY-drag.y
     if(!drag.axis){
       if(Math.max(Math.abs(dx),Math.abs(dy))<9)return
       if(!event.cancelable||Math.abs(dx)<Math.abs(dy)*1.5){reset();return}
       drag.axis=true
       root.setAttribute('data-tab-drag','')
     }
     if(event.cancelable)event.preventDefault()
     const elapsed=event.timeStamp-drag.lastTime
     if(elapsed>4){
       drag.velocity=(point.clientX-drag.last)/elapsed
       drag.last=point.clientX;drag.lastTime=event.timeStamp
     }
     const next=paths[paths.indexOf(route)-Math.sign(dx)]
     if(reduced.matches)return
     const travel=next?Math.min(innerWidth*.32,Math.abs(dx)*.56):Math.min(22,Math.sqrt(Math.abs(dx))*1.7)
     root.style.transform='translate3d('+Math.sign(dx)*travel+'px,0,0)'
   }
   function end(event){
     if(!drag?.axis){reset();return}
     const dx=event.changedTouches[0].clientX-drag.x
     const speed=event.timeStamp-drag.lastTime>95?0:drag.velocity
     const next=event.type==='touchcancel'?route:swipeTarget(paths,route,dx,speed,root.clientWidth)
     const from=root.style.transform
     blockUntil=performance.now()+360
     reset()
     if(next!==route)go('/'+next)
     if(from&&!reduced.matches&&root.animate){
       settle=root.animate([{transform:from},{transform:'translate3d(0,0,0)'}],
        {duration:next===route?210:260,easing:'cubic-bezier(.2,.78,.22,1)'})
     }
   }
   const click=e=>{if(e.detail&&performance.now()<blockUntil){e.preventDefault();e.stopPropagation()}}
   root.addEventListener('touchstart',start,{passive:true})
   root.addEventListener('touchmove',move,{passive:false})
   root.addEventListener('touchend',end)
   root.addEventListener('touchcancel',end)
   root.addEventListener('click',click,true)
   return ()=>{
     settle?.cancel()
     reset()
     root.removeEventListener('touchstart',start)
     root.removeEventListener('touchmove',move)
     root.removeEventListener('touchend',end)
     root.removeEventListener('touchcancel',end)
     root.removeEventListener('click',click,true)
   }
 },[main,route,order,disabled])
}
