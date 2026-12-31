import { linkedArea } from './linked-area'
import React, { useEffect, useState, useRef } from 'react'
import {
  Animated,
  Easing,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type ScrollView,
} from 'react-native'
import Svg, { Circle, Ellipse, Polyline, Text as SvgText, G } from 'react-native-svg'
import {beginMap,revealPin,moveMap,wholeMap,viewBox,maxZoom,zoomStep} from '../../src/lib/map-viewport.js'
import { Check, Trash2, Undo2, Dumbbell, RotateCcw, Hand, Minus, Plus } from 'lucide-react-native'
import { Figure } from './Figure'
import { Tap } from './ui'
import {
  Button,
  IconButton,
  Chips,
  Segment,
  Picker,
  Page,
  T,
  Line,
  Field,
  Title,
  ErrorText,
  Fade,
} from './ui'
import { row, grow, col, options } from './controls'
import { useGuard } from './data'
import { useTheme, buzz } from './palette'
import { regionHint } from '../../src/lib/markings.js'
import { diagramRadius } from '../../src/lib/anatomy.js'
import { views, findings } from '../../src/lib/recovery.js'

import type { Pin } from './types'

const sides = views.map((v) => [v, v] as [string, string])
export function Pain({
  value,
  onChange,
  label = 'Pain score',
}: {
  value: number | null
  onChange: (n: number | null) => void
  label?: string
}) {
  const c = useTheme()
  return (
    <View style={{ gap: 8 }}>
      <View style={row}>
        <T style={grow} weight={1}>
          {label}
        </T>
        <T color={c.brand} weight={2}>
          {value == null ? 'Not recorded' : value + '/10'}
        </T>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
        {Array.from({ length: 11 }, (_, n) => (
          <View key={n} style={{ flexGrow: 1, flexBasis: '14%' }}>
            <Button
              small
              title={String(n)}
              kind={n === value ? 'primary' : 'soft'}
              onPress={() => {
                buzz()
                onChange(value === n ? null : n)
              }}
            />
          </View>
        ))}
        <View style={{ flexGrow: 1, flexBasis: '14%' }}>
          <View style={{ alignItems: 'center' }}>
            <IconButton
              label={'Clear ' + label.toLowerCase()}
              icon={RotateCcw}
              plain
              disabled={value == null}
              onPress={() => onChange(null)}
            />
          </View>
        </View>
      </View>
    </View>
  )
}
const AnimatedG = Animated.createAnimatedComponent(G)
const AnimatedCircle = Animated.createAnimatedComponent(Circle)

function MarkerShapes({
  zoom=1,
  pin,
  active,
  lifted = false,
  label,
}: {
  zoom?:number
  pin: Pin
  active: boolean
  lifted?: boolean
  label: string
}) {
  const x = pin.x * 1.8,
    y = pin.y * 3.6
  const color = active ? '#10695a' : '#a53748'
  return (
    <>
      {pin.shape?.kind === 'circle' && (
        <Ellipse
          cx={x}
          cy={y}
          rx={pin.shape.rx * 1.8}
          ry={pin.shape.ry * 3.6}
          stroke={color}
          strokeWidth={(lifted ? 2.2 : 1.8)/zoom}
          strokeDasharray={lifted ? '4 3' : undefined}
          fill={color}
          fillOpacity={lifted ? 0.22 : 0.14}
        />
      )}
      {pin.shape?.kind === 'draw' && (
        <Polyline
          points={pin.shape.points.map(([u, v]: number[]) => u * 1.8 + ',' + v * 3.6).join(' ')}
          fill="none"
          stroke={color}
          strokeWidth={(lifted ? 2.8 : 2.3)/zoom}
          strokeDasharray={lifted ? '4 3' : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {pin.atlas?.radius && (
        <Circle
          cx={x}
          cy={y}
          r={diagramRadius(pin.atlas.radius)}
          fill="none"
          stroke={color}
          strokeWidth="1.6"
        />
      )}
      {lifted && !!label && (
        <Circle
          cx={x}
          cy={y}
          r={15}
          fill={color}
          fillOpacity={0.18}
          stroke={color}
          strokeWidth={1.2}
          strokeOpacity={0.45}
        />
      )}
      {!!label && <G originX={x} originY={y} scale={1/zoom}>
      <Circle
        cx={x}
        cy={y}
        r={lifted ? 10.5 : active ? 9 : 7}
        stroke="white"
        strokeWidth={lifted ? 2 : 1.4}
        fill={color}
      />
      <SvgText x={x} y={y + 3.1} fill="white" fontSize={9} fontWeight="600" textAnchor="middle">
        {label}
      </SvgText></G>}
    </>
  )
}

function Marker({
  zoom=1,
  pin,
  active,
  lifted = false,
  animateIn = false,
  label,
}: {
  zoom?:number
  pin: Pin
  active: boolean
  lifted?: boolean
  animateIn?: boolean
  label: string
}) {
  const reduced = useTheme().reduced
  const x = pin.x * 1.8,
    y = pin.y * 3.6
  const [pop] = useState(() => new Animated.Value(animateIn && !reduced ? 0 : 1))
  useEffect(() => {
    if (!animateIn || reduced) return
    Animated.spring(pop, {
      toValue: 1,
      stiffness: 340,
      damping: 22,
      mass: 0.7,
      useNativeDriver: false,
    }).start()
  }, [animateIn, reduced, pop])

  if (!animateIn || reduced) {
    return (
      <G>
        <MarkerShapes zoom={zoom} pin={pin} active={active} lifted={lifted} label={label} />
      </G>
    )
  }
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] })
  return (
    <AnimatedG originX={x} originY={y} scale={scale} opacity={pop}>
      <MarkerShapes zoom={zoom} pin={pin} active={active} lifted={lifted} label={label} />
    </AnimatedG>
  )
}

function ExitingMarker({
  pin,
  label,
  onDone,
}: {
  pin: Pin
  label: string
  onDone: () => void
}) {
  const reduced = useTheme().reduced
  const x = pin.x * 1.8,
    y = pin.y * 3.6
  const [prog] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (reduced) {
      onDone()
      return
    }
    Animated.timing(prog, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => onDone())
  }, [onDone, prog, reduced])

  const scale = prog.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] })
  const opacity = prog.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })
  const ringR = prog.interpolate({ inputRange: [0, 1], outputRange: [9, 22] })
  const ringOp = prog.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.45, 0.2, 0] })
  return (
    <G>
      <AnimatedCircle
        cx={x}
        cy={y}
        r={ringR}
        fill="none"
        stroke="#a53748"
        strokeWidth={1.6}
        strokeOpacity={ringOp}
      />
      <AnimatedG originX={x} originY={y} scale={scale} opacity={opacity}>
        <MarkerShapes pin={pin} active={false} label={label} />
      </AnimatedG>
    </G>
  )
}

function Drawing({
  map,
  pins,
  view,
  selected,
  preview,
  exiting,
  onExitDone,
  freshIndex = -1,
  hiddenIndex = -1,
  previewLabel = '',
  width,
}: {
  pins: Pin[]
  view: string
  selected: number
  preview?: Pin | null
  exiting?: { pin: Pin; label: string; id: number } | null
  onExitDone?: () => void
  freshIndex?: number
  hiddenIndex?: number
  previewLabel?: string
  width: number
  map: typeof wholeMap
}) {
  return (
    <View pointerEvents="none">
      <Svg viewBox={viewBox(map)} width={width} height={width * 2}>
        <Anatomy view={view} />
        {pins.map((p, i) =>
          p.view === view && i !== hiddenIndex ? (
            <Marker zoom={map.zoom}
              key={i + '-' + (i === freshIndex ? 'new' : 'stay')}
              pin={p}
              active={i === selected}
              animateIn={i === freshIndex}
              label={String(i + 1)}
            />
          ) : null,
        )}
        {exiting && exiting.pin.view === view && onExitDone && (
          <ExitingMarker
            key={exiting.id}
            pin={exiting.pin}
            label={exiting.label}
            onDone={onExitDone}
          />
        )}
        {preview && <Marker zoom={map.zoom} pin={preview} active lifted label={previewLabel} />}
      </Svg>
    </View>
  )
}
const Anatomy = React.memo(Figure)
type MapResult = { mark?: Partial<Pin>|null; select?: number; replace?:number; short?:boolean; viewport?:typeof wholeMap }
function Surface({pins,view,selected,width,tool='pan',pan=false,setPan,lock,onMark,...decorations}:{
  pins: Pin[]
  view: string
  selected: number
  width: number
  tool?: string
  pan?: boolean
  setPan?: (value:boolean)=>void
  lock?: (value:boolean)=>void
  onMark?: (result:MapResult)=>void
  exiting?: {pin:Pin;label:string;id:number}|null
  onExitDone?: ()=>void
  freshIndex?:number
}) {
  const c=useTheme()
  const [map,update]=useState(wholeMap)
  const [preview,show]=useState<MapResult|null>(null)
  const stroke=useRef<ReturnType<typeof beginMap>|null>(null)
  const moveOnly = !onMark || (map.zoom>1 && pan)
  const selection=pins[selected]?.view===view ? pins[selected] : null
  const [lastPin, rememberPin] = useState(selected)
  if(lastPin!==selected){
    rememberPin(selected)
    update(revealPin(map,selection))
  }
  function step(dir:number){
    if(dir<=0)setPan?.(false)
    update(zoomStep(map,dir,selection))
    buzz()
  }
  function points(e: GestureResponderEvent,final=false){
    const ev=e.nativeEvent
    const touches=final ? [ev] : ev.touches.length ? ev.touches : [ev]
    return touches.map(t=>[100*t.locationX/width,50*t.locationY/width])
  }
  function start(e:GestureResponderEvent){
    const fingers=points(e)
    if(stroke.current && fingers.length<2)return
    lock?.(true)
    show(null)
    stroke.current=beginMap(map,fingers,moveOnly?'pan':tool,pins,view)
  }
  function cancel(){
    lock?.(false)
    show(null)
    stroke.current=null
  }
  function move(e:GestureResponderEvent,final=false){
    const gesture=stroke.current
    if(!gesture)return
    const fingers=points(e,final)
    if(fingers.length>=2 && gesture.kind!=='pinch')return start(e)
    if(gesture.kind==='pinch' && (final||fingers.length<2)){
      if(final)cancel()
      return
    }
    const result:MapResult=moveMap(gesture,fingers,pins,final)
    if(result.viewport){
      if(result.viewport.zoom<=1)setPan?.(false)
      update(result.viewport)
    } else if(!moveOnly && onMark){
      if(final)onMark(result)
      else if(result.mark)show(result)
    }
    if(final)cancel()
  }
  const ghost=preview?.mark ? {...preview.mark,view} as Pin : null
  return <View style={{alignItems:'center',gap:4}}>
    <View accessible accessibilityLabel={view+' body map'} accessibilityHint="Pinch to zoom or move with two fingers"
      style={{width,height:width*2,overflow:'hidden',borderRadius:12,backgroundColor:map.zoom>1?c.wash:'transparent'}}
      onStartShouldSetResponder={()=>true}
      onResponderGrant={start}
      onTouchStart={e=>{if(e.nativeEvent.touches.length===2)start(e)}}
      onResponderMove={e=>move(e)}
      onResponderRelease={e=>move(e,true)}
      onResponderTerminationRequest={()=>false}
      onResponderTerminate={cancel}>
      <Drawing {...decorations} width={width} pins={pins} view={view} selected={selected} map={map}
        preview={ghost} hiddenIndex={preview?.replace??-1}
        previewLabel={preview?.replace!=null?String(preview.replace+1):''}/>
    </View>
    <View style={[row,{gap:2}]}>
      <IconButton plain icon={Minus} disabled={map.zoom<=1} label="Zoom out" onPress={()=>step(-1)}/>
      <Tap label="Reset zoom" onPress={()=>step(0)} style={{width:57,minHeight:44,alignItems:'center',justifyContent:'center'}}>
        <T weight={2} size={14}>{Math.round(map.zoom*100)}%</T>
      </Tap>
      <IconButton plain icon={Plus} disabled={map.zoom>=maxZoom} label="Zoom in" onPress={()=>step(1)}/>
      {onMark && <IconButton icon={Hand} plain={!moveOnly} primary={moveOnly} label={moveOnly?'Finish panning':'Pan diagram'}
        disabled={map.zoom<=1} onPress={()=>setPan?.(!pan)}/>}
    </View>
  </View>
}

export function MapReview({ pins }: { pins: Pin[] }) {
  const [view, set] = useState(pins[0]?.view)
  const [selected, pick] = useState(0)
  const choices = sides.filter(([v]) => pins.some((p) => p.view === v))
  if (!pins.length) return null
  return (
    <View style={col}>
      {choices.length>1 && <Segment items={choices} value={view} onChange={(v)=>{
        set(v)
        pick(pins.findIndex((p)=>p.view===v))
      }}/>}
      <Surface key={view} pins={pins} view={view} selected={selected} width={178}/>
      {pins.map((p, i) => (
        <Line
          key={i}
          title={i + 1 + '. ' + p.region}
          sub={[p.view, p.symptom, p.score != null ? p.score + '/10' : '', p.note]
            .filter(Boolean)
            .join(', ')}
          onPress={() => {
            set(p.view)
            pick(i)
          }}
        />
      ))}
    </View>
  )
}

export function BodyEditor({
  initial,
  onDone,
  onExercises,
}: {
  initial: Pin[]
  onDone: (p: Pin[]) => void
  onExercises?: (pin: Pin) => void
}) {
  const [pins, set] = useState<Pin[]>(initial),
    [index, pick] = useState(initial.length ? 0 : -1)
  const [view, side] = useState(initial[0]?.view || 'Front'),
    [tool, choose] = useState('point')
  const [drag, lock] = useState(false),
    [pan,setPan] = useState(false),
    [freshIndex, setFreshIndex] = useState(-1),
    [exiting, setExiting] = useState<{ pin: Pin; label: string; id: number } | null>(null)
  const [history, remember] = useState<Pin[][]>([])
  const [error, warn] = useState('')
  const selected = pins[index]
  const done = useGuard(pins !== initial)
  const { width, height } = useWindowDimensions()
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null),
    destination = useRef(0),
    focusMark = useRef(false)
  const reduce = useTheme().reduced
  const size = Math.max(134, Math.min(235, width - 84, height * 0.25))
  const clearExit=React.useCallback(()=>setExiting(null),[])
  function commit(next: Pin[], undo = true) {
    if (undo) remember((list) => [...list.slice(-39), pins])
    set(next)
    warn('')
  }
  function patch(fields: Partial<Pin>, record = true) {
    commit(
      pins.map((p, i) => (i === index ? { ...p, ...fields } : p)),
      record,
    )
  }
  function undo() {
    const last = history.at(-1)
    if (last) {
      remember((v) => v.slice(0, -1))
      setFreshIndex(-1)
      commit(last, false)
      pick(last.findIndex((p) => p.view === view))
    }
  }
  function apply({mark,select,replace,short}:MapResult){
    if(select!=null){pick(select);return}
    if(short){warn('Draw a longer line to mark the area.');return}
    if(!mark)return
    if(replace!=null){
      setFreshIndex(-1)
      commit(pins.map((p,i)=>i===replace?{...p,...mark}:p))
      pick(replace)
    }else{
      if(pins.length>=24)return warn('You can record up to 24 findings per visit.')
      setFreshIndex(pins.length)
      focusMark.current=true
      commit([...pins,{view,region:'',symptom:'Pain',score:null,note:'',...mark} as Pin])
      pick(pins.length)
    }
    buzz()
  }
  function finish() {
    const missing = pins.findIndex((p) => !p.region.trim())
    if (missing !== -1) {
      side(pins[missing].view)
      pick(missing)
      warn('Confirm the region for finding ' + (missing + 1) + '.')
      return
    }
    onDone(pins)
    done()
  }
  const hint = selected && regionHint(selected)
  const related = selected && linkedArea(selected)
  return (
    <Page
      scrollRef={scroll}
      title="Body map"
      subtitle="Patient’s left and right"
      right={
        <IconButton
          icon={Undo2}
          label="Undo marker change"
          disabled={!history.length}
          onPress={undo}
        />
      }
      scrollEnabled={!drag}
      footer={
        <>
          <ErrorText error={error} />
          <Button title="Use findings" onPress={finish} icon={Check} />
        </>
      }
    >
      <Segment
        items={sides}
        value={view}
        onChange={(v) => {
          setPan(false)
          side(v)
          pick(pins.findIndex((p) => p.view === v))
        }}
      />
      <Segment
        items={options({ point: 'Point', circle: 'Circle', draw: 'Draw' })}
        value={tool}
        onChange={(v)=>{setPan(false);choose(v)}}
      />
      <T muted size={14} style={{ textAlign: 'center' }}>
        {pan?'Drag to move the figure. Tap the hand to finish.':tool === 'point'
          ? 'Tap to mark. Drag a number to move it. Pinch to zoom.'
          : tool === 'circle' ? 'Tap for a circle or trace around the area.' : 'Draw with one finger. Move or zoom with two.'}
      </T>
      <Surface key={view} width={size} pins={pins} view={view} selected={index} tool={tool}
        pan={pan} setPan={setPan} lock={lock} onMark={apply} exiting={exiting} onExitDone={clearExit} freshIndex={freshIndex}/>
      {pins.length > 0 && (
        <Chips
          items={pins.map((p, i) => [String(i), String(i + 1) + ' ' + (p.region || p.view)])}
          value={String(index)}
          onChange={(i) => {
            pick(Number(i))
            setPan(false)
            side(pins[Number(i)].view)
          }}
        />
      )}
      {selected && (
        <View
          key={index}
          onLayout={(e) => {
            destination.current = e.nativeEvent.layout.y
            if (focusMark.current) {
              focusMark.current = false
              requestAnimationFrame(() =>
                scroll.current?.scrollTo({
                  y: Math.max(0, destination.current - 66),
                  animated: !reduce,
                }),
              )
            }
          }}
        >
          <Fade>
            <Title
              right={
                <IconButton
                  label="Remove marker"
                  icon={Trash2}
                  onPress={() => {
                    if (selected) {
                      buzz()
                      setExiting({ pin: selected, label: String(index + 1), id: Date.now() })
                    }
                    setFreshIndex(-1)
                    commit(pins.filter((_, i) => i !== index))
                    pick(-1)
                  }}
                />
              }
            >
              Finding {index + 1}
            </Title>
            {!!hint && !selected.region && (
              <Button title={'Use ' + hint} kind="soft" onPress={() => patch({ region: hint })} />
            )}
            <Field
              label="Region"
              value={selected.region}
              maxLength={80}
              onChangeText={(region) => patch({ region }, false)}
            />
            <Picker
              label="Finding"
              items={findings.map((f) => [f, f])}
              value={selected.symptom}
              onChange={(symptom) => patch({ symptom })}
            />
            <Pain label="Intensity" value={selected.score} onChange={(score) => patch({ score })} />
            <Field
              label="Finding notes"
              multi
              maxLength={500}
              value={selected.note}
              onChangeText={(note) => patch({ note }, false)}
            />
            {related && onExercises && (
              <Button
                title={related.label + ' exercises'}
                icon={Dumbbell}
                kind="soft"
                onPress={() => onExercises(selected)}
              />
            )}
          </Fade>
        </View>
      )}
    </Page>
  )
}
