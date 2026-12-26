import {test} from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import {fixture} from './fixture.js'
import {fakeGoogle} from './google-fake.js'
import {syncQueue} from '../../server/google-sync.js'
test('Google authorization, links and two-way event sync use owner-bound connections and explicit permission',async t=>{
 const google=fakeGoogle()
 const f=await fixture({google:google.client})
 t.after(f.close)
 const owner=await f.practice('owner'),outside=await f.practice('other')
 const staff=await f.join(owner,'otherstaff','senior')
 const clerk=await f.join(owner,'desk','secretary')
 await clerk.get('google').expect(403)
 await clerk.post('google/connect',{write:true}).expect(403)
 async function connect(write){
  const {body}=await owner.post('google/connect',{write}).expect(201)
  const url=new URL(body.url)
  const start=await request(f.app).get(url.pathname+url.search).expect(302)
  await request(f.app).get(url.pathname+url.search).expect(400)
  const callback='/api/calendar/callback'+new URL(start.headers.location).search
  const cookie=start.headers['set-cookie'][0].split(';')[0]
  await request(f.app).get(callback).expect(400)
  const response=await request(f.app).get(callback).set('Cookie',cookie).expect(302)
  assert.match(response.headers.location,/google-connected/)
  await request(f.app).get(callback).set('Cookie',cookie).expect(400)
 }
 await connect(false)
 assert.match(google.requests[0].scope[1],/readonly$/)
 await connect(true)
 const settings=(await owner.get('google').expect(200)).body
 assert.equal(settings.accounts.length,2)
 assert.equal(settings.calendars.length,6)
 assert.ok(!JSON.stringify(settings).includes('secret'))
 await assert.rejects(owner.as(db=>db.query('select secret from google_accounts')),e=>e.code==='42501')
 assert.deepEqual((await staff.get('google')).body.accounts,[])
 const main=settings.calendars.find(c=>c.writable&&c.name==='Primary')
 const shared=settings.calendars.find(c=>c.allow_write&&c.role==='reader')
 const reader=settings.calendars.find(c=>!c.allow_write&&c.name==='Primary')
 await outside.put('google/calendars/'+main.id,{visible:false}).expect(404)
 await owner.put('google/calendars/'+reader.id,{visible:false}).expect(200)
 await owner.post('google/accounts/'+main.account_id+'/refresh',{}).expect(201)
 const patient=(await owner.post('patients',{name:'Sam Green',condition:'Sensitive note',practitioner:owner.id}).expect(201)).body
 const date='2030-02-11'
 const event=google.add('example1','Sam Green',date+'T12:00:00+02:00',date+'T13:00:00+02:00')
 const query={from:date,to:date}
 const result=await owner.post('google/match',query).expect(201)
 assert.equal(result.body.matched,1)
 assert.equal(result.body.events[0].patient_id,patient.id)
 const v={calendar:main.id,event:event.id}
 const change={...v,expected:event.summary,etag:event.etag}
 await outside.post('google/event',{...v,action:'preview'}).expect(404)
 await owner.post('google/event',{...change,action:'link',patient_id:null}).expect(201)
 assert.equal((await owner.post('google/match',query)).body.matched,0)
 await owner.post('google/event',{...change,action:'record',patient_id:patient.id,etag:'stale'}).expect(409)
 const imported=(await owner.post('google/event',{...change,action:'sync',patient_id:patient.id}).expect(201)).body
 assert.equal((await owner.get('appointments/'+imported.id)).body.starts_at,date+'T10:00:00.000Z')
 assert.deepEqual((await owner.get('google/events?from='+date+'&to='+date)).body.events,[])
 const copy=google.add('example2','Review',date+'T16:00:00+02:00',date+'T17:00:00+02:00')
 const addCopy={...v,action:'record',event:copy.id,expected:copy.summary,etag:copy.etag,patient_id:patient.id}
 await owner.post('google/event',addCopy).expect(201)
 await owner.post('google/event',addCopy).expect(409)
 assert.deepEqual((await owner.get('google/events?from='+date+'&to='+date)).body.events,[])
 const [a]=(await owner.post('appointments',{practitioner:owner.id,patient_id:patient.id,day:date,time:'09:00',duration:60}).expect(201)).body
 await owner.post('google/sync',{appointment:a.id,calendar:reader.id}).expect(403)
 await owner.post('google/sync',{appointment:a.id,calendar:shared.id}).expect(403)
 await staff.post('google/sync',{appointment:a.id,calendar:main.id}).expect(404)
 const synced=(await owner.post('google/sync',{appointment:a.id,calendar:main.id}).expect(201)).body
 assert.equal(synced.status,'synced')
 assert.equal(google.writes.length,1)
 const created=google.writes[0].data
 assert.equal(created.summary,'Appointment')
 for(const text of [patient.id,patient.name,'Sensitive note'])assert.ok(!JSON.stringify(created).includes(text))
 const path='google/sync/'+synced.id
 await staff.get(path).expect(404)
 await owner.patch('appointments/'+a.id,{version:1,time:'10:00'}).expect(200)
 await syncQueue(f.db,google.client)
 assert.equal(google.writes.at(-1).method,'PATCH')
 assert.ok(google.writes.at(-1).headers['If-Match'])
 const move=(hour)=>google.events.set(created.id,{...google.events.get(created.id),etag:'moved'+hour,start:{dateTime:date+'T'+hour+':00:00+02:00'},end:{dateTime:date+'T'+hour+':45:00+02:00'}})
 move('11')
 await owner.post(path,{}).expect(201)
 const latest=(await owner.get('appointments/'+a.id)).body
 assert.equal(latest.starts_at,date+'T09:00:00.000Z')
 await owner.patch('appointments/'+a.id,{version:latest.version,time:'13:00'}).expect(200)
 move('15')
 assert.equal((await owner.post(path,{})).body.status,'review')
 const review=(await owner.get(path)).body
 assert.equal(review.editable,true)
 const resolved=await owner.post(path,{choice:{version:review.version,etag:review.etag,direction:'clinic'}}).expect(201)
 assert.equal(resolved.body.status,'synced')
 move('12')
 assert.equal((await owner.post(path,{})).body.status,'review')
 assert.equal((await owner.get('appointments/'+a.id)).body.starts_at,date+'T11:00:00.000Z')
 google.info.fail=true
 assert.equal((await owner.post(path,{})).body.status,'retry')
 google.info.fail=false
 await owner.delete('google/accounts/'+main.account_id).expect(200)
 assert.equal(google.revoked.length,1)
 assert.equal((await owner.get('google')).body.bindings.length,0)
 await owner.get('appointments/'+a.id).expect(200)
})
