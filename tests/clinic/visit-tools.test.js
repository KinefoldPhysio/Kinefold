import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clampPoint,coordinates,shapeFor,shiftMark} from '../../src/lib/markings.js'
import {observationsForSave,comparisons,emptyObservations} from '../../src/lib/recovery.js'
import {carryForward} from '../../src/lib/visits.js'

test('marks scale with the view and retain endpoints while bounding freehand payloads',()=>{
 const start=coordinates({left:10,top:30,width:200,height:400},50,70)
 assert.deepEqual(start,[20,10])
 assert.equal(clampPoint(-3),0)
 assert.deepEqual(shapeFor('circle',[start,[40,18]]),{x:30,y:14,shape:{kind:'circle',rx:10,ry:4}})
 assert.equal(shapeFor('circle',[start,start]),null)
 const paths=Array.from({length:330},(_,i)=>[i/4,i/5])
 const d=shapeFor('draw',paths)
 assert.equal(d.shape.points.length,200)
 assert.deepEqual(d.shape.points.at(-1),paths.at(-1))
 assert.deepEqual(shiftMark(d,-1,20).shape.points[0],[0,20])
})
test('Quick Fill never copies fresh observations, response, notes, scores or fields already edited',()=>{
 const previous={assessment:'A',treatment:'T',progress:'R',pain_score:0,notes:'N',observations:{},plan:'Plan'}
 assert.deepEqual(carryForward(previous,{}, {assessment:'Changed'},Object.keys(previous)),{treatment:'T',plan:'Plan'})
})
test('recovery preserves zero and compares only matching units without interpolating missing data',()=>{
 const measure={name:'  Left Knee',unit:'°',value:'0'}
 const o=observationsForSave({...emptyObservations,measures:[measure],adherence:'0'})
 assert.throws(()=>observationsForSave({...o,measures:[measure,{...measure,name:'left  knee '}]}),/distinct/)
 assert.equal(o.measures[0].value,0)
 assert.equal(o.adherence,0)
 const b={...o,measures:[{name:'Left knee',unit:'cm',value:25}]}
 const rows=comparisons({observations:o,pain_score:0},{observations:b})
 assert.deepEqual(rows.map(r=>r.values),[[0,null],[0,0],[0,null],[null,25]])
})
