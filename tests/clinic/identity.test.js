import {test} from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import {fixture} from './fixture.js'
test('clinic membership, founder protection, multiple admins, suspension, private independent practice',async t=>{
 const f=await fixture()
 t.after(f.close)
 await request(f.app).get('/api/access').expect(401)
 const a=await f.practice('owner')
 const b=await f.practice('outside')
 const inv=(await a.post('invitations',{email:'staff@example.test',name:'Staff',job:'secretary'}).expect(201)).body
 await b.post('invitations/'+inv.id+'/respond',{accept:true}).expect(404)
 const s=f.user('staff')
 await s.post('invitations/'+inv.id+'/respond',{accept:true}).expect(204)
 await s.post('invitations',{email:'xx@example.test',job:'admin',name:'New'}).expect(403)
 const admin=await f.join(a,'boss','admin')
 const snapshot=(await admin.get('access')).body
 const change={revision:snapshot.team.find(m=>m.id===s.id).revision,name:'Test',job:'senior',color:'#174555',suspended:true,prescribe:false,availability:null}
 await admin.put('members/'+a.id,change).expect(403)
 await admin.put('members/'+b.id,change).expect(404)
 const updated=(await admin.put('members/'+s.id,change).expect(200)).body
 assert.notEqual(updated.revision,change.revision)
 await a.put('members/'+s.id,{...change,suspended:false}).expect(409)
 await a.put('members/'+s.id,{...change,revision:undefined}).expect(400)
 await s.get('access').expect(423)
 await admin.put('members/'+s.id,{...change,suspended:false,revision:updated.revision}).expect(200)
 assert.equal((await s.get('access')).body.member.job,'senior')
 const settings={revision:snapshot.practice.revision,name:'Clinic',zone:'Asia/Beirut',hours:{1:['08:00','12:00']},address:'office',phone:'',faq:'',reminders:false,reminder_hours:24,partnership:'Private agreement'}
 const recent=(await admin.put('practice',settings).expect(200)).body
 assert.notEqual(recent.revision,settings.revision)
 await a.put('practice',{...settings,partnership:'Out of date',hours:{}}).expect(409)
 await a.put('practice',{...settings,revision:undefined}).expect(400)
 assert.deepEqual((await a.get('access')).body.practice.hours,settings.hours)
 assert.equal((await s.get('access')).body.practice.partnership,null)
 assert.equal((await a.get('access')).body.practice.partnership,settings.partnership)
 await s.put('practice',settings).expect(403)
 assert.equal(await s.as(c=>c.first('select * from members where id=$1',[b.id])),null)
 assert.equal(await s.as(c=>c.first('select * from activity')),null)
 await assert.rejects(s.as(c=>c.query('select partnership from practices')),e=>e.code==='42501')
 const independent=await f.join(a,'private','independent',{terms:'percentage',rate:2500})
 assert.notEqual(independent.org,a.org)
 assert.equal((await independent.get('access')).body.team.length,1)
 assert.equal((await a.get('access')).body.agreements[0].rate,2500)
 assert.equal((await s.get('access')).body.agreements.length,0)
 assert.equal((await b.get('access')).body.agreements.length,0)
 assert.ok((await admin.get('activity')).body.length>1)
})
