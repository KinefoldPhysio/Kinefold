import test from 'node:test'
import assert from 'node:assert/strict'
import {guideFor,guideKey,readGuide} from '../../src/lib/guide.js'

test('every walkthrough and shortcut follows the active permission set',()=>{
 for(const job of ['secretary','junior','senior','admin']){
  const member={id:'learner',org_id:'practice',job,prescribe:false}
  const g=guideFor(member)
  const paths=[...g.steps,...g.tips].map(s=>s.path)
  assert.equal(paths.includes('visits'),job!=='secretary')
  assert.equal(paths.includes('visits/complete'),['admin','senior'].includes(job))
  assert.equal(paths.includes('payments/pending'),job!=='junior')
  for(const adminPath of ['team','inventory','settings','assessments','reports'])assert.equal(paths.includes(adminPath),job==='admin')
  assert.ok(paths.includes('patients')&&paths.includes('calendar'))
  assert.equal(new Set(g.steps.map(s=>s.path)).size,g.steps.length)
  if(job==='junior'){
    assert.equal(guideFor({...member,prescribe:true}).steps.some(s=>s.path==='visits/complete'),true)
    assert.ok(!JSON.stringify(g).includes('New patient'))
  }
  if(job==='secretary')assert.ok(!JSON.stringify(g).includes('Quick Fill'))
  if(job==='admin'){
   assert.equal(guideFor(member,[{practitioner:'outside'}]).scope,'admin')
   assert.equal(guideFor(member,[{practitioner:'learner'}]).scope,'independent')
  }
 }
})
test('a progress preference has no identifiers and cannot supply navigation or clinical content',async()=>{
 const member={id:'stand-in',org_id:'private-practice',job:'junior',prescribe:false}
 const key=await guideKey(member,'junior')
 assert.match(key,/^kinefold-guide-[0-9a-f]{32}$/)
 for(const diff of [{id:'other'},{org_id:'another'},{prescribe:true}])
   assert.notEqual(await guideKey({...member,...diff},'junior'),key)
 assert.deepEqual(readGuide('{"status":"paused","index":1,"path":"team","notes":"other"}',4),{index:1,status:'paused'})
 for (const v of ['','{','{}','{"status":"paused","index":9}','{"status":"active","index":0}'])assert.deepEqual(readGuide(v,4),{index:0,status:'new'})
})
