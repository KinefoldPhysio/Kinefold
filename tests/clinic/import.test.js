import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdir,readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
import {importWorkspace} from '../../scripts/import-workspace.js'
import {setupSql} from '../../scripts/schema.js'
import {exampleTemplate} from '../../src/lib/template-transfer.js'

test('legacy import compares every value and rolls back by default, then refuses occupied or unverified destinations',async t=>{
 const source=new PGlite(),target=new PGlite()
 t.after(async()=>{await source.close();await target.close()})
 const sourceId=randomUUID(),targetId=randomUUID(),targetPractice=randomUUID(),targetEmail='move@example.test'
 const p=randomUUID(),s=randomUUID()
 await source.exec(
  "create role anon; create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;"+
  "insert into auth.users values('"+sourceId+"');"
 )
 const original='supabase/migrations/'
 for (const file of (await readdir(original)).filter(x=>x.endsWith('.sql')).sort())await source.exec(await readFile(original+file,'utf8'))
 await source.query('insert into public.app_access(doctor_user_id) values($1)',[sourceId])
 const {tabs}=exampleTemplate
 const snapshot={tabs,answers:{'reported-pain':0,'night-pain':false},summary:'First\nSecond'}
 await source.query('insert into public.intake_templates(owner_id,tabs) values($1,$2)',[sourceId,JSON.stringify(tabs)])
 await source.query("insert into public.patients(owner_id,id,name,age,history,underlying_conditions,condition,intake,date_of_birth,email,imaging_findings,archived) values ($1,$2,'Test case',27,'Legacy details','History','Recorded',$3,'1995-01-02','legacy@example.test','Kept',true)",[sourceId,p,JSON.stringify(snapshot)])
 for(const [index,paid] of [false,true,null].entries())await source.query("insert into public.sessions(id,owner_id,patient_id,session_date,treatment,msk_ultrasound,assessment,progress,plan,pain_score,amount_cents,payment_received) values($1,$2,$3,'2021-11-02','Text','Ultrasound','Notes','Progress','Plan',0,$4,$5)",[index?randomUUID():s,sourceId,p,paid===null?null:1299,paid])
 await source.query("insert into public.appointment_links(owner_id,patient_id,calendar_id,event_id,source) values($1,$2,'cal','evt','manual'),($1,null,'cal','block','blocked')",[sourceId,p])
 await target.exec(setupSql)
 await target.exec('create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now(),deleted_at timestamptz,is_anonymous boolean default false,banned_until timestamptz);')
 await target.query('insert into auth.users(id,email) values($1,$2)',[targetId,targetEmail])
 await target.query("insert into pm.practices(id,founder,name) values($1,$2,'Test')",[targetPractice,targetId])
 await target.query("insert into pm.members(id,org_id,name,job) values($1,$2,'Doctor','admin')",[targetId,targetPractice])
 const run=opts=>importWorkspace(source,target,{sourceId,targetId,targetPractice,targetEmail,commit:false,...opts})
 const counts={patients:1,sessions:3,appointment_links:2,intake_templates:1}
 await assert.rejects(run({targetEmail:'incorrect@example.test'}),/target/)
 await assert.rejects(run({sourceId:randomUUID()}),/source/)
 await source.exec('alter table public.sessions add future_field text')
 await assert.rejects(run({commit:true}),/schema mismatch/)
 await source.exec('alter table public.sessions drop future_field')
 assert.deepEqual(await run(),counts)
 assert.equal((await target.query('select * from pm.patients')).rows.length,0)
 assert.deepEqual(await run({commit:true}),counts)
 assert.equal((await source.query('select * from public.patients')).rows.length,1)
 assert.deepEqual((await target.query('select id,intake,email from pm.charts')).rows,[{id:p,intake:snapshot,email:'legacy@example.test'}])
 assert.deepEqual((await target.query('select amount_cents,payment_received,method,paid_at from pm.charges where visit_id=$1',[s])).rows,[{amount_cents:1299,payment_received:false,method:null,paid_at:null}])
 assert.deepEqual((await target.query('select tabs from pm.form_versions')).rows,[{tabs}])
 await assert.rejects(run({commit:true}),/occupied/)
})
