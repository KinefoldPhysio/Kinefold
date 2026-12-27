import { AnatomyButton } from './Anatomy'
import { useState, useRef } from 'react'
import {Pencil,MapPin, Circle, Undo2} from 'lucide-react'
import {coordinates,shapeFor,shiftMark} from '../lib/markings'
import { Trash2 } from 'lucide-react'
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
function Figure({ view }) {
  const lateral = view === 'Left' || view === 'Right'
  return lateral ? (
    <g
      className="body-figure"
      transform={view === 'Right' ? 'translate(180 0) scale(-1 1)' : undefined}
    >
      <path d={sideOutline} />
      <path d="M92 69 C80 70 81 85 81 101 L80 132 Q75 144 72 160 L67 181 Q61 190 61 198 L62 211 Q64 215 66 211 L70 199 Q71 204 73 203 Q76 199 76 188 L78 181 C85 164 94 149 96 135 L105 88 C106 76 102 69 92 69Z" />
    </g>
  ) : (
    <>
      <g className="body-figure">
        <path d={halfOutline} />
        <path d={halfOutline} transform="translate(180 0) scale(-1 1)" />
      </g>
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
const clamp = (v) => Math.min(100, Math.max(0, Math.round(v * 10) / 10))
function Shape({pin,selected=false}){
 const path=pin?.shape
 if(!path)return null
 const stroke=selected?'#167662':'#965029'
 return path.kind==='circle'?<ellipse cx={pin.x*1.8} cy={pin.y*3.6} rx={path.rx*1.8} ry={path.ry*3.6} stroke={stroke} strokeWidth="2" fill={stroke} fillOpacity=".12"/>:
 <polyline points={path.points.map(([x,y])=>x*1.8+','+y*3.6).join(' ')} fill="none" stroke={stroke} strokeLinejoin="round" strokeLinecap="round" strokeWidth="2"/>
}
function Drawing({ view, pins, selected = -1,preview = null }) {
  return (
    <svg key={view} viewBox="0 0 180 360" aria-hidden="true">
      <Figure view={view} />
      {pins.map((p,i)=>p.view===view&&<Shape pin={p} key={i} selected={selected===i}/>)}
      <Shape pin={preview} selected/>
      {pins.map(
        (p, i) =>
          p.view === view && (
            <g transform={'translate(' + p.x * 1.8 + ' ' + p.y * 3.6 + ')'} key={i}>
              <circle
                className="body-marker"
                r={selected === i ? 10 : 8}
                fill={selected === i ? '#17695b' : '#334458'}
                stroke="white"
                strokeWidth="2"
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
const tools=[
 {id:'pin',label:'Point',Icon:MapPin},
 {id:'circle',label:'Circle',Icon:Circle},
 {id:'draw',label:'Draw',Icon:Pencil}
]
export default function BodyChart({ onExercise, pins, onChange }) {
  const [view, setView] = useState(pins[0]?.view || views[0])
  const [selected, select] = useState(pins.length ? 0 : -1)
  const active = pins[selected]
  const [tool,changeTool]=useState('pin')
  const gesture=useRef(null)
  const [preview,show]=useState(null)
  const [feedback,announce]=useState('')
  function point(e){
   return coordinates(e.currentTarget.getBoundingClientRect(),e.clientX,e.clientY)
  }
  function mark(e){
   if(tool==='pin'||!e.isPrimary||e.button!==0||pins.length>=24)return
   e.currentTarget.setPointerCapture(e.pointerId)
   gesture.current={id:e.pointerId,path:[point(e)]}
   announce('')
  }
  function drag(e){
   const stroke=gesture.current
   if(stroke?.id!==e.pointerId)return
   const p=point(e),last=stroke.path.at(-1)
   if(Math.hypot(last[0]-p[0],2*(last[1]-p[1]))<0.75)return
   if(stroke.path.length>1000)stroke.path=stroke.path.filter((_,i)=>i%2===0)
   stroke.path.push(p)
   show(shapeFor(tool,stroke.path))
  }
  function finish(e){
    const stroke=gesture.current
    if(stroke?.id!==e.pointerId)return
    drag(e)
    const shape=shapeFor(tool,stroke.path)
    gesture.current=null
    show(null)
    if(!shape)return announce(tool==='circle'?'Drag diagonally around the affected area.':'Drag a longer line to mark the area.')
    addRecord(shape)
  }
  function addRecord(shape){
    if(pins.length>=24)return
    select(pins.length)
    onChange([...pins,{view,...shape,region:'',symptom:findings[0],score:null,note:''}])
    announce('Mark '+(pins.length+1)+' added. Label the region and side.')
  }
  const patch = (data) => onChange(pins.map((p, i) => (i === selected ? { ...p, ...data } : p)))
  function place(e) {
    if(tool!=='pin'){
      if(!e.detail)addRecord({x:50,y:50,shape:tool==='circle'?{kind:'circle',rx:9,ry:5}:{kind:'draw',points:[[50,50],[60,52]]}})
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.detail ? clamp((100 * (e.clientX - rect.left)) / rect.width) : 50
    const y = e.detail ? clamp((100 * (e.clientY - rect.top)) / rect.height) : 50
    const nearby = pins.findIndex((p) => p.view === view && Math.hypot(p.x - x, 2 * (p.y - y)) < 7)
    if (nearby !== -1 && e.detail) return select(nearby)
    if (pins.length === 24) return
    addRecord({x,y})
  }
  return (
    <div className="body-chart">
      <div className="atlas-entry">
        <strong>2D diagram</strong>
        <AnatomyButton
          onExercise={onExercise}
          pins={pins}
          view={view}
          edit={(i) => {
            setView(pins[i].view)
            select(i)
          }}
          save={(p) => {
            setView(p.view)
            select(pins.length)
            onChange([...pins, p])
          }}
        />
      </div>
      {active?.atlas && (
        <small>3D location projected onto the diagram. Confirm the region and side.</small>
      )}
      <div className="chart-views">
        {views.map((v) => (
          <button
            type="button"
            key={v}
            aria-pressed={view === v}
            onClick={() => {
              setView(v)
              select(pins.findIndex((p) => p.view === v))
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="mark-tools" role="group" aria-label="Map tool">
       {tools.map(({id,label,Icon})=>
        <button type="button" key={id} aria-pressed={tool===id} onClick={()=>{changeTool(id);announce('')}}><Icon size={15}/>{label}</button>)}
       <button type="button" aria-label="Undo last mark" disabled={!pins.length} onClick={()=>{onChange(pins.slice(0,-1));select(-1);announce('Last mark removed.')}}><Undo2 size={16}/></button>
      </div>
      <p className="hint">{tool==='pin'?'Tap to add a point or select an existing number.':tool==='circle'?'Drag from one corner of the affected area to the opposite corner.':'Draw directly on the diagram. Lift to finish each mark.'}</p>
      <span role="status" className={feedback.startsWith('Drag')?'hint':'visually-hidden'}>{feedback}</span>
      <div className="chart-split">
        <div>
          <button
            type="button"
            className="body-target"
            aria-label="Place a body marker"
            style={{touchAction:tool==='pin'?'manipulation':'none'}}
            onPointerDown={mark}
            onPointerMove={drag}
            onPointerUp={finish}
            onPointerCancel={()=>{gesture.current=null;show(null)}}
            onContextMenu={e=>e.preventDefault()}
            onClick={place}
            onKeyDown={(e) => {
              if (
                !active ||
                active.atlas ||
                !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
              )
                return
              e.preventDefault()
              patch(shiftMark(active,e.key==='ArrowRight'?2:e.key==='ArrowLeft'?-2:0,e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0))
            }}
          >
            <Drawing view={view} pins={pins} selected={selected} preview={preview} />
          </button>
          <small>
            {view === 'Front'
              ? 'Patient’s right is on your left'
              : view === 'Back'
                ? 'Patient’s left is on your left'
                : view + ' side of patient'}
          </small>
        </div>
        <div className="marker-edit">
          {pins.length > 0 && (
            <div className="pin-list">
              {pins.map((p, i) => (
                <button
                  type="button"
                  key={i}
                  aria-pressed={selected === i}
                  onClick={() => {
                    setView(p.view)
                    select(i)
                  }}
                  aria-label={'Select marker ' + (i + 1) + ' ' + p.region}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
          {active ? (
            <>
              <label>
                Region · {selected + 1}
                <input
                  maxLength={80}
                  placeholder="e.g. Left knee"
                  value={active.region}
                  onChange={(e) => patch({ region: e.target.value })}
                />
              </label>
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
              <label>
                Finding notes
                <textarea
                  rows={2}
                  maxLength={500}
                  value={active.note}
                  onChange={(e) => patch({ note: e.target.value })}
                />
              </label>
              <button
                className="remove-finding"
                type="button"
                onClick={() => {
                  onChange(pins.filter((_, i) => i !== selected))
                  select(-1)
                }}
              >
                <Trash2 size={15} /> Remove marker
              </button>
            </>
          ) : (
            <p>
              Tap a location, then enter the region and side.
              <span className="marker-keyboard-hint">
                {' '}
                Use the arrow keys to adjust a 2D marker.
              </span>
            </p>
          )}
          {pins.length === 24 && <small>24 markers recorded</small>}
        </div>
      </div>
    </div>
  )
}
