// Positions are percentages of the reference view, independent of viewport and zoom.
export const clampPoint = (v) => Math.min(100, Math.max(0, Math.round(v * 10) / 10))
export function coordinates(rect, x, y) {
  return [
    clampPoint(((x - rect.left) * 100) / rect.width),
    clampPoint(((y - rect.top) * 100) / rect.height),
  ]
}
export function shapeFor(kind, path) {
  if (path.length < 2) return null
  const [sx, sy] = path[0],
    [ex, ey] = path.at(-1)
  if (kind === 'circle') {
    const rx = Math.abs(sx - ex) / 2,
      ry = Math.abs(sy - ey) / 2
    if (rx < 0.6 || ry < 0.3) return null
    return { x: (sx + ex) / 2, y: (sy + ey) / 2, shape: { kind, rx, ry } }
  }
  if (kind !== 'draw') return null
  const n = Math.min(path.length, 200)
  const points = Array.from(
    { length: n },
    (_, i) => path[Math.round((i * (path.length - 1)) / (n - 1))],
  )
  return { x: sx, y: sy, shape: { kind, points } }
}
export function shiftMark(pin, dx, dy) {
  if (pin.shape?.kind === 'draw') {
    // Keep the entire trace rigid at the edge instead of flattening the first points to reach it.
    const xs = pin.shape.points.map(([x]) => x)
    const ys = pin.shape.points.map(([, y]) => y)
    const tx = Math.min(100 - Math.max(pin.x,...xs), Math.max(-Math.min(pin.x,...xs), dx))
    const ty = Math.min(100 - Math.max(pin.y,...ys), Math.max(-Math.min(pin.y,...ys), dy))
    const points = pin.shape.points.map(([a,b]) => [clampPoint(a+tx), clampPoint(b+ty)])
    return { x:clampPoint(pin.x+tx), y:clampPoint(pin.y+ty), shape: { kind: 'draw', points } }
  }
  return { x:clampPoint(pin.x+dx), y:clampPoint(pin.y+dy) }
}

// Approximate landmarks in the four original drawings. A suggestion is
// never part of the record until the clinician accepts it or types a label.
export function regionHint({ x, y, view }) {
  const side = view === 'Left' || view === 'Right'
  const mid = Math.abs(x - 50)
  const front = view === 'Front'
  const title = side ? view : x > 50 === front ? 'Left' : 'Right'
  if (y < 1 || y > 98 || (side && (x < 31 || x > 69))) return ''
  if (y <= 13) return mid < 10 ? 'Head' : ''
  if (y < 17) return mid < 8 ? 'Neck' : ''
  if (!side) {
    // Avoid proposing a side at the midline, or guessing a region for
    // marks well outside the figure.
    const max = y < 27 ? 30 : y < 46 ? 40 : y < 60 ? 47 : y < 70 ? 20 : 16
    if (mid > max) return ''
    if (y < 26 && mid > 16) return title + ' shoulder'
    if (y < 59 && mid > 23) {
      if (y < 34) return title + ' upper arm'
      if (y < 40) return title + ' elbow'
      if (y < 48) return title + ' forearm'
      if (y < 53) return title + ' wrist'
      return title + ' hand'
    }
    if (y < 30) return front ? 'Chest' : 'Upper back'
    if (y < 39) return front ? 'Abdomen' : 'Mid back'
    if (y < 45) return front ? 'Abdomen' : 'Lower back'
    if (y < 55 && mid < 4) return 'Pelvis'
    if (mid < 2 || (y > 60 && mid > 18)) return ''
  } else {
    if (y < 26) return title + ' shoulder'
    if (y < 45) return '' // overlapping arm and trunk
  }
  if (y < 55) return title + ' hip'
  if (y < 67) return title + ' thigh'
  if (y < 75) return title + ' knee'
  if (y < 89) return title + ' lower leg'
  if (y < 94) return title + ' ankle'
  return title + ' foot'
}

export function circleAt(x, y, zoom = 1) {
  return { x, y, shape: { kind: 'circle', rx: 11 / zoom, ry: 5.5 / zoom } }
}

/**
 * Fits a clean ellipse/circle to a freehand stroke drawn in 0..100 body-map percentage coordinates.
 * - If the user drew a rough loop around an area, snaps to an ellipse enclosing the loop's bounding box.
 * - If the user dragged outward in a line (radial drag), creates a true visual circle centered on the start point.
 */
export function fitDrawnCircle(points, zoom = 1) {
  if (!points.length) return null
  const [sx, sy] = points[0]
  const [ex, ey] = points[points.length - 1]
  let minX = sx,
    maxX = sx,
    minY = sy,
    maxY = sy
  let pathLen = 0
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
    if (i > 0) {
      const [px, py] = points[i - 1]
      pathLen += Math.hypot((x - px) * 1.8, (y - py) * 3.6)
    }
  }
  const boxW = (maxX - minX) * 1.8
  const boxH = (maxY - minY) * 3.6
  const endDist = Math.hypot((ex - sx) * 1.8, (ey - sy) * 3.6)
  // Loop detection: drew around an area (path wraps back or sweeps both axes with curved perimeter)
  const isLoop = points.length >= 6 && boxW >= 12 / zoom && boxH >= 12 / zoom && pathLen > Math.max(boxW, boxH) * 1.65
  const round1 = (n) => Math.round(n * 10) / 10
  if (isLoop) {
    const cx = round1((minX + maxX) / 2)
    const cy = round1((minY + maxY) / 2)
    const rxSvg = Math.max(4 / zoom, Math.min(82, boxW / 2))
    const rySvg = Math.max(4 / zoom, Math.min(82, boxH / 2))
    return {
      x: cx,
      y: cy,
      shape: { kind: 'circle', rx: round1(rxSvg / 1.8), ry: round1(rySvg / 3.6) },
    }
  }
  // Radial drag fallback: centered at touch-down, true visual circle in 180x360 space
  const r = Math.max(4 / zoom, Math.min(82, endDist))
  return {
    x: round1(sx),
    y: round1(sy),
    shape: { kind: 'circle', rx: round1(r / 1.8), ry: round1(r / 3.6) },
  }
}
