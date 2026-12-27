// Repeatable transfer-size check, isolated in PGlite. No credentials or exported data.
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {fixture} from '../tests/clinic/fixture.js'

const f=await fixture()
try {
 const owner=await f.practice('measurement')
 const first=await owner.as(async db=>{
   await db.query("insert into patients(org_id,practitioner,name) select pm.org(), pm.actor(), 'Test '||n from generate_series(1,200) as n")
   await db.query("insert into charts(id,org_id,condition,symptoms,history) select id,org_id,'Test area',repeat('Synthetic detail ',20),repeat('Test history ',15) from patients")
   await db.query("insert into visits(patient_id,org_id,practitioner,session_date,symptoms,assessment,treatment,progress,plan) select p.id,p.org_id,pm.actor(),current_date-n,repeat('Test description ',5),repeat('Test assessment ',6),repeat('Example ',15),repeat('Test response ',4),'Synthetic' from patients p cross join generate_series(1,10) as n")
   return db.need('select id from patients limit 1')
 })
 const sizes={}
 for(const [mode,path] of Object.entries({default:'records',roster:'records?view=roster',directory:'records?view=directory',visits:'records?view=visits',chart:'records?view=chart&patient='+first.id})){
  const samples=[]
  for(let n=0;n<4;n++){
   const start=performance.now()
   const {text}=await owner.get(path).expect(200)
   sizes[mode]=Buffer.byteLength(text)
   if(n)samples.push(performance.now()-start)
  }
  console.log(mode,sizes[mode]+' raw JSON bytes',Math.round(samples.sort((a,b)=>a-b)[1])+' ms median after warm-up')
 }
 assert.equal(sizes.default,sizes.roster)
 assert(sizes.chart<25000)
 assert(sizes.directory<125000)
 assert(sizes.visits<600000)
}finally{await f.close()}
