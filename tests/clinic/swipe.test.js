import {test} from 'node:test'
import assert from 'node:assert/strict'
import {swipeTarget} from '../../src/lib/swipe.js'
const keys=['all','missing','draft','complete']
test('a horizontal gesture can select one adjacent category, with distance, velocity and edge guards',()=>{
  assert.equal(swipeTarget(keys,'all',-115,0,360),'missing')
  assert.equal(swipeTarget(keys,'all',-13,-5,360),'all')
  assert.equal(swipeTarget(keys,'missing',32,.55,360),'all')
  assert.equal(swipeTarget(keys,'missing',65,.18,360),'missing')
  assert.equal(swipeTarget(keys,'draft',-1000,-.2,1100),'complete')
  assert.equal(swipeTarget(keys,'draft',-155,.6,375),'draft')
  assert.equal(swipeTarget(keys,'complete',-800,-1,375),'complete')
  assert.equal(swipeTarget(keys,'all',280,1,375),'all')
  assert.equal(swipeTarget(keys,'missing',320,.1,0),'missing')
  assert.equal(swipeTarget(keys,'invalid',320,.1,500),'invalid')
})
