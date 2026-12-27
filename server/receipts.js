import {createHash} from 'node:crypto'
import {z} from 'zod'
import {conflict} from './db.js'

// Only these operations can opt into acknowledgement replay. The allowlist
// also fixes the table identifiers used in SQL. The handler has already passed
// its role check and the replay read still runs with the caller's RLS.
const tables=new Map([
 ['/patients','patients'],['/patients/:id','patients'],
 ['/visits','visits'],['/visits/:id','visits'],
 ['/appointments','appointments'],['/appointments/:id','appointments'],
 ['/payments','charges'],['/payments/:id','charges'],
 ['/costs','expenses'],['/costs/:id','expenses'],
 ['/cost-schedules','cost_rules'],['/cost-schedules/:id','cost_rules'],
 ['/stock','stock_items'],['/stock/:id','stock_items'],['/stock/:id/moves','stock_items'],
 ['/inbox/:id','conversations'],['/appointments/:id/request','change_requests']
])
const key=z.uuid()
export async function runSubmission({db,req},path,handler){
 const provided=req.get('Idempotency-Key')
 const table=tables.get(path)
 if(!provided||!table||!['POST','PUT','PATCH'].includes(req.method))return handler()
 const id=key.parse(provided)
 const checksum=createHash('sha256').update(JSON.stringify([id,req.method,req.path,req.body])).digest('hex')
 // A second request with the same key waits until the first commits or rolls back.
 await db.query("select pg_advisory_xact_lock(hashtextextended(pm.actor()::text||$1,0))",[id])
 const receipt=await db.first('select checksum,targets from save_receipts where id=$1 and actor=pm.actor() and org_id=pm.org()',[id])
 if(receipt){
   if(receipt.checksum!==checksum)conflict('An earlier version was saved. Reopen it before making more changes.')
   const fields=table==='appointments'?'id, starts_at':table==='conversations'?'patient_id as id':'id'
   const column=table==='conversations'?'patient_id':'id'
   const rows=await db.rows('select '+fields+' from '+table+' where '+column+'=any($1::uuid[]) order by array_position($1::uuid[],'+column+')',[receipt.targets])
   if(rows.length!==receipt.targets.length)conflict('This change was saved, but the record is no longer available. Refresh the workspace.')
   // The UI reopens current data, never an expired response payload.
   return path==='/appointments'&&req.method==='POST'?rows:rows[0]
 }
 const data=await handler()
 const targets=table==='conversations'?[req.params.id]:(Array.isArray(data)?data:[data]).map(row=>row.id)
 await db.query('insert into save_receipts(org_id,actor,id,checksum,targets) values(pm.org(),pm.actor(),$1,$2,$3)',[id,checksum,targets])
 return data
}

export async function expireReceipts(database){
 await database.worker(db=>db.query("delete from save_receipts where submitted_at < now()-interval '48 hours'"))
}
