import {test} from 'node:test'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
import {expireReceipts} from '../../server/receipts.js'

test('lost responses retry once per practice and actor without exposing notes or charging twice',async t=>{
 const f=await fixture()
 t.after(f.close)
 const owner=await f.practice('alpha'),other=await f.practice('beta'),clerk=await f.join(owner,'desk','secretary')
 const shared=randomUUID()
 async function twice(who,path,value,method='post',key=randomUUID()){
   const action=()=>who[method](path,value).set('Idempotency-Key',key).expect(method==='post'?201:200)
   const {body}=await action()
   const {body:again}=await action()
   const ids=data=>(Array.isArray(data)?data:[data]).map(d=>d.id)
   assert.deepEqual(ids(again),ids(body))
   return body
 }
 const record={name:'Synthetic name',practitioner:owner.id,condition:'Sensitive finding',age:40}
 const person=await twice(owner,'patients',record,'post',shared)
 await owner.post('patients',{...record,name:'A different patient'}).set('Idempotency-Key',shared).expect(409)
 await owner.post('patients',record).set('Idempotency-Key','not-valid').expect(400)
 const another=await twice(other,'patients',{...record,practitioner:other.id},'post',shared)
 assert.notEqual(person.id,another.id)
 await twice(clerk,'patients',{practitioner:owner.id,name:'Reception entry'},'post',shared)
 assert.equal((await owner.get('records')).body.patients.length,2)
 await twice(owner,'patients/'+person.id,{age:41,version:1},'patch')
 const appointment={day:'2025-04-14',time:'09:30',duration:55,patient_id:person.id,practitioner:owner.id,status:'completed'}
 const [slot]=await twice(clerk,'appointments',appointment)
 const note={patient_id:person.id,appointment_id:slot.id,session_date:appointment.day,status:'complete',treatment:'Confidential statement'}
 const attempt=randomUUID()
 await owner.post('visits',{...note,treatment:''}).set('Idempotency-Key',attempt).expect(400)
 const v=await twice(owner,'visits',note,'post',attempt)
 assert.equal((await owner.get('records?view=chart&patient='+person.id)).body.sessions.length,1)
 const charge=await twice(clerk,'payments',{appointment_id:slot.id,visit_id:null,payment:{amount_cents:3300,payment_received:false,method:null,paid_at:null,version:null}})
 await twice(clerk,'payments/'+charge.id,{action:'collect',version:charge.version,receipt:{paid_at:'2025-04-14',amount_cents:1500,method:'cash'}},'patch')
 const balance=(await clerk.get('payments')).body.charges[0]
 assert.equal(balance.collected_cents,1500)
 assert.equal(balance.parts.length,1)
 await twice(owner,'stock',{kind:'supply',name:'Synthetic item',quantity:3,unit:'units',recorded_on:appointment.day})
 assert.equal((await owner.get('stock')).body.length,1)
 const expense={title:'Synthetic cost',category:'marketing',amount_cents:6543,method:'cash',paid_on:appointment.day,vendor:'',notes:'Private vendor',submission_id:randomUUID()}
 await twice(owner,'costs',expense,'post',expense.submission_id)
 const receipts=await owner.as(c=>c.rows('select * from save_receipts'))
 assert.equal(receipts.length,5)
 assert(receipts.every(r=>r.actor===owner.id&&r.org_id===owner.org))
 assert.doesNotMatch(JSON.stringify(receipts),/Synthetic|Private|Sensitive|Confidential/)
 assert.equal((await other.as(c=>c.rows('select * from save_receipts'))).length,1)
 await owner.delete('visits/'+v.id,{version:v.version}).expect(204)
 await owner.post('visits',note).set('Idempotency-Key',attempt).expect(409)
 await f.db.worker(c=>c.query("update save_receipts set submitted_at=now()-interval '49 hours' where org_id=$1",[other.org]))
 await expireReceipts(f.db)
 assert.equal((await other.as(c=>c.rows('select * from save_receipts'))).length,0)
 assert.equal((await owner.as(c=>c.rows('select * from save_receipts'))).length,5)
})
