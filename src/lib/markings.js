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
  const x = clampPoint(pin.x + dx),
    y = clampPoint(pin.y + dy)
  if (pin.shape?.kind === 'draw') {
    const points = pin.shape.points.map(([a, b]) => [clampPoint(a + dx), clampPoint(b + dy)])
    return { x, y, shape: { kind: 'draw', points } }
  }
  return { x, y }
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

export function circleAt(x, y) {
  return { x, y, shape: { kind: 'circle', rx: 11, ry: 5.5 } }
}
