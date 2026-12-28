// A quick deliberate flick can finish before a long direct drag. Do not wrap
// from the final category back to the first or commit a reversed flick.
export function swipeTarget(order, current, dx, velocity, width) {
  const index=order.indexOf(current)
  if(index<0||!Number.isFinite(dx)||!Number.isFinite(width)||width<=0)return current
  const distance=Math.abs(dx)
  const along=Math.sign(dx)*velocity
  const far=distance>=Math.min(width*.26,126)
  const flick=distance>=28&&along>=.48
  if((!far&&!flick)||along<-.4)return current
  return order[index-Math.sign(dx)]??current
}
