import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {fixture} from './fixture.js'
import {reportDates,rate,reportCsv,seriesFor} from '../../src/lib/reporting.js'
import {addDays} from '../../src/lib/dates.js'

test('comparison periods preserve Mondays, month ends, inclusive dates, leap days and missing denominators',()=>{
 const cut='2024-03-30'
 assert.deepEqual(reportDates({period:'week'},cut),{start:'2024-03-25',end:cut,previous:{start:'2024-03-18',end:'2024-03-23'},partial:true})
 assert.deepEqual(reportDates({period:'month'},cut).previous,{start:'2024-02-01',end:'2024-02-29'})
 assert.deepEqual(reportDates({period:'month',anchor:'2024-02-29'},cut).previous,{start:'2024-01-01',end:'2024-01-31'})
 assert.deepEqual(reportDates({period:'day'},cut).previous,{start:'2024-03-29',end:'2024-03-29'})
 assert.deepEqual(reportDates({period:'custom',from:'2024-03-02',to:'2024-03-09'},cut).previous,{start:'2024-02-23',end:'2024-03-01'})
 assert.ok(reportDates({period:'custom',from:'2022-01-01',to:cut},cut).error)
 assert.ok(reportDates({period:'custom',from:'2023-11-01',to:'2024-04-10'},cut).error)
 assert.equal(rate(0,0),null)
 assert.equal(rate(2,3),66.7)
 const trend=seriesFor(Array.from({length:366},(_,i)=>({day:addDays('2024-01-01',i),visits:3})))
 assert.equal(trend.points.length,12)
 assert.equal(trend.points[1].visits,87)
 assert.equal(trend.unit,'month')
})
test('reports give accurate denominators, paired outcomes, private balances and payments, without identities',async t=>{
 const f=await fixture();t.after(f.close)
 const owner=await f.practice('owner'),desk=await f.join(owner,'clerk','secretary'),provider=await f.join(owner,'other','senior')
 const stranger=await f.practice('otherClinic')
 const month='2025-04-01',base='2025-04-14'
 const patients=[]
 for(const [i,person] of [owner,provider,owner,provider].entries()){
  patients.push((await desk.post('patients',{name:'Protected patient '+i,practitioner:person.id}).expect(201)).body)
 }
 const book=async(index,offset,status='completed',time='10:00')=>{
  const v={day:addDays(base,offset),status,time,duration:60,service:index===0?'=private-label':'Treatment',patient_id:patients[index]?.id||null,practitioner:patients[index]?.practitioner||owner.id}
  const [a]=(await desk.post('appointments',v).expect(201)).body
  return {patient_id:v.patient_id,appointment_id:a.id,session_date:v.day}
 }
 await book(0,-7)
 await book(3,-6)
 const first=await book(0,0)
 const second=await book(0,1)
 await book(1,0,'cancelled')
 const third=await book(1,2)
 await book(2,3)
 await book(0,4,'confirmed','11:00')
 await book(0,4,'no_show','09:00')
 await book(null,1,'blocked','11:00')
 const incoming={amount_cents:5500,payment_received:false,paid_at:null,method:null,version:null}
 const portion={amount_cents:1500,paid_at:base,method:'cash'}
 const charge=(await desk.post('payments',{appointment_id:first.appointment_id,visit_id:null,payment:incoming,first:portion}).expect(201)).body
 const observations={pins:[],measures:[{name:'Protected angle',unit:'°',value:45,goal:null}],milestone:'',adherence:0}
 const note={status:'complete',treatment:'Hidden medical details',observations}
 await owner.post('visits',{...first,...note,pain_score:8}).expect(201)
 await owner.post('visits',{...second,...note,pain_score:0,follow_up:base,payment:{...incoming,amount_cents:8000},observations:{...observations,adherence:100}}).expect(201)
 await provider.post('visits',{...third,status:'draft',assessment:'Protected observation'}).expect(201)
 const expense={title:'Secret event',category:'marketing',paid_on:base,amount_cents:2500,method:'card'}
 await owner.post('costs',{...expense,submission_id:randomUUID()}).expect(201)
 const duplicate=(await owner.post('costs',{...expense,submission_id:randomUUID()}).expect(201)).body
 await owner.patch('costs/'+duplicate.id,{action:'void',version:1}).expect(200)
 await owner.put('costs/budget',{month,version:null,amount_cents:6000}).expect(200)
 const path='reports?period=week&anchor='+base
 const get=async (u,pathIn=path)=>(await u.get(pathIn).expect(200)).body
 const data=await get(owner)
 const {activity:a,clinical:c,finance:money}=data
 assert.equal(data.daily.length,7)
 assert.equal(a.visits,7)
 assert.equal(a.done,4)
 assert.equal(a.open,1)
 assert.equal(a.noShow,1)
 assert.equal(a.cancelled,1)
 assert.equal(a.completion,66.7)
 assert.equal(a.cancellations,16.7)
 assert.equal(a.missed,16.7)
 assert.equal(a.invalid,false)
 assert.equal(a.used,300)
 assert.equal(a.capacity,4740)
 assert.equal(a.utilization,6.3)
 assert.equal(a.patients,3)
 assert.equal(a.initial,2)
 assert.equal(a.returning,1)
 assert.equal(a.retention,50)
 assert.equal(data.previous.activity.done,2)
 assert.equal(c.signed,2)
 assert.equal(c.drafts,1)
 assert.equal(c.missing,1)
 assert.equal(c.coverage,50)
 assert.equal(c.followup,1)
 assert.equal(c.frequency,2)
 assert.equal(c.outcomes.paired,1)
 assert.equal(c.outcomes.adherence,50)
 assert.equal(c.outcomes.initial,8)
 assert.equal(c.outcomes.latest,0)
 assert.equal(c.outcomes.measures,2)
 assert.equal(money.due,12000)
 assert.equal(money.unpriced,2)
 assert.equal(money.receipts,1500)
 assert.equal(money.expenses,2500)
 assert.equal(money.net,-1000)
 assert.equal(money.budget,null)
 assert.equal(money.services[0].total,1500)
 const ledger=await get(owner,'reports?period=month&anchor='+base)
 assert.equal(ledger.finance.budget,6000)
 assert.equal(ledger.finance.marketing,2500)
 assert.doesNotMatch(JSON.stringify(data),/Secret event|Hidden medical|Protected|patient_id|appointment_id/)
 const csv=reportCsv(data,'finance')
 assert.match(csv,/2025-04-14,15.00,0.00,25.00,-10.00/)
 assert.doesNotMatch(csv,/private-label|Protected|Secret event|=/)
 assert.throws(()=>reportCsv({...data,daily:[{day:'=something'}]},'finance'))
 const secretary=await get(desk)
 assert.equal(secretary.activity.done,4)
 assert.equal('clinical' in secretary,false)
 assert.equal('finance' in secretary,false)
 assert.doesNotMatch(JSON.stringify(secretary),/receipts|documented|missing|expenses|amount_cents/)
 assert.throws(()=>reportCsv(secretary,'finance'))
 assert.deepEqual(await desk.as(db=>db.rows('select * from documentation($1,$2)',[base,addDays(base,7)])),[])
 const scope=await get(provider)
 assert.equal(scope.activity.done,1)
 assert.equal(scope.clinical.patients,0)
 assert.equal(scope.clinical.drafts,1)
 assert.equal(scope.finance,undefined)
 await provider.get(path+'&practitioner='+owner.id).expect(403)
 const single=await get(owner,path+'&practitioner='+provider.id)
 assert.equal(single.activity.done,1)
 assert.equal(single.finance.expenses,undefined)
 assert.equal(single.finance.net,undefined)
 assert.equal(single.clinical.patients,0)
 assert.equal(single.clinical.drafts,1)
 const isolated=await get(stranger)
 assert.equal(isolated.activity.visits,0)
 assert.equal(isolated.activity.completion,null)
 assert.equal(isolated.clinical.coverage,null)
 assert.equal(isolated.finance.receipts,0)
 await stranger.get(path+'&practitioner='+owner.id).expect(404)
 await owner.get('reports?period=custom&from=2022-01-01&to=2025-01-01').expect(400)
 await owner.get(path+'&org_id='+stranger.org).expect(400)
 const updated=(await desk.get('payments')).body.charges.find(c=>c.id===charge.id)
 await desk.patch('payments/'+charge.id,{action:'collect',version:updated.version,receipt:{...portion,amount_cents:4000,paid_at:addDays(base,7)}}).expect(200)
 const revised=await get(owner)
 assert.equal(revised.finance.receipts,1500)
 assert.equal(revised.finance.due,8000)
 assert.equal((await get(owner,'reports?period=week&anchor='+addDays(base,7))).finance.receipts,4000)
})
