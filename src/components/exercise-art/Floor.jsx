import {
  navy,
  steel,
  skin,
  shade,
  teal,
  pt,
  plus,
  joint,
  mix,
  line,
  path,
  dot,
  arm,
  leg,
  face,
  effort,
  glow,
  bed,
} from './drawing'
export function Supine({ id, t }) {
  const lift = id === 'bridge' ? t * 28 : 0
  const shoulder = [77, 165],
    hip = [77 + Math.sqrt(62 ** 2 - lift ** 2), 165 - lift],
    head = [48, 161]
  const heel = [199, 171]
  let other = heel,
    otherKnee = joint(hip, heel, 44, 1),
    foot = heel,
    knee = otherKnee,
    angle = 0,
    otherAngle = 0
  const straight = ['heel', 'quadSet', 'saq', 'glutes', 'slr', 'dig'].includes(id)
  if (straight) {
    const flex = id === 'heel' ? 36 * t : id === 'quadSet' ? 3 * (1 - t) : id === 'dig' ? 14 : 0
    foot = [hip[0] + Math.sqrt(88 ** 2 - 6 ** 2) - flex, 171]
    knee = joint(hip, foot, 44, 1)
    angle = -76 + flex * 1.52
    if (id === 'slr') {
      knee = pt(hip, 44, 3 - 35 * t)
      foot = pt(hip, 88, 3 - 35 * t)
      angle = -80 - 35 * t
    }
    if (id === 'saq') {
      knee = pt(hip, 44, -18)
      foot = pt(knee, 44, 26 - 44 * t)
      angle = -63 - 44 * t
    }
    if (id !== 'slr') {
      other = [226, 171]
      otherKnee = [183, 168]
      otherAngle = -79
    }
  }
  if (id === 'lyingMarch' || id === 'hug') {
    const a = id === 'hug' ? 49 : 27
    knee = pt(hip, 44, -45 - a * t)
    const shin = 45 - (id === 'hug' ? 30 : 0) * t
    foot = pt(knee, 44, shin)
    angle = shin - 78
  }
  if (id === 'hamStretch') {
    knee = pt(hip, 44, -68)
    foot = pt(knee, 44, 15 - 67 * t)
    angle = -78 - 67 * t
  }
  if (id === 'bug') {
    otherKnee = pt(hip, 44, -90)
    other = pt(otherKnee, 44, 0)
    otherAngle = -84
    knee = pt(hip, 44, -90 + 48 * t)
    foot = pt(knee, 44, 49 * t)
    angle = -80 + 49 * t
  }
  const reach = id === 'punch' ? 8 * t : 0
  const shoulderAt = plus(shoulder, 0, -reach)
  let elbow = [106, 174],
    hand = [141, 174]
  if (id === 'hamStretch') {
    hand = mix(hip, knee, 0.68)
    elbow = joint(shoulder, hand, 38, 1)
  }
  if (id === 'punch') {
    elbow = plus(shoulderAt, 0, -33)
    hand = plus(elbow, 0, -33)
  }
  if (id === 'overhead') {
    elbow = pt(shoulder, 31, -13 - 120 * t)
    hand = pt(shoulder, 62, -13 - 120 * t)
  }
  if (id === 'hug') {
    hand = mix([137, 144], mix(hip, knee, 0.75), t)
    elbow = joint(shoulder, hand, 34, 1)
  }
  const tilt = id === 'pelvis' ? t : 0
  return (
    <>
      {bed(182)}
      {line([29, 174], [65, 174], 11, steel)}
      {leg(hip, otherKnee, other, otherAngle, true)}
      {id === 'saq' && dot(plus(knee, 0, 20), 11, steel)}
      {leg(hip, knee, foot, angle)}
      {line(shoulder, head, 13, shade)}
      {face(head, -90 + (id === 'nod' ? 12 * t : 0))}
      {path('M77 164 Q108 ' + (151 + 13 * tilt - lift * 0.5) + ' ' + hip.join(' '), 29, teal)}
      {arm(shoulderAt, elbow, hand)}
      {id === 'overhead' && line(plus(hand, 0, -6), plus(hand, 0, 6), 8, skin)}
      {id === 'glutes' && glow(hip, t)}
      {id === 'brace' && (
        <>
          {glow([116, 145], t)}
          {effort([116, 97], [116, 128], t)}
        </>
      )}
      {id === 'pelvis' && effort([109, 94], [109, 133], t)}
      {id === 'quadSet' && effort([185, 102], [185, 147], t)}
      {id === 'dig' && effort([220, 133], [194, 153], t)}
      {id === 'nod' && effort([49, 110], [73, 128], t)}
    </>
  )
}
export function SideLying({ id, t }) {
  if (id === 'book') {
    const bottom = [143, 174],
      top = pt(bottom, 53, -90 - 65 * t)
    const center = mix(bottom, top, 0.5)
    const moving = pt(top, 97, -135 * t)
    return (
      <>
        {bed(189)}
        {line(bottom, top, 30, teal)}
        {dot(center, 29, '#213b50')}
        {dot(pt(center, 26, -70 * t), 7, skin)}
        {arm(bottom, [191, 174], [240, 174], true)}
        {arm(top, mix(top, moving, 0.5), moving)}
        <text x="150" y="217" textAnchor="middle" fontSize="14" fill={steel}>
          View from head - keep knees together
        </text>
      </>
    )
  }
  const hip = [140, 159],
    shoulder = [80, 159],
    head = [47, 159]
  let knee = [183, 162],
    foot = [227, 166],
    baseKnee = knee,
    baseFoot = foot,
    angle = -85
  if (id === 'clam') {
    baseFoot = [214, 166]
    baseKnee = joint(hip, baseFoot, 44, 1)
    foot = baseFoot
    // Bent legs project shorter in the frontal view as the thighs rotate.
    baseKnee = [176, 161]
    knee = plus(baseKnee, 0, id === 'clam' ? -19 * t : 0)
    angle = -80
  }
  if (id === 'abduction' || id === 'adduction') {
    if (id === 'adduction') {
      baseKnee = [174, 131]
      baseFoot = [192, 170]
    }
    knee = pt(hip, 44, 4 - 29 * t)
    foot = pt(hip, 88, 4 - 29 * t)
    angle = -85 - 29 * t
  }

  return (
    <>
      {bed(177)}
      {line([26, 172], [65, 172], 9, steel)}
      {leg(hip, baseKnee, baseFoot, id === 'adduction' ? 0 : -83, true)}
      {line(hip, shoulder, 31, teal)}
      {line(shoulder, head, 14, shade)}
      {face(head, -86)}
      {leg(hip, knee, foot, angle)}
      {arm(shoulder, [100, 136], [106, 166])}
    </>
  )
}
function socket(a, b, upper, torso) {
  const distance = Math.hypot(b[0] - a[0], b[1] - a[1])
  const angle =
    Math.atan2(b[1] - a[1], b[0] - a[0]) -
    Math.acos(Math.min(1, (upper ** 2 + distance ** 2 - torso ** 2) / (2 * upper * distance)))
  return pt(a, upper, (angle * 180) / Math.PI)
}
export function Floor({ id, t }) {
  const cat = id === 'cat'
  const plank = id === 'sidePlank' || id === 'plank'
  const prone = id === 'prone' || id === 'proneLeg'
  // Side projection. Hands, supporting knee and ankle stay planted.
  const base = [164, 182],
    toes = [212, 182]
  const rock = id === 'rock' ? t : 0
  let hip = pt(base, 48, -90 + 39 * rock)
  let hand = [98, 183],
    shoulder = socket(hand, hip, 50, 66)
  let knee = base,
    foot = toes,
    shoe = 0
  let elbow = mix(shoulder, hand, 0.5)
  if (plank) {
    knee = [192, 182]
    foot = id === 'sidePlank' ? [211, 179] : [236, 182]
    elbow = [88, 182]
    hand = [52, 182]
    // Fixed elbow, knee, upper arm and thigh. Close the chain at the shoulder.
    hip = pt(knee, 44, 182 + 17 * t)
    shoulder = socket(elbow, hip, 36, 66)
  } else if (prone) {
    hip = [143, 176]
    knee = pt(hip, 44, id === 'proneLeg' ? 4 - 18 * t : 4)
    foot = pt(hip, 88, id === 'proneLeg' ? 4 - 18 * t : 4)
    shoulder = pt(hip, 62, 184 + (id === 'prone' ? 24 * t : 0))
    elbow = plus(shoulder, Math.sqrt(36 ** 2 - (182 - shoulder[1]) ** 2), 182 - shoulder[1])
    hand = plus(elbow, -39, 0)
    shoe = id === 'proneLeg' ? -18 * t : 0
  }
  if (id === 'thread') {
    shoulder = plus(shoulder, 5 * t, 23 * t)
    elbow = joint(shoulder, hand, 25, 1)
  }
  const head = plus(shoulder, -28, plank || prone ? -6 : cat ? -8 + 16 * t : -5)
  let frontHand = hand,
    frontElbow = elbow
  if (id === 'quadArm' || id === 'bird') {
    const start = (Math.atan2(hand[1] - shoulder[1], hand[0] - shoulder[0]) * 180) / Math.PI
    const angle = start + (180 - start) * t
    frontElbow = pt(shoulder, 25, angle)
    frontHand = pt(shoulder, 50, angle)
  }
  if (id === 'thread') {
    frontHand = [98 + 42 * t, 183]
    frontElbow = joint(shoulder, frontHand, 25, 1)
  }
  if (id === 'turnQuad') {
    frontHand = plus(head, 9, -6)
    const bent = joint(shoulder, frontHand, 25, 1)
    frontElbow = mix(mix(shoulder, frontHand, 0.5), bent, 1 - 1.85 * t)
  }
  if (id === 'bird') {
    knee = pt(hip, 48, 90 - 96 * t)
    foot = pt(knee, 48, -6 * t)
    shoe = 12 * t
  }
  if (id === 'quadSlide') {
    foot = [212 + (Math.sqrt(96 ** 2 - 48 ** 2) - 48) * t, 182]
    knee = joint(hip, foot, 48, -1)
    shoe = 0
  }
  return (
    <g
      transform={
        id === 'proneLeg' || id === 'prone' || plank ? 'translate(300 0) scale(-1 1)' : undefined
      }
    >
      {bed(192)}
      {!plank && !prone && leg(hip, base, toes, 0, true)}
      {id === 'proneLeg' && leg(hip, [187, 179], [231, 182], 0, true)}
      {id === 'sidePlank' ? (
        <>
          {leg(hip, knee, foot, shoe, true)}
          {leg(plus(hip, 0, -10), plus(knee, 0, -11), plus(foot, 0, -10), shoe)}
        </>
      ) : (
        leg(hip, knee, foot, shoe)
      )}
      {arm(shoulder, elbow, hand, true)}
      {path(
        'M' +
          hip.join(' ') +
          ' Q' +
          (hip[0] + shoulder[0]) / 2 +
          ' ' +
          ((hip[1] + shoulder[1]) / 2 + (cat ? 23 - 44 * t : 0)) +
          ' ' +
          shoulder.join(' '),
        29,
        teal,
      )}
      {line(shoulder, head, 12, shade)}
      {id === 'sidePlank' ? (
        <>
          {dot(head, 14, skin)}
          {path(
            'M' + plus(head, 1, -14).join(' ') + ' q-23 0 -11 25 l9 2 q-9 -11 2 -27',
            1,
            navy,
            navy,
          )}
          {dot(plus(head, 0, -5), 1.3, navy)}
          {dot(plus(head, 0, 5), 1.3, navy)}
          {line(plus(head, 8, -2), plus(head, 8, 2), 1.4, shade)}
        </>
      ) : (
        face(head, 103, 0.9)
      )}
      {id === 'sidePlank'
        ? arm(plus(shoulder, 0, -10), plus(mix(shoulder, hip, 0.5), 0, -20), plus(hip, 0, -12))
        : arm(shoulder, frontElbow, frontHand)}
    </g>
  )
}
