import {test} from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import {fixture} from './fixture.js'
import {videoFor,videos} from '../../src/lib/library-videos.js'
import {videoCode,drafted,parseExercise,dose,watchLink} from '../../src/lib/prescriptions.js'
import {library,lookupExercises,regions} from '../../src/lib/movements.js'
import {illustrations} from '../../src/lib/illustrations.js'

const exercise=parseExercise({...drafted(library.find(e=>e.id==='tuck')),sets:'1',reps:'4',frequency:'As discussed'})
const program={items:[exercise],instructions:'Instructions for at home'}
test('catalog has a movement, body area, cue and illustration for every exercise',()=>{
 assert.equal(library.length,150)
 assert.equal(new Set(library.map(e=>e.id)).size,library.length)
 for(const e of library){
   assert.ok(e.name&&e.cue&&e.focus&&e.area&&illustrations[e.id],e.name)
   assert.ok(lookupExercises(e.name,e.area).includes(e),e.name)
   assert.ok(regions.includes(e.area),e.area)
   assert.equal(parseExercise({...drafted(e),sets:'2',seconds:'12',frequency:'A'}).seconds,12)
 }
 assert.match(dose(exercise),/1 set · 4 reps/)
 for(const input of ['http://youtu.be/abc1234-def','https://youtube.com.example.test/watch?v=abc1234-def','https://youtu.be/short','https://youtube.com/watch?v=abc1234%20def','https://user@example.test','https://www.youtube.com/watch'])assert.equal(videoCode(input),null)
 assert.equal(videoCode('https://youtu.be/abc1234-def?si=x'),'abc1234-def')
 assert.equal(videoCode('https://www.youtube.com/watch?v=abc1234-def&t=2'),'abc1234-def')
})
test('therapist templates, scoped links, checks, revocation and changes in access',async t=>{
 const f=await fixture({origin:'https://clinic.example.test'})
 t.after(f.close)
 const owner=await f.practice('own'),other=await f.practice('other')
 const clinician=await f.join(owner,'therapist','senior'),clerk=await f.join(owner,'front','secretary'),junior=await f.join(owner,'trainee','junior')
 const post=(token,body={})=>request(f.app).post('/api/program').set('Authorization','Program '+token).send(body)
 const template={title:'Standard',items:[exercise]}
 const {id:tid}=(await clinician.post('exercise-templates',template).expect(201)).body
 await clerk.get('exercise-templates').expect(403)
 assert.equal((await junior.get('exercise-templates')).body[0].title,template.title)
 assert.deepEqual((await other.get('exercise-templates')).body,[])
 await clinician.post('exercise-templates',{...template,title:'STANDARD'}).expect(409)
 await junior.post('exercise-templates',template).expect(403)
 await other.put('exercise-templates/'+tid,{...template,version:1}).expect(409)
 await owner.put('exercise-templates/'+tid,{...template,version:1}).expect(200)
 await clinician.delete('exercise-templates/'+tid,{version:1}).expect(409)
 await clinician.delete('exercise-templates/'+tid,{version:2}).expect(204)
 const person=(await owner.post('patients',{name:'Private Name',practitioner:clinician.id,cover:junior.id}).expect(201)).body
 const visit={patient_id:person.id,session_date:'2025-12-04',status:'draft',treatment:'Private treatment',notes:'Private note',program}
 await junior.post('visits',visit).expect(403)
 await owner.as(db=>db.query('update members set prescribe=true where id=$1',[junior.id]))
 const trainee=(await junior.post('visits',visit).expect(201)).body
 await owner.as(db=>db.query('update members set prescribe=false where id=$1',[junior.id]))
 await assert.rejects(junior.as(db=>db.query('update visits set program=null where id=$1',[trainee.id])),e=>e.code==='42501')
 await junior.put('visits/'+trainee.id,{...visit,version:1,program:undefined,notes:'Changed independently'}).expect(200)
 assert.deepEqual((await junior.as(db=>db.first('select program from visits where id=$1',[trainee.id]))).program,program)
 await clinician.post('visits',{...visit,program:{...program,other:'leak'}}).expect(400)
 await clinician.post('visits',{...visit,program:{...program,items:[{...exercise,name:'Other movement'}]}}).expect(400)
 const v=(await clinician.post('visits',visit).expect(201)).body
 const uri='visits/'+v.id,path=uri+'/sharing'
 const fresh={days:14,consent:true,version:2,replace_id:null}
 await clinician.post(path,{...fresh,version:1}).expect(404)
 await clinician.put(uri,{...visit,status:'complete',version:1}).expect(200)
 await clinician.post(path,{...fresh,consent:false}).expect(400)
 await clinician.post(path,{...fresh,days:91}).expect(400)
 await clerk.post(path,fresh).expect(403)
 await junior.post(path,fresh).expect(403)
 await other.post(path,fresh).expect(404)
 await owner.get(path).expect(404)
 const share=(await clinician.post(path,fresh).expect(201)).body
 assert.match(share.link,/^https:\/\/clinic\.example\.test\/home-exercises#[\w-]{43}$/)
 const token=share.link.split('#')[1]
 await post('X'.repeat(43)).expect(404)
 const open=await post(token).expect(200)
 assert.equal(open.headers['cache-control'],'no-store')
 assert.deepEqual(open.body.program,program)
 assert.deepEqual(Object.keys(open.body).sort(),['done','expires','practice','program','today'])
 assert.doesNotMatch(JSON.stringify(open.body),/Private|therapist|digest|patient_id/)
 assert.equal(open.body.practice,'own clinic')
 await post(token,{index:1,checked:true}).expect(404)
 for(let i=0;i<2;i++)assert.deepEqual((await post(token,{index:0,checked:true})).body.done,[0])
 assert.equal((await clinician.get(path)).body.days.length,1)
 assert.deepEqual((await junior.get(path)).body.days[0].done,[0])
 await clerk.get(path).expect(403)
 await other.get(path).expect(404)
 assert.deepEqual(await other.as(db=>db.rows('select id from handouts')),[])
 assert.deepEqual(await clerk.as(db=>db.rows('select * from exercise_checks')),[])
 await assert.rejects(clinician.as(db=>db.rows('select digest from handouts')),e=>e.code==='42501')
 await assert.rejects(other.as(db=>db.rows('select pm.open_handout($1)',['none'])),e=>e.code==='42501')
 assert.deepEqual((await post(token,{index:0,checked:false})).body.done,[])
 await clinician.post(path,fresh).expect(409)
 async function publish(args=fresh){return (await clinician.post(path,args).expect(201)).body}
 const second=await publish({...fresh,replace_id:share.id})
 await post(token).expect(404)
 await clinician.delete(path,{id:second.id}).expect(204)
 await post(second.link.split('#')[1]).expect(404)
 const expired=await publish()
 await f.db.worker(db=>db.query("update handouts set consent_at=now()-interval '2 days',expires_at=now()-interval '1 day' where id=$1",[expired.id]))
 await post(expired.link.split('#')[1]).expect(404)
 const revised=await publish()
 await clinician.put(uri,{...visit,status:'complete',version:2,notes:'Revised'}).expect(200)
 await post(revised.link.split('#')[1]).expect(404)
 const reassigned=await publish({...fresh,version:3})
 await owner.as(db=>db.query('update patients set practitioner=pm.actor() where id=$1',[person.id]))
 await post(reassigned.link.split('#')[1]).expect(404)
 await owner.as(db=>db.query('update patients set practitioner=$1 where id=$2',[clinician.id,person.id]))
 await post(reassigned.link.split('#')[1]).expect(404)
 const last=await publish({...fresh,version:3})
 await owner.as(db=>db.query('update members set suspended=true where id=$1',[clinician.id]))
 await post(last.link.split('#')[1]).expect(404)
 await clinician.get(path).expect(423)
})

test('every exercise has a distinct publisher reference and a written fallback, with no implicit change to any plan',()=>{
 assert.deepEqual(Object.keys(videos).sort(),library.map(entry=>entry.id).sort())
 const ids=new Set()
 for(const movement of library){
   const info=videoFor(movement.id)
   assert.ok(info.channel.trim().length, movement.name)
   assert.ok(!info.note||info.note.length<160)
   assert.ok(movement.cue.trim().length,movement.name)
   assert.equal(videoCode(watchLink(info.id)),info.id)
   assert.ok(!ids.has(info.id),movement.name)
   ids.add(info.id)
   const entry={...drafted(movement),sets:'3',seconds:'10',frequency:'Testing only'}
   assert.equal(parseExercise(entry).video,'')
   const reviewed=parseExercise({...entry,video:watchLink(info.id)})
   assert.equal(reviewed.video,info.id)
   assert.equal(drafted(reviewed).video,watchLink(info.id))
   assert.equal(parseExercise({...drafted(reviewed),video:''}).video,'')
   assert.equal(reviewed.cue,movement.cue)
 }
 assert.equal(ids.size,150)
 for(const id of [null,undefined,'unlisted','toString','__proto__'])assert.equal(videoFor(id),null)
})
