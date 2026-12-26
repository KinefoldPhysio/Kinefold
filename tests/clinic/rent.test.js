import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
import {dateKey} from '../../src/lib/dates.js'
const today=dateKey(),month=today.slice(0,7)+'-01'
test('private rent quote, dual control and exactly one corresponding expense',async t=>{
 const f=await fixture();t.after(f.close)
 const owner=await f.practice('owner')
 const desk=await f.join(owner,'staff','secretary')
 const second=await f.join(owner,'coowner','admin')
 const outsider=await f.practice('other')
 const independent=await f.join(owner,'private','independent',{terms:'percentage',rate:1250})
 const [link]=(await owner.get('access')).body.agreements
 const quote=(u,id=link.id)=>u.as(db=>db.need('select pm.rent_quote($1,$2) as amount',[id,month]))
 const path='agreements/'+link.id+'/rent',url=path+'?month='+month
 assert.equal((await quote(owner)).amount,null)
 assert.equal((await quote(second)).amount,null)
 assert.equal((await quote(outsider)).amount,null)
 assert.equal((await quote(independent)).amount,0)
 const person=(await independent.post('patients',{practitioner:independent.id,name:'Private patient'}).expect(201)).body
 const data={status:'complete',patient_id:person.id,session_date:today,treatment:'Private record',
  payment:{amount_cents:10005,payment_received:true,paid_at:today,method:'cash',version:null}}
 await independent.post('visits',data).expect(201)
 assert.equal((await quote(independent)).amount,1251)
 const request={month,method:'transfer',paid_on:today,amount_cents:1251}
 await owner.post(path,request).expect(403)
 await independent.post(path,{...request,amount_cents:1234}).expect(409)
 await assert.rejects(()=>independent.as(db=>db.query("insert into rent_payments(org_id,agreement_id,month,amount_cents,paid_on,method) values($1,$2,$3,100,$4,'cash')",[owner.org,link.id,month,today])),{code:'40001'})
 const first=(await independent.post(path,request).expect(201)).body
 await independent.post(path,request).expect(409)
 await owner.delete('agreements/'+link.id).expect(409)
 await desk.get(url).expect(403)
 await outsider.get(url).expect(404)
 const pending=(await owner.get(url).expect(200)).body
 assert.equal(pending.quote,null)
 assert.equal(pending.history.length,1)
 assert.doesNotMatch(JSON.stringify(pending),/10005|Private patient|Private record|patient_id|visit_id|charge_id/)
 assert.equal((await owner.get('day')).body.rent.length,1)
 assert.deepEqual((await independent.get('day')).body.rent,[])
 for(const u of [outsider,desk]){
  assert.deepEqual(await u.as(db=>db.rows('select * from rent_payments')),[])
 }
 const yes={state:'confirmed'},withdraw={state:'withdrawn'}
 const review=path+'/'+first.id
 await independent.patch(review,yes).expect(403)
 await assert.rejects(()=>independent.as(db=>db.query("update rent_payments set state='confirmed'")),{code:'42501'})
 await owner.patch(review,withdraw).expect(403)
 await independent.patch(review,withdraw).expect(200)
 const next=(await independent.post(path,request)).body
 await owner.patch(path+'/'+next.id,{state:'declined'}).expect(200)
 const third=(await independent.post(path,request)).body
 await second.patch(path+'/'+third.id,yes).expect(200)
 await owner.patch(path+'/'+third.id,yes).expect(409)
 const expenses='costs?month='+month
 const list=(await independent.get(expenses)).body.expenses
 assert.equal(list.length,1)
 assert.equal(list[0].category,'rent')
 assert.equal(list[0].amount_cents,1251)
 assert.equal(list[0].settlement_id,third.id)
 await independent.patch('costs/'+list[0].id,{action:'void',version:1}).expect(403)
 assert.equal((await owner.get(expenses)).body.expenses.length,0)
 await owner.delete('agreements/'+link.id).expect(200)
 await independent.post(path,request).expect(404)
 assert.equal((await quote(independent)).amount,null)
 assert.equal((await independent.get(expenses)).body.expenses.length,1)
 assert.equal((await owner.as(db=>db.rows("select id from rent_payments where state='confirmed'"))).length,1)
 const other=await f.join(owner,'renter','independent',{terms:'fixed',rate:70000})
 const [fixed]=(await other.get('access')).body.agreements
 assert.equal((await quote(other,fixed.id)).amount,70000)
 assert.equal((await quote(independent,fixed.id)).amount,null)
})
