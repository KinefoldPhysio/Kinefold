import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
import {instant,startDate} from '../../server/booking.js'
import {calendarTime,calendarDates,layoutEvents,movePeriod,timeOf,openGridStep} from '../../src/lib/schedule.js'

test('calendar date and layout operations respect leap days, DST, adjacent visits and overlapping groups',()=>{
 assert.equal(movePeriod('2028-01-31','month',1),'2028-02-29')
 assert.equal(movePeriod('2027-03-31','month',-1),'2027-02-28')
 assert.equal(calendarDates('2027-02-01','month').length,28)
 assert.equal(calendarDates('2028-01-01','month')[0],'2027-12-27')
 assert.equal(calendarDates('2028-01-01','month').at(-1),'2028-02-06')
 assert.throws(()=>instant('2027-03-28','02:30','Europe/Paris'),/clock change/)
 assert.throws(()=>instant('2027-10-31','02:30','Europe/Paris'),/clock change/)
 assert.equal(timeOf(startDate('2027-03-28','Asia/Beirut'),'Asia/Beirut'),'01:00')
 assert.deepEqual(layoutEvents([{from:5,to:10},{from:1,to:9},{from:10,to:20},{from:9,to:10}]).map(e=>e.columns),[2,2,2,1])
})
test('grid exposes only selectable empty time and keeps covered time out of focus order',()=>{
 const window=[480,1080]
 const slots=layoutEvents([{from:510,to:540},{from:540,to:585},{from:560,to:600},{from:615,to:645}])
 assert.equal(openGridStep(480,null,slots),null)
 assert.equal(openGridStep(540,window,slots),null)
 assert.equal(openGridStep(570,window,slots),null)
 assert.deepEqual(openGridStep(480,window,slots),{start:480,end:510})
 assert.deepEqual(openGridStep(600,window,slots),{start:600,end:615})
 assert.deepEqual(openGridStep(630,window,slots),{start:645,end:660})
 assert.equal(openGridStep(1080,window,slots),null)
 assert.equal(openGridStep(480,[500,540],slots),null)
})
test('multi-tenant calendar, all-or-nothing series, conflict checks, status, anonymous room sharing and role boundaries',async t=>{
 const f=await fixture()
 t.after(f.close)
 const a=await f.practice('owner'),s=await f.join(a,'desk','secretary'),staff=await f.join(a,'provider','senior')
 const other=await f.practice('unrelated')
 const renter=await f.join(a,'independent','independent',{terms:'fixed',rate:300})
 const room=(await a.post('rooms',{name:'Room A',shared:true,active:true}).expect(201)).body
 await staff.post('rooms',{name:'Private',shared:true,active:true}).expect(403)
 const p=(await a.post('patients',{name:'Sample',practitioner:a.id,cover:staff.id}).expect(201)).body
 const q=(await renter.post('patients',{name:'Outside',practitioner:renter.id}).expect(201)).body
 const day='2030-03-25'
 const calendar='calendar?from='+day+'&to=2030-04-25'
 const input={patient_id:p.id,practitioner:a.id,day,time:'09:00',duration:50,room_id:room.id}
 await s.post('appointments',{...input,time:'08:59'}).expect(409)
 await s.post('appointments',{...input,day:'2030-03-23'}).expect(409)
 await staff.post('appointments',input).expect(403)
 const [one,two]=(await s.post('appointments',{...input,repeat:2}).expect(201)).body
 assert.equal(calendarTime(two,'Asia/Beirut').time,'09:00')
 assert.equal(Date.parse(two.starts_at)-Date.parse(one.starts_at),167*3600000)
 await s.post('appointments',{...input,practitioner:staff.id,room_id:null}).expect(409)
 await a.post('appointments',{...input,patient_id:null,status:'blocked',time:'09:50'}).expect(201)
 await a.post('appointments',{...input,day:'2030-03-18',repeat:3}).expect(409)
 assert.equal((await a.get('calendar?from=2030-03-18&to=2030-03-18')).body.appointments.length,0)
 const theirs=(await renter.get(calendar).expect(200)).body
 assert.equal(theirs.appointments.length,0)
 assert.equal(theirs.rooms[0].id,room.id)
 assert.equal(theirs.occupied.length,3)
 assert.deepEqual(Object.keys(theirs.occupied[0]).sort(),['ends_at','room_id','starts_at'])
 assert.equal((await other.get(calendar)).body.occupied.length,0)
 assert.equal((await staff.get(calendar)).body.appointments.length,0)
 await other.patch('appointments/'+one.id,{version:1,status:'confirmed'}).expect(404)
 const own={...input,patient_id:q.id,practitioner:renter.id}
 await renter.post('appointments',own).expect(409)
 const free=(await renter.get('slots?from='+day+'&practitioner='+renter.id+'&room_id='+room.id+'&duration=50').expect(200)).body
 assert.equal(free[0].time,'10:45')
 const [privateSlot]=(await renter.post('appointments',{...own,time:'10:45'}).expect(201)).body
 await s.get('appointments/'+privateSlot.id).expect(404)
 const path='appointments/'+one.id
 await s.patch(path,{version:1,status:'confirmed'}).expect(200)
 await s.patch(path,{version:1,status:'cancelled'}).expect(409)
 const moved=(await s.patch(path,{version:2,time:'12:00'}).expect(200)).body
 assert.equal(moved.room_id,room.id)
 assert.equal(moved.status,'confirmed')
 await s.patch(path,{version:3,future:true,status:'cancelled'}).expect(200)
 assert.equal((await a.get('appointments/'+two.id)).body.status,'cancelled')
 await s.post('appointments',input).expect(201)
 const id=(await a.get('access')).body.agreements[0].id
 await a.delete('agreements/'+id).expect(200)
 assert.deepEqual((await renter.get(calendar)).body.rooms,[])
 await renter.post('appointments',{...own,time:'15:00'}).expect(409)
 await a.get('calendar?from=2030-03-01&to=2030-06-01').expect(400)
 await s.get('day').expect(200)
})
