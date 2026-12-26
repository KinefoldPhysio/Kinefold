import {
  navy,
  shade,
  steel,
  skin,
  teal,
  band,
  pt,
  mix,
  plus,
  line,
  dot,
  rot,
  arm,
  body,
  leg,
  joint,
  path,
  effort,
  bed,
} from './drawing'
export function LowerFront({ id, t }) {
  const sitting = id === 'bandOut'
  if (['pillow', 'rolls', 'fallout'].includes(id))
    return (
      <>
        {bed(189)}
        <ellipse cx="150" cy="159" rx="69" ry="24" fill={teal} />
        {dot([150, 122], 24, shade)}
        {path('M126 122 Q130 86 168 103 L174 120 Q149 105 126 122', 3, navy, navy)}
        {[-1, 1].map((sign) => {
          const squeeze = id === 'pillow'
          const angle = id === 'rolls' ? 26 * t : id === 'fallout' && sign === 1 ? 32 * t : 0
          const ankle = [150 + sign * (squeeze ? 41 : 22), 177]
          const k = squeeze ? [150 + sign * (33 - 5 * t), 99] : pt(ankle, 78, angle - 90)
          return (
            <g key={sign}>
              {line([150 + sign * 33, 162], k, 33, navy)}
              {line(k, ankle, 24, steel)}
              {dot(k, 16, navy)}
              {line(ankle, plus(ankle, sign * 10, 4), 14, teal)}
              {squeeze && effort([150 + sign * 96, 108], [150 + sign * 57, 108], t)}
            </g>
          )
        })}
        {id === 'pillow' ? (
          <rect x={133 + 5 * t} y="78" width={34 - 10 * t} height="65" rx="8" fill="#d2dce3" />
        ) : (
          effort([153, 64], [199, 64], t)
        )}
        <text x="150" y="218" textAnchor="middle" fill={navy} fontSize="14">
          Lying on back - view from feet
        </text>
      </>
    )
  const supine = id === 'hipSlide'
  const lateral = id === 'sideStep'
  const narrow = id === 'narrow'
  const sway = id === 'shift' ? t * 29 - 14 : 0
  const step = id === 'sidestep' ? t : 0
  const height = lateral ? 24 * t : 0
  const off = step * 40 + sway + (lateral ? 45 * t - 15 : 0) + (narrow ? -12 * t : 0)
  const mid = [136 + off, (sitting ? 147 : 109) - height],
    shoulder = plus(mid, 0, -52),
    head = plus(shoulder, 0, -21)
  const a = plus(mid, -12, 0),
    b = plus(mid, 12, 0)
  let left = [109 + Math.max(0, step - 0.5) * 80, 203],
    right = [163 + Math.min(0.5, step) * 80, 203]
  if (sitting) {
    left = [104, 204]
    right = [168, 204]
  }
  if (narrow) right = plus(right, -32 * t, -6 * Math.sin(Math.PI * t))
  if (id === 'sidestep') {
    right[1] -= 8 * Math.sin(Math.PI * Math.min(1, step * 2))
    left[1] -= 8 * Math.sin(Math.PI * Math.max(0, step * 2 - 1))
  }
  if (lateral) {
    const transfer = Math.max(0, 2 * t - 1)
    left = [110 + 48 * transfer, 203 - 27 * t - 20 * Math.sin(Math.PI * transfer)]
    right = [180, 176]
  }
  if (id === 'standOut' || supine) right = pt(b, 94, 90 - 29 * t)
  let k1 = mix(a, left, 0.5),
    k2 = mix(b, right, 0.5)
  if (sitting) {
    const spacing = 21 + 23 * t
    k1 = plus(mid, -spacing, 11)
    k2 = plus(mid, spacing, 11)
  }
  const rail = !sitting && !supine
  const railY = lateral ? 81 : 98
  const grip = (sign) => [136 + 31 * sign + step * 40, rail ? railY : shoulder[1] + 42]
  return (
    <g transform={lateral ? 'translate(15 21.4) scale(.9)' : undefined}>
      {!supine && bed(214)}
      {lateral && path('M142 212 V186 H241 V212', 6, steel)}

      {sitting && <>{path('M91 210 V162 H184 V210', 6, steel)}</>}
      {supine && <rect x="83" y="8" width="143" height="216" rx="6" fill={steel} opacity=".13" />}
      {line(mid, shoulder, 32, teal)}
      {line(shoulder, head, 13, shade)}
      {dot(head, 15, skin)}
      {path(
        'M' + plus(head, -14, -3).join(' ') + ' q-1 -15 15 -14 q14 0 14 14 q-17 -8 -29 0',
        1,
        navy,
        navy,
      )}
      {dot(plus(head, -5, 0), 1.4, navy)}
      {dot(plus(head, 5, 0), 1.4, navy)}
      {leg(a, k1, left, 0, true, true)}
      {leg(b, k2, right, 0, false, true)}
      {rail && line([32, railY], [266, railY], 6, steel)}
      {arm(plus(shoulder, -12, 0), plus(shoulder, -30, 26), grip(-1))}
      {arm(plus(shoulder, 12, 0), plus(shoulder, 30, 26), grip(1))}
      {id === 'bandOut' && line(plus(k1, 0, -4), plus(k2, 0, -4), 6, band)}
      {supine && (
        <text x="226" y="64" textAnchor="middle" fill={navy} fontSize="14">
          Lie flat
        </text>
      )}
    </g>
  )
}
export function LowerSide({ id, t }) {
  const wall = ['wallSquat', 'gastro', 'soleus', 'wallKnee'].includes(id)
  const seat = id === 'seatedBend'
  const climb = id === 'step' || id === 'downStep'
  const step = id === 'downStep' ? 1 - t : id === 'step' ? t : 0
  const split = ['lunge', 'forward', 'gastro', 'soleus', 'wallKnee'].includes(id)
  let left = [110, 207],
    right = [115, 207]
  let hip = [110, 117]
  let shin = 0
  if (seat) {
    hip = [95, 158]
    left = [142, 207]
    right = [164 - 41 * t, 207]
  }
  if (split) {
    left = [wall ? 104 : 80, 207]
    right = [id === 'wallKnee' ? 186 : 164, 207]
    const x = (wall ? 137 : 116) + t * (id === 'wallKnee' ? 24 : wall ? 10 : 20)
    const reach = Math.max(x - left[0], right[0] - x)
    hip = [
      x,
      207 -
        Math.sqrt(90 ** 2 - reach ** 2) +
        (id === 'gastro' ? 0 : 3 + (id === 'soleus' ? 9 : 5) * t),
    ]
  }
  if (climb) {
    hip = [108 + 52 * step, 125 - 37 * step]
    left = [98 + 59 * step, 207 - 30 * step - 18 * Math.sin(Math.PI * step)]
    right = [163, 177]
    if (id === 'downStep') {
      hip = [161 + 12 * t, 89 + t * 43]
      left = [158 + 45 * Math.min(1, t * 2), 177 + 29 * t ** 2 - 9 * Math.sin(Math.PI * t)]
      right = [159, 177]
    }
  }
  if (id === 'wallSquat') {
    hip = [90, 133 + 21 * t]
    left = right = [140, 207]
  }
  if (id === 'oneLeg') right = plus(right, -11 * t, -17 * t)
  if (id === 'stepBack') {
    hip = [110 - 14 * t, 117 + 4 * t]
    right = plus(right, -37 * t, -11 * Math.sin(t * Math.PI))
  }
  if (id === 'tapFront') {
    hip = [110, 117 + 5 * t]
    right = plus(right, 33 * t, -9 * Math.sin(Math.PI * t) - 6 * t)
    shin = 14 * t
  }
  if (id === 'taps') right = [115 + 50 * t, 207 - 25 * t - 22 * Math.sin(Math.PI * t)]
  if (id === 'tandem') {
    const stride = Math.min(1, 1.5 * t)
    hip = [110 + 14 * stride, 121]
    right = [108 + 31 * stride, 207 - 9 * Math.sin(Math.PI * stride)]
  }
  if (id === 'heelWalk') {
    hip = [104 + 42 * t, 124]
    left = [90 + 57 * t, 207 - 15 * Math.sin(Math.PI * t)]
    right = [119, 207]
  }
  let a = joint(hip, left, 45, 1),
    b = joint(hip, right, 45, 1)
  if (seat) {
    a = joint(hip, left, 48, 1)
    b = joint(hip, right, 48, 1)
  }
  if (id === 'quadStretch') {
    b = [111, 162]
    right = pt(b, 45, 90 + 132 + 9 * t)
    shin = 132 + 9 * t
  }
  if (id === 'tke') {
    hip = [114, 122 - 4.98 * t]
    a = joint(hip, left, 45, 1)
    b = joint(hip, right, 45, 1)
  }
  const lean = split && id !== 'lunge' ? 15 * t : 0
  const sh = pt(hip, 56, -90 + lean),
    head = pt(sh, 24, -90 + lean)
  const hand =
    id === 'quadStretch'
      ? right
      : wall && id !== 'wallSquat'
        ? [211, 96]
        : wall || seat || id === 'tke'
          ? plus(sh, 29, 53)
          : [sh[0] + 42, 83]
  const rail = !wall && !seat && id !== 'tke'
  return (
    <g transform={climb ? 'translate(18 26.04) scale(.88)' : undefined}>
      {bed(217)}
      {climb &&
        path(id === 'downStep' ? 'M70 217 V187 H185 V217' : 'M140 217 V187 H238 V217', 6, steel)}
      {id === 'taps' && path('M146 218 V192 H226 V218', 5, steel)}
      {id === 'tapFront' && line([155, 215], [174, 215], 4, teal)}
      {seat && path('M53 102 L58 168 H126 M58 168 V212 M119 168 V212', 6, steel)}
      {wall &&
        line(
          id === 'wallSquat' ? [72, 26] : [221, 22],
          id === 'wallSquat' ? [72, 216] : [221, 216],
          7,
          steel,
        )}
      {rail && line([51, 85], [241, 85], 6, steel)}
      {seat && line(plus(right, -9, 8), plus(right, 20, 8), 5, teal)}
      {id === 'quadStretch' && arm(sh, [119, 92], [155, 83], true)}
      {leg(hip, a, left, id === 'downStep' ? -10 * t : 0, true)}
      {leg(hip, b, right, shin)}
      {body(hip, sh, head, lean)}
      {arm(sh, joint(sh, hand, id === 'quadStretch' ? 40 : wall && !seat ? 38 : 34, -1), hand)}
      {id === 'tke' && line([233, 163], b, 5, band)}
    </g>
  )
}
export function Foot({ id, t }) {
  const front = ['circle', 'abc', 'invert', 'evert', 'toes'].includes(id)
  if (front) {
    const angle = id === 'invert' ? 19 * t : id === 'evert' ? -15 * t : 0
    const a = id === 'circle' ? 2 * Math.PI * (t % 1) : 0
    const offset =
      id === 'abc'
        ? [
            [-20, 7],
            [0, -28],
            [20, 7],
            [14, -4],
            [-14, -4],
          ]
        : null
    const i = Math.min(4, Math.floor(t * 5))
    const travel = offset
      ? mix(offset[i], offset[(i + 1) % 5], t * 5 - i)
      : [a ? 24 * Math.sin(a) : 0, 16 * Math.cos(a) - 16]
    const origin = [150, 110]
    return (
      <>
        {line([150, 22], origin, 48, shade)}
        <g
          transform={rot(origin, angle + (Math.atan2(-travel[0], 80 + travel[1]) * 180) / Math.PI)}
        >
          <g transform={'scale(1 ' + (1 + travel[1] / 100) + ')'}>
            {path('M-23 -12 Q-21 -33 20 -12 L43 41 Q54 74 3 70 Q-54 74 -40 39Z', 2, shade, skin)}
            {[0, 1, 2, 3, 4].map((k) => (
              <g key={k}>
                {line(
                  [-30 + 16 * k, 57],
                  [-34 + 17 * k + (id === 'toes' ? (k - 2) * 4 * t : 0), 80 - 3 * k],
                  19 - 1.7 * k,
                  skin,
                )}
              </g>
            ))}
          </g>
        </g>
        {['invert', 'evert'].includes(id) &&
          line(pt(origin, 49, 90 + angle), [id === 'invert' ? 273 : 27, 159], 8, band)}
        {id === 'abc' && path('M96 197 L116 162 L136 197 M102 186 H130', 2, steel)}
        {id === 'circle' && (
          <ellipse cx="116" cy="174" rx="24" ry="16" stroke={teal} strokeWidth={3} fill="none" />
        )}
      </>
    )
  }
  const upright = ['plantar', 'dorsiflex', 'towel'].includes(id)
  const raise = id === 'rollBall' ? 18 : 0
  const pivot = [94 + (id === 'rollBall' ? 65 * (1 - t) : 0), 153 - raise]
  const angle =
    id === 'plantar'
      ? -91 + 34 * t
      : id === 'dorsiflex'
        ? -55 - 45 * t
        : id === 'towel'
          ? -70 - 26 * t
          : 0
  const at = upright ? [128, 157] : pivot
  const end = id === 'arch' ? 102 - 6 * t : 102
  const scrunch = id === 'scrunch' ? 18 * t : 0
  return (
    <>
      {bed(178)}
      {id === 'rollBall' && dot([169, 164], 14, teal)}
      {!upright && line(plus(pivot, 0, -118), pivot, 41, shade)}
      {upright && line([28, 157], at, 38, shade)}
      <g transform={rot(at, angle)}>
        {path(
          'M-20 -20 L12 -19 Q31 0 ' +
            (end - 35) +
            ' 0 Q' +
            end +
            ' -4 ' +
            (end - 15) +
            ' 20 Q40 ' +
            (id === 'arch' ? 19 - 19 * t : 14) +
            ' 12 22 Q-25 32 -20 -20Z',
          1,
          shade,
          skin,
        )}
        {line([end - 20, 10], [end + 8 - scrunch, 12 + (id === 'bigToe' ? -33 * t : 0)], 19, skin)}
        {id === 'bigToe' && line([end - 20, 16], [end + 2, 17], 10, shade)}
      </g>
      {id === 'scrunch' &&
        path('M116 176 L156 176 l12 ' + -scrunch + ' l9 ' + scrunch + ' H245', 5, teal)}
      {upright &&
        line(
          pt(at, 80, angle),
          id === 'dorsiflex' ? [254, 96] : [23, 70],
          id === 'towel' ? 14 : 7,
          id === 'towel' ? steel : band,
        )}
    </>
  )
}
