import {
  navy,
  steel,
  skin,
  shade,
  teal,
  sleeve,
  accent,
  band,
  pt,
  plus,
  joint,
  mix,
  line,
  path,
  dot,
  arm,
  face,
  body,
  effort,
  glow,
} from './drawing'
export function Neck({ id, t }) {
  const tilt = id === 'tilt' || id === 'trap'
  const press = id === 'neckSide' || id === 'neckTurn'
  const side = id === 'neckFront' || id === 'neckBack'
  const x = id === 'turn' ? 15 * t : 0
  const p = side ? (id === 'neckFront' ? [184, 59] : [118, 59]) : [183, 61]
  return (
    <>
      {path(
        'M60 226 L67 160 Q70 136 116 133 L137 122 L164 122 L185 133 Q230 137 233 163 L240 226Z',
        0,
        'none',
        teal,
      )}
      {line([150, 130], [150, 89], 34, shade)}
      {side ? (
        face([150, 71], 0, 2)
      ) : (
        <g transform={'rotate(' + (tilt ? -25 * t : 0) + ' 150 116)'}>
          {dot([120, 70], 7, shade)}
          {dot([180, 70], 7, shade)}
          <ellipse cx="150" cy="68" rx="32" ry="44" fill={skin} />
          {path('M117 61 Q108 17 150 19 Q191 20 182 61 L174 48 Q154 53 127 43 Z', 0, 'none', navy)}
          {dot([139 + x, 64], 2.8, navy)}
          {dot([161 + x * 0.6, 64], 2.8, navy)}
          {path('M' + (150 + x) + ' 67 l' + (x * 0.4 - 2) + ' 11 l5 1', 2, shade)}
          {line([144 + x, 91], [156 + x, 91], 2, shade)}
        </g>
      )}
      {(side || press) && (
        <>
          {arm(
            id === 'neckBack' ? [99, 152] : [208, 152],
            id === 'neckBack' ? [55, 109] : [248, 112],
            p,
          )}
          {line(plus(p, 0, -15), plus(p, 0, 20), 17, skin)}
          {effort([148, 14], [id === 'neckBack' ? 104 : 199, 14], t)}
          {id === 'neckTurn' && effort([144, 91], [166, 81], t)}
        </>
      )}
      {id === 'trap' && line([165, 115], [204, 136], 7, accent)}
      {id === 'turn' && effort([202, 92], [249, 92], t)}
    </>
  )
}
export function Torso({ id, t }) {
  const side = id === 'sideReach',
    rotation = id === 'seatedTurn'
  // Looking down keeps both knees in frame and makes the turn visible.
  if (rotation)
    return (
      <>
        <rect x="83" y="95" width="134" height="104" rx="16" fill={steel} opacity=".2" />
        {line([89, 191], [211, 191], 10, steel)}
        {[-1, 1].map((sign) => (
          <g key={sign}>
            {line([150 + sign * 32, 57], [150 + sign * 36, 33], 19, teal)}
            {line([150 + sign * 26, 154], [150 + sign * 32, 59], 33, navy)}
          </g>
        ))}
        <g transform={'rotate(' + 43 * t + ' 150 141)'}>
          {line([94, 141], [206, 141], 52, teal)}
          {arm([87, 139], [100, 88], [160, 108])}
          {arm([213, 139], [200, 88], [140, 108])}
          {dot([150, 136], 33, skin)}
          {dot([150, 104], 6, skin)}
          {dot([150, 143], 32, navy)}
        </g>
        <text x="150" y="223" textAnchor="middle" fill={navy} fontSize="14">
          From above - keep knees facing forward
        </text>
      </>
    )
  const bend = side ? 18 * t : 0
  const a = id === 'roll' ? 2 * Math.PI * t : 0
  const offset = id === 'roll' ? 5 * Math.cos(a) : 0
  const shrink = id === 'squeeze' ? 8 * t : 0
  const sh = [94 + shrink + offset, 112 - 12 * Math.sin(a)],
    other = [206 - shrink - offset, 112 - 12 * Math.sin(a)]
  const rear = id === 'squeeze' || id === 'wallShift' || id === 'sideHold'
  const shift = id === 'wallShift' ? 28 * t - 14 : 0
  let leftElbow = plus(sh, -6, 52),
    rightElbow = plus(other, 6, 52)
  let leftHand = plus(leftElbow, 3, 46),
    rightHand = plus(rightElbow, -3, 46)
  if (id === 'crossover') {
    leftElbow = pt(sh, 55, 31 - 25 * t)
    leftHand = pt(sh, 106, 31 - 25 * t)
    rightHand = plus(leftElbow, -3, 8)
    rightElbow = joint(other, rightHand, 51, 1)
  }
  if (id === 'scaption' || id === 'proneT' || id === 'proneY') {
    const degrees = id === 'scaption' ? 83 - 90 * t : id === 'proneT' ? 0 : -38
    const length = id === 'scaption' ? 41 : 45 * Math.cos(0.23 * t)
    rightElbow = pt(other, length, degrees)
    rightHand = pt(other, length * 2, degrees)
    leftElbow = pt(sh, length, 180 - degrees)
    leftHand = pt(sh, 2 * length, 180 - degrees)
  }
  if (id === 'wallShift') {
    leftHand = [100 - shift, 63]
    rightHand = [200 - shift, 63]
    leftElbow = [75, 106]
    rightElbow = [225, 106]
  }
  const prone = id === 'proneT' || id === 'proneY'
  return (
    <>
      {id === 'sideHold' && line([233, 28], [233, 217], 11, steel)}
      {id === 'wallShift' && path('M35 217 V25 H265 V217', 3, steel)}
      {side && (
        <>
          {path('M118 221 V184 H182 V221', 6, steel)}
          {line([135, 179], [135, 218], 19, navy)}
          {line([165, 179], [165, 218], 19, navy)}
        </>
      )}
      <g
        transform={
          (side ? 'translate(28.5 8) scale(.81) ' : '') +
          'translate(' +
          shift +
          ' 0) rotate(' +
          bend +
          ' 150 208)' +
          (prone ? ' translate(45 1) scale(.7 .64)' : '')
        }
      >
        {path(
          'M117 212 L' + sh.join(' ') + ' Q150 84 ' + other.join(' ') + ' L184 212Z',
          12,
          teal,
          teal,
        )}
        {line([150, 108], [150, 72], 24, shade)}
        {rear || prone ? (
          dot([150, 62], 29, navy)
        ) : (
          <>
            {dot([150, 62], 30, skin)}
            {path('M121 59 Q119 27 151 30 Q179 31 180 59 Q152 41 121 59', 2, navy, navy)}
            {dot([139, 62], 2.5, navy)}
            {dot([161, 62], 2.5, navy)}
            {line([145, 78], [155, 78], 2, shade)}
          </>
        )}
        {arm(sh, leftElbow, leftHand)}
        {arm(other, rightElbow, rightHand)}

        {id === 'squeeze' && (
          <>
            {effort([100, 132], [139, 137], t)}
            {effort([200, 132], [161, 137], t)}
          </>
        )}
        {id === 'sideHold' && (
          <>
            {line([222, 134], [222, 161], 13, steel)}
            {effort([167, 142], [207, 142], t)}
          </>
        )}
        {prone && (
          <>
            {glow(leftHand, t, 10)}
            {glow(rightHand, t, 10)}
            {dot(plus(leftHand, 0, -4), 5, skin)}
            {dot(plus(rightHand, 0, -4), 5, skin)}
          </>
        )}
      </g>
      {prone && (
        <>
          {line([26, 201], [274, 201], 4, steel)}
          {line([125, 182], [175, 182], 26, teal)}
          {[-1, 1].map((sign) => {
            const root = [150 + sign * 27, 182],
              angle = sign === 1 ? -12 * t : 180 + 12 * t
            return (
              <g key={sign}>
                {arm(root, pt(root, 42, angle), pt(root, 84, angle))}
                {line(pt(root, 84, angle), plus(pt(root, 84, angle), 0, -8), 5, skin)}
              </g>
            )
          })}
          {dot([150, 181], 16, navy)}
          <text x="150" y="225" textAnchor="middle" fill={navy} fontSize="14">
            Face down · lift off the surface
          </text>
        </>
      )}
    </>
  )
}
export function Rotation({ id, t }) {
  const out = id === 'outBand' || id === 'stick' || id === 'sideRotate'
  const held = id === 'outHold' || id === 'inHold'
  const pivot = [207, 142]
  const degrees = held ? -90 : out ? -134 + 67 * t : -67 - 65 * t
  const hand = pt(pivot, 86, degrees)
  const inside = id === 'inHold' || id === 'inBand'
  if (id === 'sideRotate') {
    // Looking along the upper arm so rotation remains in the plane of the drawing.
    const elbow = [147, 83],
      wrist = pt(elbow, 91, 28 - 61 * t)
    return (
      <>
        {line([20, 187], [280, 187], 4, steel)}
        <ellipse cx="135" cy="144" rx="46" ry="41" fill={teal} />
        {dot([129, 149], 27, navy)}
        {dot([154, 150], 6, skin)}
        {line([123, 101], [158, 101], 13, steel)}
        {dot(elbow, 16, sleeve)}
        {line(elbow, wrist, 16, skin)}
        {dot(elbow, 7, shade)}
        {dot(wrist, 11, skin)}
        <text x="150" y="215" textAnchor="middle" fill={navy} fontSize="14">
          Side-lying, viewed from above the head
        </text>
      </>
    )
  }
  return (
    <>
      <ellipse cx="137" cy="157" rx="77" ry="36" fill={teal} />
      {dot([132, 153], 31, navy)}
      {dot([132, 118], 6, skin)}
      {line([186, 157], pivot, 20, sleeve)}
      {line(pivot, hand, 16, skin)}
      {dot(pivot, 7, shade)}
      {held ? (
        <>
          {line([inside ? 192 : 222, 28], [inside ? 192 : 222, 117], 10, steel)}
          {effort([207, 15], [inside ? 165 : 249, 15], t)}
        </>
      ) : id === 'stick' ? (
        <>
          {line(plus(hand, -135, 0), plus(hand, 10, 0), 6, steel)}
          {line([71, 150], plus(hand, -105, 0), 16, skin)}
        </>
      ) : (
        <>
          {line([inside ? 281 : 20, 72], hand, 5, band)}
          {dot([inside ? 281 : 20, 72], 7, steel)}
        </>
      )}
      {dot(hand, 11, skin)}
      <text x="150" y="218" textAnchor="middle" fontSize="14" fill={navy}>
        Top view · elbow beside your ribs
      </text>
    </>
  )
}
export function UpperSide({ id, t }) {
  const wall = ['frontPress', 'wallSlide', 'push', 'plus'].includes(id)
  const lean =
    id === 'thoracic'
      ? -15 * t
      : id === 'slide'
        ? 24 * t
        : id === 'pendulum'
          ? 42
          : id === 'push'
            ? 12 * t
            : 0
  const hip = [102 + (id === 'push' ? 10 * t : id === 'pendulum' ? 5 * (1 - 2 * t) : 0), 202]
  const sh = pt(hip, 94, lean - 90)
  const head = pt(sh, 44, lean - 90)
  if (id === 'plus') {
    head[0] -= 7 * t
    hip[0] -= 7 * t
  }
  let elbow = [sh[0] + 6, sh[1] + 47],
    hand = plus(elbow, 49, 0)
  if (id === 'slide' || id === 'tableElbow') {
    elbow = id === 'slide' ? [sh[0] + Math.sqrt(58 ** 2 - (157 - sh[1]) ** 2), 157] : [129, 157]
    hand = id === 'slide' ? plus(elbow, 57, 0) : pt(elbow, 55, -67 + 67 * t)
  }
  if (id === 'pendulum') {
    elbow = pt(sh, 38, 110 - 40 * t)
    hand = pt(sh, 76, 110 - 40 * t)
  }
  if (id === 'wallSlide') {
    elbow = [207, 135 - 63 * t]
    hand = [207, 85 - 63 * t]
    sh[0] = 207 - Math.sqrt(54 ** 2 - (elbow[1] - sh[1]) ** 2)
    head[0] = sh[0]
    hip[0] = sh[0]
  }
  if (id === 'frontPress') {
    sh[0] = 145
    head[0] = 145
    hip[0] = 145
    elbow = [150, 155]
    hand = [204, 150]
  }
  if (id === 'row') {
    elbow = pt(sh, 50, 15 + 98 * t)
    hand = pt(elbow, 51, 9 - 24 * t)
  }
  if (id === 'push' || id === 'plus') {
    hand = [208, 108]
    elbow = id === 'plus' ? mix(sh, hand, 0.5) : joint(sh, hand, 53, -1)
  }
  if (id === 'thoracic') {
    elbow = plus(sh, 44, -5)
    hand = plus(head, -10, 2)
  }
  if (id === 'chest') {
    elbow = pt(sh, 49, 77 + 30 * t)
    hand = pt(sh, 99, 77 + 30 * t)
  }
  if (id === 'reach') {
    sh[0] += 9 * t
    hand = plus(sh, 88 + 12 * t, 0)
    elbow = joint(sh, hand, 50, -1)
  }
  if (id === 'pressBand') hand = pt(elbow, 49, -21 + 101 * t)
  if (id === 'assist' || id === 'curlBand') hand = pt(elbow, 51, 72 - 131 * t)
  return (
    <>
      {id === 'frontPress' && line([212, 129], [212, 168], 9, steel)}
      {wall && line([219, 18], [219, 214], 8, steel)}
      {['tableElbow', 'slide'].includes(id) && line([120, 169], [269, 169], 9, steel)}
      {id === 'slide' && line(plus(hand, -23, 7), plus(hand, 13, 7), 5, teal)}
      {id === 'tableElbow' && line([116, 163], [145, 163], 6, teal)}
      {id === 'pendulum' && (
        <>
          {line([206, 200], [275, 200], 9, steel)}
          {arm(sh, joint(sh, [238, 191], 46, -1), [238, 191], true)}
        </>
      )}
      {id === 'thoracic' && (
        <>
          {line([80, 145], [80, 219], 11, steel)}
          {line([72, 218], [151, 218], 8, steel)}
        </>
      )}
      {['row', 'curlBand', 'pressBand'].includes(id) &&
        line(id === 'row' ? [272, 117] : id === 'curlBand' ? [116, 233] : [189, 0], hand, 5, band)}
      {body(hip, id === 'plus' ? plus(sh, -7 * t, 0) : sh, head, lean)}
      {id === 'reach' && line(plus(sh, 2, 9), plus(hand, 0, 10), 10, shade)}
      {['curlHold', 'pressHold', 'assist'].includes(id) &&
        arm(
          plus(sh, 6, 4),
          joint(plus(sh, 6, 4), plus(hand, 0, id === 'curlHold' ? -9 : 9), 54, -1),
          plus(hand, 0, id === 'curlHold' ? -9 : 9),
          true,
        )}
      {arm(sh, elbow, hand)}
      {['curlHold', 'pressHold', 'assist'].includes(id) && (
        <>{dot(plus(hand, 0, id === 'curlHold' ? -9 : 9), 9, shade)}</>
      )}
      {id === 'curlHold' && effort([174, 139], [174, 98], t)}
      {id === 'pressHold' && effort([174, 164], [174, 202], t)}
      {id === 'frontPress' && effort([164, 113], [208, 113], t)}
    </>
  )
}
