import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto'
import {promisify} from 'node:util'
import {z} from 'zod'
import {rateLimit} from 'express-rate-limit'
import {HttpError} from '../server/errors.js'
const derive=promisify(scrypt)
const hash=value=>createHash('sha256').update(value).digest('hex')
const credentials=z.strictObject({email:z.email().max(254).toLowerCase(),password:z.string().min(12).max(256)})
// Test-only accounts. No local route is registered by server/index.js.
export function localAuth(db){
 const sessions=new Map()
 async function verify(token){
   const item=sessions.get(hash(token))
   if(!item||item.expiry<Date.now())throw new HttpError(401,'Sign in again.')
   return item.user
 }
 function publicRoutes(app){
   app.post('/api/local/logout',(req,res)=>{sessions.delete(hash((req.get('authorization')||'').slice(7)));res.sendStatus(204)})
   app.post('/api/local/:mode',rateLimit({limit:40,windowMs:60000,message:{error:'Wait before trying again.'}}),async(req,res)=>{
     const {email,password}=credentials.parse(req.body)
     const create=req.params.mode==='register'
     let user=await db.worker(c=>c.first('select * from sandbox where email=$1',[email]))
     const salt=(!create&&user?.salt)||randomBytes(16).toString('hex')
     const key=await derive(password,salt,64)
     if(create)user=await db.worker(c=>c.need('insert into sandbox(email,salt,proof) values($1,$2,$3) returning id,email',[email,salt,key.toString('hex')]))
     else if(!user||!timingSafeEqual(key,Buffer.from(user.proof,'hex')))throw new HttpError(401,'Check your email and password.')
     const token=randomBytes(32).toString('base64url')
     const identity={email:user.email,id:user.id}
     sessions.set(hash(token),{user:identity,expiry:Date.now()+8*3600000})
     res.json({user:identity,access_token:token})
   })
 }
 return {verify,publicRoutes}
}
