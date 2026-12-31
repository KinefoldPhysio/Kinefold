import assert from 'node:assert/strict'
import {test} from 'node:test'
import {addDays,dateKey} from '../../src/lib/dates.js'
import {boundedDate, isClinicDate, datePanel, friendlyDate, selectionMonth, firstDate, lastDate} from '../../src/lib/date-selection.js'
import {viewBox,localPoint,wholeMap,zoomStep,zoomAt,revealPin,hitPin,beginMap,moveMap,maxZoom} from '../../src/lib/map-viewport.js'
import {shiftMark} from '../../src/lib/markings.js'
import {observationsSchema} from '../../server/validation.js'
import {findings} from '../../src/lib/recovery.js'

test('clinic calendar follows Beirut midnight, including daylight saving, independently of device zone',()=>{
  for(const [instant,before,after] of [
    ['2026-07-10T21:00:00Z','2026-07-10','2026-07-11'],
    ['2026-12-31T22:00:00Z','2026-12-31','2027-01-01']
  ]) {
    const today=dateKey(instant,'Asia/Beirut')
    assert.equal(today,after)
    assert.equal(dateKey(new Date(instant).valueOf()-1,'Asia/Beirut'),before)
    assert.equal(dateKey(instant,'America/New_York'),before)
    assert.match(friendlyDate(today,today),/^Today, /)
    assert.match(friendlyDate(before,today),/^Yesterday, /)
    assert.match(friendlyDate(addDays(today,1),today),/^Tomorrow, /)
    assert.deepEqual(datePanel(before,today,undefined,today).shortcuts.map(s=>s.key),[before,today])
    assert.deepEqual(datePanel(before,today,today).shortcuts.map(s=>s.key),[today,addDays(today,1)])
  }
})
test('month and year wheels obey exact field bounds and leap days',()=>{
  const today='2028-02-29'
  assert.equal(boundedDate('2200-01-02'),lastDate)
  assert.equal(isClinicDate('2026-02-29'),false)
  assert.equal(isClinicDate(today),true)
  const a=datePanel('2027-11-01',today,'2027-12-30',today)
  assert.equal(a.current,'2027-12-01')
  assert.deepEqual(a.years,[2027,2028])
  assert.deepEqual(a.availableMonths.map(m=>m.label),['December'])
  assert.equal(a.previous,null)
  assert.equal(a.next,'2028-01-01')
  assert.equal(a.valid('2027-12-29'),false)
  const b=datePanel('2028-08-01',today,'2027-12-30',today)
  assert.equal(b.title,'February 2028')
  assert.equal(b.next,null)
  assert.equal(b.days.length,42)
  assert.equal(b.days[0],'2028-01-31')
  assert.ok(b.days.includes(today))
  assert.ok(b.valid(today))
  assert.equal(b.valid('2028-03-01'),false)
  assert.equal(selectionMonth(today,'2030-01-04'),'2030-01-01')
  for(const key of [firstDate,lastDate]){
    const p=datePanel(key,today,key,key)
    assert.deepEqual(p.days.filter(p.valid),[key])
    assert.equal(p.previous,null)
    assert.equal(p.next,null)
    assert.deepEqual(p.shortcuts,[])
  }
})

test('zoom targets the active finding, stays bounded, and never changes chart coordinates',()=>{
  const mark={x:37,y:68}
  const view=zoomStep(wholeMap,1,mark)
  assert.deepEqual(localPoint(view,[50,50]),[37,68])
  assert.deepEqual(localPoint(revealPin(view,{x:75,y:45}),[50,50]),[75,45])
  assert.equal(revealPin(view,mark),view)
  assert.equal(viewBox(zoomStep(view,0)),'0 0 180 360')
  const edge=zoomAt(view,80,[0,0],[300,-500])
  assert.equal(edge.zoom,maxZoom)
  assert.deepEqual(localPoint(edge,[0,100]),[0,100])
  for(const n of [1,1.1,2,2.3,3,4,5]){
    const zoomed=zoomAt(wholeMap,n,[67,14])
    assert.deepEqual(localPoint(zoomed,[67,14]),[67,14])
  }
})
test('a two-finger gesture or a pan never creates a finding on release',()=>{
  const pinch=beginMap(wholeMap,[[40,50],[60,50]],'circle',[],'Front')
  const {viewport}=moveMap(pinch,[[20,50],[80,50]],[])
  assert.equal(viewport.zoom,3)
  assert.deepEqual(moveMap(pinch,[[85,50]],[],true),{})
  const pan=beginMap(viewport,[[50,50]],'point',[],'Back')
  const p=moveMap(pan,[[80,50]],[],true)
  assert.ok(p.viewport.left<viewport.left)
  assert.equal(p.mark,undefined)
  const draw=beginMap(viewport,[[40,50]],'draw',[],'Front')
  assert.deepEqual(moveMap(draw,[[40,51],[50,30]],[],true),{})
  assert.deepEqual(moveMap(draw,[[40,51]],[],true),{short:true})
})
test('rough loops, circles, taps, numbered moves and strokes at 5x retain the visit save format',()=>{
  const view=zoomAt(wholeMap,5)
  const trace=beginMap(view,[[75,50]],'circle',[],'Front')
  for(let i=1;i<36;i++){
    const t=i*Math.PI/18
    moveMap(trace,[[50+25*Math.cos(t),50+14*Math.sin(t)]],[])
  }
  const loop=moveMap(trace,[[75,50]],[],true).mark
  assert.deepEqual(loop,{x:50,y:50,shape:{kind:'circle',rx:5,ry:2.8}})
  const circle=beginMap(view,[[50,50]],'circle',[],'Front')
  const tap=moveMap(circle,[[50,50]],[],true).mark
  assert.equal(tap.shape.rx,2.2)
  const draw=beginMap(view,[[20,30]],'draw',[],'Front')
  for(let i=1;i<=1500;i++)moveMap(draw,[[20+i%60,30+i%50]],[])
  const stroke=moveMap(draw,[[90,90]],[],true).mark
  assert.equal(stroke.shape.points.length,200)
  assert.deepEqual(stroke.shape.points.at(-1),[58,58])
  const moved=shiftMark(stroke,100,100)
  assert.deepEqual(moved.shape.points.at(-1),[100,100])
  assert.deepEqual(moved.shape.points[0],[86,88])
  const pins=[loop,tap,stroke].map(p=>({...p,view:'Front',symptom:findings[0],score:3,note:'',region:'Test'}))
  assert.equal(hitPin(pins,'Back',[50,50],1),-1)
  assert.equal(hitPin(pins,'Front',[52,50],5),-1)
  const press=beginMap(view,[[50,50]],'point',pins,'Front')
  assert.deepEqual(moveMap(press,[[51,50]],pins,true),{select:0})
  const move=moveMap(press,[[80,65]],pins,true)
  assert.equal(move.replace,0)
  assert.deepEqual(move.mark,{...pins[0],x:56,y:53})
  assert.equal(pins[0].x,50)
  observationsSchema.parse({pins,measures:[],adherence:null,milestone:''})
})
