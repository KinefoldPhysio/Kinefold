import {existsSync,readFileSync} from 'node:fs'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {once} from 'node:events'
import {localDB} from './local-db.js'
import {localAuth} from './local-auth.js'
import {createApp} from '../server/app.js'
if(process.env.NODE_ENV==='production')throw Error('Sandbox is for synthetic local testing only.')
const testing=process.argv.includes('--test')
const device=process.argv.includes('--device')
const preview=testing||device
const probe=process.env.PM_LOCAL_PROBE
if(probe&&(!process.connected||!/^local-smoke-[a-zA-Z0-9]+$/.test(probe)))throw Error('Invalid local test directory.')
const port=testing?4191:device?5189:probe?5188:5187
// A clinician reviewing the sandbox should not lose assets during automated tests.
const distPath=resolve(preview||probe?'artifacts/browser':'artifacts/review')
if(!existsSync(resolve(distPath,'index.html')))throw Error('Build the review client with npm run local or the test client with npm run build:sandbox.')
if(!preview)await mkdir('private',{recursive:true})
const database=await localDB(preview?undefined:probe?resolve('artifacts',probe,'store'):resolve('private/clinic-local'))
const origin='http://127.0.0.1:'+port
const source=!device&&existsSync('private/reviewed-template.json')?{
  available:()=>true,load:()=>JSON.parse(readFileSync('private/reviewed-template.json','utf8'))
}:null
const google=testing?(await import('../tests/clinic/google-fake.js')).fakeGoogle(origin+'/api/calendar/callback').client:null
const app=createApp({source,database,google,thumbnailRequest:testing?async()=>new Response(null,{status:503}):undefined,...localAuth(database),origin,publicApiUrl:origin,debug:true,limit:testing?10000:400,distPath})
const server=app.listen(port,'127.0.0.1')
await once(server,'listening')
console.log('Local Kinefold, synthetic data only, '+origin)
let closing=false
async function shutdown(){
 if(closing)return
 closing=true
 await new Promise(resolve=>server.close(resolve))
 await database.close()
 process.exit(0)
}
process.on('message',message=>{if(message==='shutdown')void shutdown()})
process.on('SIGTERM',shutdown)
process.on('SIGINT',shutdown)
