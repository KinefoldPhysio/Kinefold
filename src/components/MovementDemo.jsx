import { Neck, Torso, Rotation, UpperSide } from './exercise-art/Upper'
import { Supine, SideLying, Floor } from './exercise-art/Floor'
import { Hand, Wrist } from './exercise-art/Hand'
import { LowerFront, LowerSide, Foot } from './exercise-art/Lower'
import { illustrations, circular, framePosition } from '../lib/illustrations'
import { useEffect, useState, useRef } from 'react'
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import './Exercises.css'

const rad = Math.PI / 180
/** @param {number[]} point */
const point = ([x, y], length, angle) => [
  x + length * Math.cos(angle * rad),
  y + length * Math.sin(angle * rad),
]
// Intersect two equal-length segments. Keeps the knee and supported elbow articulated.
/** @param {number[]} start @param {number[]} end */
function hinge([x, y], [u, v], length, sign) {
  const dx = u - x,
    dy = v - y
  const r = sign * Math.sqrt(Math.max(0, (length * length) / (dx * dx + dy * dy) - 0.25))
  return [(x + u) / 2 + dy * r, (y + v) / 2 - dx * r]
}
const ink = '#1d3547',
  far = '#778998',
  skin = '#b87953',
  shirt = '#208076',
  light = '#e8ae83'
function Stroke({ a, b, color, width }) {
  return (
    <line
      x1={a[0]}
      y1={a[1]}
      x2={b[0]}
      y2={b[1]}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
    />
  )
}
function Chair({ support }) {
  return (
    <g
      transform={support ? 'translate(126 0)' : undefined}
      stroke="#8599ab"
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <path d="M31 217 L37 172 L32 101 M36 173 H94 L97 217 M34 197 H95" />
      <path d="M35 174 H94 M31 100 L33 134" stroke="#b8c6d2" strokeWidth="9" />
    </g>
  )
}
function Leg({ hip, knee, ankle, angle, behind = false }) {
  return (
    <g>
      <Stroke
        a={hip}
        b={knee}
        width={20}
        color={behind ? far : 'var(--movement-trousers,#1d3547)'}
      />
      <Stroke a={knee} b={ankle} width={14} color={behind ? far : 'var(--movement-shin,#29495f)'} />
      <g transform={'translate(' + ankle.join(' ') + ') rotate(' + angle + ')'}>
        <path
          d="M-7 -2 H6 Q8 2 17 4 Q22 5 20 10 L-8 10 Z"
          fill={behind ? '#9baab7' : 'var(--movement-shoe,#23756c)'}
        />
        <path d="M-8 9 L20 9" stroke="#fafafa" strokeWidth="2" />
      </g>
    </g>
  )
}
function Pose({ id, t }) {
  const sitting = [
    'knee',
    'march',
    'ankle',
    'seat-stretch',
    'chair-raise',
    'seat-calf',
    'toe',
    'chair-curl',
    'seated-hinge',
    'neck-bend',
    'tuck',
  ].includes(id)
  const support = ['hip', 'calf', 'leg-curl', 'stand-march', 'squat', 'stand-toe'].includes(id)
  const rise = id === 'rise'
  const up = Math.min(1, Math.max(0, (t - 0.16) / 0.84))
  let lean = rise ? 28 * Math.sin(Math.PI * Math.pow(t, 0.58)) : 0
  if (id === 'hinge' || id === 'seated-hinge') lean = t * 30
  if (id === 'squat' || id === 'seat-stretch') lean = t * 18
  const toe = ['calf', 'seat-calf'].includes(id)
    ? 24 * t
    : ['toe', 'stand-toe'].includes(id)
      ? -23 * t
      : 0
  // Keep the heel fixed for toe raises and pivot around the forefoot for heel raises.
  const pivot = toe < 0 ? -8 : 19
  const startX = sitting ? 126 : rise ? 123 : 104
  const ankle = [
    startX + pivot - pivot * Math.cos(toe * rad) + 10 * Math.sin(toe * rad),
    217 - pivot * Math.sin(toe * rad) - 10 * Math.cos(toe * rad),
  ]
  let hip = sitting ? [82, 163] : rise ? [82 + 41 * up, 163 - 44 * up] : [ankle[0], ankle[1] - 88]
  if (id === 'hinge') hip = [104 - 21 * t, 119 + 8 * t]
  if (id === 'squat') hip = [104 - 16 * t, 119 + 17 * t]
  const shoulder = point(hip, id === 'shrug' ? 60 + 7 * t : 60, lean - 90)
  const restKnee = hinge(hip, ankle, 44, 1)
  let knee = restKnee,
    foot = ankle,
    angle = toe
  if (id === 'seat-stretch') {
    knee = point(hip, 44, 29)
    foot = point(knee, 44, 30)
    angle = -49
  } else if (sitting && id !== 'seat-calf' && id !== 'toe') {
    knee = point(hip, 44, id === 'march' ? -24 * t : 0)
    const swing = id === 'knee' ? -86 * t : id === 'ankle' ? -86 : 0
    foot = point(knee, 44, 90 + swing)
    angle = swing + (id === 'ankle' ? 38 * t - 6 : 0)
  } else if (id === 'leg-curl') {
    foot = point(knee, 44, 90 + 76 * t)
    angle = 76 * t
  } else if (id === 'stand-march') {
    knee = point(hip, 44, 90 - 45 * t)
    foot = point(knee, 44, 90)
  } else if (id === 'hip') {
    knee = point(hip, 44, 90 + 19 * t)
    foot = point(hip, 88, 90 + 19 * t)
    angle = 19 * t
  }
  let elbow = support
    ? hinge(shoulder, [157, 96], 36, -1)
    : point(shoulder, 33, rise ? 24 - 19 * Math.sin(Math.PI * t) : sitting ? 55 : 83)
  let hand = support
    ? [157, 96]
    : point(
        elbow,
        30,
        id === 'curl' ? 80 - 137 * t : rise ? 14 - 16 * Math.sin(Math.PI * t) : sitting ? 36 : 78,
      )
  if (['chair-raise', 'raise', 'arm-back'].includes(id)) {
    const a = (sitting ? 54 : 87) + (id === 'arm-back' ? 30 * t : -(sitting ? 54 : 87) * t)
    elbow = point(shoulder, 33, a)
    hand = point(elbow, 30, a)
  }
  if (id === 'chair-curl') {
    elbow = point(shoulder, 33, 81)
    hand = point(elbow, 30, 51 - 113 * t)
  }
  if (id === 'hinge') {
    elbow = point(shoulder, 33, 84)
    hand = point(elbow, 30, 85)
  }
  const head =
    id === 'tuck'
      ? 'translate(' + (5 - 9 * t) + ' 0)'
      : id === 'neck-bend'
        ? 'rotate(' + 29 * t + ' 0 -66)'
        : undefined
  return (
    <svg className="movement-scene" viewBox="0 0 250 235" aria-hidden="true">
      <ellipse cx="121" cy="219" rx="105" ry="5" fill="#879aaa" opacity=".12" />
      <path d="M12 218 H238" stroke="#9aaebc" strokeWidth="1.2" />
      {(sitting || rise || support) && <Chair support={support} />}
      <Leg hip={hip} knee={restKnee} ankle={ankle} angle={toe} behind />
      <Leg hip={hip} knee={knee} ankle={foot} angle={angle} />
      <g transform={'translate(' + hip.join(' ') + ') rotate(' + lean + ')'}>
        <g transform={head}>
          <path d="M-11 -48 L-3 -71 H7 L9 -49" fill={skin} />
          <path
            d="M-7 -76 Q-15 -99 5 -100 Q18 -99 18 -85 L21 -79 L18 -78 Q18 -68 12 -68 Q-2 -68 -7 -76"
            fill={light}
          />
          <path
            d="M-7 -75 Q-20 -102 3 -103 Q18 -105 19 -94 Q10 -89 5 -91 L1 -81 Q-2 -87 -3 -82 Q-3 -77 0 -77 L-1 -74Z"
            fill="var(--movement-hair,#1d3547)"
          />
          <circle cx="13" cy="-85" r="1.1" fill={ink} />
        </g>
        <path
          d="M-16 -2 Q-11 -20 -16 -41 Q-21 -65 -6 -67 Q2 -62 8 -66 Q21 -58 16 -36 L16 -4 Q0 0 -16 -2"
          fill={shirt}
        />
        <path d="M-14 -40 Q-11 -11 -14 -4 L-7 -5 L-6 -40" fill="#15675e" />
      </g>
      <Stroke a={shoulder} b={elbow} width={13} color={skin} />
      <Stroke a={elbow} b={hand} width={11} color={light} />
      <Stroke
        a={shoulder}
        b={point(shoulder, 17, Math.atan2(elbow[1] - shoulder[1], elbow[0] - shoulder[0]) / rad)}
        width={19}
        color="#2c9488"
      />
      <circle cx={hand[0]} cy={hand[1]} r="6.4" fill={light} />
    </svg>
  )
}

const renderers = {
  Neck,
  Torso,
  Rotation,
  UpperSide,
  Supine,
  SideLying,
  Floor,
  Hand,
  Wrist,
  LowerSide,
  LowerFront,
  Foot,
  Pose,
}
export function Illustration({ id, t, phase }) {
  const Renderer = renderers[illustrations[id]]
  if (!Renderer) throw Error('Unregistered exercise illustration')
  if (Renderer === Pose) return <Pose id={id} t={t} />
  return (
    <svg className="movement-scene" viewBox="0 0 300 235" aria-hidden="true">
      <Renderer id={id} t={t} phase={phase} />
    </svg>
  )
}
export default function MovementDemo({ movement, showCue = true }) {
  const figure = useRef(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(figure.current)
    return () => observer.disconnect()
  }, [])
  const [playing, play] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [phase, set] = useState(0)
  useEffect(() => {
    if (!playing || !visible) return
    let last = performance.now(),
      frame
    const tick = (now) => {
      if (now - last >= 33) {
        const dt = Math.min(100, now - last)
        set(
          (p) =>
            (p + dt / (movement.id === 'oppose' ? 8000 : movement.id === 'lower' ? 7000 : 5000)) %
            1,
        )
        last = now
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, visible, movement.id])
  function position(p) {
    play(false)
    set(p)
  }
  return (
    <figure ref={figure} className="movement" aria-label={movement.name + ' demonstration'}>
      <Illustration id={movement.id} phase={phase} t={framePosition(movement.id, phase)} />
      <input
        aria-label="Demonstration position"
        className="movement-slider"
        type="range"
        min="0"
        max="1000"
        value={Math.round(phase * 1000)}
        onPointerDown={() => play(false)}
        onChange={(event) => position(Number(event.target.value) / 1000)}
      />
      <div className="movement-controls">
        <button type="button" onClick={() => position(0)}>
          <SkipBack size={15} />
          Start
        </button>
        <button
          type="button"
          aria-label={playing ? 'Pause demonstration' : 'Play demonstration'}
          onClick={() => play(!playing)}
        >
          {playing ? <Pause size={17} /> : <Play size={17} />}
        </button>
        <button type="button" onClick={() => position(movement.id === 'oppose' ? 0.625 : 0.5)}>
          {circular.includes(movement.id) ? 'Midpoint' : 'End'}
          <SkipForward size={15} />
        </button>
      </div>
      {showCue && <figcaption>{movement.cue}</figcaption>}
    </figure>
  )
}
