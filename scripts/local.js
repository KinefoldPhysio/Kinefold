import {existsSync,readFileSync} from 'node:fs'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {createServer} from 'vite'
import {localDB} from './local-db.js'
import {localAuth} from './local-auth.js'
import {createApp} from '../server/app.js'
if(process.env.NODE_ENV==='production')throw Error('Sandbox is for synthetic local testing only.')
const testing=process.argv.includes('--test')
const device=process.argv.includes('--device')
const preview=testing||device
const port=testing?4191:device?5189:5187
if(!preview)await mkdir('private',{recursive:true})
const database=await localDB(preview?undefined:resolve('private/clinic-local'))
const origin='http://127.0.0.1:'+port
const source=!device&&existsSync('private/reviewed-template.json')?{
  available:()=>true,load:()=>JSON.parse(readFileSync('private/reviewed-template.json','utf8'))
}:null
const google=testing?(await import('../tests/clinic/google-fake.js')).fakeGoogle(origin+'/api/calendar/callback').client:null
const app=createApp({source,database,google,...localAuth(database),origin,publicApiUrl:origin,debug:true,limit:testing?10000:400,distPath:preview?resolve('artifacts/browser'):undefined})
const server=app.listen(port,'127.0.0.1')
const vite=preview?null:await createServer({mode:'sandbox',server:{middlewareMode:true,hmr:{server},fs:{deny:['.env','.env.*','**/private/**','**/artifacts/**','**/server/**','**/database/**','**/android/**','**/ios/**','**/.git/**','*.pem','*.key']}}})
if(vite)app.use(vite.middlewares)
console.log('Local Physio Manager • Synthetic data only • '+origin)
async function shutdown(){
 server.close()
 await vite?.close()
 await database.close()
 process.exit(0)
}
process.on('message',message=>{if(message==='shutdown')void shutdown()})
process.on('SIGTERM',shutdown)
process.on('SIGINT',shutdown)
