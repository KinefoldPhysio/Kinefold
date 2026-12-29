import {activeSender} from './business-sender.js'
import {runSubmission} from './receipts.js'
import {sessionActive} from './readiness.js'
import {z} from 'zod'
import {createClient} from '@supabase/supabase-js'
import {HttpError} from './errors.js'
import {changed,conflict,forbidden,json} from './db.js'
import {permissions} from '../src/lib/roles.js'
import {rateLimit} from 'express-rate-limit'
export const id=z.uuid()
const name=z.string().trim().min(1).max(90)
const zone=z.string().max(80).refine(v=>{try {new Intl.DateTimeFormat('en',{timeZone:v});return true}catch{return false}})
const clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const hours=z.record(z.string().regex(/^[0-6]$/),z.tuple([clock,clock]).refine(([a,b])=>a<b))
// Match the exact database clock value. JSON Date round-trips lose microseconds.
const revision=z.string().regex(/^\d{1,20}$/)
const revisionSql='(extract(epoch from updated_at)*1000000)::bigint::text'
const practice=z.strictObject({revision,name,whatsapp_sender:z.string().regex(/^\+[1-9]\d{6,14}$/).optional(),address:z.string().trim().max(300),phone:z.string().trim().max(50),faq:z.string().trim().max(1200),partnership:z.string().trim().max(1000),reminders:z.boolean(),reminder_hours:z.int().min(1).max(168),zone,hours})
const role=z.enum(['admin','secretary','senior','junior'])
const invite=z.strictObject({email:z.email().max(254).toLowerCase(),job:z.enum([...role.options,'independent']),name,terms:z.enum(['fixed','percentage']).nullable().default(null),rate:z.int().min(0).max(100000000).nullable().default(null)}).refine(x=>x.job==='independent'?x.terms&&x.rate!=null&&(x.terms==='fixed'||x.rate<=10000):x.terms===null&&x.rate===null)
const memberSchema=z.strictObject({revision,name,job:role,suspended:z.boolean(),prescribe:z.boolean(),color:z.string().regex(/^#[a-fA-F0-9]{6}$/),availability:hours.nullable()})
export function supabaseIdentity({supabaseUrl,publishableKey,database}){
 const client=createClient(supabaseUrl,publishableKey,{
   auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
   global:{fetch:(url,init)=>fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(10000)})}
 })
 const denied=()=>new HttpError(401,'Your session expired. Sign in to continue.')
 const busy=()=>new HttpError(503,'Account verification is unavailable. Try again.')
 return async token=>{
   if(!token||token.length>14000||token.split('.').length!==3)throw denied()
   const {data,error}=await client.auth.getUser(token).catch(()=>{throw busy()})
   if(error&&(error.status>=500||!error.status||error.status===429))throw busy()
   const user=data?.user
   if(error||!user)throw denied()
   if(!user.email_confirmed_at||user.is_anonymous||!user.email||user.deleted_at||Date.parse(user.banned_until)>Date.now())
    forbidden('Verify your email address before opening the clinic.')
   // Only inspect the claims AFTER Supabase has verified this exact token.
   let claims
   try{claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'))}catch{throw denied()}
   if(claims?.sub!==user.id||!id.safeParse(claims.session_id).success||!id.safeParse(user.id).success||
      !Number.isFinite(claims.exp)||claims.exp*1000<=Date.now())throw denied()
   if(!await sessionActive(database,user.id,claims.session_id))throw denied()
   if(user.factors?.some(f=>f.status==='verified')&&claims.aal!=='aal2')
     throw new HttpError(428,'Verify your authenticator code before opening the clinic.')
   return {id:user.id,email:user.email.toLowerCase()}
 }
}
export function scope(database,actor,permission,fn){
 return database.as(actor,async db=>{
   const me=await db.first('select * from members where id=pm.actor()')
   if(!me)throw new HttpError(423,'Your access has changed. Sign in again or contact the clinic.')
   const rights=permissions(me)
   if(permission&&!rights[permission])forbidden()
   return fn(db,me,rights)
 })
}
export function routes(app,database) {
 const route=(method,path,permission,handler)=>app[method]('/api'+path,async(req,res)=>{
   const data=await scope(database,req.actor.id,permission,(db,me,rights)=>{
     const context={db,me,rights,req,params:req.params,body:req.body,query:req.query}
     return runSubmission(context,path,()=>handler(context))
   })
   if(data==null)res.status(204).end()
   else res.status(method==='post'?201:200).json(data)
 })
 return route
}
export async function practiceDetails(db){
 return db.need(`select id,name,zone,hours,address,phone,faq,reminders,reminder_hours,updated_at,founder,pm.partnership() as partnership,${revisionSql} as revision from practices where id=pm.org()`)
}
export function identityRoutes(app,database,route,transport=null){
 app.get('/api/access',async({actor},res)=>{
   const base=await database.worker(async db=>{
     const member=await db.first('select * from members where id=$1',[actor.id])
     if(member?.suspended)throw new HttpError(423,'Your access is suspended. Contact your administrator.')
     const invitations=await db.rows("select i.id,i.name,i.job,i.terms,i.rate,i.expires_at,p.name as clinic from invitations i join practices p on i.org_id=p.id where i.email=$1 and i.expires_at>now() and ($2::boolean=false or (i.job='independent' and i.org_id<>$3))",[actor.email,!!member,member?.org_id??null])
     const agreements=member?await db.rows('select a.id,a.name,a.terms,a.rate,a.started_at,a.practitioner,p.name as clinic from agreements a join practices p on p.id=a.org_id where a.ended_at is null and ((a.org_id=$1 and $2) or a.practitioner=$3)',[member.org_id,member.job==='admin',actor.id]):[]
     return {member,invitations,agreements}
   })
   if(!base.member)return res.json(base)
   const info=await scope(database,actor.id,null,async(db,me,rights)=>({
     member:me,practice:await practiceDetails(db),
     team:await db.rows(`select id,name,job,color,availability,prescribe,suspended,${revisionSql} as revision from members where not suspended or pm.admin() order by name,id`),
     outgoing:rights.admin?await db.rows('select * from invitations where expires_at>now() order by expires_at'):[]
   }))
   res.json({...base,...info})
 })
 async function provision(db,actor,label,person,timezone){
   const org=await db.need('insert into practices(founder,name,zone) values($1,$2,$3) returning id',[actor.id,label,timezone])
   return db.need("insert into members(id,org_id,job,name) values($1,$2,'admin',$3) returning *",[actor.id,org.id,person])
 }
 app.post('/api/practice',async({actor,body},res)=>{
   const data=z.strictObject({practice:name,name,zone}).parse(body)
   res.status(201).json(await database.worker(async db=>{
     if(await db.first('select 1 from members where id=$1',[actor.id])) conflict('Your account already has a practice.')
     return provision(db,actor,data.practice,data.name,data.zone)
   },actor.id))
 })
 app.post('/api/invitations/:id/respond',async({actor,body,params},res)=>{
   const {accept}=z.strictObject({accept:z.boolean()}).parse(body)
   await database.worker(async db=>{
     const inv=await db.need('delete from invitations where id=$1 and email=$2 and expires_at>now() returning *',[id.parse(params.id),actor.email])
     if(!accept)return
     const member=await db.first('select * from members where id=$1 for update',[actor.id])
     if(member?.suspended) forbidden()
     if(inv.job==='independent'){
       if(member && (member.job!=='admin'||member.org_id===inv.org_id||!(await db.first('select 1 from practices where id=$1 and founder=$2',[member.org_id,actor.id])))) forbidden()
       if(!member) await provision(db,actor,inv.name,inv.name,(await db.need('select zone from practices where id=$1',[inv.org_id])).zone)
       await db.query('insert into agreements(org_id,practitioner,name,terms,rate) values($1,$2,$3,$4,$5)',[inv.org_id,actor.id,inv.name,inv.terms,inv.rate])
     }else{
       if(member) conflict('Use a separate clinic account to keep your existing practice private.')
       const colors=['#7751ab','#2a68a1','#b45527','#216f76','#8c496c']
       const n=(await db.need('select count(*)::int as n from members where org_id=$1',[inv.org_id])).n
       await db.query('insert into members(id,org_id,job,name,color) values($1,$2,$3,$4,$5)',[actor.id,inv.org_id,inv.job,inv.name,colors[(n-1)%colors.length]])
     }
   },actor.id)
   res.sendStatus(204)
 })
 route('put','/practice','admin',async({db,body,me})=>{
   const p=practice.parse(body)
   if(p.whatsapp_sender&&!activeSender(transport,me.org_id,p.whatsapp_sender))
     throw new HttpError(400,'Choose an approved WhatsApp number for this clinic.')
   await changed(db,`update practices set name=$1,address=$2,phone=$3,zone=$4,hours=$5,reminders=$6,reminder_hours=$7,faq=$8,partnership=$9,whatsapp_sender=coalesce($11,whatsapp_sender) where id=pm.org() and ${revisionSql}=$10 returning id`,[p.name,p.address,p.phone,p.zone,json(p.hours),p.reminders,p.reminder_hours,p.faq,p.partnership,p.revision,p.whatsapp_sender??null])
   await db.query("insert into activity(org_id,actor,entity,action) values(pm.org(),pm.actor(),'practice','UPDATE')")
   return practiceDetails(db)
 })
 app.post('/api/invitations', rateLimit({windowMs:3600000,limit:30,keyGenerator:req=>req.actor.id,message:{error:'Invitation limit reached. Try again later.'}}))
 route('post','/invitations','admin',async({db,body,req})=>{
   const v=invite.parse(body)
   if(req.actor.email===v.email)conflict('Use a different email for each member.')
   await db.query('delete from invitations where expires_at<=now()')
   return db.need('insert into invitations(org_id,name,email,job,terms,rate) values(pm.org(),$1,$2,$3,$4,$5) returning *',[v.name,v.email,v.job,v.terms,v.rate])
 })
 route('delete','/invitations/:id','admin',({db,params})=>db.need('delete from invitations where id=$1 returning id',[id.parse(params.id)]))
 route('put','/members/:id','admin',async({db,params,body,me})=>{
   const key=id.parse(params.id),v=memberSchema.parse(body)
   const person=await db.need('select * from members where id=$1',[key])
   const clinic=await practiceDetails(db)
   if(person.id===clinic.founder||person.id===me.id)forbidden('You cannot change your own access or the owner’s access.')
   return changed(db,`update members set name=$2,job=$3,suspended=$4,prescribe=$5,color=$6,availability=$7 where id=$1 and ${revisionSql}=$8 returning *,${revisionSql} as revision`,[key,v.name,v.job,v.suspended,v.job==='junior'&&v.prescribe,v.color,v.availability?json(v.availability):null,v.revision])
 })
 route('delete','/agreements/:id','admin',({db,params})=>db.need('update agreements set ended_at=now() where id=$1 and ended_at is null returning id',[id.parse(params.id)]))
 route('get','/activity','admin',({db})=>db.rows('select actor,entity,action,happened_at from activity order by happened_at desc limit 100'))
}
