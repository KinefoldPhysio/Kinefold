import { Children,useRef } from 'react'
import { useSelectionSlide } from './useSelectionMotion'

// The strip owns a swipe that begins over an option. Vertical gestures
// scroll the page and overflowing tab lists keep native horizontal scrolling.
export default function SlideGroup({ value, children, variant = 'segment', ...attributes }) {
  const ref = useSelectionSlide(value, Children.count(children), variant)
  const origin = useRef(null)
  function start(e){
    const el=e.currentTarget
    origin.current=null
    if(e.button!==0||!e.isPrimary||el.scrollWidth>el.clientWidth+2)return
    origin.current={x:e.clientX,y:e.clientY,id:e.pointerId}
  }
  function finish(e){
    const from=origin.current
    origin.current=null
    if(!from||e.pointerId!==from.id)return
    const dx=e.clientX-from.x,dy=e.clientY-from.y
    if(Math.abs(dx)<28||Math.abs(dx)<1.2*Math.abs(dy))return
    const el=e.currentTarget
    const options=Array.from(el.querySelectorAll(':scope > button:enabled'))
    const i=options.findIndex(o=>o.matches('[aria-pressed=true],[aria-selected=true]'))
    if(i<0)return
    const target=options[i+((dx<0)!==(getComputedStyle(el).direction==='rtl')?1:-1)]
    // Suppress only the browser click synthesized from this drag.
    const suppress=ev=>{if(ev.detail){ev.preventDefault();ev.stopPropagation()}}
    el.addEventListener('click',suppress,true)
    const clear=()=>el.removeEventListener('click',suppress,true)
    el.addEventListener('pointerdown',clear,{once:true})
    setTimeout(()=>{clear();el.removeEventListener('pointerdown',clear)},350)
    target?.click()
  }
  return (
    <div {...attributes} ref={ref} data-slide={variant} onPointerDown={start}
      onPointerUp={finish} onPointerCancel={()=>{origin.current=null}}>
      {children}
    </div>
  )
}
