import pg from 'pg'
import {HttpError} from './errors.js'
const {Pool}=pg
// Return date-only fields exactly as entered, including around daylight savings.
pg.types.setTypeParser(1082, value=>value)
pg.types.setTypeParser(1184, value=>new Date(value).toISOString())
function methods(c) {
 const rows=async(sql,args=[]) => (await c.query(sql,args)).rows
 const first=async(...args)=>(await rows(...args))[0]??null
 const need=async(...args)=>{
   const row=await first(...args)
   if(!row) throw new HttpError(404,'This item is unavailable. Refresh and try again.')
   return row
 }
 return {rows,first,need,query:c.query.bind(c)}
}
export function database(transaction,close) {
 function run(role,actor,work) {
   return transaction(async c=>{
     const db=methods(c)
     await db.query('set local role '+role)
     await db.query('set local search_path = pg_catalog, pm')
     await db.query("select set_config('pm.actor',$1,true)",[actor || ''])
     return work(db)
   })
 }
 return {worker:(work,actor)=>run('pm_worker',actor,work),
   as:(actor,work)=>run('pm_runtime',actor,work),close}
}
export function postgres(connectionString,ca) {
 const url=new URL(connectionString)
 const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
 for (const param of ['ssl','sslmode','sslkey','sslcert','sslrootcert']) url.searchParams.delete(param)
 const pool = new Pool({connectionString:url.toString(),ssl:loopback?false:{rejectUnauthorized:true,...(ca?{ca}:{})},max:8,connectionTimeoutMillis:8000,idleTimeoutMillis:15000,statement_timeout:20000})
 pool.on('error',()=>console.warn('database_connection_interrupted'))
 return database(async fn=>{
   const c=await pool.connect()
   try{await c.query('begin');const result=await fn(c);await c.query('commit');return result}
   catch(error){await c.query('rollback').catch(()=>{});throw error}
   finally{c.release()}
 },()=>pool.end())
}
export function conflict(message='Another change was saved. Reopen the latest version and try again.') {
 throw new HttpError(409,message)
}
export async function changed(db,sql,values){
 const item=await db.first(sql,values)
 if(!item)conflict()
 return item
}
export function forbidden(message='You do not have permission for this action.') {
 throw new HttpError(403,message)
}
export const json=value=>JSON.stringify(value)
