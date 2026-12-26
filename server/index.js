import {whatsappConfig,startDelivery} from './whatsapp.js'
import {googleClient} from './google-client.js'
import {syncQueue} from './google-sync.js'
import dotenv from 'dotenv'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import {createApp} from './app.js'
import {postgres} from './db.js'
import {supabaseIdentity} from './identity.js'
import {resolvePublicUrls} from './config.js'
import {createClinicalAssistant} from './clinical-assistant.js'
dotenv.config({path:'.env.server',quiet:true})
const env=process.env
const urls=resolvePublicUrls(env)
const configured=Boolean(env.SUPABASE_URL&&env.SUPABASE_PUBLISHABLE_KEY&&env.DATABASE_URL)
const database=configured?postgres(env.DATABASE_URL,env.PG_CA_FILE&&readFileSync(env.PG_CA_FILE,'utf8')):null
const verify=configured?supabaseIdentity({supabaseUrl:env.SUPABASE_URL,publishableKey:env.SUPABASE_PUBLISHABLE_KEY}):null
const google=googleClient({googleClientId:env.GOOGLE_CLIENT_ID,googleClientSecret:env.GOOGLE_CLIENT_SECRET,encryptionKey:env.GOOGLE_TOKEN_ENCRYPTION_KEY||env.TOKEN_ENCRYPTION_KEY,callbackUrl:urls.callbackUrl})
const transport=whatsappConfig(env,urls.publicApiUrl)
const app=createApp({
 transport,
 google,
 ...urls,database,verify,
 source:env.CLINIC_TEMPLATE_ORG_ID&&env.CLINIC_TEMPLATE_FILE?{
   available:me=>me.org_id===env.CLINIC_TEMPLATE_ORG_ID,
   load:()=>JSON.parse(readFileSync(env.CLINIC_TEMPLATE_FILE,'utf8'))
 }:null,
 clinicalAssistant:env.GEMINI_API_KEY?createClinicalAssistant({key:env.GEMINI_API_KEY,model:env.GEMINI_MODEL||undefined,fallbackModels:env.GEMINI_FALLBACK_MODELS?.split(',')}):null,
 distPath:fileURLToPath(new URL('../dist',import.meta.url)),
 trustProxy:env.TRUST_PROXY_HOPS?Number(env.TRUST_PROXY_HOPS):false
})
const server=app.listen(urls.port,env.HOST||'0.0.0.0',()=>console.log('Physio Manager listening on port '+urls.port+(configured?'':' (unconfigured)')))
const stopDelivery=startDelivery(database,transport)
let syncing=false
const interval=google.configured&&database&&setInterval(async()=>{
 if(syncing)return
 syncing=true
 try{await syncQueue(database,google)}catch{console.warn('calendar_sync_interrupted')}finally{syncing=false}
},60000)
function stop(){stopDelivery();clearInterval(interval);server.close(async()=>{await database?.close();process.exit(0)});setTimeout(()=>process.exit(1),10000).unref()}
process.on('SIGINT',stop)
process.on('SIGTERM',stop)
