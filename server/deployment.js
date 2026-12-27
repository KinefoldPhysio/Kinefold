import {resolvePublicUrls} from './config.js'
import {clientConfig} from '../config/public.js'
import {isAbsolute,resolve,relative,sep} from 'node:path'
import {existsSync,realpathSync} from 'node:fs'

const forbiddenLogin=/^(postgres|supabase_admin|service_role|pm_worker|pm_runtime|anon|authenticated)([.]|$)/i
export function connectionUrl(raw,{hosted=false}={}){
 let url
 try{url=new URL(raw)}catch{throw Error('DATABASE_URL must be a valid PostgreSQL connection string.')}
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
 if(!['postgres:','postgresql:'].includes(url.protocol)||!url.hostname||!url.username||!url.password||
   !/^\/[^/]+$/.test(url.pathname)||url.hash||hosted&&local)
    throw Error('Use a full PostgreSQL URL with a server-only login and database name.')
 if(forbiddenLogin.test(decodeURIComponent(url.username)))throw Error('Use a dedicated restricted clinic login in DATABASE_URL.')
 // pg URL parameters can override the host or the TLS options. Ignore any
 // proposed TLS mode and allow no other connection-string overrides.
 for(const key of url.searchParams.keys())if(key!=='sslmode')throw Error('Remove query parameters from DATABASE_URL.')
 url.search=''
 return url.toString()
}
function checkFile(name,file){
 if(!existsSync(file))throw Error(name+' is missing.')
 const value=realpathSync(file)
 for(const dir of ['public','dist','android','ios','src']){
   const path=relative(resolve(dir),value)
   if(!isAbsolute(path)&&!path.startsWith('..'+sep))throw Error(name+' must be outside public and application directories.')
 }
}
export function serverConfig(env) {
 const hosted=['production','preview'].includes(env.NODE_ENV)
 const urls=resolvePublicUrls(env)
 const required=['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','DATABASE_URL']
 const any=required.some(k=>env[k])
 if(hosted||any){
   const missing=required.filter(k=>!env[k]?.trim())
   if(missing.length)throw Error('Missing server settings: '+missing.join(', '))
 }
 const configured=Boolean(any)
 const {supabaseUrl,publishableKey}=configured?clientConfig(env,{required:true,local:!hosted}):{}
 const trustProxy=env.TRUST_PROXY_HOPS?Number(env.TRUST_PROXY_HOPS):false
 if(trustProxy!==false&&(!Number.isInteger(trustProxy)||trustProxy<0||trustProxy>10))throw Error('TRUST_PROXY_HOPS must be a known proxy hop count between 0 and 10.')
 const encryptionKey=env.GOOGLE_TOKEN_ENCRYPTION_KEY||env.TOKEN_ENCRYPTION_KEY
 if([env.GOOGLE_CLIENT_ID,env.GOOGLE_CLIENT_SECRET,encryptionKey].some(Boolean)&&
   !(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET&&/^[A-Za-z0-9+/]{43}=$/.test(encryptionKey||'')&&Buffer.from(encryptionKey,'base64').length===32))
   throw Error('Complete the Google OAuth settings including a separate 32-byte base64 token encryption key, or leave all three unset.')
 if(env.TWILIO_ENABLED&&!['true','false'].includes(env.TWILIO_ENABLED))throw Error('TWILIO_ENABLED must be true or false.')
 if(env.PG_CA_FILE)checkFile('PG_CA_FILE',env.PG_CA_FILE)
 if(env.CLINIC_TEMPLATE_ORG_ID||env.CLINIC_TEMPLATE_FILE){
   if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(env.CLINIC_TEMPLATE_ORG_ID||'')||!env.CLINIC_TEMPLATE_FILE)
     throw Error('Configure a single CLINIC_TEMPLATE_ORG_ID and its private CLINIC_TEMPLATE_FILE together.')
   checkFile('CLINIC_TEMPLATE_FILE',env.CLINIC_TEMPLATE_FILE)
 }
 return {...urls,configured,supabaseUrl,publishableKey,trustProxy,encryptionKey,
    databaseUrl:configured?connectionUrl(env.DATABASE_URL,{hosted}):undefined,
    host:env.HOST||(hosted?'0.0.0.0':'127.0.0.1')}
}
