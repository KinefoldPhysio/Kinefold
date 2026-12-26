// Positions are percentages of the reference view, independent of viewport and zoom.
export const clampPoint=v=>Math.min(100,Math.max(0,Math.round(v*10)/10))
export function coordinates(rect,x,y){
 return [clampPoint((x-rect.left)*100/rect.width),clampPoint((y-rect.top)*100/rect.height)]
}
export function shapeFor(kind,path){
 if(path.length<2)return null
 const [sx,sy]=path[0],[ex,ey]=path.at(-1)
 if(kind==='circle'){
   const rx=Math.abs(sx-ex)/2,ry=Math.abs(sy-ey)/2
   if(rx<0.6||ry<0.3)return null
   return {x:(sx+ex)/2,y:(sy+ey)/2,shape:{kind,rx,ry}}
 }
 if(kind!=='draw')return null
 const n=Math.min(path.length,200)
 const points=Array.from({length:n},(_,i)=>path[Math.round(i*(path.length-1)/(n-1))])
 return {x:sx,y:sy,shape:{kind,points}}
}
export function shiftMark(pin,dx,dy){
 const x=clampPoint(pin.x+dx),y=clampPoint(pin.y+dy)
 if(pin.shape?.kind==='draw'){
  const points=pin.shape.points.map(([a,b])=>[clampPoint(a+dx),clampPoint(b+dy)])
  return {x,y,shape:{kind:'draw',points}}
 }
 return {x,y}
}
