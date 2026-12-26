// Adapted from the platform importer. Explicit destination, snapshot and round-trip check.
// Only counts leave this process. Source data is never written to disk by this script.
import pg from 'pg'
import {pathToFileURL} from 'node:url'
import {z} from 'zod'

const options=z.strictObject({sourceId:z.uuid(),targetId:z.uuid(),targetEmail:z.email(),targetPractice:z.uuid(),commit:z.boolean()})
const chart='email,date_of_birth,condition,history,goals,referred_by,underlying_conditions,medication,symptoms,assessment,pain_management,intake,imaging_findings'
const directory='id,name,phone,age,archived,created_at,updated_at'
const visit='id,patient_id,session_date,symptoms,pain_score,treatment,progress,plan,calendar_id,event_id,created_at,updated_at,assessment,pain_management,msk_ultrasound'
const links='calendar_id,event_id,patient_id,source,matched_event_name,matched_patient_name'
const fields={patients:directory+','+chart,sessions:visit+',amount_cents,payment_received',appointment_links:links,intake_templates:'tabs,updated_at'}
function typed(type,names,src='r'){
 return names.split(',').map(k=>'('+src+'.v->>\''+k+'\')::'+type).join(',')
}
function pick(names,prefix){return names.split(',').map(k=>prefix+'.'+k).join(',')}
function selectFrom(record,names){return names.split(',').map(k=>"(jsonb_populate_record(null::pm."+record+",r.v))."+k).join(',')}
async function copy(db,table,params){
 const {targetId:id,targetPractice:org}=params
 const query=(sql)=>db.query(sql,[org,id])
 if(table==='patients'){
   await query('insert into pm.patients(org_id,practitioner,'+directory+') select $1,$2,'+selectFrom('patients',directory)+' from staged r')
   await db.query('insert into pm.charts(org_id,id,'+chart+',updated_at) select $1,'+selectFrom('charts','id,'+chart+',updated_at')+' from staged r',[org])
 }else if(table==='sessions'){
   await query('insert into pm.visits(org_id,practitioner,'+visit+') select $1,$2,'+selectFrom('visits',visit)+' from staged r')
   // Historical receipts had a flag but no payment date. Never invent a date or method.
   await query("insert into pm.charges(org_id,practitioner,visit_id,patient_id,service_date,amount_cents,payment_received,created_at,updated_at) select $1,$2,"+
      [typed('uuid','id,patient_id'),typed('date','session_date'),typed('int','amount_cents'),typed('boolean','payment_received'),typed('timestamptz','created_at,updated_at')].join(',')+
      " from staged r where r.v->>'amount_cents' is not null")
 }else if(table==='appointment_links'){
   await query('insert into pm.appointment_links(org_id,practitioner,'+links+') select $1,$2,'+selectFrom('appointment_links',links)+' from staged r')
 }else {
   await db.query("insert into pm.form_drafts(org_id,name,tabs,updated_at) select $1,'Original assessment',r.v->'tabs',(r.v->>'updated_at')::timestamptz from staged r",[org])
   await query("insert into pm.form_versions(org_id,form_id,name,revision,tabs,published_by) select org_id,id,name,revision,tabs,$2 from pm.form_drafts where org_id=$1 and tabs<>'[]'::jsonb")
   await db.query('insert into pm.form_defaults(org_id,id) select org_id,form_id from pm.form_versions where org_id=$1',[org])
 }
 const view={
   patients:'select '+pick(directory,'p')+','+pick(chart,'c')+' from pm.patients p join pm.charts c using(org_id,id) where p.org_id=$1 and p.practitioner=$2',
   sessions:'select '+pick(visit,'s')+',c.amount_cents,c.payment_received from pm.visits s left join pm.charges c on s.id=c.visit_id where s.org_id=$1 and s.practitioner=$2',
   appointment_links:'select '+links+' from pm.appointment_links where org_id=$1 and practitioner=$2',
   intake_templates:'select tabs,updated_at from pm.form_drafts where org_id=$1 and $2::uuid=pm.actor()'
 }[table]
 const result=await query('with dest as (select to_jsonb(r) v from ('+view+') r) select exists((table staged except all table dest) union all (table dest except all table staged)) as mismatch')
 if(result.rows[0].mismatch)throw Error('verification')
}
export async function importWorkspace(source,target,input){
 const params=options.parse(input)
 const {sourceId,targetId,targetEmail,targetPractice,commit}=params
 const counts={}
 try{
  await source.query('begin isolation level repeatable read read only')
  await source.query('set local row_security=off')
  await target.query('begin')
  for(const conn of [source,target])await conn.query("set local time zone 'UTC'")
  await target.query("set local lock_timeout='5s'")
  if(!(await source.query('select 1 from public.app_access where doctor_user_id=$1',[sourceId])).rows.length)throw Error('source')
  await target.query('lock table pm.members,pm.invitations,pm.patients,pm.visits,pm.appointment_links,pm.form_drafts in share row exclusive mode')
  const valid=await target.query(
    "select 1 from auth.users u join pm.members m on m.id=u.id join pm.practices p on p.id=m.org_id and p.founder=m.id where u.id=$1 and lower(u.email)=lower($2) and p.id=$3 and m.job='admin' and not m.suspended "+
    "and u.email_confirmed_at is not null and u.deleted_at is null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()) "+
    "and not exists (select from pm.members where org_id=$3 and id<>$1) and not exists(select from pm.invitations where org_id=$3) for update of u,m,p",
    [targetId,targetEmail,targetPractice])
  if(!valid.rows.length)throw Error('target')
  await target.query("select set_config('pm.actor',$1,true)",[targetId])
  await target.query('create temporary table staged(v jsonb not null) on commit drop')
  for(const [table,names] of Object.entries(fields)){
   const dest={patients:'patients',sessions:'visits',appointment_links:'appointment_links',intake_templates:'form_drafts'}[table]
   if((await target.query('select 1 from pm.'+dest+' where org_id=$1 limit 1',[targetPractice])).rows.length)throw Error('occupied')
   const cols=await source.query("select column_name as name from information_schema.columns where table_schema='public' and table_name=$1",[table])
   if(cols.rows.map(c=>c.name).sort().join(',')!==('owner_id,'+names).split(',').sort().join(','))throw Error('schema mismatch')
   if((await source.query('select 1 from public.'+table+' where owner_id is distinct from $1 limit 1',[sourceId])).rows.length)throw Error('mixed source')
   const sort=table==='appointment_links'?'calendar_id,event_id':table==='intake_templates'?'owner_id':'id'
   await target.query('truncate table staged')
   let count=0
   for(;;){
     const {rows}=await source.query("select (to_jsonb(r)-'owner_id')::text as item from public."+table+" r where owner_id=$1 order by "+sort+" limit 100 offset $2",[sourceId,count])
     if(!rows.length)break
     await target.query('insert into staged select value from jsonb_array_elements($1::jsonb)',['['+rows.map(r=>r.item).join(',')+']'])
     count+=rows.length
   }
   await copy(target,table,params)
   counts[table]=count
  }
  await source.query('rollback')
  await target.query(commit?'commit':'rollback')
  return counts
 }catch(error){
  await Promise.allSettled([source.query('rollback'),target.query('rollback')])
  throw error
 }
}
function client(value,ca){
 const url=new URL(value)
 if(!['postgres:','postgresql:'].includes(url.protocol)||url.search||url.hash)throw Error('url')
 return new pg.Client({connectionString:value,ssl:['localhost','127.0.0.1'].includes(url.hostname)?false:{rejectUnauthorized:true,...(ca?{ca}:{})},connectionTimeoutMillis:10000})
}
async function main(){
 const env=process.env
 const source=client(env.LEGACY_DATABASE_URL,env.LEGACY_DATABASE_CA)
 const target=client(env.DATABASE_URL,env.DATABASE_CA)
 const commit=process.argv.includes('--commit')
 try{
  await source.connect()
  await target.connect()
  const counts=await importWorkspace(source,target,{sourceId:env.LEGACY_DOCTOR_ID,targetId:env.DESTINATION_USER_ID,targetEmail:env.DESTINATION_EMAIL,targetPractice:env.DESTINATION_PRACTICE_ID,commit})
  console.log(commit?'Committed verified counts':'Dry run rolled back. Verified counts',counts)
 }finally{await Promise.allSettled([source.end(),target.end()])}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{
 console.error('Import stopped', ['source','target','occupied','schema mismatch','mixed source','verification','url'].includes(e.message)?e.message:'Check credentials, identity, schema and permissions.')
 process.exitCode=1
})
