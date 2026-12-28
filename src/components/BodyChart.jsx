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
// Quiet, mirrored surface landmarks let the clinician distinguish the
// posterior view without changing any of the stored coordinates.
function Landmarks({ front }) {
  const shoulder = front
    ? 'M86 66 Q80 68 74 65 T59 65 M45 90 Q52 87 56 79 M56 102 C65 109 78 109 86 104'
    : 'M80 55 Q78 66 66 70 M55 78 C59 76 68 79 78 84 Q80 96 73 111 Q60 105 56 93 M58 156 Q72 153 80 160 M55 190 Q66 200 85 193'
  const legs = front
    ? 'M56 166 Q69 176 81 191 M69 243 Q66 254 75 257 Q83 254 82 244 M73 271 Q71 291 76 309'
    : 'M64 231 L70 248 M84 232 L80 247 M68 256 Q75 254 82 256 M76 267 Q69 277 74 294 M75 306 L78 324'
  const arms = front
    ? 'M33 127 Q37 132 42 131 M22 174 L26 175'
    : 'M33 128 Q32 134 37 135 L42 133 M22 171 L27 173'
  return (
    <g className="body-landmarks">
      {!front && <path d="M90 62 Q88 94 90 121 T90 153 M90 181 L90 196" />}
      {[false, true].map((mirror) => (
        <g key={String(mirror)} transform={mirror ? 'translate(180 0) scale(-1 1)' : undefined}>
          <path d={shoulder} />
          <path d={arms} />
          <path d={legs} />
          <path d="M75 327 Q76 332 74 334 M55 101 Q51 110 49 116" />
        </g>
      ))}
    </g>
  )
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
      <g className="body-landmarks">
        <path d="M86 26 Q92 22 91 30 L87 35 M80 49 L87 47 M81 94 Q89 99 99 93 M81 131 Q90 136 95 130 M69 177 L77 179" />
        <path d="M91 169 Q103 168 103 180 M78 241 Q87 246 81 259 M99 254 Q94 279 91 289 M92 324 Q98 325 95 332" />
      </g>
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
                  title={[p.view, p.region || 'Add a region'].join(' · ')}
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
                  Region · {selected + 1}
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
                  Saved projection · Check the region and side.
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
