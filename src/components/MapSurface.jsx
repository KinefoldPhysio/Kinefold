import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Hand, Minus, Plus } from 'lucide-react'
import { beginMap, revealPin, localPoint, maxZoom, moveMap, wholeMap, zoomAt, zoomStep } from '../lib/map-viewport'

export default function MapSurface({ view, pins, selected = -1, tool = 'pan', pan = false, setPan = null, onMark = null, onKey = null, children }) {
  const [map, update] = useState(wholeMap)
  const [printing, print] = useState(false)
  const [preview, show] = useState(null)
  const ref = useRef(null)
  const pointers = useRef(new Map())
  const current = useRef(null)
  const focus = pins[selected]?.view === view ? pins[selected] : null
  const moveOnly = !onMark || (pan && map.zoom > 1)
  const [lastPin, rememberPin] = useState(selected)
  if(lastPin!==selected){
    rememberPin(selected)
    update(revealPin(map,focus))
  }
  function point(e) {
    const rect = ref.current.getBoundingClientRect()
    return [100 * (e.clientX - rect.left) / rect.width,100 * (e.clientY - rect.top) / rect.height]
  }
  function cancel() {
    pointers.current.clear()
    current.current = null
    show(null)
  }
  function press(e) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const list=pointers.current
    list.set(e.pointerId, point(e))
    show(null)
    current.current=beginMap(map,[...list.values()],moveOnly?'pan':tool,pins,view)
  }
  function track(e, final = false) {
    const list=pointers.current
    if (!list.has(e.pointerId)) return
    list.set(e.pointerId,point(e))
    const stroke=current.current
    if (stroke) {
      const result=moveMap(stroke,[...list.values()],pins,final)
      if(result.viewport){update(result.viewport); if(result.viewport.zoom<=1)setPan?.(false)}
      else if(onMark && !moveOnly && stroke.kind !== 'pinch'){
        if(final)onMark(result)
        else if(result.mark)show(result)
      }
    }
    if (final) release(e)
  }
  function release(e) {
    if(!pointers.current.delete(e.pointerId))return
    current.current=null
    show(null)
  }
  function step(n) {
    cancel()
    if(n<=0)setPan?.(false)
    update(zoomStep(map,n,focus))
  }
  useEffect(()=>{
    if (onMark) return
    const before=()=>flushSync(()=>print(true))
    const after=()=>print(false)
    window.addEventListener('beforeprint',before)
    window.addEventListener('afterprint',after)
    return ()=>{
      window.removeEventListener('beforeprint',before)
      window.removeEventListener('afterprint',after)
    }
  },[onMark])
  useEffect(()=>{
    const el=ref.current
    function wheel(e){
      if(!e.ctrlKey && !e.metaKey)return
      e.preventDefault()
      const anchor=point(e)
      update(v=>zoomAt(v,v.zoom * Math.exp(-e.deltaY * .008),anchor))
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>el.removeEventListener('wheel',wheel)
  },[])
  return <div className="map-surface">
    <button ref={ref} type="button" className="body-target"
      aria-label={onMark?'Place a body marker':'Inspect '+view+' findings'}
      aria-describedby={onMark?'map-instruction':undefined}
      data-pan={moveOnly} data-zoom={map.zoom}
      onPointerDown={press} onPointerMove={e=>track(e)} onPointerUp={e=>track(e,true)}
      onPointerCancel={cancel} onLostPointerCapture={release} onContextMenu={e=>e.preventDefault()}
      onClick={e=>{
        if(e.detail!==0)return
        if(moveOnly)return step(map.zoom===maxZoom?0:1)
        const [x,y]=localPoint(map,[50,50])
        onKey?.(e,x,y,map.zoom)
      }}
      onKeyDown={e=>{
        if(['+','=','-','0'].includes(e.key)){
          e.preventDefault()
          return step(e.key==='0'?0:e.key==='-'?-1:1)
        }
        if(!e.key.startsWith('Arrow'))return
        if(moveOnly||!focus||e.shiftKey){
          e.preventDefault()
          update(zoomAt(map,map.zoom,[50,50],[50+(e.key==='ArrowLeft'?20:e.key==='ArrowRight'?-20:0),50+(e.key==='ArrowUp'?15:e.key==='ArrowDown'?-15:0)]))
        } else onKey?.(e,0,0,map.zoom)
      }}>
        {children(printing ? wholeMap : map,preview)}
    </button>
    <div className="map-zoom" role="group" aria-label={view+' diagram zoom'}>
      <button type="button" aria-label="Zoom out" disabled={map.zoom<=1} onClick={()=>step(-1)}><Minus size={16}/></button>
      <button type="button" className="map-scale" aria-label="Reset zoom" title="Fit entire figure" onClick={()=>step(0)}>{Math.round(map.zoom*100)}%</button>
      <button type="button" aria-label="Zoom in" disabled={map.zoom>=maxZoom} onClick={()=>step(1)}><Plus size={16}/></button>
      {onMark && <button type="button" title="Pan without drawing" aria-label="Pan diagram" disabled={map.zoom<=1}
        aria-pressed={moveOnly} onClick={()=>setPan(!pan)}><Hand size={17}/></button>}
    </div>
  </div>
}
