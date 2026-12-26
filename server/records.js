import {z} from 'zod'
import {patientSchema,uuid} from './validation.js'
import {templateFileSchema,templateSchema,summarizeIntake} from './intake.js'
import {changed,forbidden,conflict,json} from './db.js'
import {HttpError} from './errors.js'

const person=patientSchema.extend({practitioner:uuid,cover:uuid.nullable().default(null),contact_allowed:z.boolean().default(false)})
const patch=person.partial().extend({version:z.int().positive()})
const fields=['condition','referred_by','symptoms','imaging_findings','assessment','pain_management','underlying_conditions','medication','history','goals','intake']
const administrative=['name','phone','age','archived','practitioner','cover','contact_allowed']
const project=(list,data)=>list.filter(k=>Object.hasOwn(data,k))
export async function savePatient({db,rights,me,body,params}){
 const key=params.id&&uuid.parse(params.id)
 const data=key?patch.parse(body):person.parse(body)
 const medical=project(fields,data)
 if(medical.length&&!rights.clinical)forbidden()
 if(!key&&me.job==='junior')forbidden()
 const values=project(administrative,body)
 let row
 if(key){
   const before=await db.need('select * from patients where id=$1 for update',[key])
   if(medical.length&&![before.practitioner,before.cover].includes(me.id))forbidden()
   if(!rights.admin&&((data.practitioner&&data.practitioner!==before.practitioner)||('cover' in body&&data.cover!==before.cover)))forbidden()
   const assignments=values.map((k,i)=>k+'=$'+(i+3))
   row=await changed(db,'update patients set '+(assignments.join(',')||'updated_at=now()')+' where id=$1 and version=$2 returning *',[key,data.version,...values.map(k=>data[k])])
 }else{
   if(data.archived)forbidden()
   row=await db.need('insert into patients(org_id,'+values.join(',')+') values(pm.org(),'+values.map((_,i)=>'$'+(i+1)).join(',')+') returning *',values.map(k=>data[k]))
 }
 if(medical.length){
   if(![row.practitioner,row.cover].includes(me.id))forbidden('Only an assigned clinician can enter medical details.')
   if(data.intake&&(!data.intake.summary||/^Answer overview\b/.test(data.intake.summary)))data.intake.summary=summarizeIntake(data.intake)
   await db.query('insert into charts(id,org_id,'+medical.join(',')+') values($1,pm.org(),'+medical.map((_,i)=>'$'+(i+2)).join(',')+') on conflict(id) do update set '+medical.map(k=>k+'=excluded.'+k).join(','),[row.id,...medical.map(k=>k==='intake'?json(data[k]):data[k])])
 }
 return row
}
export function recordRoutes(route){
 route('get','/records',null,async({db,rights})=>{
  const patients=await db.rows('select * from patients order by lower(name),id')
  if(!rights.clinical)return {patients,sessions:[],links:[]}
  const charts=await db.rows('select id,'+fields.join(',')+' from charts')
  const map=new Map(charts.map(c=>[c.id,c]))
  const sessions=await db.rows('select v.*,c.amount_cents,c.collected_cents,jsonb_array_length(c.parts) as payment_count,c.payment_received,c.method,c.paid_at,c.id as charge_id,c.version as charge_version from visits v left join charges c on c.visit_id=v.id and c.org_id=v.org_id order by v.session_date desc,v.created_at desc')
  const links=await db.rows('select calendar_id,event_id,patient_id,source,matched_event_name,matched_patient_name from appointment_links')
  return {patients:patients.map(p=>({...p,...map.get(p.id)})),sessions,links}
 })
 route('post','/patients',null,savePatient)
 route('patch','/patients/:id',null,savePatient)
 route('delete','/patients/:id','remove',async({db,params,body})=>{
   const {version}=z.strictObject({version:z.int().positive()}).parse(body)
   await changed(db,'delete from patients where id=$1 and version=$2 and practitioner=pm.actor() returning id',[uuid.parse(params.id),version])
 })
 route('get','/patients/:id/history','clinical',({db,params})=>db.rows('select id,replaced_at,replaced_by,content from chart_versions where patient_id=$1 order by replaced_at desc',[uuid.parse(params.id)]))
}
const title=z.string().trim().min(1).max(100)
const draft=templateSchema.extend({revision:z.int().positive(),name:title})
export function formRoutes(route,source){
 route('get','/forms','admin',async({db,me})=>({
   source:!!source&&source.available(me),
   forms:await db.rows('select f.*,d.id is not null as preferred,(select max(revision) from form_versions v where v.form_id=f.id) as published from form_drafts f left join form_defaults d on d.id=f.id order by preferred desc,name')
 }))
 route('get','/forms/source','admin',async({me})=>{
  if(!source?.available(me))forbidden()
  return templateFileSchema.parse(await source.load())
 })
 route('post','/forms','admin',async({db,body})=>{
   const form=templateSchema.extend({name:title}).parse(body)
   return db.need('insert into form_drafts(org_id,name,tabs) values(pm.org(),$1,$2) returning *',[form.name,json(form.tabs)])
 })
 route('get','/forms/:id','admin',({db,params})=>db.need('select * from form_drafts where id=$1',[uuid.parse(params.id)]))
 route('put','/forms/:id','admin',({db,params,body})=>{
   const data=draft.parse(body)
   return changed(db,'update form_drafts set name=$1,tabs=$2,revision=revision+1 where id=$3 and revision=$4 returning *',[data.name,json(data.tabs),uuid.parse(params.id),data.revision])
 })
 route('post','/forms/:id/publish','admin',async({db,params,body})=>{
   const {revision,preferred}=z.strictObject({revision:z.int().positive(),preferred:z.boolean()}).parse(body)
   const f=await db.need('select * from form_drafts where id=$1 for update',[uuid.parse(params.id)])
   if(f.revision!==revision)conflict()
   const tabs=f.tabs.map(t=>({...t,questions:t.questions.filter(q=>!q.disabled)})).filter(t=>t.questions.length)
   if(!tabs.length)throw new HttpError(400,'Add at least one active question before publishing.')
   await db.query('insert into form_versions(org_id,form_id,name,revision,tabs) values(pm.org(),$1,$2,$3,$4) on conflict do nothing',[f.id,f.name,f.revision,json(tabs)])
   if(preferred||!(await db.first('select id from form_defaults')))await db.query('insert into form_defaults(org_id,id) values(pm.org(),$1) on conflict(org_id) do update set id=excluded.id',[f.id])
   return {revision}
 })
 route('get','/intake-template','clinical',async({db})=>{
  const forms=await db.rows('select distinct on(form_id) form_id,v.name,v.tabs,v.revision,d.id is not null as preferred from form_versions v left join form_defaults d on d.id=v.form_id order by form_id,v.revision desc')
  return {tabs:forms.find(f=>f.preferred)?.tabs||[],forms}
 })
 route('post','/intake-template/preview','admin',({body})=>templateFileSchema.parse(body))
}
