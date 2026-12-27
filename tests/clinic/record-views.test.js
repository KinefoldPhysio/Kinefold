import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
import {recordsPath} from '../../src/lib/record-scope.js'

test('requests only the required record projection for each screen',()=>{
 for(const name of ['settings','team','expenses','inventory','reports','assessments/edit'])assert.equal(recordsPath(name),null)
 assert.equal(recordsPath('day'),'/records')
 assert.equal(recordsPath('visits'),'/records?view=visits')
 assert.equal(recordsPath('patients'),'/records?view=directory')
 assert.equal(recordsPath('visits/new/patient/booking'),'/records?view=chart&patient=patient')
 assert.equal(recordsPath('visits/visit/edit'),'/records?view=visit&visit=visit')
 assert.equal(recordsPath('patients/patient/edit'),'/records?view=edit&patient=patient')
 assert.equal(recordsPath('patients/x&view=directory'),'/records?view=chart&patient=x%26view%3Ddirectory')
})

test('chart, search and appointment preparations isolate personal, financial and clinical context',async t=>{
 const f=await fixture()
 t.after(f.close)
 const a=await f.practice('north'),b=await f.practice('south')
 const clerk=await f.join(a,'desk','secretary')
 const senior=await f.join(a,'therapist','senior')
 const junior=await f.join(a,'trainee','junior')
 const register=async (name)=>{
   const {body:p}=await a.post('patients',{practitioner:senior.id,cover:junior.id,name}).expect(201)
   await senior.patch('patients/'+p.id,{version:p.version,condition:name+' finding',history:name+' record'}).expect(200)
   return p
 }
 const first=await register('First'),second=await register('Second')
 const prior={patient_id:first.id,status:'complete',session_date:'2025-04-01',treatment:'Review',notes:'Visit privacy',follow_up:'2025-04-14',pain_score:0}
 const v=(await senior.post('visits',prior).expect(201)).body
 await senior.post('visits',{...prior,patient_id:second.id,follow_up:null,treatment:'Second treatment'}).expect(201)
 await senior.post('visits',{patient_id:first.id,status:'draft',session_date:'2025-04-08',notes:'Draft privacy'}).expect(201)
 const [appt]=(await clerk.post('appointments',{patient_id:first.id,practitioner:senior.id,status:'completed',day:'2025-04-14',time:'10:00',duration:50,service:'Assessment'}).expect(201)).body
 const due=(await senior.get('day').expect(200)).body.due
 assert.equal(due[0].patient_id,first.id)
 const book=async(day,status)=>(await clerk.post('appointments',{patient_id:first.id,practitioner:senior.id,status,day,time:'10:00',duration:45,service:'Private title'}).expect(201)).body[0]
 await book('2030-03-26','confirmed')
 const soon=await book('2030-03-25','pending')
 await book('2030-03-18','cancelled')
 const prep='appointments/'+appt.id+'/prepare'
 const {body}=await senior.get(prep).expect(200)
 assert.equal(body.pending,1)
 assert.equal(body.previous.pain_score,0)
 assert.equal(body.previous.treatment,'Review')
 assert.equal(body.patient.condition,'First finding')
 assert.doesNotMatch(JSON.stringify(body),/privacy|record|Second/)
 await clerk.get(prep).expect(403)
 await a.get(prep).expect(404)
 await b.get(prep).expect(404)
 const chart='records?view=chart&patient='+first.id
 for(const viewer of [senior,junior]){
  for(const path of [chart,'records?view=visit&visit='+v.id]){
   const {body:data}=await viewer.get(path).expect(200)
   if(viewer===senior&&path===chart){
    assert.equal(data.upcoming.id,soon.id)
    assert.equal(data.upcoming.service,undefined)
   }else assert.ok(!data.upcoming)
   assert.equal(data.sessions.length,2)
   assert.equal(data.patients.length,1)
   assert.equal(data.patients[0].history,'First record')
   assert.doesNotMatch(JSON.stringify(data),/Second/)
  }
  const edit=(await viewer.get('records?view=edit&patient='+first.id)).body
  assert.equal(edit.patients[1].name,second.name)
  assert.equal(edit.patients[1].history,undefined)
  for(const path of ['records','records?view=directory','records?view=search','records?view=visits']){
   const {body:list}=await viewer.get(path).expect(200)
   assert.doesNotMatch(JSON.stringify(list),/privacy|First record|Second record|Second treatment/)
   if(viewer===junior)assert.doesNotMatch(JSON.stringify(list),/pending_cents/)
   if(path==='records')assert.doesNotMatch(JSON.stringify(list),/finding/)
   if(path.endsWith('directory'))assert.equal(list.patients[0].last_visit,'2025-04-01')
  }
 }
 const {body:agenda}=await senior.get('day').expect(200)
 assert.equal(agenda.due.length,0)
 assert.equal(agenda.drafts.length,1)
 assert.doesNotMatch(JSON.stringify(agenda),/privacy|treatment|finding/)
 for(const user of [clerk,a,b]){
   const {body:data}=await user.get(chart).expect(200)
   assert.equal(data.sessions.length,0)
   assert.equal(data.patients.length,user===b?0:1)
   assert.equal(data.upcoming?.id,user===b?undefined:soon.id)
   assert.doesNotMatch(JSON.stringify(data),/Private title/)
   assert.doesNotMatch(JSON.stringify(data),/record|privacy|finding/)
 }
 await b.get('records?view=visit&visit='+v.id).expect(404)
 await clerk.get('records?view=visits').expect(403)
 for(const suffix of ['view=chart','view=visit','view=all','view=chart&patient='+first.id+'&all=1'])await senior.get('records?'+suffix).expect(400)
})
