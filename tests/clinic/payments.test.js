import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
import {paymentSummary,paymentLabel} from '../../src/lib/revenue.js'
const date='2025-06-11',paid_at='2025-06-12'
const price={amount_cents:6532,payment_received:false,paid_at:null,method:null,version:null}
const portion={amount_cents:4200,method:'card',paid_at}
test('desk records a split before clinical completion, attaches it once and controls stale edits without revealing notes',async t=>{
 const f=await fixture()
 t.after(f.close)
 const owner=await f.practice('lead'),clerk=await f.join(owner,'clerk','secretary')
 const therapist=await f.join(owner,'provider','senior'),jr=await f.join(owner,'student','junior')
 const other=await f.practice('other'),secondary=await f.join(owner,'coworker','senior')
 const patient=(await clerk.post('patients',{name:'Test record',practitioner:therapist.id,cover:jr.id})).body
 const [a]=(await clerk.post('appointments',{patient_id:patient.id,practitioner:therapist.id,status:'completed',day:date,time:'10:00',duration:45,service:'Review'}).expect(201)).body
 const body={appointment_id:a.id,visit_id:null,payment:price,first:portion}
 assert.equal((await clerk.get('payments')).body.unpriced.length,1)
 await jr.get('payments').expect(403)
 assert.deepEqual(await jr.as(db=>db.rows('select * from unpriced()')),[])
 await secondary.post('payments',body).expect(404)
 await other.post('payments',body).expect(404)
 const charge=(await clerk.post('payments',body).expect(201)).body
 assert.equal(charge.collected_cents,4200)
 assert.equal(charge.payment_received,false)
 assert.equal(paymentLabel(charge),'Part paid')
 assert.equal(paymentSummary([charge]).pendingTotal,2332)
 await clerk.post('payments',body).expect(409)
 await clerk.patch('appointments/'+a.id,{version:a.version,status:'cancelled'}).expect(409)
 const memo={patient_id:patient.id,appointment_id:a.id,status:'complete',session_date:date,treatment:'Private findings',progress:'Private response'}
 const v=(await therapist.post('visits',memo).expect(201)).body
 const get=async u=>(await u.get('payments').expect(200)).body
 const bill=await get(clerk)
 assert.equal(bill.unpriced.length,0)
 assert.equal(bill.charges[0].visit_id,v.id)
 assert.doesNotMatch(JSON.stringify(bill),/Private|treatment|progress/)
 assert.equal((await get(secondary)).charges.length,0)
 assert.equal((await get(other)).charges.length,0)
 assert.equal((await get(therapist)).charges.length,1)
 assert.equal((await therapist.get('records?view=chart&patient='+patient.id)).body.sessions[0].payment_count,1)
 const path='payments/'+charge.id
 const collect={action:'collect',receipt:{...portion,method:'transfer',amount_cents:2332,paid_at:'2025-07-01'},version:bill.charges[0].version}
 await clerk.patch(path,{...collect,version:charge.version}).expect(409)
 await clerk.patch(path,{...collect,receipt:portion}).expect(409)
 await other.patch(path,collect).expect(404)
 const paid=(await clerk.patch(path,collect).expect(200)).body
 assert.equal(paid.payment_received,true)
 assert.equal(paid.collected_cents,6532)
 assert.equal(paid.paid_at,'2025-07-01')
 assert.equal(paymentSummary([paid]).pendingTotal,0)
 await therapist.put('visits/'+v.id,{...memo,version:1,payment:{...price,version:paid.version}}).expect(409)
 const rows=await owner.as(db=>db.rows("select paid_at,method,amount_cents from collections order by paid_at"))
 assert.deepEqual(rows,[portion,collect.receipt])
 assert.deepEqual(await secondary.as(db=>db.rows("select * from collections")),[])
 assert.deepEqual(await other.as(db=>db.rows("select * from charge_versions")),[])
 await assert.rejects(clerk.as(db=>db.query("update charges set parts='[]' where id=$1",[paid.id])),e=>e.code==='42501')
 const undo={action:'undo',version:paid.version,index:1}
 await clerk.patch(path,undo).expect(403)
 const after=(await owner.patch(path,undo).expect(200)).body
 assert.equal(after.collected_cents,4200)
 assert.equal(after.payment_received,false)
 assert.ok((await owner.get(path+'/history')).body.length>=3)
 const clinical=(await jr.post('visits',{patient_id:patient.id,session_date:date,status:'complete',treatment:'Private treatment'}).expect(201)).body
 const opt=(await get(clerk)).unpriced[0]
 assert.equal(opt.visit_id,clinical.id)
 const fee=(await clerk.post('payments',{appointment_id:null,visit_id:clinical.id,payment:{...price,payment_received:true,method:'cash',paid_at}}).expect(201)).body
 assert.equal(fee.collected_cents,price.amount_cents)
 await clerk.patch('payments/'+fee.id,{version:fee.version,action:'correct',payment:price}).expect(403)
 assert.equal((await jr.get('records?view=chart&patient='+patient.id)).body.sessions.find(s=>s.id===clinical.id).amount_cents,null)
 assert.equal((await get(owner)).unpriced.length,0)
})
