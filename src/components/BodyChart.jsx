import SlideGroup from './SelectionMotion'
import { Browser } from './ExerciseLibrary'
import { atlasExercises } from '../lib/atlas-exercises'
import { useState, useRef } from 'react'
import { Pencil, MapPin, Circle, Undo2, Check, Trash2 } from 'lucide-react'
import { circleAt, coordinates, regionHint, shapeFor, shiftMark } from '../lib/markings'
import { diagramRadius } from '../lib/anatomy'
import './BodyChart.css'
import Select from './Select'
import { findings, views } from '../lib/recovery'

// Keep the original 180 × 360 coordinate space for historical marks.
// A shared outline keeps a patient's left and right consistent between views.
const halfOutline = `M90.3 7
 C79 7 73.5 14 73.5 24 L74 28
 C71 27 72.5 36 75.5 37 Q77 43 81 47
 L80.5 53 C80 57 73 59 63 62
 C54 64 47 65 43 72 C39 79 40 86 38.5 92
 C36 102 33 114 30 124 Q29 130 26 137
 C21 149 21 157 18 169 L15.5 180
 Q10 188 9 193 L8.5 205 Q8.5 212 11 214
 Q13 216 14 211 L18 199 Q20 197 20 201
 Q20 208 23 205 L24 192 Q24 186 26 181
 C31 166 39 155 41 141 Q42 136 45 130
 C49 124 53 111 55 103
 Q62 128 61 141 Q61 147 57 161
 C53 176 51 189 54.5 211 L63 245
 Q63 249 63 255 L64.5 265
 C60 284 68 301 71 319 L72 328
 Q72 333 68 339 L62 347 Q60 352 65 353
 L79 353 Q85 353 85 348 L84 329
 C84 312 88 293 86 277 Q85 269 86 262
 C89 254 86 249 87 238 L89 205
 Q89 198 90.3 198`
const sideOutline = `M83 48 Q76 50 74 47 L73 39 L68 37
 Q67 36 69 33 L72 27 C72 15 78 7 91 7
 C103 7 110 15 109 28 Q108 35 102 43
 Q99 51 105 58 C114 68 119 82 118 101
 C117 116 112 132 113 143
 C114 155 124 163 122 183 L116 211
 Q113 228 105 247 L104 261
 C113 280 105 299 101 318
 Q99 327 102 338 L104 347 Q104 353 99 353
 L59 353 Q53 352 56 347 L72 339 Q83 334 83 325
 C83 301 75 280 78 262 Q73 254 75 244
 L66 207 Q62 193 66 176 C63 159 66 150 66 140
 C64 121 57 110 61 94 C64 79 73 72 78 62 Q82 56 80 49 Z`
// All four views use the same clinical coordinate system as historic visits.
// Shape and tone suggest muscle groups without competing with annotations.
function Anterior() {
  return (
    <>
      {/* Neck, clavicle, deltoid and pectoral outlines */}
      <path d="M81 46 C84 52 86 59 88 66 M79 56 Q80 61 82 63 M88 69 Q74 63 59 68" />
      <path className="anatomy-plane" d="M60 66 Q46 67 43 77 L40 94 Q50 90 55 80Z" />
      <path className="anatomy-plane" d="M60 70 Q78 66 88 73 L88 98 Q81 106 65 102 Q57 100 55 90 L54 87" />
      <path className="anatomy-light" d="M60 75 Q74 70 84 76 M45 81 Q47 73 54 71" />
      {/* Upper arm and flexors */}
      <path className="anatomy-plane" d="M53 88 C55 103 47 121 37 126 Q34 118 39 105 Q43 94 53 88Z" />
      <path d="M53 96 Q56 102 51 110 M36 128 Q39 131 44 128 M33 125 Q31 133 28 139" />
      <path className="anatomy-plane" d="M34 132 Q40 142 27 165 L21 177 Q23 151 34 132Z" />
      <path d="M40 135 Q36 142 34 150 M18 180 L25 182 M16 188 Q18 191 19 197 M14 197 L12 208" />
      {/* Rib margin, rectus and obliques */}
      <path className="anatomy-plane" d="M59 103 Q64 107 77 108 Q71 123 75 149 Q68 151 62 142 C64 129 62 117 59 103Z" />
      <path d="M61 108 L68 112 M63 115 L69 119 M64 123 L70 126 M87 107 Q80 109 78 116 Q75 136 79 151 M78 119 Q83 117 88 118 M78 132 Q84 130 88 131 M79 145 Q84 144 88 145" />
      <path d="M60 155 C68 155 78 164 84 174 M58 163 Q67 173 78 184 Q84 190 88 197" />
      {/* Anterior thigh, patella, shin and ankle */}
      <path className="anatomy-plane" d="M62 172 C57 190 62 217 71 238 C76 222 77 194 62 172Z" />
      <path className="anatomy-plane" d="M56 180 C53 203 59 221 66 234 Q63 223 61 210" />
      <path className="anatomy-plane" d="M72 183 Q81 188 86 201 L84 225 Q83 240 78 243 Q73 238 75 228 Q79 203 72 183Z" />
      <path d="M65 238 Q69 241 69 246 Q66 252 71 257 Q77 261 81 254 L82 246 M67 260 Q72 265 80 261" />
      <path className="anatomy-plane" d="M68 266 C63 280 68 296 73 313 L75 323 C72 297 78 283 68 266Z" />
      <path d="M82 267 Q85 278 81 291 L79 320 M73 327 Q77 330 83 328 M76 332 L70 344 M81 334 L78 345 M74 348 L73 352" />
    </>
  )
}
function Posterior() {
  return (
    <>
      {/* Trapezius, scapulae and posterior deltoid */}
      <path className="anatomy-plane" d="M82 46 C82 60 67 63 59 65 Q73 67 80 82 L89 109 L89 61Z" />
      <path className="anatomy-plane" d="M57 67 Q43 68 41 84 L41 94 Q50 88 55 85 L64 69Z" />
      <path className="anatomy-plane" d="M65 72 C71 72 78 79 79 86 Q79 99 74 110 Q63 103 57 90 Q58 78 65 72Z" />
      <path d="M58 80 Q66 77 77 84 M58 86 Q66 87 76 94 M57 94 Q66 110 80 115" />
      <path className="anatomy-light" d="M83 68 Q86 79 87 90 M47 79 Q51 72 56 72" />
      {/* Triceps and extensor mass */}
      <path className="anatomy-plane" d="M53 88 Q53 106 43 119 L38 125 L40 113 Q38 103 42 97Z" />
      <path d="M49 97 Q45 105 45 112 M35 116 L33 126 Q31 133 37 135 L43 131" />
      <path className="anatomy-plane" d="M29 136 Q35 141 39 136 Q35 154 24 172 Q29 154 29 136Z" />
      <path d="M27 144 L20 175 M18 179 L25 181 M16 185 L13 199 M19 186 L17 195 M13 199 L11 210" />
      {/* Lats, spine and pelvis */}
      <path className="anatomy-plane" d="M57 99 Q70 116 82 118 C80 128 82 143 86 150 Q76 141 65 130Z" />
      <path d="M85 105 C82 128 87 147 87 160 L81 151 M61 147 Q70 144 79 153 M59 156 Q73 153 82 163 L89 176" />
      <path className="anatomy-plane" d="M58 165 Q76 153 88 178 L88 192 Q73 204 55 193 Q54 180 58 165Z" />
      <path className="anatomy-light" d="M60 174 Q66 164 76 168" />
      {/* Hamstrings, popliteal fossa, calves and Achilles */}
      <path className="anatomy-plane" d="M57 198 Q61 221 69 245 C71 225 75 212 66 200Z" />
      <path className="anatomy-plane" d="M70 201 Q81 203 87 197 C86 216 80 227 80 245 L74 236 Q78 214 70 201Z" />
      <path d="M64 234 Q68 242 69 251 M85 236 L80 252 M67 256 Q74 254 82 256 M69 260 L74 263 L81 260" />
      <path className="anatomy-plane" d="M68 263 Q61 276 69 296 Q74 291 74 276 Q73 266 68 263Z" />
      <path className="anatomy-plane" d="M81 263 Q88 278 81 299 Q73 296 76 279 Q76 269 81 263Z" />
      <path d="M71 298 Q75 302 76 322 M81 303 L79 324 M73 327 Q78 323 82 328 L83 338 M70 340 Q78 336 82 343" />
    </>
  )
}
function Landmarks({front}) {
  return (
    <g className="body-landmarks">
      {front ? <path d="M81 46 Q90 54 99 46 M88 67 Q90 70 92 67 M90 73 L90 103 M90 113 L90 136 M89 140 Q90 142 91 140" /> :
        <path d="M81 44 Q90 40 99 44 M90 51 C92 92 88 127 90 161 M90 176 L90 197" />}
      {[false,true].map(mirror=>(
        <g key={String(mirror)} transform={mirror?'translate(180 0) scale(-1 1)':undefined}>
          {front?<Anterior/>:<Posterior/>}
        </g>
      ))}
    </g>
  )
}
function SideLandmarks(){
  return <g className="body-landmarks">
    <path d="M86 26 Q92 22 91 30 L87 35 M80 49 L87 47 M96 40 L84 65 M100 47 Q101 61 108 70" />
    <path className="anatomy-plane" d="M83 63 Q64 77 63 101 Q71 108 80 104 L79 80 L88 69Z" />
    <path d="M64 109 Q72 112 78 116 M66 118 L76 124 M68 128 L75 135 M68 148 Q71 149 73 151" />
    <path className="anatomy-plane" d="M107 77 Q118 88 113 113 L107 133 Q102 138 98 138Z" />
    <path d="M112 128 Q109 142 100 148 M109 153 Q97 146 92 150" />
    <path className="anatomy-plane" d="M91 160 Q110 148 119 173 L117 190 Q109 198 100 195 Q103 179 87 173Z" />
    <path className="anatomy-plane" d="M78 188 Q85 176 96 190 C104 208 87 231 82 240 Q82 220 78 188Z" />
    <path className="anatomy-plane" d="M101 200 Q109 201 115 195 C112 219 105 235 100 247 Q96 227 101 200Z" />
    <path d="M69 202 L79 237 M78 242 Q87 245 81 259 M98 242 L102 252 L97 261 M80 265 Q86 270 90 282 L90 319" />
    <path className="anatomy-plane" d="M101 264 Q110 279 101 298 L99 316 Q98 302 93 294 Q92 276 101 264Z" />
    <path d="M86 328 Q90 322 95 326 L95 331 M84 334 L72 344 M98 337 Q102 341 101 347" />
    <path className="anatomy-plane" d="M92 71 Q105 70 103 89 L96 103 Q92 91 82 91 Q82 75 92 71Z" />
    <path className="anatomy-plane" d="M82 96 Q93 97 94 113 Q94 126 87 131 L82 126Z" />
    <path d="M98 103 L94 130 Q87 137 81 131 M87 103 Q90 113 86 122 M69 177 L77 179 M67 190 L65 206" />
    <path className="anatomy-plane" d="M82 135 Q86 139 93 135 Q90 148 77 170 Q80 151 82 135Z" />
  </g>
}
function Figure({ view }) {
  const lateral = view === 'Left' || view === 'Right'
  return lateral ? (
    <g
      className="body-figure"
      transform={view === 'Right' ? 'translate(180 0) scale(-1 1)' : undefined}
    >
      <path d={sideOutline} />
      <path d="M92 69 C80 70 81 85 81 101 L80 132 Q75 144 72 160 L67 181 Q61 190 61 198 L62 211 Q64 215 66 211 L70 199 Q71 204 73 203 Q76 199 76 188 L78 181 C85 164 94 149 96 135 L105 88 C106 76 102 69 92 69Z" />
      <SideLandmarks />
    </g>
  ) : (
    <>
      <g className="body-figure">
        <path d={halfOutline} />
        <path d={halfOutline} transform="translate(180 0) scale(-1 1)" />
      </g>
      <Landmarks front={view === 'Front'} />
      <g className="body-side" textAnchor="middle">
        <text x="18" y="28">
          {view === 'Front' ? 'R' : 'L'}
        </text>
        <text x="162" y="28">
          {view === 'Front' ? 'L' : 'R'}
        </text>
      </g>
    </>
  )
}
function Shape({ pin, selected = false }) {
  const path = pin?.shape
  const stroke = selected ? 'var(--pm-brand)' : 'var(--map-ink)'
  if (pin?.atlas?.radius)
    return (
      <circle
        className="map-area"
        cx={pin.x * 1.8}
        cy={pin.y * 3.6}
        r={diagramRadius(pin.atlas.radius)}
        stroke={stroke}
        strokeWidth="1.6"
        fill={stroke}
        fillOpacity=".09"
      />
    )
  if (!path) return null
  return path.kind === 'circle' ? (
    <ellipse
      cx={pin.x * 1.8}
      cy={pin.y * 3.6}
      rx={path.rx * 1.8}
      ry={path.ry * 3.6}
      stroke={stroke}
      strokeWidth="2"
      fill={stroke}
      fillOpacity=".12"
    />
  ) : (
    <polyline
      points={path.points.map(([x, y]) => x * 1.8 + ',' + y * 3.6).join(' ')}
      fill="none"
      stroke={stroke}
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeWidth="2"
    />
  )
}
function Drawing({ view, pins, selected = -1, preview = null }) {
  return (
    <svg key={view} viewBox="0 0 180 360" aria-hidden="true">
      <Figure view={view} />
      {pins.map((p, i) => p.view === view && <Shape pin={p} key={i} selected={selected === i} />)}
      <Shape pin={preview} selected />
      {pins.map(
        (p, i) =>
          p.view === view && (
            <g transform={'translate(' + p.x * 1.8 + ' ' + p.y * 3.6 + ')'} key={i}>
              <circle
                className="body-marker"
                r={selected === i ? 9 : 8}
                fill={selected === i ? '#17695b' : '#334458'}
                stroke="white"
                strokeWidth="1.6"
              />
              <text fill="white" fontSize="10" fontWeight="600" textAnchor="middle" y="4.5">
                {i + 1}
              </text>
            </g>
          ),
      )}
    </svg>
  )
}
export function MapReview({ pins }) {
  return (
    <div className="map-review">
      {views
        .filter((v) => pins.some((p) => p.view === v))
        .map((view) => (
          <figure key={view}>
            <Drawing view={view} pins={pins} />
            <figcaption>{view}</figcaption>
          </figure>
        ))}
    </div>
  )
}
const tools = [
  { id: 'pin', label: 'Point', Icon: MapPin },
  { id: 'circle', label: 'Circle', Icon: Circle },
  { id: 'draw', label: 'Draw', Icon: Pencil },
]
export default function BodyChart({ onExercise, pins, onChange }) {
  const [view, setView] = useState(pins[0]?.view || views[0])
  const [selected, select] = useState(pins.length ? 0 : -1)
  const active = pins[selected]
  const [browsing,browse]=useState(false)
  const region=active?.region.trim().toLowerCase().replace(/^(left|right) /,'')
  const joint=['shoulder','elbow','wrist','hip','knee','ankle'].indexOf(region)
  const selection=region && atlasExercises(joint>=0?635+2*joint:active.atlas?.id||273,region)
  const [tool, changeTool] = useState('pin')
  const gesture = useRef(null)
  const [history, remember] = useState([])
  const [preview, show] = useState(null)
  const [feedback, announce] = useState('')
  const suggestion = active && !active.region.trim() && !active.atlas ? regionHint(active) : ''
  const patch = (data) => onChange(pins.map((p, i) => (i === selected ? { ...p, ...data } : p)))
  function choose(i, list = pins) {
    select(i)
    if (list[i]) setView(list[i].view)
    changeTool('pin')
    announce('')
  }
  function undo() {
    const action = history.at(-1)
    if (!action) return
    const next = pins.slice()
    if (action.removed) {
      if (next.length >= 24) return
      next.splice(action.i, 0, action.removed)
      choose(action.i, next)
    } else {
      next.splice(action.i, 1)
      choose(next.length - 1, next)
    }
    remember(history.slice(0, -1))
    onChange(next)
    announce(action.removed ? 'Mark restored.' : 'Last mark removed.')
  }
  function remove() {
    const next = pins.filter((_, i) => i !== selected)
    remember([...history.slice(-23), { i: selected, removed: active }])
    choose(Math.min(selected, next.length - 1), next)
    onChange(next)
    announce('Mark removed. Use Undo to restore it.')
  }
  function addRecord(pin) {
    if (pins.length >= 24) return
    const next = [...pins, pin]
    remember([...history.slice(-23), { i: pins.length }])
    choose(pins.length, next)
    onChange(next)
    announce('Mark ' + (pins.length + 1) + ' added. Check the region and side.')
  }
  function point(e) {
    return coordinates(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY)
  }
  function mark(e) {
    if (!e.isPrimary || e.button !== 0) return
    const [x, y] = point(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = { id: e.pointerId, path: [[x, y]], kind: tool, dragging: false }
    announce('')
  }
  function drag(e) {
    const stroke = gesture.current
    if (stroke?.id !== e.pointerId) return
    const p = point(e),
      last = stroke.path.at(-1)
    if (Math.hypot(last[0] - p[0], 2 * (last[1] - p[1])) < 0.75) return
    if (stroke.path.length > 1000) stroke.path = stroke.path.filter((_, i) => i % 2 === 0)
    stroke.path.push(p)
    const [sx, sy] = stroke.path[0]
    if (!stroke.dragging && Math.hypot(sx - p[0], 2 * (sy - p[1])) < 3) return
    stroke.dragging = true
    if (stroke.kind !== 'pin' && pins.length < 24) show(shapeFor(stroke.kind, stroke.path))
  }
  function cancel() {
    gesture.current = null
    show(null)
  }
  function finish(e) {
    const stroke = gesture.current
    if (stroke?.id !== e.pointerId) return
    drag(e)
    cancel()
    const [x, y] = stroke.path[0]
    if (!stroke.dragging) {
      const nearby = pins.findIndex(
        (p) => p.view === view && Math.hypot(p.x - x, 2 * (p.y - y)) < 7,
      )
      if (nearby >= 0) return choose(nearby)
    }
    if (pins.length >= 24) return announce('Remove a mark before adding another.')
    if (stroke.kind === 'pin' && stroke.dragging) return
    const shape =
      stroke.kind === 'pin'
        ? { x, y }
        : stroke.kind === 'circle' && !stroke.dragging
          ? circleAt(x, y)
          : shapeFor(stroke.kind, stroke.path)
    if (!shape)
      return announce(
        tool === 'circle'
          ? 'Tap to circle or drag across an area.'
          : 'Draw a longer line to mark the area.',
      )
    addRecord({ view, ...shape, region: '', symptom: findings[0], score: null, note: '' })
  }
  function keyboardMark(e) {
    // A keyboard or assistive-technology click has no pointer coordinates.
    if (e.detail !== 0 || pins.length >= 24) return
    if (tool === 'draw')
      return announce('Select Circle or Point and use the arrow keys to position the mark.')
    addRecord({
      view,
      ...(tool === 'circle' ? circleAt(50, 50) : { x: 50, y: 50 }),
      region: '',
      symptom: findings[0],
      score: null,
      note: '',
    })
  }
  return (
    <div className="body-chart">
      <div className="map-controls">
        <SlideGroup
          value={view}
          variant="map"
          className="chart-views"
          role="group"
          aria-label="Patient view"
        >
          {views.map((v) => (
            <button
              type="button"
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                setView(v)
                choose(pins.findIndex((p) => p.view === v))
              }}
            >
              {v}
            </button>
          ))}
        </SlideGroup>

      </div>
      <div className="chart-split">
        <div className="marking-stage">
          <SlideGroup
            value={tool}
            variant="tools"
            className="mark-tools"
            role="group"
            aria-label="Map tool"
          >
            {tools.map(({ id, label, Icon }) => (
              <button
                type="button"
                key={id}
                aria-label={label}
                title={label}
                aria-pressed={tool === id}
                onClick={() => {
                  changeTool(id)
                  announce('')
                }}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
            ))}
            <button
              type="button"
              title="Undo last mark"
              aria-label="Undo last mark"
              disabled={!history.length}
              onClick={undo}
            >
              <Undo2 size={18} />
              <span>Undo</span>
            </button>
          </SlideGroup>
          <div className="map-drawing">
            <button
              type="button"
              className="body-target"
              aria-label="Place a body marker"
              aria-describedby="map-instruction"
              style={{ touchAction: tool === 'pin' ? 'manipulation' : 'none' }}
              onPointerDown={mark}
              onPointerMove={drag}
              onPointerUp={finish}
              onPointerCancel={cancel}
              onLostPointerCapture={cancel}
              onContextMenu={(e) => e.preventDefault()}
              onClick={keyboardMark}
              onKeyDown={(e) => {
                if (
                  !active ||
                  active.atlas ||
                  !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
                )
                  return
                e.preventDefault()
                patch(
                  shiftMark(
                    active,
                    e.key === 'ArrowRight' ? 2 : e.key === 'ArrowLeft' ? -2 : 0,
                    e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0,
                  ),
                )
              }}
            >
              <Drawing view={view} pins={pins} selected={selected} preview={preview} />
            </button>
          </div>
          <p id="map-instruction">
            {tool === 'pin'
              ? 'Tap to mark a spot or select a number.'
              : tool === 'circle'
                ? 'Tap once or drag across an area.'
                : 'Draw a line, then lift to finish.'}
            <span className="visually-hidden">
              {view === 'Front'
                ? 'Patient’s right is on your left.'
                : view === 'Back'
                  ? 'Patient’s left is on your left.'
                  : view + ' side of patient.'}{' '}
              Use arrow keys to move a 2D mark.
            </span>
          </p>
          <span
            role="status"
            className={feedback.startsWith('Mark ') ? 'visually-hidden' : 'map-feedback'}
          >
            {feedback}
          </span>
        </div>
        <div className="marker-edit">
          {pins.length > 0 && (
            <SlideGroup
              value={selected}
              variant="ring"
              className="pin-list"
              role="group"
              aria-label="Marked areas"
            >
              {pins.map((p, i) => (
                <button
                  type="button"
                  key={i}
                  aria-pressed={selected === i}
                  title={[p.view, p.region || 'Add a region'].join(', ')}
                  onClick={() => choose(i)}
                  aria-label={'Select marker ' + (i + 1) + ' ' + p.region}
                >
                  {i + 1}
                </button>
              ))}
            </SlideGroup>
          )}
          {active ? (
            <>
              <div className="region-entry">
                <label>
                  Region, {selected + 1}
                  <input
                    maxLength={80}
                    placeholder="e.g. Left knee"
                    value={active.region}
                    autoComplete="off"
                    onChange={(e) => patch({ region: e.target.value })}
                  />
                </label>
                {suggestion && (
                  <button
                    type="button"
                    className="apply-region"
                    aria-label={'Use ' + suggestion}
                    onClick={() => patch({ region: suggestion })}
                  >
                    <Check size={15} />
                    {suggestion}
                  </button>
                )}
              </div>
              {selection&&<button type="button" className="button secondary" onClick={()=>browse(true)}>{selection.label} exercises ({selection.entries.length})</button>}
              {browsing&&selection&&<Browser selection={selection} close={()=>browse(false)} chooseEntry={onExercise&&((entry)=>{if(onExercise(entry))browse(false)})}/>}
              {active.atlas && (
                <small className="map-source">
                  Saved projection, Check the region and side.
                </small>
              )}
              <div className="map-finding-type">
                <label>
                  Finding
                  <Select
                    required
                    value={active.symptom}
                    onChange={(e) => patch({ symptom: e.target.value })}
                  >
                    {findings.map((s) => (
                      <option value={s} key={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </label>
                <label>
                  Intensity / 10
                  <input
                    type="number"
                    min="0"
                    max="10"
                    placeholder="Optional"
                    value={active.score ?? ''}
                    onChange={(e) => patch({ score: e.target.value })}
                  />
                </label>
              </div>
              <label>
                Finding notes
                <textarea
                  rows={2}
                  maxLength={500}
                  value={active.note}
                  onChange={(e) => patch({ note: e.target.value })}
                />
              </label>
              <button className="remove-finding" type="button" onClick={remove}>
                <Trash2 size={15} /> Remove marker
              </button>
            </>
          ) : (
            <p className="map-empty">
              {pins.length
                ? 'Select a numbered mark to review its finding.'
                : 'Add a mark to record a finding and its intensity.'}
            </p>
          )}
          {pins.length === 24 && <small>24 markers recorded</small>}
        </div>
      </div>
    </div>
  )
}
