import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
test('completed appointments need one signed note, payment versioning and retained corrections isolate health and financial data',async t=>{
 const f=await fixture()
 t.after(f.close)
 const owner=await f.practice('owner'),other=await f.practice('remote')
 const junior=await f.join(owner,'jr','junior'),therapist=await f.join(owner,'sr','senior'),clerk=await f.join(owner,'reception','secretary')
 const patient=(await owner.post('patients',{name:'Example',practitioner:therapist.id,cover:junior.id}).expect(201)).body
 const day='2025-04-14'
 const slot={patient_id:patient.id,practitioner:therapist.id,status:'completed',day,time:'10:00',duration:50,service:'Assessment'}
 const [a]=(await clerk.post('appointments',slot).expect(201)).body
 const note={patient_id:patient.id,appointment_id:a.id,session_date:day,status:'draft',assessment:'Confidential',pain_score:0}
 assert.equal((await therapist.get('day')).body.missing.length,1)
 await clerk.post('visits',note).expect(403)
 await owner.post('visits',note).expect(404)
 await other.post('visits',note).expect(404)
 await junior.post('visits',note).expect(404)
 await therapist.post('visits',{...note,status:'complete'}).expect(400)
 const marker={view:'Front',x:20,y:33,region:'Left shoulder',symptom:'Pain',score:0,note:'Observation'}
 const pins=[{...marker,shape:{kind:'draw',points:[[28,36],[32,38],[30,42]]}},{...marker,shape:{kind:'circle',rx:8,ry:9}},{...marker,atlas:{id:30,point:[34,10200,35],version:1}}]
 const observations={pins,measures:[{name:'Left rotation',unit:'°',value:45,goal:60}],milestone:'Reached shelf',adherence:0}
 await therapist.post('visits',{...note,observations:{...observations,pins:[{...marker,x:105}]}}).expect(400)
 const draft=(await therapist.post('visits',{...note,observations}).expect(201)).body
 const path='visits/'+draft.id
 await therapist.post('visits',note).expect(409)
 assert.equal((await therapist.get('documentation')).body[0].note_status,'draft')
 await clerk.patch('appointments/'+a.id,{version:1,status:'cancelled'}).expect(409)
 const payment={amount_cents:6550,payment_received:false,method:null,paid_at:null,version:null}
 const full={...note,version:1,msk_ultrasound:'Kept',symptoms:'Test',treatment:'Manual',progress:'Recorded response',plan:'Next time',notes:'Note',status:'complete',payment}
 await junior.put(path,full).expect(403)
 await junior.put(path,{...full,payment:undefined}).expect(404)
 await therapist.put(path,full).expect(200)
 assert.deepEqual((await therapist.get('day')).body.missing,[])
 assert.equal((await therapist.get('documentation')).body[0].note_status,'complete')
 assert.equal((await clerk.get('records?view=chart&patient='+patient.id)).body.sessions.length,0)
 assert.equal((await clerk.as(db=>db.rows('select * from visits'))).length,0)
 assert.equal((await clerk.as(db=>db.rows('select * from charges')))[0].amount_cents,payment.amount_cents)
 assert.equal((await junior.as(db=>db.rows('select * from charges'))).length,0)
 const record=(await junior.get('records?view=chart&patient='+patient.id)).body.sessions[0]
 assert.equal(record.session_date,day)
 assert.equal(record.amount_cents,null)
 assert.equal(record.pain_score,0)
 assert.deepEqual(record.observations,observations)
 await therapist.put(path,{...full,version:2,treatment:'Correction',payment:{...payment,version:2}}).expect(409)
 assert.equal((await therapist.get('records?view=chart&patient='+patient.id)).body.sessions[0].treatment,'Manual')
 await therapist.put(path,{...full,version:2,treatment:'Corrected',payment:undefined}).expect(200)
 assert.equal((await therapist.get(path+'/history')).body[0].content.treatment,'Manual')
 assert.equal((await owner.get(path+'/history')).body.length,0)
 await clerk.get(path+'/history').expect(403)
 await junior.delete(path,{version:3}).expect(403)
 await owner.delete(path,{version:3}).expect(409)
 await therapist.delete(path,{version:3}).expect(204)
 assert.equal((await therapist.get('day')).body.missing.length,1)
 assert.equal((await clerk.as(db=>db.rows('select * from charges'))).length,0)
 const [b]=(await clerk.post('appointments',{...slot,time:'12:30',status:'confirmed'})).body
 await therapist.post('visits',{...full,appointment_id:b.id,version:undefined}).expect(201)
 assert.equal((await clerk.get('appointments/'+b.id)).body.status,'completed')
})
