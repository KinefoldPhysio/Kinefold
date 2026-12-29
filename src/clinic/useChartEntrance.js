import {useLayoutEffect,useRef} from 'react'

// Animate once on first sight. Normal content remains visible for print,
// reduced motion, and browsers without IntersectionObserver.
export function useChartEntrance(){
 const ref=useRef(null)
 useLayoutEffect(()=>{
   const el=ref.current
   if(!el||!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion:reduce)').matches)return
   if(el.getBoundingClientRect().top<innerHeight)return
   el.dataset.offscreen=''
   const reveal=new IntersectionObserver(entries=>{
     if(!entries.some(e=>e.isIntersecting))return
     delete el.dataset.offscreen
     reveal.disconnect()
   },{rootMargin:'0px 0px -12px 0px'})
   reveal.observe(el)
   return ()=>{reveal.disconnect();delete el.dataset.offscreen}
 },[])
 return ref
}
