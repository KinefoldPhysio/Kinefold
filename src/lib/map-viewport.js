import { clampPoint, circleAt, fitDrawnCircle, shapeFor, shiftMark } from './markings.js'

// Measurements and saved paths always refer to the full diagram, even when cropped.
export const wholeMap = { left: 0, top: 0, zoom: 1 }
export const maxZoom = 5
export const viewBox = ({left, top, zoom}) => [left * 1.8, top * 3.6, 180 / zoom, 360 / zoom].join(' ')
const limit = (n, min, max) => Math.max(min, Math.min(n, max))
export function localPoint(view, [x, y]) {
  return [clampPoint(view.left + x / view.zoom), clampPoint(view.top + y / view.zoom)]
}
export function zoomAt(view, scale, from = [50,50], to = from) {
  const zoom = limit(scale, 1, maxZoom)
  if (zoom === 1) return wholeMap
  const max = 100 - 100 / zoom
  return {
    zoom,
    left: limit(view.left + from[0] / view.zoom - to[0] / zoom, 0, max),
    top: limit(view.top + from[1] / view.zoom - to[1] / zoom, 0, max),
  }
}
/** @param {{x:number,y:number}|null} [selected] */
export function zoomStep(view, dir, selected = null) {
  if (!dir) return wholeMap
  const scale = dir > 0 ? Math.floor(view.zoom + 1) : Math.ceil(view.zoom - 1)
  const focus = selected && [(selected.x - view.left) * view.zoom, (selected.y - view.top) * view.zoom]
  return focus && focus.every(n => n >= 0 && n <= 100)
    ? zoomAt(view, scale, focus, [50,50]) : zoomAt(view, scale)
}
// Only recenter on an explicit change of selection. Panning away from a selected pin is intentional.
export function revealPin(view, pin) {
  if (!pin || view.zoom <= 1) return view
  const anchor = [(pin.x - view.left) * view.zoom, (pin.y - view.top) * view.zoom]
  return anchor.every(n => n >= 0 && n <= 100) ? view : zoomAt(view,view.zoom,anchor,[50,50])
}
const distance = (a,b) => Math.hypot(a[0]-b[0], 2*(a[1]-b[1]))
const center = (a,b) => [(a[0]+b[0])/2, (a[1]+b[1])/2]
export function pinch(view, start, current) {
  const gap = Math.max(1, distance(...start))
  return zoomAt(view, view.zoom * distance(...current) / gap, center(...start), center(...current))
}
export function hitPin(pins, side, point, zoom) {
  const [x,y]=point
  let best = 8 / zoom, index = -1
  pins.forEach((p,i) => {
    if (p.view !== side) return
    const d = distance([x,y],[p.x,p.y])
    if (d < best) { best = d; index = i }
  })
  return index
}

// A second finger claims the entire gesture. Lifting one never completes a stroke.
export function beginMap(view, points, tool, pins, side) {
  if (points.length >= 2) return { kind: 'pinch', view, start: points.slice(0,2) }
  const from = points[0]
  const first = localPoint(view,from)
  const target = hitPin(pins,side,first,view.zoom)
  return {kind:tool,view,from,target,path:[first],moved:false}
}
export function moveMap(stroke, points, pins, final = false) {
  if (!points.length) return {}
  const {kind, view, from, path, target} = stroke
  if (kind === 'pinch') {
    return points.length < 2 ? {} : { viewport: pinch(view, stroke.start, points) }
  }
  if (points.length !== 1) return {}
  const to = points[0]
  const p = localPoint(view,to)
  if (distance(from,to) >= (kind === 'point' ? 3.4 : 2.1)) stroke.moved = true
  if (!stroke.moved) {
    if (!final || kind === 'pan') return {}
    if (target >= 0) return { select: target }
    if (kind === 'draw') return { short: true }
    return { mark: kind === 'circle' ? circleAt(path[0][0],path[0][1],view.zoom) : {x:path[0][0],y:path[0][1]} }
  }
  if (kind === 'pan' || (kind === 'point' && target < 0 && view.zoom > 1)) {
    return {viewport:zoomAt(view,view.zoom,from,to)}
  }
  if (kind === 'point') {
    const pin = pins[target]
    if (!pin || pin.atlas) return {}
    return { replace:target, mark:{...pin,...shiftMark(pin,p[0]-path[0][0],p[1]-path[0][1])} }
  }
  if (distance(p,path.at(-1)) * view.zoom >= 0.45) {
    if (path.length >= 800) stroke.path = path.filter((_,i)=>i%2===0)
    stroke.path.push(p)
  }
  if (stroke.path.length < 2) return {short:true}
  if (kind === 'circle' && final) return {mark:fitDrawnCircle(stroke.path,view.zoom)}
  return {mark:shapeFor('draw',stroke.path)}
}
