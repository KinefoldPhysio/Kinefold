import Figure from './Figure'
import MapSurface from './MapSurface'
import { viewBox, wholeMap } from '../lib/map-viewport'
import SlideGroup from './SelectionMotion'
import { Browser } from './ExerciseLibrary'
import { atlasExercises } from '../lib/atlas-exercises'
import { useState } from 'react'
import { Pencil, MapPin, Circle, Undo2, Check, Trash2 } from 'lucide-react'
import { circleAt, regionHint, shiftMark } from '../lib/markings'
import { diagramRadius } from '../lib/anatomy'
import './BodyChart.css'
import Select from './Select'
import { findings, views } from '../lib/recovery'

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
        strokeWidth="1.6" vectorEffect="non-scaling-stroke"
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
      strokeWidth="2" vectorEffect="non-scaling-stroke"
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
      strokeWidth="2" vectorEffect="non-scaling-stroke"
    />
  )
}
function Drawing({ view, pins, selected = -1, preview = null, map = wholeMap }) {
  return (
    <svg key={view} viewBox={viewBox(map)} aria-hidden="true">
      <Figure view={view} />
      {pins.map((p, i) => p.view === view && i!==preview?.replace && <Shape pin={p} key={i} selected={selected === i} />)}
      <Shape pin={preview?.mark} selected />
      {pins.map(
        (p, i) =>
          p.view === view && (
            <g transform={'translate(' + (preview?.replace===i?preview.mark.x:p.x) * 1.8 + ' ' + (preview?.replace===i?preview.mark.y:p.y) * 3.6 + ') scale('+1/map.zoom+')'} key={i}>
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
            <MapSurface view={view} pins={pins}>
              {(map) => <Drawing view={view} pins={pins} map={map} />}
            </MapSurface>
            <figcaption>{view}</figcaption>
          </figure>
        ))}
    </div>
  )
}
const tools = [
  { id: 'point', label: 'Point', Icon: MapPin },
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
  const [tool, changeTool] = useState('point')
  const [pan,setPan] = useState(false)
  const [history, remember] = useState([])
  const [feedback, announce] = useState('')
  const suggestion = active && !active.region.trim() && !active.atlas ? regionHint(active) : ''
  const patch = (data) => onChange(pins.map((p, i) => (i === selected ? { ...p, ...data } : p)))
  function choose(i, list = pins) {
    select(i)
    if (list[i]) setView(list[i].view)
    setPan(false)
    changeTool('point')
    announce('')
  }
  function undo() {
    const action = history.at(-1)
    if (!action) return
    const next = pins.slice()
    if (action.before) {
      next[action.i] = {...next[action.i], ...action.before}
      choose(action.i, next)
    } else if (action.removed) {
      if (next.length >= 24) return
      next.splice(action.i, 0, action.removed)
      choose(action.i, next)
    } else {
      next.splice(action.i, 1)
      choose(next.length - 1, next)
    }
    remember(history.slice(0, -1))
    onChange(next)
    announce(action.before ? 'Position restored.' : action.removed ? 'Mark restored.' : 'Last mark removed.')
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
  function finish({mark, select: nearby = null, replace = null, short = false}) {
    if (nearby != null) return choose(nearby)
    if (short) return announce('Draw a longer line to mark the area.')
    if (!mark) return
    if (replace != null) {
      const {x,y,shape} = pins[replace]
      remember([...history.slice(-23), {i:replace,before:{x,y,shape}}])
      onChange(pins.map((p,i)=>i===replace?mark:p))
      choose(replace)
      return
    }
    if (pins.length >= 24) return announce('Remove a mark before adding another.')
    addRecord({ view, ...mark, region: '', symptom: findings[0], score: null, note: '' })
  }
  function keyboardMark(e,x,y,zoom) {
    if (e.key) {
      if (!active || active.atlas) return
      e.preventDefault()
      const delta=2/zoom
      patch(shiftMark(active,
        e.key==='ArrowRight'?delta:e.key==='ArrowLeft'?-delta:0,
        e.key==='ArrowDown'?delta/2:e.key==='ArrowUp'?-delta/2:0))
      return
    }
    if (tool==='draw') return announce('Select Circle or Point and use the arrow keys to position the mark.')
    finish({mark:tool==='circle'?circleAt(x,y,zoom):{x,y}})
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
                aria-pressed={!pan && tool === id}
                onClick={() => {
                  setPan(false)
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
            <MapSurface key={view} view={view} pins={pins} selected={selected} tool={tool}
              pan={pan} setPan={setPan} onMark={finish} onKey={keyboardMark}>
              {(map,preview)=><Drawing view={view} pins={pins} selected={selected} preview={preview} map={map}/>}
            </MapSurface>
          </div>
          <p id="map-instruction">
            {pan ? 'Drag to move the figure. Choose a tool to mark it.' : tool==='point'
              ? 'Tap to mark. Drag a number to move it. Pinch to zoom.'
              : tool==='circle' ? 'Tap for a circle or trace around the area.' : 'Draw with one finger. Move or zoom with two.'}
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
