// Standalone integration test. No connection string, user database or .env file
// can be supplied. All server files are created inside a unique private folder.
import {execFile,spawn} from 'node:child_process'
import {randomBytes,randomUUID} from 'node:crypto'
import {mkdir,mkdtemp,realpath,writeFile,rm} from 'node:fs/promises'
import {createServer} from 'node:net'
import {join,resolve,dirname,basename} from 'node:path'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'
import pg from 'pg'
import {hostedSetupSql,migrationText,migrations,upgradeSql} from './schema.js'
import {sessionActive,verifyDatabase} from '../server/readiness.js'
import {postgres} from '../server/db.js'
import {fixture} from '../tests/clinic/fixture.js'
import {dateKey} from '../src/lib/dates.js'

const binaryDir=process.env.PG_BIN||(process.platform==='win32'?'C:/Program Files/PostgreSQL/18/bin':'')
const run=promisify(execFile)
const root=await realpath(await mkdir('artifacts',{recursive:true}).then(()=>resolve('artifacts')))
assert.equal(dirname(root),await realpath(process.cwd()))
const dir=await mkdtemp(join(root,'test-postgres-'))
const port=await new Promise((resolve,reject)=>{
 const s=createServer()
 s.once('error',reject)
 s.listen(0,'127.0.0.1',()=>{const address=s.address();if(!address||typeof address==='string')throw Error('No loopback port.');s.close(()=>resolve(address.port))})
})
const instance=join(dir,'instance')
const password=randomBytes(28).toString('hex'),key=randomBytes(28).toString('hex')
const args={host:'127.0.0.1',port,user:'temp_owner',password,database:'postgres',ssl:false}
const psqlEnv={...process.env,PGHOST:args.host,PGPORT:String(port),PGUSER:args.user,PGPASSWORD:password,PGSSLMODE:'disable'}
for(const name of ['PGSERVICE','PGSERVICEFILE','PGDATABASE','PGOPTIONS','PGHOSTADDR'])delete psqlEnv[name]
const pgTool=(tool,params)=>{
 const path=join(binaryDir,tool+(process.platform==='win32'?'.exe':''))
 const opts={cwd:dir,windowsHide:true,env:psqlEnv,timeout:90000}
 if(tool!=='pg_ctl')return run(path,params,opts)
 // pg_ctl on Windows can leave a pipe inherited by the database server.
 return new Promise((resolve,reject)=>{
  const p=spawn(path,params,{...opts,stdio:'ignore'})
  p.once('error',reject)
  p.once('exit',code=>code===0?resolve():reject(Error('pg_ctl returned '+code)))
 })
}
let initialized=false,started=false
let rootClient,backend,restore
const today=dateKey()
try{
 await writeFile(join(dir,'proof'),password+'\n',{mode:0o600,flag:'wx'})
 await pgTool('initdb',['-D',instance,'-U',args.user,'--pwfile='+join(dir,'proof'),'--auth=scram-sha-256','--encoding=UTF8','--locale=C','--no-sync'])
 initialized=true
 await pgTool('pg_ctl',['-D',instance,'-l',join(dir,'server.log'),'-o','-h 127.0.0.1 -p '+port+' -c wal_level=logical -c log_min_error_statement=panic','-w','start'])
 started=true
 rootClient=new pg.Client(args)
 await rootClient.connect()
 assert.equal((await rootClient.query("select current_setting('data_directory') as dir")).rows[0].dir.replaceAll('\\','/'),instance.replaceAll('\\','/'))
 console.log('Isolated PostgreSQL '+(await rootClient.query('show server_version')).rows[0].server_version)
 await rootClient.query('create role installer nologin createrole nosuperuser nobypassrls;grant create on database postgres to installer;create role anon;create role authenticated;create publication supabase_realtime; set role installer;')
 // A missing identity catalog must leave no application schema or login.
 await assert.rejects(()=>rootClient.query(hostedSetupSql),/verify Supabase sessions/)
 await rootClient.query('rollback;set role installer')
 const pristine=await rootClient.query("select to_regnamespace('pm') is null and not exists(select from pg_roles where rolname in ('pm_worker','pm_runtime','clinic_api')) as empty")
 assert.equal(pristine.rows[0].empty,true)
 // Stand-in for Supabase's private auth catalog, created before the installer runs.
 await rootClient.query("create schema auth;create table auth.sessions(id uuid primary key,user_id uuid not null)")
 // Exercise an incremental install in a transaction that we discard, so
 // the full installer can run from an empty database on the same server.
 const last=migrations.at(-1)
 const prior=hostedSetupSql.replace(migrationText(last),'').replace(/commit;\s*$/,'')
 const upgrade=upgradeSql(migrations.slice(0,-1).map(m=>m.name),{hosted:true})
 await rootClient.query(prior)
 await rootClient.query(upgrade.replace('begin;','').replace(/commit;\s*$/,''))
 assert.equal((await rootClient.query('select count(*)::int as n from pm.versions')).rows[0].n,migrations.length)
 await rootClient.query('rollback;set role installer')
 await rootClient.query(hostedSetupSql)
 await assert.rejects(()=>rootClient.query(upgrade),/expected source release/)
 await rootClient.query('rollback;set role installer')
 console.log('Installer rolled back on missing Auth. Incremental upgrade accepted its predecessor and refused a mismatched database.')
 await rootClient.query('reset role')
 assert.equal((await rootClient.query('select count(*)::int as count from pm.versions')).rows[0].count,migrations.length)
 await assert.rejects(()=>rootClient.query('set role installer;'+hostedSetupSql),/dedicated empty database/)
 await rootClient.query("rollback;reset role")
 assert.equal((await rootClient.query("select rolpassword is null as empty from pg_authid where rolname='clinic_api'")).rows[0].empty,true)
 await rootClient.query("alter role clinic_api password '"+key+"'")
 const res=await rootClient.query("select relname,relrowsecurity from pg_class where relnamespace='pm'::regnamespace and relkind='r'")
 assert.deepEqual(res.rows.filter(t=>!t.relrowsecurity&&t.relname!=='versions'),[])
 const exposure=await rootClient.query("select * from pg_publication_tables where schemaname='pm'")
 assert.equal(exposure.rows.length,0)
 for(const role of ['anon','authenticated','clinic_api']){
  await rootClient.query('set role '+role)
  await assert.rejects(()=>rootClient.query('select * from pm.patients'),{code:'42501'})
  await rootClient.query('reset role')
 }
 console.log(migrations.length+' migrations installed as non-superuser, re-run refused, '+(res.rows.length-1)+' tables with row security, zero published tables')
 backend=postgres('postgresql://clinic_api:'+key+'@127.0.0.1:'+port+'/postgres')
 await verifyDatabase(backend)
 await rootClient.query('grant usage on schema pm to authenticated')
 await assert.rejects(()=>verifyDatabase(backend),/private schema/)
 await rootClient.query('revoke usage on schema pm from authenticated')
 await rootClient.query('alter role authenticated noinherit; grant pm_worker to authenticated')
 await assert.rejects(()=>verifyDatabase(backend),/private schema/)
 await rootClient.query('revoke pm_worker from authenticated')
 await rootClient.query('create role unrelated nologin;grant unrelated to clinic_api')
 await assert.rejects(()=>verifyDatabase(backend),/restricted NOINHERIT/)
 await rootClient.query('revoke unrelated from clinic_api')
 await rootClient.query('alter publication supabase_realtime add table pm.patients')
 await assert.rejects(()=>verifyDatabase(backend),/private schema/)
 await rootClient.query('alter publication supabase_realtime drop table pm.patients')
 await verifyDatabase(backend)
 const f=await fixture({database:backend})
 const [owner,other]=await Promise.all([f.practice('testingA'),f.practice('testingB')])
 const {rows:[{id:session}]}=await rootClient.query('insert into auth.sessions values(gen_random_uuid(),$1) returning id',[owner.id])
 assert.equal(await sessionActive(backend,owner.id,session),true)
 assert.equal(await sessionActive(backend,other.id,session),false)
 await assert.rejects(()=>owner.as(db=>db.first('select pm.session_active($1)',[session])),{code:'42501'})
 await assert.rejects(()=>backend.worker(db=>db.first('select id from auth.sessions')),{code:'42501'})
 await rootClient.query('delete from auth.sessions where id=$1',[session])
 assert.equal(await sessionActive(backend,owner.id,session),false)
 console.log('Readiness gate rejects exposed schemas and publication. Revoked and mismatched sessions denied.')
 const clerk=await f.join(owner,'testingC','secretary'),pract=await f.join(owner,'testingD','senior')
 const partner=await f.join(owner,'testingE','admin')
 const {team,practice}= (await partner.get('access').expect(200)).body
 const receptionist=team.find(m=>m.id===clerk.id)
 const setting=Object.fromEntries(['revision','name','zone','hours','reminders','reminder_hours','phone','address','partnership','faq'].map(k=>[k,practice[k]]))
 const staff=Object.fromEntries(['revision','name','job','suspended','prescribe','color','availability'].map(k=>[k,receptionist[k]]))
 const competing=await Promise.all([owner,partner].map((admin,i)=>admin.put('practice',{...setting,address:'Desk '+i})))
 assert.deepEqual(competing.map(r=>r.status).sort(),[200,409])
 const renames=await Promise.all([owner,partner].map((admin,i)=>admin.put('members/'+clerk.id,{...staff,name:'Clerk '+i})))
 assert.deepEqual(renames.map(r=>r.status).sort(),[200,409])
 const saved=(await owner.get('access')).body
 assert.equal(saved.practice.address,'Desk '+competing.findIndex(r=>r.status===200))
 assert.equal(saved.team.find(m=>m.id===clerk.id).name,'Clerk '+renames.findIndex(r=>r.status===200))
 console.log('Concurrent practice and staff updates used the original database revisions. One writer succeeded each time.')
 await owner.post('patients',{practitioner:pract.id,name:'Synthetic record',condition:'Private sample'}).expect(403)
 const submission=randomUUID()
 const retries=await Promise.all(Array.from({length:6},()=>pract.post('patients',{practitioner:pract.id,name:'Synthetic record',condition:'Private sample'}).set('Idempotency-Key',submission).expect(201)))
 const p=retries[0].body
 assert.ok(retries.every(r=>r.body.id===p.id))
 assert.equal((await pract.get('records')).body.patients.length,1)
 console.log('Six simultaneous retries resolved to one patient record.')
 const a={day:'2025-04-14',time:'09:30',duration:55,patient_id:p.id,practitioner:pract.id,status:'completed'}
 const bookings=await Promise.all(Array.from({length:6},()=>clerk.post('appointments',a)))
 assert.deepEqual(bookings.map(q=>q.status).sort(),[201,409,409,409,409,409])
 const booking=bookings.find(q=>q.status===201).body[0]
 const visit=(await pract.post('visits',{patient_id:p.id,appointment_id:booking.id,session_date:a.day,status:'complete',treatment:'Private note',pain_score:0}).expect(201)).body
 const slot={appointment_id:booking.id,visit_id:null,payment:{amount_cents:3300,payment_received:false,method:null,paid_at:null,version:null}}
 const charge=(await clerk.post('payments',slot).expect(201)).body
 assert.equal(charge.visit_id,visit.id)
 const part={action:'collect',version:charge.version,receipt:{paid_at:today,amount_cents:1600,method:'cash'}}
 const split=await Promise.all([owner.patch('payments/'+charge.id,part),clerk.patch('payments/'+charge.id,part)])
 assert.deepEqual(split.map(s=>s.status).sort(),[200,409])
 const stock=(await owner.post('stock',{kind:'supply',name:'Test',quantity:3,unit:'units',recorded_on:today}).expect(201)).body
 const movement={version:stock.version,action:'used',amount:2,recorded_on:today}
 const taking=await Promise.all(Array.from({length:4},()=>owner.post('stock/'+stock.id+'/moves',movement)))
 assert.deepEqual(taking.map(m=>m.status).sort(),[201,409,409,409])
 for(const u of [other,clerk,owner]){
  const data=await u.as(c=>c.rows('select * from visits'))
  assert.equal(data.length,0)
 }
 await Promise.all(Array.from({length:32},async(_,n)=>{
  const u=[owner,clerk,pract,other][n%4]
  const {who,count}=await u.as(c=>c.need('select pm.actor() as who,count(*)::int as count from visits'))
  assert.equal(who,u.id)
  assert.equal(count,u===pract?1:0)
 }))
 const report=(await owner.get('reports?period=week&anchor='+a.day).expect(200)).body
 assert.equal(report.clinical.signed,1)
 assert.equal(report.clinical.patients,0)
 assert.equal(report.finance.due,1700)
 const outsider=(await other.get('reports?period=week&anchor='+a.day).expect(200)).body
 assert.equal(outsider.activity.visits,0)
 assert.equal(outsider.finance.due,0)
 console.log('Concurrent appointments, payment collection and inventory serialized. Verified separate pool identities and report access.')
 const dump=join(dir,'synthetic.dump')
 await pgTool('pg_dump',['--format=custom','--schema=pm','--file='+dump,'postgres'])
 await rootClient.query('create database restored')
 await pgTool('pg_restore',['--exit-on-error','--single-transaction','--dbname=restored',dump])
 restore=new pg.Client({...args,database:'restored'})
 await restore.connect()
 assert.equal((await restore.query('select count(*)::int as n from pm.visits')).rows[0].n,1)
 await restore.query('set role pm_runtime')
 assert.equal((await restore.query('select count(*)::int as n from pm.visits')).rows[0].n,0)
 await restore.query("select set_config('pm.actor',$1,false)",[pract.id])
 assert.equal((await restore.query('select count(*)::int as n from pm.visits')).rows[0].n,1)
 console.log('Backup restored in a separate disposable database. Authorized reader verified after restore.')
} catch(e) {
 // Omit SQL, connection data and child-process arguments.
 console.error('PostgreSQL verification failed',e.code||e.name,e.position||'',String(e.stderr||e.message).replaceAll(password,'[redacted]').replaceAll(key,'[redacted]').slice(0,440),e.stack?.split('\n').find(s=>s.includes('test-postgres.js:'))||'')
 process.exitCode=1
} finally{
 await Promise.allSettled([backend?.close(),rootClient?.end(),restore?.end()])
 if(started||initialized){
   try{await pgTool('pg_ctl',['-D',instance,'-w','-m','fast','stop']);started=false}
   catch{
    if(started){
      console.error('Failed to stop the isolated PostgreSQL test server in '+dir)
      process.exitCode=1
    }
   }
 }
 const target=await realpath(dir)
 if(!started&&target===dir&&dirname(target)===root&&/^test-postgres-[a-zA-Z0-9]+$/.test(basename(target)))
  await rm(target,{recursive:true,force:false,maxRetries:5,retryDelay:400})
}
