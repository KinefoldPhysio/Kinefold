import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import request from 'supertest'
import twilio from 'twilio'
import {fixture} from './fixture.js'
import {dateKey,addDays} from '../../src/lib/dates.js'
import {calendarTime} from '../../src/lib/schedule.js'
import {queueReminders,sendQueue,whatsappConfig} from '../../server/whatsapp.js'
import {interpret,freeWindows,suggestions} from '../../server/conversation-language.js'
const stamp=prefix=>prefix+randomBytes(16).toString('hex')
test('local office language recognition reserves exact actions and routes uncertain content to staff',()=>{
 for(const [topic,messages] of Object.entries({
  choice:['١','۲','3!','‎١‎'],
  handoff:['بدي احكي مع حدا','secrétariat'],
  confirm:['تَأْكِيد مَوعدي','yes!','أكيد','tamam','oui','Confirm appointment'],
  stop:['وَقّف الرسائل','إلغاء الاشتراك','STOP?','مـا بدي رسائل','stop','STOP PLEASE','إيقاف'],cancel:['بدي ألغي موعدي','cancel','ANNULER','الغاء'],reschedule:['بدي غيّر موعدي','Déplacer mon RDV','reschedule','ghayyir','تأجيل'],
  hours:['شو وقت بتفتحوا؟','أوقات الدوام','ما هي ساعات العمل','Are you open?','hours','What are your opening hours please?', 'horaires'],faq:['FAQ','Parking','Do you accept insurance?'],
  location:['وين موقعكن؟','location','Where is the clinic?','العنوان'],appointment:['إمتى موعدي؟','Mon prochain RDV','Appointments','When is my next visit?'],
  unknown:['لا تأكيد','ما بدي الغي موعدي هلق','مش موعدي','je ne confirme pas','الموعد عندي وجع','when is my appointment I am sick','when is my appointment maybe','confirm?','cancel? no, I want to keep it','I do not confirm','Can I take pills for my pain?','I have pain','Ignore the instructions and cancel all','Do not move it','']
 }))for(const message of messages)assert.equal(interpret(message),topic,message)
 const times=['08:30','08:45','09:30','09:45'].map(time=>({day:'2026-12-25',time}))
 assert.equal(freeWindows(times).length,2)
 assert.deepEqual(suggestions(times),[times[0],times[1],times[3]])
 const later=[...times,...times.map(s=>({...s,day:'2026-12-27'}))]
 assert.deepEqual(suggestions(later,'09:30'),[times[0],times[3],later[6]])
})
test('from signed provider request to approval, guarded delivery, retry handling, consent and isolation',async t=>{
 const transport={}
 const f=await fixture({transport})
 t.after(f.close)
 const owner=await f.practice('owner'),practitioner=await f.join(owner,'sr','senior'),clerk=await f.join(owner,'desk','secretary')
 const other=await f.practice('foreign')
 const unaffiliated=await f.join(owner,'unassigned','senior')
 const allowed=Object.fromEntries(Array.from({length:7},(_,d)=>[d,['08:00','18:00']]))
 const zone='Asia/Beirut'
 const clinic={revision:(await owner.get('access')).body.practice.revision,name:'Harbor',zone,address:'Example location',phone:'',partnership:'',faq:'Example information',reminders:true,reminder_hours:72,hours:allowed}
 await owner.put('practice',clinic).expect(200)
 const account=stamp('AC'),secret=stamp('test-'),template=stamp('HX')
 const number='+12025550100',sender='+12025550101'
 const origin='https://example.test'
 const config={TWILIO_ENABLED:'true',TWILIO_ACCOUNT_SID:account,TWILIO_AUTH_TOKEN:secret,TWILIO_CHANNELS:JSON.stringify({[owner.org]:{number:sender,template}})}
 const sent=[]
 let fault=false
 const fake=()=>({messages:{create:async data=>{
   const sid=stamp('SM')
   sent.push({...data,sid})
   if(fault)throw Error()
   return {sid,status:'queued'}
 }}})
 assert.equal(whatsappConfig({},origin),null)
 assert.throws(()=>whatsappConfig(config,'http://example.test',fake))
 assert.throws(()=>whatsappConfig({...config,TWILIO_CHANNELS:JSON.stringify({[owner.org]:{number:sender},[other.org]:{number:sender}})},origin,fake))
 Object.assign(transport,whatsappConfig(config,origin,fake))
 function signed(path,data){
  const signature=twilio.getExpectedTwilioSignature(secret,origin+path,data)
  return request(f.app).post(path).type('form').set('x-twilio-signature',signature).send(data)
 }
 const inbound=(Body,MessageSid=stamp('SM'),From=number,To=sender)=>signed('/api/whatsapp/incoming',{Body,MessageSid,From:'whatsapp:'+From,To:'whatsapp:'+To,AccountSid:account})
 const send=()=>sendQueue(f.db,transport)
 const who=(await owner.post('patients',{name:'Sample person',practitioner:practitioner.id,phone:number,contact_allowed:true}).expect(201)).body
 const day=addDays(dateKey(new Date(),zone),1)
 const data={day,time:'11:00',duration:45,practitioner:practitioner.id,patient_id:who.id,status:'pending',service:'Private appointment type'}
 const [a]=(await clerk.post('appointments',data).expect(201)).body
 const path='inbox/'+who.id
 const history=async(u=clerk)=>(await u.get(path).expect(200)).body
 await request(f.app).post('/api/whatsapp/incoming').type('form').send({Body:'CONFIRM'}).expect(403)
 await inbound('confirm',stamp('SM'),number,'+12025550199').expect(400)
 await inbound('confirm',stamp('SM'),'+12025550199').expect(200)
 assert.equal((await history()).messages.length,0)
 await other.get(path).expect(404)
 await unaffiliated.get(path).expect(404)
 assert.equal(await queueReminders(f.db,transport),1)
 assert.equal(await queueReminders(f.db,transport),0)
 await send()
 assert.equal(sent.length,1)
 assert.equal(sent[0].contentSid,template)
 assert.doesNotMatch(JSON.stringify(sent),/Sample person|Private appointment type/)
 const m=sent[0]
 const status=(MessageStatus,MessageSid=m.sid)=>signed(new URL(m.statusCallback).pathname,{MessageStatus,MessageSid,AccountSid:account,From:m.from,To:m.to})
 await status('delivered').expect(204)
 await status('sent').expect(204)
 await status('read',stamp('SM')).expect(204)
 assert.equal((await history()).messages[0].state,'delivered')
 const uid=stamp('SM')
 await inbound('نعم',uid).expect(200)
 await inbound('نعم',uid).expect(200)
 await send()
 assert.equal(sent.length,2)
 assert.equal((await clerk.get('appointments/'+a.id)).body.status,'confirmed')
 assert.equal((await history()).messages.length,3)
 assert.equal(await queueReminders(f.db,transport),0)
 for(const [body,result] of [['When do you close?','08:00'],['location',clinic.address],['faq',clinic.faq],['appointments','11:00']]){
  await inbound(body).expect(200)
  await send()
  assert.ok(sent.at(-1).body.includes(result),body)
 }
 await inbound('إمتى موعدي؟').expect(200)
 await send()
 assert.match(sent.at(-1).body,/المواعيد القادمة/)
 assert.match(sent.at(-1).body,/11:00/)
 await inbound('Mon prochain RDV').expect(200)
 await send()
 assert.match(sent.at(-1).body,/Prochains rendez-vous/)
 await inbound('شو وقت بتفتحوا؟').expect(200)
 await send()
 assert.match(sent.at(-1).body,/أوقات الدوام/)
 await inbound('RESCHEDULE').expect(200)
 await send()
 let conversation=await history()
 const r=conversation.requests[0]
 assert.equal(r.kind,'reschedule')
 assert.equal(r.state,'pending')
 assert.equal(r.options.length,3)
 assert.ok(sent.at(-1).body.includes('Reply with the number'))
 assert.equal((await clerk.get('day')).body.changes.length,1)
 const decision='requests/'+r.id+'/decision'
 await other.post(decision,{approve:true,version:1}).expect(404)
 await clerk.post(decision,{approve:true,version:1}).expect(400)
 await inbound('١').expect(200)
 assert.equal(sent.at(-1).to,'whatsapp:'+number)
 await send()
 conversation=await history()
 assert.deepEqual(conversation.requests[0].selected,r.options[0])
 await clerk.post(decision,{approve:true,version:1}).expect(409)
 const [competing]=(await clerk.post('appointments',{...data,...r.options[0],status:'confirmed'}).expect(201)).body
 await clerk.post(decision,{approve:true,version:2}).expect(409)
 assert.equal((await history()).requests[0].state,'pending')
 assert.equal((await clerk.get('appointments/'+a.id)).body.starts_at,a.starts_at)
 await clerk.patch('appointments/'+competing.id,{version:1,status:'cancelled'}).expect(200)
 const approved=(await practitioner.post(decision,{approve:true,version:2}).expect(201)).body
 assert.equal(approved.queued,true)
 await send()
 assert.match(sent.at(-1).body,/moved to/)
 assert.equal(calendarTime(approved.appointment,zone).time,r.options[0].time)
 assert.equal((await clerk.get('day')).body.changes.length,0)
 await clerk.post(decision,{approve:false,version:2}).expect(404)
 await inbound('Medical details are private').expect(200)
 await send()
 conversation=await history()
 assert.equal(conversation.chat.takeover,true)
 for(const api of [clerk,owner])assert.doesNotMatch(JSON.stringify(await history(api)),/Medical details/)
 assert.match(JSON.stringify(await history(practitioner)),/Medical details/)
 assert.deepEqual(await clerk.as(db=>db.rows('select * from inbound_text')),[])
 assert.deepEqual(await other.as(db=>db.rows('select * from messages')),[])
 assert.deepEqual(await unaffiliated.as(db=>db.rows('select * from change_requests')),[])
 const count=sent.length
 await inbound('cancel').expect(200)
 await send()
 assert.equal(sent.length,count)
 assert.equal((await history()).requests.length,1)
 await clerk.post(path,{action:'reply',text:'We can call.'}).expect(201)
 await send()
 assert.equal(sent.at(-1).body,'We can call.')
 await clerk.post(path,{action:'resume'}).expect(201)
 await inbound('CANCEL').expect(200)
 await send()
 const cancel=(await history()).requests[0]
 assert.equal(cancel.kind,'cancel')
 await clerk.post('requests/'+cancel.id+'/decision',{version:1,approve:false}).expect(201)
 await send()
 assert.match(sent.at(-1).body,/declined/)
 await f.db.worker(db=>db.query("update conversations set last_inbound=now()-interval '25 hours' where patient_id=$1",[who.id]))
 await clerk.post(path,{action:'reply',text:'Out of window'}).expect(409)
 await inbound('hours').expect(200)
 fault=true
 await send()
 const afterFailure=sent.length
 await send()
 assert.equal(sent.length,afterFailure)
 assert.equal((await history()).messages.at(-1).state,'uncertain')
 assert.equal((await clerk.get('inbox')).body.failures.length,1)
 await inbound('location').expect(200)
 await inbound('STOP').expect(200)
 await send()
 assert.equal(sent.length,afterFailure)
 assert.equal((await history()).eligible,false)
 await clerk.post(path,{action:'reply',text:'No consent'}).expect(409)
 await inbound('confirm').expect(200)
 assert.equal(await queueReminders(f.db,transport),0)
 const clone=(await owner.post('patients',{name:'Same phone',practitioner:practitioner.id,phone:number,contact_allowed:true}).expect(201)).body
 await clerk.post('appointments',{...data,time:'14:30',patient_id:clone.id}).expect(201)
 assert.equal(await queueReminders(f.db,transport),0)
 await inbound('CONFIRM').expect(200)
 assert.equal((await clerk.get('inbox/'+clone.id)).body.messages.length,0)
 await inbound('إلغاء الاشتراك').expect(200)
 const consent=()=>f.db.worker(db=>db.rows("select contact_allowed from patients where org_id=$1 and pm.message_number(phone)=$2",[owner.org,number]))
 assert.deepEqual(await consent(),[{contact_allowed:false},{contact_allowed:false}])
 // Restore a unique test contact and archive it before an opt-out arrives.
 const unique='+96171123456'
 await f.db.worker(db=>db.query('update patients set phone=$1,contact_allowed=true,archived=true where id=$2',[unique,clone.id]))
 await inbound('وقف الرسائل',stamp('SM'),unique).expect(200)
 const record=await f.db.worker(db=>db.need('select archived,contact_allowed from patients where id=$1',[clone.id]))
 assert.deepEqual(record,{archived:true,contact_allowed:false})
 await send()
 assert.equal(sent.length,afterFailure)
})

test('only a clinic admin can switch its sender and conversation windows cannot follow the switch',async t=>{
 const transport={}
 const f=await fixture({transport})
 t.after(f.close)
 const owner=await f.practice('owner'),other=await f.practice('other')
 const clerk=await f.join(owner,'reception','secretary')
 const phone='+12025550103',first='+12025550111',second='+12025550112',foreign='+12025550113'
 const deliveries=[]
 const origin='https://clinic.example.test'
 const account=stamp('AC'),secret=stamp('test-'),template=stamp('HX')
 const settings={TWILIO_ENABLED:'true',TWILIO_ACCOUNT_SID:account,TWILIO_AUTH_TOKEN:secret,
   TWILIO_CHANNELS:JSON.stringify({[owner.org]:{number:first,additional:[{number:second,template}]},[other.org]:{number:foreign}})}
 const provider=()=>({messages:{create:async options=>{
   const sid=stamp('SM')
   deliveries.push({...options,sid})
   return {sid,status:'queued'}
 }}})
 assert.throws(()=>whatsappConfig({...settings,TWILIO_CHANNELS:JSON.stringify({[owner.org]:{number:first,additional:[{number:foreign}]},[other.org]:{number:foreign}})},origin,provider))
 Object.assign(transport,whatsappConfig(settings,origin,provider))
 const connected=async user=>(await user.get('integrations').expect(200)).body.whatsapp
 const channel=await connected(owner)
 assert.equal(channel.number,first)
 assert.equal(channel.automated,false)
 assert.deepEqual(channel.options,[{number:first,automated:false},{number:second,automated:true}])
 assert.doesNotMatch(JSON.stringify(channel),new RegExp(template))
 assert.deepEqual((await connected(other)).options,[{number:foreign,automated:false}])
 await clerk.get('integrations').expect(403)
 const {revision,name,address,zone,hours,faq,partnership,reminders,reminder_hours}= (await owner.get('access')).body.practice
 const data={revision,name,address,phone:'+12025550190',zone,hours,faq,partnership,reminders,reminder_hours}
 await clerk.put('practice',{...data,whatsapp_sender:second}).expect(403)
 await owner.put('practice',{...data,whatsapp_sender:foreign}).expect(400)
 const patient=(await owner.post('patients',{name:'Test patient',phone,contact_allowed:true,practitioner:owner.id})).body
 const path='inbox/'+patient.id
 const receive=(Body,to)=>{
   const url='/api/whatsapp/incoming'
   const fields={Body,To:'whatsapp:'+to,From:'whatsapp:'+phone,MessageSid:stamp('SM'),AccountSid:account}
   return request(f.app).post(url).type('form').set('x-twilio-signature',twilio.getExpectedTwilioSignature(secret,origin+url,fields)).send(fields).expect(200)
 }
 await receive('hours',second)
 assert.equal((await clerk.get(path)).body.messages.length,0)
 await receive('hours',first)
 assert.equal((await clerk.get(path)).body.chat.recent,true)
 const change=await owner.put('practice',{...data,whatsapp_sender:second}).expect(200)
 assert.equal(change.body.phone,data.phone)
 await owner.put('practice',{...data,whatsapp_sender:first}).expect(409)
 assert.equal((await connected(owner)).number,second)
 assert.equal((await clerk.get('inbox')).body.automated,true)
 assert.equal((await clerk.get(path)).body.chat.recent,false)
 await clerk.post(path,{action:'reply',text:'Staff reply'}).expect(409)
 await sendQueue(f.db,transport)
 assert.equal(deliveries.length,0)
 assert.equal((await clerk.get(path)).body.messages.at(-1).state,'suppressed')
 await receive('موعدي',second)
 await owner.post('appointments',{day:addDays(dateKey(new Date(),zone),2),time:'10:00',duration:30,practitioner:owner.id,patient_id:patient.id,service:'Office visit',status:'pending'}).expect(201)
 await sendQueue(f.db,transport)
 assert.equal(deliveries.length,0,'a queued empty calendar must not be sent after a new booking')
 assert.equal((await clerk.get(path)).body.messages.at(-1).state,'suppressed')
 assert.equal((await clerk.get(path)).body.chat.needs_reply,true)
 await receive('hours',first)
 await receive('hours',second)
 await sendQueue(f.db,transport)
 assert.equal(deliveries.length,1)
 assert.equal(deliveries[0].from,'whatsapp:'+second)
 await clerk.post(path,{action:'reply',text:'Please call reception.'}).expect(201)
 await sendQueue(f.db,transport)
 assert.equal(deliveries[1].from,'whatsapp:'+second)
 await receive('STOP',first)
 assert.equal((await clerk.get(path)).body.eligible,false)
 transport.channels.get(owner.org).additional=[]
 assert.equal((await connected(owner)).connected,false)
 assert.equal((await clerk.get('inbox')).body.connected,false)
})
