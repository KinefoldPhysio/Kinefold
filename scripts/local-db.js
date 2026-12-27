import {PGlite} from '@electric-sql/pglite'
import {database} from '../server/db.js'
import {upgradeSql,setupSql} from './schema.js'

// Local, disposable PostgreSQL. No cloud provider or production credentials.
export async function localDB(path) {
 const p=new PGlite({dataDir:path,parsers:{1082:s=>s,1184:s=>new Date(s).toISOString()}})
 await p.waitReady
 try{
 if(!(await p.query("select to_regclass('pm.versions') as version")).rows[0].version) await p.exec(setupSql)
 else {
   const {rows}=await p.query('select name from pm.versions order by name')
   const sql=upgradeSql(rows.map(row=>row.name))
   if(sql)await p.exec(sql)
 }
 }catch(error){await p.close();throw error}
 await p.exec('create table if not exists pm.sandbox(id uuid primary key default gen_random_uuid(),email text unique,proof text,salt text);grant select,insert on pm.sandbox to pm_worker;')
 return database(fn=>p.transaction(fn),()=>p.close())
}
