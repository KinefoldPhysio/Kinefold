// Shared primitives for the exercise illustrations. Positions are drawing units only.
export const navy = 'var(--movement-trousers,#233c53)',
  teal = '#208076',
  sleeve = '#329b8e',
  skin = '#ebb38b',
  shade = '#b47854',
  steel = '#889caf',
  accent = 'var(--motion-highlight,#bc5227)',
  band = '#bb6294'
export const rad = Math.PI / 180
/** @param {number[]} start */
export const pt = ([x, y], l, a) => [x + l * Math.cos(a * rad), y + l * Math.sin(a * rad)]
/** @param {number[]} start */
export const plus = ([x, y], dx, dy) => [x + dx, y + dy]
/** @param {number[]} start @param {number[]} end */
export const mix = ([x, y], [u, v], t) => [x + (u - x) * t, y + (v - y) * t]
/** @param {number[]} start @param {number[]} end */
export function joint([x, y], [u, v], l = 37, s = 1) {
  const a = u - x,
    b = v - y,
    r = s * Math.sqrt(Math.max(0, (l * l) / Math.max(1, a * a + b * b) - 0.25))
  return [(u + x) / 2 + b * r, (v + y) / 2 - a * r]
}
export function line(a, b, w = 4, c = steel) {
  return (
    <line
      x1={a[0]}
      y1={a[1]}
      x2={b[0]}
      y2={b[1]}
      stroke={c}
      strokeWidth={w}
      strokeLinecap="round"
    />
  )
}
export function dot(p, r, c) {
  return <circle cx={p[0]} cy={p[1]} r={r} fill={c} />
}
export function path(d, w = 4, c = steel, fill = 'none') {
  return (
    <path
      d={d}
      stroke={c}
      strokeWidth={w}
      fill={fill}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  )
}
export function rot(p, a = 0) {
  return 'translate(' + p.join(' ') + ') rotate(' + a + ')'
}
export function arm(a, b, c, rear = false) {
  return (
    <g>
      {line(a, b, 14, rear ? shade : '#d69266')}
      {line(a, mix(a, b, 0.46), 18, rear ? teal : sleeve)}
      {line(b, c, 12, rear ? shade : skin)}
      {dot(c, 7, rear ? shade : skin)}
    </g>
  )
}
export function leg(a, b, c, angle = 0, rear = false, front = false) {
  return (
    <g>
      {line(a, b, 19, rear ? steel : navy)}
      {line(b, c, 14, rear ? steel : 'var(--movement-shin,#31586e)')}
      {front ? (
        <g>
          {line(c, plus(c, 0, 5), 15, rear ? steel : teal)}
          {line(plus(c, -7, 9), plus(c, 7, 9), 2, 'white')}
        </g>
      ) : (
        <g transform={rot(c, angle)}>
          {path(
            'M-7 -4 H6 Q8 2 19 4 L20 9 H-7 Z',
            0,
            'none',
            rear ? steel : 'var(--movement-shoe,#207768)',
          )}
          {line([-7, 9], [20, 9], 1.7, '#fff')}
        </g>
      )}
    </g>
  )
}
export function face(p, angle = 0, scale = 1) {
  return (
    <g transform={rot(p, angle) + ' scale(' + scale + ')'}>
      {path(
        'M-13 -2 Q-12 -17 1 -16 Q15 -16 14 -1 L18 4 L14 6 Q15 15 9 15 L-3 13 Q-13 10 -13 -2Z',
        0,
        'none',
        skin,
      )}
      {path(
        'M-11 10 Q-21 -14 -4 -18 Q12 -21 15 -11 Q8 -6 2 -7 L-1 1 Q-6 -4 -5 2 L-1 6 L-3 10Z',
        0,
        'none',
        navy,
      )}
      {dot([10, -1], 1.3, navy)}
    </g>
  )
}
export function body(hip, shoulder, head, angle = 0) {
  return (
    <g>
      {line(shoulder, head, 14, shade)}
      {line(hip, shoulder, 31, teal)}
      {face(head, angle)}
    </g>
  )
}
export function effort(a, b, t) {
  const end = mix(a, b, 0.65 + 0.35 * t)
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) / rad
  return (
    <g opacity={0.35 + 0.65 * t}>
      {line(a, end, 4, accent)}
      {line(end, pt(end, 10, angle - 140), 4, accent)}
      {line(end, pt(end, 10, angle + 140), 4, accent)}
    </g>
  )
}
export function glow(at, t, r = 15) {
  return (
    <g opacity={0.25 + 0.75 * t}>
      {dot(at, r * (0.6 + 0.4 * t), accent)}
      {dot(at, 4, 'white')}
    </g>
  )
}
export function bed(y = 195) {
  return line([15, y], [285, y], 3, '#a4b7c6')
}
