// Local protocol double for a single synthetic account. No provider credentials,
// externally delivered messages, cryptographic validation or production routes.
import {randomUUID,randomInt,randomBytes} from 'node:crypto'
import {Router} from 'express'
import {PGlite} from '@electric-sql/pglite'
import {database} from '../../server/db.js'
import {setupSql} from '../../scripts/schema.js'

export async function authFixture(){
 const p=new PGlite()
 await p.waitReady
 await p.exec('create schema auth;create table auth.sessions(id uuid primary key,user_id uuid not null);')
 await p.exec(setupSql)
 const db=database(fn=>p.transaction(fn),()=>p.close())
 const user={id:randomUUID(),aud:'authenticated',role:'authenticated',email:'',factors:[],app_metadata:{provider:'email'},user_metadata:{}}
 const key='sb_publishable_'+randomBytes(28).toString('base64url')
 const tokens=new Map()
 const emailCode=String(randomInt(100000,999999)),factorCode=String(randomInt(100000,999999))
 const router=Router()
 let password,last,challenge
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
 /** @param {string} [aal] @param {string} [sessionId] */
 const issue=async(aal='aal1',sessionId=randomUUID())=>{
   const exp=Math.floor(Date.now()/1000)+3600
   const token=[encode({alg:'TEST',typ:'JWT'}),encode({aal,sub:user.id,role:user.role,exp,session_id:sessionId}),randomBytes(22).toString('base64url')].join('.')
   await p.query('insert into auth.sessions values($1,$2) on conflict do nothing',[sessionId,user.id])
   const refresh=randomUUID()
   tokens.set(token,{aal,sessionId,refresh})
   last=token
   return {access_token:token,refresh_token:refresh,expires_in:3600,expires_at:exp,token_type:'bearer',user}
 }
 const deny=res=>res.status(400).json({code:'invalid_request',msg:'Test provider rejected the request'})
 const factorNeeded=()=>user.factors.some(f=>f.status==='verified')
 router.use((req,res,next)=>{if(req.get('apikey')!==key)return deny(res);next()})
 router.post('/signup',(req,res)=>{
   if(user.email)return deny(res)
   user.email=req.body.email
   password=req.body.password
   res.json(user)
 })
 router.post('/verify',async(req,res)=>{
   if(req.body.email!==user.email||req.body.token!==emailCode||!['email','recovery'].includes(req.body.type))return deny(res)
   user.email_confirmed_at=new Date().toISOString()
   res.json(await issue())
 })
 for(const path of ['/resend','/recover'])router.post(path,(_req,res)=>res.json({}))
 router.post('/token',async(req,res)=>{
   if(req.query.grant_type==='refresh_token'){
     const info=[...tokens.values()].find(t=>t.refresh===req.body.refresh_token)
     if(!info)return deny(res)
     return res.json(await issue(factorNeeded()?info.aal:'aal1',info.sessionId))
   }
   if(req.query.grant_type!=='password'||!user.email_confirmed_at||req.body.password!==password||req.body.email!==user.email)return deny(res)
   res.json(await issue())
 })
 router.use((req,res,next)=>{
   req.testSession=tokens.get(req.get('Authorization')?.slice(7))
   if(!req.testSession)return res.status(401).json({code:'bad_jwt',msg:'Unknown test token'})
   next()
 })
 // Even a previously issued token is recognized here. Express must independently
 // check auth.sessions for an active row before releasing a record.
 router.get('/user',(_req,res)=>res.json(user))
 router.put('/user',(req,res)=>{
   if(factorNeeded()&&req.testSession.aal!=='aal2')return deny(res)
   if(!req.body.password)return deny(res)
   password=req.body.password
   res.json(user)
 })
 router.post('/logout',async(req,res)=>{
   if(req.query.scope==='local')await p.query('delete from auth.sessions where id=$1',[req.testSession.sessionId])
   else await p.query('delete from auth.sessions')
   res.sendStatus(204)
 })
 router.post('/factors',(req,res)=>{
   if(req.body.factor_type!=='totp')return deny(res)
   const factor={id:randomUUID(),factor_type:'totp',status:'unverified'}
   user.factors.push(factor)
   res.json({id:factor.id,type:'totp',totp:{secret:'Synthetic key',qr_code:'<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="gray"/></svg>'}})
 })
 router.post('/factors/:factor/challenge',(req,res)=>{
   challenge={id:randomUUID(),type:'totp',factor:req.params.factor}
   res.json(challenge)
 })
 router.post('/factors/:factor/verify',async(req,res)=>{
   const factor=user.factors.find(f=>f.id===req.params.factor)
   if(!factor||factor.id!==challenge?.factor||req.body.challenge_id!==challenge.id||req.body.code!==factorCode)return deny(res)
   challenge=null
   factor.status='verified'
   res.json(await issue('aal2',req.testSession.sessionId))
 })
 router.delete('/factors/:factor',(req,res)=>{
   if(factorNeeded()&&req.testSession.aal!=='aal2')return deny(res)
   user.factors=user.factors.filter(f=>f.id!==req.params.factor)
   res.json({id:req.params.factor})
 })
 return {router,db,key,emailCode,factorCode,latest:()=>last,revoke:()=>p.query('delete from auth.sessions')}
}
