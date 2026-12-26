import {z} from 'zod'
import {id} from './identity.js'
import {changed,forbidden,conflict} from './db.js'

const month=z.iso.date().refine(d=>d.endsWith('-01'))
const details=z.strictObject({month,amount_cents:z.int().min(1).max(100000000),paid_on:z.iso.date(),method:z.enum(['cash','card','transfer','other'])})
const decision=z.strictObject({state:z.enum(['confirmed','declined','withdrawn'])})
async function active(db,params){
 return db.need('select * from agreements where id=$1 and ended_at is null',[id.parse(params.id)])
}
export function rentRoutes(route){
 route('get','/agreements/:id/rent','admin',async({db,params,query,me})=>{
  const a=await active(db,params)
  const payer=a.practitioner===me.id
  const quote=payer?(await db.need('select pm.rent_quote($1,$2) as amount',[a.id,month.parse(query.month)])).amount:null
  return {quote,payer,history:await db.rows('select id,month,amount_cents,paid_on,method,state from rent_payments where agreement_id=$1 order by month desc,created_at desc',[a.id])}
 })
 route('post','/agreements/:id/rent','admin',async({db,params,body,me})=>{
  const a=await active(db,params)
  if(a.practitioner!==me.id)forbidden()
  const d=details.parse(body)
  const {amount}=await db.need('select pm.rent_quote($1,$2) as amount',[a.id,d.month])
  if(amount!==d.amount_cents)conflict('The amount has changed. Reopen the agreement and review the rent.')
  return db.need('insert into rent_payments(org_id,agreement_id,month,amount_cents,paid_on,method) values($1,$2,$3,$4,$5,$6) returning id,state',
    [a.org_id,a.id,d.month,d.amount_cents,d.paid_on,d.method])
 })
 route('patch','/agreements/:id/rent/:payment','admin',async({db,params,body,me})=>{
  const a=await active(db,params)
  const {state}=decision.parse(body)
  if((state==='withdrawn')!==(a.practitioner===me.id))forbidden()
  return changed(db,"update rent_payments set state=$3 where agreement_id=$1 and id=$2 and state='pending' returning id,state",[a.id,id.parse(params.payment),state])
 })
}
