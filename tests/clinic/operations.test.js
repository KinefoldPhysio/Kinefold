import test from 'node:test'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
import {advanceDue,stockStatus,nextBalance} from '../../src/lib/operations.js'
import {dateKey,addDays} from '../../src/lib/dates.js'

const today=dateKey(),month=today.slice(0,7)+'-01'
const cost={amount_cents:1234,method:'cash'}
const supplies={name:'Tape',quantity:7,lot:'Lot B',kind:'supply',unit:'rolls',reorder_at:2,recorded_on:today,cost,supplier:'Supplier A'}
const url='costs?month='+month
test('anchored monthly and annual bills keep their original dates after short months',()=>{
 const january={first_due:'2024-01-31',cadence:'month'}
 assert.equal(advanceDue({...january,next_due:'2024-01-31'}),'2024-02-29')
 assert.equal(advanceDue({...january,next_due:'2025-02-28'}),'2025-03-31')
 assert.equal(advanceDue({...january,next_due:'2024-12-31'}),'2025-01-31')
 assert.equal(advanceDue({cadence:'year',first_due:'2024-02-29',next_due:'2027-02-28'}),'2028-02-29')
 assert.equal(advanceDue({cadence:'week',next_due:'2026-12-28'}),'2027-01-04')
 assert.equal(nextBalance(999999,'received',2),null)
 assert.equal(nextBalance(3,'used',3),0)
 assert.equal(nextBalance(3,'other',3),null)
 assert.equal(stockStatus({...supplies,expires_on:'2025-02-02'},'2025-02-03').expiry,'Expired')
})
test('stock movements serialize changes and link one cost. Controls cover clinic, role, expiry, service and audits',async t=>{
 const f=await fixture();t.after(f.close)
 const owner=await f.practice('owner'),other=await f.practice('other')
 const desk=await f.join(owner,'desk','secretary'),senior=await f.join(owner,'clinician','senior')
 const supply=(await owner.post('stock',supplies).expect(201)).body
 assert.equal(supply.version,2)
 const path='stock/'+supply.id,move=path+'/moves'
 await owner.post('stock',supplies).expect(409)
 const add=(await owner.post(move,{version:2,action:'received',amount:5,cost,recorded_on:today}).expect(201)).body
 assert.equal(add.quantity,12)
 const use={version:3,action:'used',amount:10,recorded_on:today}
 await owner.post(move,{...use,amount:13}).expect(400)
 await owner.post(move,{...use,cost}).expect(400)
 await owner.post(move,{...use,amount:0}).expect(400)
 const a=await Promise.all([owner.post(move,use),owner.post(move,use)])
 assert.deepEqual(a.map(v=>v.status).sort(),[201,409])
 assert.equal((await owner.get('day')).body.stock[0].quantity,2)
 await owner.patch(path,{version:4,name:'Tape',archived:true}).expect(409)
 await owner.patch(path,{version:4,name:'Tape',archived:false,quantity:3}).expect(400)
 await assert.rejects(()=>owner.as(db=>db.query('update stock_items set quantity=50')),{code:'42501'})
 await owner.patch(path,{version:4,name:'Tape',archived:false,expires_on:addDays(today,-1)}).expect(200)
 await owner.post(move,{...use,version:5,amount:1}).expect(400)
 await owner.post(move,{...use,version:5,action:'discarded',amount:2}).expect(201)
 await owner.patch(path,{version:6,name:'Tape',archived:true}).expect(200)
 assert.equal((await owner.get('day')).body.stock.length,0)
 const history=(await owner.get(move).expect(200)).body
 assert.deepEqual(history.map(m=>[m.previous,m.quantity,m.amount_cents]),[[2,0,null],[12,2,null],[7,12,1234],[0,7,1234]])
 const equipment=(await owner.post('stock',{name:'Ultrasound',kind:'equipment',quantity:1,unit:'device',service_due:today,recorded_on:today}).expect(201)).body
 const service='stock/'+equipment.id+'/moves'
 assert.equal((await owner.get('day')).body.stock[0].id,equipment.id)
 const body={version:2,action:'maintenance',recorded_on:today,cost}
 await owner.post(service,{...body,next_service:today}).expect(400)
 await owner.post(service,{...body,next_service:addDays(today,180)}).expect(201)
 assert.equal((await owner.get('day')).body.stock.length,0)
 const bills=(await owner.get(url).expect(200)).body.expenses
 assert.equal(bills.length,3)
 assert.deepEqual(bills.map(e=>e.category).sort(),['maintenance','supplies','supplies'])
 assert.equal(new Set(bills.map(b=>b.movement_id)).size,3)
 for(const u of [desk,senior]){
  await u.get('stock').expect(403);await u.get(url).expect(403)
  await u.post(move,use).expect(403)
  assert.deepEqual((await u.get('day')).body.stock,[])
  for(const table of ['stock_items','stock_moves','expenses']){
   assert.deepEqual(await u.as(db=>db.rows('select * from '+table)),[])
  }
 }
 assert.deepEqual((await other.get('stock')).body,[])
 assert.deepEqual((await other.get(url)).body.expenses,[])
 await other.get(move).expect(404)
 await other.post(move,use).expect(404)
 await other.patch('costs/'+bills[0].id,{version:1,action:'void'}).expect(404)
 const bill=bills.find(e=>e.category==='maintenance')
 await owner.patch('costs/'+bill.id,{version:1,action:'void'}).expect(200)
 assert.equal((await owner.get(service)).body[0].voided,true)
})
test('costs are paid once, scheduled expenses are excluded until posted, monthly budgets and history are private',async t=>{
 const f=await fixture();t.after(f.close)
 const owner=await f.practice('owner'),second=await f.join(owner,'second','admin'),desk=await f.join(owner,'office','secretary'),other=await f.practice('other')
 const rule={title:'Office rent',amount_cents:100000,category:'rent',cadence:'month',first_due:today}
 const item=(await owner.post('cost-schedules',rule).expect(201)).body
 const path='cost-schedules/'+item.id
 assert.equal((await second.get(url)).body.expenses.length,0)
 assert.equal((await second.get('day')).body.bills[0].id,item.id)
 assert.equal((await desk.get('day')).body.bills.length,0)
 await desk.patch(path,{version:1,action:'stop'}).expect(403)
 const pay={version:1,action:'pay',amount_cents:99000,method:'transfer',paid_on:today}
 await owner.patch(path,{...pay,paid_on:addDays(today,1)}).expect(400)
 await other.patch(path,pay).expect(404)
 await owner.patch(path,pay).expect(200)
 await second.patch(path,pay).expect(409)
 assert.equal((await second.get('day')).body.bills.length,0)
 await owner.patch(path,{version:2,action:'skip'}).expect(200)
 await owner.patch(path,{version:3,action:'stop'}).expect(200)
 const expense={title:'Open day',category:'marketing',...cost,paid_on:today,submission_id:randomUUID()}
 const manual=(await owner.post('costs',expense).expect(201)).body
 await owner.post('costs',expense).expect(409)
 await owner.put('costs/budget',{month,amount_cents:5000,version:null}).expect(200)
 await owner.put('costs/budget',{month,amount_cents:5000,version:null}).expect(409)
 await owner.put('costs/budget',{month,amount_cents:0,version:1}).expect(200)
 const ledger=(await second.get(url)).body
 assert.equal(ledger.schedule.length,0)
 assert.equal(ledger.expenses.length,2)
 assert.equal(ledger.expenses.find(e=>e.rule_id).amount_cents,99000)
 assert.equal(ledger.budget.amount_cents,0)
 await owner.patch('costs/'+manual.id,{action:'void',version:1}).expect(200)
 await second.patch('costs/'+manual.id,{action:'void',version:2}).expect(409)
 for(const table of ['expenses','budgets','cost_rules']){
  for(const u of [desk,other])assert.deepEqual(await u.as(db=>db.rows('select * from '+table)),[])
 }
})
