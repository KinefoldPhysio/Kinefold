import {randomBytes,createHash} from 'node:crypto'
import {z} from 'zod'
import {rateLimit} from 'express-rate-limit'
import {library} from '../src/lib/movements.js'
import {changed,json,conflict} from './db.js'
import {HttpError} from './errors.js'
const id=z.uuid(),version=z.int().positive()
const catalog=new Map(library.map(e=>[e.id,e.name]))
const item=z.strictObject({
 reference:z.string().max(45).nullable(),name:z.string().trim().min(1).max(110),
 cue:z.string().trim().min(1).max(1400),sets:z.int().min(1).max(100),
 reps:z.int().min(1).max(1000).nullable(),seconds:z.int().min(1).max(86400).nullable(),
 frequency:z.string().trim().min(1).max(150),resistance:z.string().trim().max(150),
 video:z.union([z.literal(''),z.string().regex(/^[a-zA-Z0-9_-]{11}$/)])
}).refine(e=>(e.seconds||e.reps)&&(e.reference===null||catalog.get(e.reference)===e.name))
const items=z.array(item).min(1).max(30)
export const exerciseProgram=z.strictObject({items,instructions:z.string().trim().max(1400)})
const template=z.strictObject({title:z.string().trim().min(1).max(90),items})
const publish=z.strictObject({version,days:z.int().min(1).max(90),consent:z.literal(true),replace_id:id.nullable()})
const digest=token=>createHash('sha256').update(token).digest('hex')
const mark=z.union([z.strictObject({}),z.strictObject({index:z.int().min(0).max(29),checked:z.boolean()})])

export function patientRoutes(app,database){
 app.post('/api/program',rateLimit({windowMs:60000,limit:90,standardHeaders:'draft-8',legacyHeaders:false,
  message:{error:'Too many requests. Wait one minute and retry.'}}),async(req,res)=>{
  res.set({'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'})
  if(!database)throw new HttpError(503,'Program temporarily unavailable.')
  const key=/^Program ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization')||'')?.[1]
  const body=mark.parse(req.body)
  const result=key&&await database.worker(async db=>(await db.need(
    'select pm.open_handout($1,$2,$3) as handout',[digest(key),body.index??null,body.checked??null])).handout)
  if(!result)throw new HttpError(404,'This program is no longer available. Ask your practitioner for a new link.')
  // Egress whitelist. No visit, patient, account or payment objects leave this boundary.
  const {practice,today,expires,program,done}=result
  res.json({practice,today,expires,program:exerciseProgram.parse(program),done})
 })
}

async function currentGrant(db,visitId){
 return db.first('select id,consent_at,expires_at from handouts where visit_id=$1 and expires_at>now() and revoked_at is null',[visitId])
}
export function exerciseRoutes(route,origin){
 route('get','/exercise-templates','clinical',({db})=>db.rows('select id,title,author,items,version from exercise_templates order by lower(title)'))
 route('post','/exercise-templates','prescribe',({db,body})=>{
  const {title,items}=template.parse(body)
  return db.need('insert into exercise_templates(org_id,author,title,items) values(pm.org(),pm.actor(),$1,$2) returning id',[title,json(items)])
 })
 route('put','/exercise-templates/:id','prescribe',({db,body,params})=>{
  const v=template.extend({version}).parse(body)
  return changed(db,'update exercise_templates set items=$3,title=$4,version=version+1 where id=$1 and version=$2 returning version',[id.parse(params.id),v.version,json(v.items),v.title])
 })
 route('delete','/exercise-templates/:id','prescribe',async({db,params,body})=>{
  await changed(db,'delete from exercise_templates where id=$1 and version=$2 returning id',[id.parse(params.id),version.parse(body.version)])
 })
 route('get','/visits/:id/sharing','clinical',async({db,params})=>{
  const v=await db.need('select id,version from visits where id=$1 and program is not null',[id.parse(params.id)])
  return {grant:await currentGrant(db,v.id),days:await db.rows(
   'select c.day,array_agg(distinct c.exercise order by c.exercise) as done from exercise_checks c join handouts h on h.id=c.handout_id where h.visit_id=$1 and h.visit_version=$2 group by c.day order by c.day desc limit 30',[v.id,v.version])}
 })
 route('post','/visits/:id/sharing','prescribe',async({db,params,body})=>{
  const payload=publish.parse(body)
  const v=await db.need("select v.id,v.version,v.patient_id from visits v join patients p on p.id=v.patient_id where v.id=$1 and v.practitioner=pm.actor() and v.status='complete' and v.program is not null and not p.archived for update of v",[id.parse(params.id)])
  if(v.version!==payload.version||((await currentGrant(db,v.id))?.id??null)!==payload.replace_id)
   conflict('The visit or sharing link changed. Review the latest version and try again.')
  await db.query('update handouts set revoked_at=now() where visit_id=$1 and revoked_at is null',[v.id])
  const token=randomBytes(32).toString('base64url')
  const grant=await db.need(
   "insert into handouts(org_id,visit_id,practitioner,patient_id,visit_version,digest,expires_at) values(pm.org(),$1,pm.actor(),$2,$3,$4,now()+$5::int*interval '1 day') returning id,expires_at",
   [v.id,v.patient_id,v.version,digest(token),payload.days])
  return {...grant,link:new URL('/home-exercises#'+token,origin).href}
 })
 route('delete','/visits/:id/sharing','prescribe',async({db,params,body})=>{
  await changed(db,'update handouts set revoked_at=now() where visit_id=$1 and id=$2 and revoked_at is null returning id',[id.parse(params.id),id.parse(body.id)])
 })
}
