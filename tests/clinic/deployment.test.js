import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import request from 'supertest'
import {serverConfig} from '../../server/deployment.js'
import {clientConfig} from '../../config/public.js'
import {hasPrivateConfig} from '../../scripts/private-config.js'
import {createApp} from '../../server/app.js'

const publishable='sb_publishable_'+randomBytes(24).toString('base64url')
const settings={
 NODE_ENV:'production',
 APP_URL:'https://example.test/',
 API_PUBLIC_URL:'https://example.test',
 SUPABASE_URL:'https://identity.example.test',
 SUPABASE_PUBLISHABLE_KEY:publishable,
 DATABASE_URL:'postgresql://clinic_api:'+randomBytes(24).toString('hex')+'@db.example.test/clinic?sslmode=require'
}

test('public build and server settings reject missing credentials, unsafe origins, open proxy trust and unintended privileged connections',()=>{
 const release=serverConfig(settings)
 assert.equal(release.origin,'https://example.test')
 assert.equal(release.trustProxy,false)
 assert.equal(release.configured,true)
 assert.equal(serverConfig({...settings,TRUST_PROXY_HOPS:'1'}).trustProxy,1)
 assert.equal(serverConfig({}).host,'127.0.0.1')
 assert.equal(serverConfig({}).configured,false)
 assert.equal(release.databaseUrl.includes('?'),false)
 assert.throws(()=>serverConfig({NODE_ENV:'production'}))
 for(const invalid of [
   {SUPABASE_URL:''},{SUPABASE_PUBLISHABLE_KEY:''},{DATABASE_URL:''},
   {SUPABASE_PUBLISHABLE_KEY:'sb_secret_'+randomBytes(24).toString('base64url')},
   {DATABASE_URL:settings.DATABASE_URL.replace('clinic_api','postgres')},
   {DATABASE_URL:settings.DATABASE_URL.replace('db.example.test','127.0.0.1')},
   {DATABASE_URL:settings.DATABASE_URL+'&host=other.test'},
   {APP_URL:'https://example.test/app'},{API_PUBLIC_URL:'http://example.test'},
   {SUPABASE_URL:'https://user:password@example.test'},
   {APP_URL:'https://localhost'},{PORT:'NaN'},{TRUST_PROXY_HOPS:'true'},{TRUST_PROXY_HOPS:'-1'},
   {TWILIO_ENABLED:'yes'},{GOOGLE_CLIENT_SECRET:'missing-other-fields'},
   {CLINIC_TEMPLATE_FILE:'public/index.html'},{CLINIC_TEMPLATE_ORG_ID:'unknown'},
   {VITE_SUPABASE_URL:'https://wrong.test'}
 ])assert.throws(()=>serverConfig({...settings,...invalid}))
 assert.throws(()=>clientConfig(settings,{mobile:true}))
 assert.throws(()=>clientConfig({...settings,VITE_API_URL:settings.SUPABASE_URL},{mobile:true}))
 assert.throws(()=>clientConfig({}, {required:true}))
 const mobile=clientConfig({...settings,VITE_API_URL:'https://example.test/'},{mobile:true})
 assert.equal(mobile.apiUrl,'https://example.test')
 assert.deepEqual(clientConfig(settings,{sandbox:true}),{supabaseUrl:'',publishableKey:'',apiUrl:''})
 assert.equal(hasPrivateConfig(JSON.stringify(mobile)),false)
 for(const marker of ['sb_secret_','-----BEGIN PRIVATE KEY-----','DATABASE_URL','/api/local/','pm-sandbox'])assert.equal(hasPrivateConfig(marker),true)
})

test('liveness and readiness are distinct and origins, caching and private errors stay bounded',async()=>{
 const opts={origin:settings.API_PUBLIC_URL,supabaseUrl:settings.SUPABASE_URL,publicApiUrl:settings.API_PUBLIC_URL}
 const missing=createApp(opts)
 await request(missing).get('/api/health').expect(200,{status:'ok',configured:false})
 await request(missing).get('/api/ready').expect(503,{status:'unavailable'})
 let working=true
 const app=createApp({...opts,database:{},verify:async()=>{},ready:async()=>{if(!working)throw Error('private reason')}})
 await request(app).get('/api/ready').expect(200,{status:'ready'}).expect('Cache-Control','no-store')
 working=false
 await request(app).get('/api/ready').expect(503,{status:'unavailable'})
 for(const origin of [opts.origin,'capacitor://localhost','https://localhost']){
  const result=await request(app).options('/api/access').set('Origin',origin).set('Access-Control-Request-Method','GET').expect(204)
  assert.equal(result.headers['access-control-allow-origin'],origin)
 }
 const {headers}=await request(app).get('/api/health').set('Origin','https://outside.example.test')
 assert.equal(headers['access-control-allow-origin'],undefined)
 assert.match(headers['content-security-policy'],/connect-src 'self' https:\/\/identity\.example\.test(?:;|$)/)
 assert.match(headers['content-security-policy'],/frame-ancestors 'none'/)
 assert.equal(headers['referrer-policy'],'no-referrer')
})
