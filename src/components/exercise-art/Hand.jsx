import {
  navy,
  skin,
  shade,
  steel,
  band,
  teal,
  pt,
  plus,
  mix,
  line,
  path,
  dot,
  rot,
  effort,
} from './drawing'
function palm() {
  return (
    <g>
      {path('M120 219 L118 173 Q96 140 107 107 H192 Q198 148 177 178 L177 219Z', 1, shade, skin)}
      {line([121, 219], [176, 219], 18, teal)}
      {path('M119 129 Q150 121 181 130 M131 171 Q155 150 142 136', 2, shade)}
    </g>
  )
}
export function Hand({ id, t }) {
  const opening = id === 'spread' || id === 'openBand'
  const s = opening ? t : 0
  const points = [0, 1, 2, 3].map((i) => [117 + i * 21, 111])
  const ends = points.map((p, i) => pt(p, [72, 82, 74, 56][i], -90 + (i - 1.5) * 14 * s))
  const thumb = [118, 161]
  const finger = Math.min(3, Math.floor(t * 4))
  const touch = id === 'oppose' ? Math.sin(Math.PI * (4 * t - finger)) ** 2 : 0
  const target = [121 + finger * 13, 87 + finger * 6]
  if (id === 'oppose') ends[finger] = mix(ends[finger], target, touch)
  const thumbEnd =
    id === 'oppose'
      ? mix([69, 112], target, touch)
      : id === 'thumbSide'
        ? pt(thumb, 68, -103 - 54 * t)
        : pt(thumb, 67, -119 - 16 * s)
  if (id === 'thumbUp') {
    const tip = pt([148, 152], 63, -109 - 46 * t)
    return (
      <>
        {path(
          'M150 217 Q145 168 127 125 L125 36 Q136 24 145 38 L166 100 Q193 157 180 217Z',
          1,
          shade,
          skin,
        )}
        {line([148, 152], tip, 25, skin)}
        {dot(tip, 12, skin)}
        {path('M151 138 L' + tip.join(' '), 2, shade)}
        {line([140, 213], [188, 213], 14, teal)}
      </>
    )
  }
  if (['hook', 'fist', 'tabletop', 'ball'].includes(id)) {
    const base = [121, 100]
    const a = id === 'hook' ? 0 : t * (id === 'ball' ? 64 : 88)
    const bend = id === 'tabletop' ? 0 : t * (id === 'ball' ? 57 : id === 'fist' ? 87 : 91)
    const p = pt(base, 39, a - 90),
      q = pt(p, 29, a + bend - 90),
      tip = pt(q, 22, a + 1.7 * bend - 90)
    return (
      <>
        {line([109, 215], [109, 171], 38, shade)}
        {line([112, 170], base, 38, skin)}
        {id === 'ball' && dot([159, 109], 28 - 7 * t, teal)}

        {line(base, p, 21, skin)}
        {line(p, q, 19, skin)}
        {line(q, tip, 17, skin)}
        {dot(p, 4, shade)}
        {dot(q, 3, shade)}
        {line([113, 147], [148, id === 'fist' ? 119 : 128], 21, shade)}
        {line([88, 209], [130, 209], 18, teal)}
      </>
    )
  }
  return (
    <>
      {palm()}
      {ends.map((end, i) => (
        <g key={i}>
          {line(points[i], end, 19, skin)}
          {dot(plus(end, 0, 3), 5, '#f6ccab')}
          {line(
            plus(mix(points[i], end, 0.45), -4, 0),
            plus(mix(points[i], end, 0.45), 4, 0),
            1.5,
            shade,
          )}
        </g>
      ))}
      {id === 'oppose' ? (
        <>
          {line(thumb, plus(mix(thumb, thumbEnd, 0.53), -13 * touch, -5 * touch), 22, skin)}
          {line(plus(mix(thumb, thumbEnd, 0.53), -13 * touch, -5 * touch), thumbEnd, 19, skin)}
        </>
      ) : (
        line(thumb, thumbEnd, 23, skin)
      )}
      {dot(thumbEnd, 6, '#f6ccab')}
      {id === 'openBand' &&
        path(
          'M' +
            ends.map((p, i) => mix(points[i], p, 0.8).join(' ')).join(' L') +
            ' L' +
            thumbEnd.join(' ') +
            ' Z',
          4,
          band,
        )}
    </>
  )
}
export function Wrist({ id, t, phase = 0 }) {
  const moving = id === 'wrist' || id === 'dev' || id === 'wristCircle'
  const hold = id === 'extHold' || id === 'flexHold'
  const stretch = id === 'extStretch' || id === 'flexStretch'
  const reverse = id === 'flexHold' || id === 'flexStretch'
  const pivot = [153, 116]
  const angle =
    id === 'twist'
      ? 0
      : moving
        ? id === 'wristCircle'
          ? 27 * Math.sin(Math.PI * 2 * t)
          : (-1 + 2 * t) * (id === 'dev' ? 22 : 44)
        : hold
          ? 0
          : stretch
            ? 42 * t
            : 69 * t - 35
  const tip = pt(pivot, 72, angle)
  const support = phase > 0.5 ? Math.min(1, (phase - 0.5) * 18, (1 - phase) * 18) : 0
  const helper = plus(tip, 0, 12 + 20 * (1 - support))
  const twist = id === 'twist'
  return (
    <>
      {!stretch && !twist && id !== 'dev' && (
        <>
          {line([22, 140], [148, 140], 10, steel)}
          {line([144, 140], [144, 205], 9, steel)}
        </>
      )}
      <g>
        {line([39, 116], pivot, 34, shade)}
        {line([40, 116], [137, 116], 35, skin)}
        {line([38, 117], [65, 117], 41, teal)}
        <g transform={rot(pivot, angle)}>
          <g
            transform={
              twist
                ? 'scale(1 ' + (0.27 + 0.73 * Math.abs(Math.cos(t * Math.PI))) + ')'
                : id === 'wristCircle'
                  ? 'scale(' + (0.87 + 0.13 * Math.cos(2 * Math.PI * t)) + ' 1)'
                  : undefined
            }
          >
            {line([0, 0], [37, 0], 30, skin)}
            {line([31, 1], [74, 2], 16, skin)}
            {(id === 'dev' || twist || id === 'wristCircle') &&
              [-1, 0, 1].map((i) => (
                <g key={i}>{line([28, 12 * i], [75 - 6 * Math.abs(i), 12 * i], 11, skin)}</g>
              ))}
            {line([15, -6], [37, twist ? -28 + 56 * t : reverse ? 21 : -21], 13, shade)}
            {twist && (
              <g opacity={1 - t}>{path('M5 -9 Q16 -3 8 11 M19 -10 Q24 0 20 10', 1.5, shade)}</g>
            )}
          </g>
        </g>
      </g>
      {hold && (
        <>
          {line([195, 32], [192, 83], 22, shade)}
          {line([192, 83], [175, 95], 19, skin)}
          {effort([189, 161], [189, 125], t)}
        </>
      )}
      {stretch && (
        <>
          {line([262, 33], plus(tip, 6, -14), 17, shade)}
          {dot(plus(tip, 3, -9), 10, skin)}
          {effort(plus(tip, 18, -46), plus(tip, 18, -12), t)}
        </>
      )}
      {id === 'lower' && (
        <>
          <g opacity={support}>
            {line(plus(helper, 34, 42), helper, 16, shade)}
            {dot(helper, 10, skin)}
          </g>
          <text x="150" y="31" textAnchor="middle" fontSize="14" fill={navy}>
            {phase > 0.5 ? 'Assist the lift' : 'Lower without help'}
          </text>
        </>
      )}
      {id === 'wristCircle' &&
        path('M218 83 C233 83 233 149 218 149 C203 149 203 83 218 83Z', 2, steel)}
      {(reverse || twist) && (
        <text textAnchor="middle" x="145" y="28" fontSize="14" fill={navy}>
          {twist ? 'Palm up to palm down' : 'Palm up'}
        </text>
      )}
    </>
  )
}
