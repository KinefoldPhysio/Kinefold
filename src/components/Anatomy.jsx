import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Box,
  Dumbbell,
  ChevronLeft,
  ChevronRight,
  Circle,
  SlidersHorizontal,
  Crosshair,
  Hand,
  Minus,
  Pause,
  Play,
  Plus,
  Rotate3D,
  RotateCcw,
  X,
  Info,
  ArrowRight,
} from 'lucide-react'
import Select from './Select'
import {
  angles,
  clamp,
  joints,
  layerFor,
  layers,
  painColor,
  spatialPin,
  radiusFor,
  circleLimits,
} from '../lib/anatomy'
import { dayLabel } from '../lib/practice'
import { tap } from '../platform/runtime'
import { Browser } from './ExerciseLibrary'
import { atlasExercises } from '../lib/atlas-exercises'
import './Anatomy.css'

function Tool({ label, children, ...props }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}>
      {children}
    </button>
  )
}

function gesture(points) {
  const [a, b] = [...points.values()]
  if (!b) return { ...a, d: 0 }
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
}

function Stage({
  picker,
  viewer,
  layer,
  focus,
  pins,
  select,
  chosen,
  onState,
  state,
  panMode,
  radius,
}) {
  const canvas = useRef(null),
    overlay = useRef(null),
    pointers = useRef(new Map()),
    start = useRef(null)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const element = canvas.current,
      abort = new AbortController()
    let disposed = false
    function release() {
      disposed = true
      abort.abort()
      viewer.current?.destroy()
      viewer.current = null
    }
    function fail() {
      if (!disposed) {
        pointers.current.clear()
        start.current = null
        release()
        onState('error')
      }
    }
    function renderLabels(camera, project) {
      if (!overlay.current) return
      for (const node of overlay.current.children) {
        const point = node.dataset.point.split(',').map(Number)
        const [x, y] = project(point)
        // Keep far-side joint controls from covering their near-side counterparts.
        const near =
          !node.dataset.joint ||
          Math.sin((camera.yaw * Math.PI) / 180) * Math.sign(point[0]) > -Math.SQRT1_2
        node.hidden = !near || x < 0 || y < 0 || x > camera.width || y > camera.height
        node.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)'
        if (node.dataset.radius)
          node.style.setProperty(
            '--ring-size',
            2 * Number(node.dataset.radius) * camera.scale + 'px',
          )
      }
    }
    function wheel(e) {
      if (!viewer.current) return
      e.preventDefault()
      viewer.current.zoomBy(Math.exp(-clamp(e.deltaY, -160, 160) * 0.0025), e.offsetX, e.offsetY)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    element.addEventListener('webglcontextlost', fail)
    import('../platform/figure')
      .then(({ openFigure }) => (disposed ? null : openFigure(element, abort.signal, renderLabels)))
      .then((engine) => {
        if (disposed) {
          engine?.destroy()
          return
        }
        viewer.current = engine
        onState('ready')
      })
      .catch(fail)
    return () => {
      element.removeEventListener('wheel', wheel)
      element.removeEventListener('webglcontextlost', fail)
      release()
    }
  }, [attempt, viewer, onState])
  useLayoutEffect(() => {
    if (state === 'ready') viewer.current?.show(layer, focus?.id || 0, pins)
  }, [state, focus, layer, pins, viewer, radius])
  function pointer(e) {
    return { x: e.clientX, y: e.clientY }
  }
  function down(e) {
    if (!viewer.current || e.button !== 0) return
    const points = pointers.current
    if (points.size >= 2) return
    canvas.current.setPointerCapture(e.pointerId)
    points.set(e.pointerId, pointer(e))
    start.current = points.size === 1 ? pointer(e) : null
  }
  function drag(e) {
    const engine = viewer.current,
      points = pointers.current
    if (!engine || !points.has(e.pointerId)) return
    const before = gesture(points)
    points.set(e.pointerId, pointer(e))
    const after = gesture(points)
    if (start.current && Math.hypot(after.x - start.current.x, after.y - start.current.y) < 5)
      return
    start.current = null
    const dx = after.x - before.x,
      dy = after.y - before.y
    const { yaw, pitch } = engine.camera
    if (points.size === 2) {
      const rect = canvas.current.getBoundingClientRect()
      engine.zoomBy(
        before.d ? after.d / before.d : 1,
        after.x - rect.left,
        after.y - rect.top,
        dx,
        dy,
      )
    } else if (panMode) engine.move({ center: engine.pan(dx, dy) })
    else engine.move({ yaw: yaw - dx * 0.65, pitch: clamp(pitch + dy * 0.38, -65, 65) })
  }
  function end(e) {
    if (!pointers.current.delete(e.pointerId)) return
    const engine = viewer.current
    if (
      engine &&
      start.current &&
      e.type === 'pointerup' &&
      layer !== 'Joints' &&
      Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) < 5
    ) {
      const rect = canvas.current.getBoundingClientRect()
      const hit = engine.pinAt(e.clientX - rect.left, e.clientY - rect.top)
      select(hit)
    }
    start.current = null
  }
  function key(e) {
    const engine = viewer.current
    if (!engine) return
    const { yaw, pitch, width, height } = engine.camera
    const commands = {
      ArrowLeft: () => engine.move({ yaw: yaw - 20 }, true),
      ArrowRight: () => engine.move({ yaw: yaw + 20 }, true),
      ArrowUp: () => engine.move({ pitch: clamp(pitch + 10, -65, 65) }, true),
      ArrowDown: () => engine.move({ pitch: clamp(pitch - 10, -65, 65) }, true),
      '+': () => engine.zoomBy(1.35, width / 2, height / 2),
      '-': () => engine.zoomBy(1 / 1.35, width / 2, height / 2),
      Enter: () => {
        if (layer !== 'Joints') select(engine.pinAt(width / 2, height / 2))
      },
    }
    if (Object.hasOwn(commands, e.key)) {
      e.preventDefault()
      commands[e.key]()
    }
  }
  return (
    <>
      <canvas
        ref={canvas}
        key={attempt}
        aria-label="3D body. Drag to rotate, pinch to zoom. Use arrow keys to rotate and Enter to select the centre."
        tabIndex={state === 'ready' ? 0 : -1}
        onKeyDown={key}
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={end}
        onLostPointerCapture={end}
        onPointerCancel={end}
      />
      <div className="atlas-labels" ref={overlay} hidden={state !== 'ready'}>
        {focus && radius && (
          <span
            aria-hidden="true"
            className="atlas-ring"
            data-point={focus.point}
            data-radius={radius}
          />
        )}
        {focus && layer !== 'Joints' && (
          <span aria-hidden="true" className="atlas-spot" data-point={focus.point} />
        )}
        {layer === 'Joints' &&
          joints.map((j) => (
            <button
              type="button"
              key={j.id}
              data-joint="true"
              data-point={j.point}
              onClick={() => select(j)}
              aria-label={j.name}
              aria-pressed={focus?.id === j.id}
              title={j.name}
            />
          ))}
        {pins.map(
          (pin, i) =>
            pin.atlas?.radius && (
              <span
                key={'ring' + i}
                className="atlas-ring saved-ring"
                aria-hidden="true"
                data-point={pin.atlas.point}
                data-radius={pin.atlas.radius}
                style={{ color: painColor(pin) }}
              />
            ),
        )}
        {pins.map(
          (pin, index) =>
            pin.atlas && (
              <button
                type="button"
                className="atlas-pin"
                data-point={pin.atlas.point}
                aria-label={'Finding ' + (index + 1) + ' ' + pin.region}
                title={pin.region}
                style={{ backgroundColor: painColor(pin) }}
                key={'pin' + index}
                onClick={() => chosen(index)}
              >
                {index + 1}
              </button>
            ),
        )}
      </div>
      {state === 'loading' && (
        <div className="atlas-message" role="status">
          Loading 3D anatomy…
        </div>
      )}
      {state === 'error' && (
        <div className="atlas-message" role="alert">
          <b>3D is unavailable</b>
          <span>
            Check your connection and WebGL support.{' '}
            {picker ? 'You can still search the library.' : 'You can continue with the 2D diagram.'}
          </span>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              onState('loading')
              retry((n) => n + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
    </>
  )
}

export default function Anatomy({
  picker = false,
  openList = null,
  onExercise,
  draftPins,
  visits,
  close,
  save,
  edit,
  initialView = 'Front',
}) {
  const modal = useRef(null),
    viewer = useRef(null)
  const review = Boolean(visits)
  const title = picker ? 'Find by muscle' : review ? '3D visit history' : '3D body map'
  const [visit, setVisit] = useState((visits?.length || 1) - 1)
  const [playing, setPlaying] = useState(false)
  const [info, showInfo] = useState(false)
  const [pan, setPan] = useState(false)
  const [controls, showControls] = useState(false)
  const [radius, resize] = useState(null)
  const recording = !review && !picker
  const [state, setState] = useState('loading')
  const [layer, setLayer] = useState('Muscles')
  const [browsing, browse] = useState(false)
  const [focus, setFocus] = useState(null)
  const selection = focus && atlasExercises(focus.id, focus.canonicalName)
  const current = visits?.[visit]
  const pins = current?.observations.pins ?? draftPins
  const ready = state === 'ready'
  useLayoutEffect(() => {
    const dialog = modal.current
    const previous = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    if (!ready) return
    viewer.current?.move({ yaw: angles[initialView] })
  }, [initialView, ready])
  useEffect(() => {
    if (!playing || !ready) return
    const timer = setTimeout(() => {
      if (visit === visits.length - 1) setPlaying(false)
      else setVisit(visit + 1)
    }, 2100)
    return () => clearTimeout(timer)
  }, [visit, visits, playing, ready])
  function select(part) {
    setPlaying(false)
    // Rotating to check the selection must not change its recorded side.
    setFocus(
      part
        ? {
            ...part,
            canonicalName: viewer.current?.structureName(part.id),
            yaw: viewer.current?.camera.yaw ?? angles[initialView],
          }
        : null,
    )
    if (part) {
      tap()
      if (part.index != null) resize(null)
      showControls(false)
      setPan(false)
    }
  }
  function chosen(index) {
    const pin = pins[index]
    select({ ...pin.atlas, name: pin.region, index })
    setLayer(layerFor(pin.atlas.id))
    viewer.current?.face(angles[pin.view])
  }
  function changeVisit(i) {
    setFocus(null)
    setPlaying(false)
    setVisit(i)
  }
  const marked = focus?.index != null ? pins[focus.index] : null
  function zoom(factor) {
    const v = viewer.current
    if (v) v.zoomBy(factor, v.camera.width / 2, v.camera.height / 2)
  }
  return createPortal(
    <dialog
      className="atlas"
      ref={modal}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <header>
        <Box size={20} />
        <h2>{title}</h2>
        <Tool label="About the model" aria-expanded={info} onClick={() => showInfo(!info)}>
          <Info />
        </Tool>
        <Tool label="Close 3D view" onClick={close}>
          <X />
        </Tool>
      </header>
      {info && (
        <aside className="atlas-info">
          <strong>Reference anatomy</strong>
          {picker ? (
            <p>
              Select a muscle or joint, then open its exercise list. Matches use the nearest library
              group. Review each movement before adding it.
            </p>
          ) : (
            <>
              <p>
                Confirm the structure and side before recording. Positions are approximate. This
                generic figure is independent of patient imaging. Circles show an approximate area
                and have no physical scale. Numbered markers include points on hidden layers. The
                timeline only includes visits with 3D findings.
              </p>
              <p>
                Pain intensity uses the entered score. Blue means zero, amber 1–3, orange 4–6 and
                red 7–10. Slate means no pain score or another symptom. The glow marks the recorded
                location only.
              </p>
            </>
          )}
          <p>
            Adapted and simplified from{' '}
            <a href="https://github.com/Charleeh/ecorche" target="_blank" rel="noreferrer">
              Écorché
            </a>
            . The simplified geometry draws on BodyParts3D © The Database Center for Life Science (CC BY 4.0) and Z-Anatomy by Gauthier Kervyn (CC BY-SA 4.0).{' '}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              Model license, CC BY-SA 4.0
            </a>{' '}
            {' '}
            <a
              href="https://github.com/Charleeh/ecorche/tree/320805e06aee51e2e6f6b22533eb2a59d43f2d4d/model"
              target="_blank"
              rel="noreferrer"
            >
              Model source
            </a>
          </p>
        </aside>
      )}
      <div className="atlas-actions">
        <Select
          required
          aria-label="Anatomy layer"
          disabled={!ready}
          value={layer}
          onChange={(e) => {
            setLayer(e.target.value)
            select(null)
            setPan(false)
            showControls(false)
          }}
        >
          {layers
            .filter((name) => !picker || name !== 'Skeleton')
            .map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
        </Select>
        {recording && (
          <button
            type="button"
            disabled={!ready || Boolean(marked)}
            aria-pressed={!!radius}
            className="area-toggle"
            aria-label="Circle area"
            title="Circle area"
            onClick={() => {
              resize(
                radius ? null : Math.round(radiusFor(30, viewer.current.camera.scale) / 10) * 10,
              )
              showControls(false)
              setPan(false)
            }}
          >
            <Circle />
            <span>Circle</span>
          </button>
        )}
        <Tool
          label="View controls"
          disabled={!ready}
          aria-expanded={controls}
          onClick={() => {
            if (controls) setPan(false)
            showControls(!controls)
          }}
        >
          <SlidersHorizontal />
        </Tool>
        <Tool
          label="Reset view"
          disabled={!ready}
          onClick={() => {
            setPan(false)
            showControls(false)
            viewer.current?.reset()
          }}
        >
          <RotateCcw />
        </Tool>
      </div>
      <div className="atlas-stage">
        <Stage
          picker={picker}
          viewer={viewer}
          state={state}
          onState={setState}
          focus={marked ? null : focus}
          layer={layer}
          panMode={pan}
          radius={radius}
          pins={pins}
          select={select}
          chosen={chosen}
        />
        {ready && controls && (
          <>
            <div className="atlas-orbit">
              {Object.entries(angles).map(([side, angle]) => (
                <button
                  type="button"
                  key={side}
                  onClick={() => {
                    viewer.current?.face(angle)
                    setPan(false)
                    showControls(false)
                  }}
                  title={'View from ' + side.toLowerCase()}
                >
                  {side}
                </button>
              ))}
            </div>
            <div className="atlas-tools">
              <Tool label="Zoom in" onClick={() => zoom(1.4)}>
                <Plus />
              </Tool>
              <Tool label="Zoom out" onClick={() => zoom(1 / 1.4)}>
                <Minus />
              </Tool>
              <Tool
                label={pan ? 'Switch to rotate' : 'Switch to pan'}
                aria-pressed={pan}
                onClick={() => setPan(!pan)}
              >
                {pan ? <Rotate3D /> : <Hand />}
              </Tool>
            </div>
          </>
        )}
      </div>
      <div className="atlas-bottom">
        {!ready && (
          <div className="atlas-selection">
            <div>
              <strong>
                {state === 'loading'
                  ? 'Preparing model'
                  : picker
                    ? 'Library available'
                    : '2D diagram available'}
              </strong>
              <span>3D is optional</span>
            </div>
            <button type="button" className="atlas-add" onClick={picker ? openList : close}>
              {picker ? 'Search library' : review ? 'Back to record' : 'Use 2D diagram'}
            </button>
          </div>
        )}
        {ready && (
          <>
            {review && visits.length > 1 && (
              <div className="atlas-time">
                <Tool
                  disabled={!visit}
                  label="Earlier visit"
                  onClick={() => changeVisit(visit - 1)}
                >
                  <ChevronLeft />
                </Tool>
                <input
                  type="range"
                  aria-label="Visit timeline"
                  min={0}
                  max={visits.length - 1}
                  value={visit}
                  aria-valuetext={dayLabel(current.session_date)}
                  onChange={(e) => changeVisit(Number(e.target.value))}
                />
                <Tool
                  disabled={visit === visits.length - 1}
                  label="Later visit"
                  onClick={() => changeVisit(visit + 1)}
                >
                  <ChevronRight />
                </Tool>
                <Tool
                  disabled={!ready}
                  label={playing ? 'Pause history' : 'Play history'}
                  onClick={() => {
                    setFocus(null)
                    if (!playing && visit === visits.length - 1) setVisit(0)
                    setPlaying(!playing)
                  }}
                >
                  {playing ? <Pause /> : <Play />}
                </Tool>
              </div>
            )}
            {review && (
              <div className="atlas-date">
                {dayLabel(current.session_date)}, Visit {visit + 1} of {visits.length} with 3D
                findings
              </div>
            )}
            {!!radius && focus && !marked && (
              <label className="atlas-sizing">
                Circle size
                <input
                  type="range"
                  aria-label="Circle size"
                  min={circleLimits.min}
                  max={circleLimits.max}
                  step={10}
                  value={radius}
                  onChange={(e) => resize(Number(e.target.value))}
                />
              </label>
            )}
            <div className="atlas-selection">
              <div aria-live="polite">
                <strong>
                  {focus?.name ||
                    (review
                      ? 'Recorded findings'
                      : layer === 'Joints'
                        ? 'Tap a joint marker'
                        : picker
                          ? 'Tap a muscle'
                          : radius
                            ? 'Tap to place the circle'
                            : 'Tap a structure')}
                </strong>
                <span>
                  {marked
                    ? [
                        marked.symptom,
                        marked.score != null && marked.score !== '' ? marked.score + '/10' : null,
                        marked.view,
                        marked.atlas.radius ? 'Circled area' : null,
                      ]
                        .filter(Boolean)
                        .join(', ')
                    : picker && focus && !selection
                      ? 'No matching exercises. Try a nearby muscle or joint.'
                      : focus
                        ? layerFor(focus.id) + (radius ? ', Circled area' : ', Reference anatomy')
                        : (pan ? 'Drag to pan' : 'Drag to rotate') + ', Pinch or scroll to zoom'}
                </span>
              </div>
              {focus && (
                <Tool label="Focus on selection" onClick={() => viewer.current?.focus(focus.point)}>
                  <Crosshair />
                </Tool>
              )}
              {ready && !review && !picker && focus && (
                <button
                  type="button"
                  className="atlas-add"
                  disabled={!marked && pins.length >= 24}
                  onClick={() => {
                    if (marked) edit(focus.index)
                    else {
                      save(spatialPin({ ...focus, radius }, focus.yaw))
                      setFocus(null)
                      resize(null)
                    }
                  }}
                >
                  {marked ? 'Edit finding' : pins.length >= 24 ? 'Limit reached' : 'Add finding'}
                  <ArrowRight size={16} />
                </button>
              )}
            </div>
            {ready && !review && !picker && pins.some((p) => p.atlas) && (
              <button type="button" className="atlas-done" onClick={close}>
                Review findings ({pins.filter((p) => p.atlas).length})
              </button>
            )}
            {selection && (
              <button
                type="button"
                className="atlas-exercises"
                aria-haspopup="dialog"
                onClick={() => browse(true)}
              >
                <Dumbbell size={18} />
                <strong>{selection.label}</strong>
                <span>
                  {selection.entries.length}{' '}
                  {selection.entries.length === 1 ? 'exercise' : 'exercises'}
                </span>
                <ChevronRight size={16} />
              </button>
            )}
            {browsing && selection && (
              <Browser
                selection={selection}
                close={() => browse(false)}
                chooseEntry={review ? undefined : onExercise}
              />
            )}
            {marked?.note && <p className="atlas-note">{marked.note}</p>}
            {review && (
              <div className="atlas-readings">
                {pins.map(
                  (pin, i) =>
                    pin.atlas && (
                      <button
                        type="button"
                        key={i}
                        onClick={() => chosen(i)}
                        aria-pressed={i === focus?.index}
                      >
                        <b style={{ backgroundColor: painColor(pin) }}>{i + 1}</b>
                        {pin.region}, {pin.symptom}
                        {pin.score == null ? '' : ' ' + pin.score + '/10'}
                      </button>
                    ),
                )}
              </div>
            )}
          </>
        )}
      </div>
    </dialog>,
    document.body,
  )
}

export function AnatomyButton({
  onExercise = null,
  pins = undefined,
  visits = undefined,
  view = undefined,
  save = null,
  edit = null,
}) {
  const [open, setOpen] = useState(false)
  const history = visits?.filter((s) => s.observations?.pins.some((p) => p.atlas))
  if (history && !history.length) return null
  const close = () => setOpen(false)
  return (
    <>
      <button
        className="open-atlas"
        aria-label={history ? undefined : 'Explore in 3D'}
        data-visit-tool="atlas"
        aria-haspopup="dialog"
        type="button"
        onClick={() => setOpen(true)}
      >
        <Box size={16} />
        {history ? (history.length > 1 ? '3D timeline' : 'View in 3D') : 'Explore in 3D'}
      </button>
      {open && (
        <Anatomy
          close={close}
          onExercise={
            onExercise &&
            ((entry) => {
              if (onExercise(entry)) close()
            })
          }
          initialView={view}
          visits={history}
          draftPins={pins}
          save={save}
          edit={(i) => {
            edit(i)
            close()
          }}
        />
      )}
    </>
  )
}
