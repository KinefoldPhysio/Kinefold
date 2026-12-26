import {z} from 'zod'
import {id,practiceDetails} from './identity.js'
import {conflict,changed} from './db.js'
import {HttpError} from './errors.js'
import {advanceDue,categories,cadences,nextBalance,shiftMonth,stockLimit} from '../src/lib/operations.js'
import {dateKey} from '../src/lib/dates.js'

const text=n=>z.string().trim().max(n)
const title=text(120).min(1),vendor=text(120).default(''),notes=text(500).default('')
const version=z.int().min(1),day=z.iso.date().min(10).refine(v=>v>='1900-01-01'&&v<='9900-12-31')
const month=day.refine(v=>v.endsWith('-01'))
const method=z.enum(['cash','card','transfer','other'])
const amount_cents=z.int().min(1).max(100000000)
const category=z.enum(Object.keys(categories)),cadence=z.enum(Object.keys(cadences))
const description={title,vendor,category,amount_cents}
const payment={method,paid_on:day,notes}
const newExpense=z.strictObject({...description,...payment,submission_id:id})
const recurring=z.strictObject({...description,cadence,first_due:day})
const expenseChange=z.discriminatedUnion('action',[
 z.strictObject({action:z.literal('void'),version}),
 z.strictObject({action:z.literal('edit'),version,...description,title:text(160).min(1),...payment})
])
const scheduleChange=z.discriminatedUnion('action',[
 z.strictObject({action:z.literal('pay'),version,amount_cents,...payment}),
 z.strictObject({action:z.literal('skip'),version}),
 z.strictObject({action:z.literal('stop'),version}),
 z.strictObject({action:z.literal('edit'),version,...description})
])
const budget=z.strictObject({month,version:version.nullable(),amount_cents:z.int().min(0).max(100000000)})
const units=z.int().min(0).max(stockLimit)
const stockDetails={
 name:title,lot:text(80).default(''),location:text(80).default(''),supplier:vendor,
 reorder_at:units.default(0),expires_on:day.nullable().default(null),service_due:day.nullable().default(null)
}
const cost=z.strictObject({amount_cents,method}).nullish()
const item=z.strictObject({...stockDetails,unit:text(24).min(1),kind:z.enum(['equipment','supply']),quantity:units,cost,recorded_on:day})
const movement=z.strictObject({
 version,action:z.enum(['received','used','discarded','count','maintenance']),
 amount:units.default(0),cost,recorded_on:day,next_service:day.nullable().default(null),notes
})
const today=async db=>dateKey(new Date(),(await practiceDetails(db)).zone)
function invalid(message){throw new HttpError(400,message)}
async function expense(db,v){
 if(v.paid_on>await today(db))invalid('Choose a payment date of today or earlier.')
 return db.need('insert into expenses(org_id,title,category,vendor,amount_cents,paid_on,method,notes,rule_id,due_on,movement_id,submission_id) values(pm.org(),$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *',
 [v.title,v.category,v.vendor,v.amount_cents,v.paid_on,v.method,v.notes||'',v.rule_id??null,v.due_on??null,v.movement_id??null,v.submission_id??null])
}
async function loadVersion(db,table,key,expected){
 const row=await db.need('select * from '+table+' where id=$1 for update',[id.parse(key)])
 if(row.version!==expected)conflict()
 return row
}
async function journal(db,s,v){
 if(v.recorded_on>await today(db))invalid('Choose a stock date of today or earlier.')
 const service=v.action==='maintenance',opening=v.action==='opening'
 const quantity=service?s.quantity:opening?v.quantity:nextBalance(s.quantity,v.action,v.amount)
 if(s.archived)conflict('Restore this item before recording movements.')
 if(quantity==null)invalid('Enter a quantity within the available balance and stock limit.')
 if(v.action==='count'&&s.quantity===quantity)invalid('The count is unchanged.')
 if(service&&(s.kind!=='equipment'||s.quantity===0||v.amount))invalid('Service requires equipment in stock.')
 if(v.next_service&&(!service||v.next_service<=v.recorded_on))invalid('Set the next service after the recorded date.')
 if(v.cost&&!(service||((opening||v.action==='received')&&quantity>0)))invalid('Add costs only for purchases and servicing.')
 if(v.action==='used'&&s.expires_on&&s.expires_on<v.recorded_on)invalid('This lot has expired. Use the discard action to remove it.')
 const m=await db.need('insert into stock_moves(org_id,item_id,expected_version,action,previous,quantity,recorded_on,next_service,notes) values(pm.org(),$1,$2,$3,$4,$5,$6,$7,$8) returning id',
 [s.id,s.version,v.action,s.quantity,quantity,v.recorded_on,v.next_service??null,v.notes||''])
 if(v.cost)await expense(db,{...v.cost,paid_on:v.recorded_on,vendor:s.supplier,movement_id:m.id,title:(service?'Service · ':'')+s.name,category:service?'maintenance':s.kind==='equipment'?'equipment':'supplies'})
 return db.need('select * from stock_items where id=$1',[s.id])
}

export function operationRoutes(route){
 route('get','/stock','admin',({db})=>db.rows('select * from stock_items order by archived,lower(name),lot,location'))
 route('post','/stock','admin',async({db,body})=>{
  const v=item.parse(body)
  const s=await db.need('insert into stock_items(org_id,name,lot,location,kind,unit,supplier,reorder_at,expires_on,service_due) values(pm.org(),$1,$2,$3,$4,$5,$6,$7,$8,$9) returning *',
  [v.name,v.lot,v.location,v.kind,v.unit,v.supplier,v.reorder_at,v.expires_on,v.service_due])
  return journal(db,s,{...v,action:'opening'})
 })
 route('patch','/stock/:id','admin',async({db,params,body})=>{
  const v=z.strictObject({...stockDetails,archived:z.boolean(),version}).parse(body)
  const s=await loadVersion(db,'stock_items',params.id,v.version)
  if(v.archived&&s.quantity)conflict('Before archiving, check the physical count and account for any remaining units.')
  return changed(db,'update stock_items set name=$3,lot=$4,location=$5,supplier=$6,reorder_at=$7,expires_on=$8,service_due=$9,archived=$10 where id=$1 and version=$2 returning *',
    [s.id,s.version,v.name,v.lot,v.location,v.supplier,v.reorder_at,v.expires_on,v.service_due,v.archived])
 })
 route('post','/stock/:id/moves','admin',async({db,params,body})=>{
  const v=movement.parse(body)
  return journal(db,await loadVersion(db,'stock_items',params.id,v.version),v)
 })
 route('get','/stock/:id/moves','admin',async({db,params})=>{
  const s=await db.need('select id from stock_items where id=$1',[id.parse(params.id)])
  return db.rows('select m.*,e.amount_cents,e.method,e.voided,e.paid_on from stock_moves m left join expenses e on e.movement_id=m.id where item_id=$1 order by m.expected_version desc',[s.id])
 })
 route('get','/costs','admin',async({db,query})=>{
  const start=month.parse(query.month)
  return {
   expenses:await db.rows('select * from expenses where paid_on>=$1 and paid_on<$2 order by paid_on desc,updated_at desc',[start,shiftMonth(start,1)]),
   schedule:await db.rows('select * from cost_rules where active order by next_due,title'),
   budget:await db.first('select * from budgets where month=$1',[start])||null
  }
 })
 route('put','/costs/budget','admin',async({db,body})=>{
  const v=budget.parse(body)
  if(v.version===null)return db.need('insert into budgets(org_id,month,amount_cents) values(pm.org(),$1,$2) returning *',[v.month,v.amount_cents])
  return changed(db,'update budgets set amount_cents=$2 where month=$1 and version=$3 returning *',[v.month,v.amount_cents,v.version])
 })
 route('post','/costs','admin',({db,body})=>expense(db,newExpense.parse(body)))
 route('patch','/costs/:id','admin',async({db,body,params})=>{
  const v=expenseChange.parse(body)
  const s=await loadVersion(db,'expenses',params.id,v.version)
  if(s.voided)conflict('Voided expenses are retained for reference.')
  if(v.action==='void')return changed(db,'update expenses set voided=true where id=$1 and version=$2 returning *',[s.id,s.version])
  if(s.movement_id&&(v.category!==s.category||v.title!==s.title))invalid('The name and category come from Inventory.')
  if(v.paid_on>await today(db))invalid('Choose a payment date of today or earlier.')
  return changed(db,'update expenses set title=$3,category=$4,vendor=$5,amount_cents=$6,paid_on=$7,method=$8,notes=$9 where id=$1 and version=$2 returning *',
   [s.id,s.version,v.title,v.category,v.vendor,v.amount_cents,v.paid_on,v.method,v.notes])
 })
 route('post','/cost-schedules','admin',async({db,body})=>{
  const v=recurring.parse(body)
  return db.need('insert into cost_rules(org_id,title,category,vendor,amount_cents,cadence,first_due,next_due) values(pm.org(),$1,$2,$3,$4,$5,$6,$6) returning *',
   [v.title,v.category,v.vendor,v.amount_cents,v.cadence,v.first_due])
 })
 route('patch','/cost-schedules/:id','admin',async({db,params,body})=>{
  const v=scheduleChange.parse(body)
  const rule=await loadVersion(db,'cost_rules',params.id,v.version)
  if(!rule.active)conflict('This schedule is closed.')
  if(v.action==='stop')return changed(db,'update cost_rules set active=false where id=$1 and version=$2 returning *',[rule.id,rule.version])
  if(v.action==='edit')return changed(db,'update cost_rules set title=$3,category=$4,vendor=$5,amount_cents=$6 where id=$1 and version=$2 returning *',
   [rule.id,rule.version,v.title,v.category,v.vendor,v.amount_cents])
  if(v.action==='pay')await expense(db,{...rule,...v,rule_id:rule.id,due_on:rule.next_due})
  return changed(db,'update cost_rules set next_due=$3 where id=$1 and version=$2 returning *',[rule.id,rule.version,advanceDue(rule)])
 })
}
