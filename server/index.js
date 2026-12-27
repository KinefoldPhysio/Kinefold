import {whatsappConfig,startDelivery} from './whatsapp.js'
import {googleClient} from './google-client.js'
import {syncQueue} from './google-sync.js'
import dotenv from 'dotenv'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import {createApp} from './app.js'
import {postgres} from './db.js'
import {supabaseIdentity} from './identity.js'
import {serverConfig} from './deployment.js'
import {expireReceipts} from './receipts.js'
import {verifyDatabase} from './readiness.js'
import {createClinicalAssistant} from './clinical-assistant.js'
dotenv.config({path:'.env.server',quiet:true})
const env=process.env
const urls=serverConfig(env)
const {configured,supabaseUrl,publishableKey,databaseUrl,encryptionKey,trustProxy,host}=urls
const database=configured?postgres(databaseUrl,env.PG_CA_FILE&&readFileSync(env.PG_CA_FILE,'utf8')):null
if(database) {
 try{await verifyDatabase(database)}
 catch{
   await database.close()
   throw Error('Clinic database verification failed. Check TLS, the server login, session verification, RLS and schema release in README.md.')
 }
}
const verify=configured?supabaseIdentity({supabaseUrl,publishableKey,database}):null
const google=googleClient({googleClientId:env.GOOGLE_CLIENT_ID,googleClientSecret:env.GOOGLE_CLIENT_SECRET,encryptionKey,callbackUrl:urls.callbackUrl})
const transport=whatsappConfig(env,urls.publicApiUrl)
const app=createApp({
 transport,
 google,
 origin:urls.origin,publicApiUrl:urls.publicApiUrl,supabaseUrl,database,verify,
 ready:database?()=>verifyDatabase(database):null,
 source:env.CLINIC_TEMPLATE_ORG_ID&&env.CLINIC_TEMPLATE_FILE?{
   available:me=>me.org_id===env.CLINIC_TEMPLATE_ORG_ID,
   load:()=>JSON.parse(readFileSync(env.CLINIC_TEMPLATE_FILE,'utf8'))
 }:null,
 clinicalAssistant:env.GEMINI_API_KEY?createClinicalAssistant({key:env.GEMINI_API_KEY,model:env.GEMINI_MODEL||undefined,fallbackModels:env.GEMINI_FALLBACK_MODELS?.split(',')}):null,
 distPath:fileURLToPath(new URL('../dist',import.meta.url)),
 trustProxy
})
const server=app.listen(urls.port,host,()=>console.log('Physio Manager listening on port '+urls.port+(configured?'':' (unconfigured)')))
const stopDelivery=startDelivery(database,transport)
const cleanReceipts=()=>expireReceipts(database).catch(()=>console.warn('receipt_cleanup_interrupted'))
if(database)void cleanReceipts()
const cleanup=database&&setInterval(cleanReceipts,3600000)
let syncing=false
const interval=google.configured&&database&&setInterval(async()=>{
 if(syncing)return
 syncing=true
 try{await syncQueue(database,google)}catch{console.warn('calendar_sync_interrupted')}finally{syncing=false}
},60000)
function stop(){stopDelivery();clearInterval(interval);clearInterval(cleanup);server.close(async()=>{await database?.close();process.exit(0)});setTimeout(()=>process.exit(1),10000).unref()}
process.on('SIGINT',stop)
process.on('SIGTERM',stop)
