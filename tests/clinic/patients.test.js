import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
import {exampleTemplate} from '../../src/lib/template-transfer.js'
test('front desk can register but cannot retrieve or modify private clinical fields, including direct SQL',async t=>{
 const f=await fixture({source:{available:m=>m.name==='one',load:()=>exampleTemplate}})
 t.after(f.close)
 const a=await f.practice('one'),b=await f.practice('two')
 const senior=await f.join(a,'senior','senior'), junior=await f.join(a,'junior','junior'), clerk=await f.join(a,'clerk','secretary')
 const record={name:'Test Patient',practitioner:senior.id,phone:'+10000000000'}
 await clerk.post('patients',{...record,assessment:'no'}).expect(403)
 await junior.post('patients',{...record,practitioner:junior.id}).expect(403)
 await clerk.post('patients',{...record,practitioner:b.id}).expect(400)
 const row=(await clerk.post('patients',record).expect(201)).body
 const path='patients/'+row.id
 const {tabs}=exampleTemplate
 const intake={tabs,answers:{'night-pain':false,'reported-pain':0},summary:'Private'}
 await senior.patch(path,{assessment:'Confidential',version:1,intake}).expect(200)
 await clerk.patch(path,{version:2,condition:'blocked'}).expect(403)
 await clerk.patch(path,{version:2,practitioner:junior.id}).expect(403)
 await senior.patch(path,{version:1,phone:'stale'}).expect(409)
 for (const user of [a,b,clerk,junior]) {
  const rows=(await user.get('records').expect(200)).body
  assert.ok(!JSON.stringify(rows).includes('Confidential'))
  assert.equal(rows.patients.length,[a,clerk].includes(user)?1:0)
  assert.equal(await user.as(c=>c.first('select * from charts')),null)
  assert.equal(await user.as(c=>c.first('update charts set assessment=$1 returning id',['x'])),null)
 }
 await a.patch(path,{version:2,cover:a.id,assessment:'overwritten'}).expect(403)
 await a.patch(path,{version:2,cover:junior.id}).expect(200)
 const before=(await junior.get('records?view=chart&patient='+row.id).expect(200)).body.patients[0]
 assert.deepEqual(before.intake,intake)
 await junior.patch(path,{version:3,assessment:'Edited'}).expect(200)
 assert.equal((await senior.get(path+'/history')).body[0].content.assessment,'Confidential')
 await clerk.get(path+'/history').expect(403)
 await junior.delete(path,{version:4}).expect(403)
 await senior.delete(path,{version:4}).expect(204)
 assert.equal((await clerk.get('records')).body.patients.length,0)
 await a.get('forms/source').expect(200)
 await b.get('forms/source').expect(403)
 await clerk.get('intake-template').expect(403)
 await senior.post('forms',{name:'base',tabs}).expect(403)
 const form=(await a.post('forms',{name:'base',tabs}).expect(201)).body
 assert.equal((await senior.get('intake-template')).body.tabs.length,0)
 const formPath='forms/'+form.id
 await a.post(formPath+'/publish',{revision:1,preferred:true}).expect(201)
 assert.deepEqual((await senior.get('intake-template')).body.tabs,tabs)
 assert.deepEqual((await b.get('intake-template')).body.tabs,[])
 tabs[0].questions[0].disabled=true
 await a.put(formPath,{name:'new',tabs,revision:1}).expect(200)
 await a.put(formPath,{name:'new',tabs,revision:1}).expect(409)
 await a.post(formPath+'/publish',{revision:2,preferred:true}).expect(201)
 assert.equal((await junior.get('intake-template')).body.tabs[0].questions.length,tabs[0].questions.length-1)
 assert.equal((await a.as(c=>c.rows('select * from form_versions'))).length,2)
})
