import {parseUsd} from './revenue.js'
export const noteFields=[
 ['symptoms','Reported symptoms'],['assessment','Assessment findings'],['pain_management','Pain management'],
 ['msk_ultrasound','MSK ultrasound imaging'],['treatment','Treatment performed'],['progress','Progress and response'],
 ['notes','Physiotherapist notes'],['plan','Next session plan']
]
export const statusTitle={missing:'Missing note',draft:'Draft',complete:'Completed'}
export const newVisit=(patient,booking)=>'/visits/new/'+patient+(booking?'/'+booking:'')
export const recordUrl=visit=>'/visits/'+visit.id
export const editUrl=visit=>recordUrl(visit)+'/edit'
export function recordLink(visit,appointment){
 return visit?visit.status==='draft'?editUrl(visit):recordUrl(visit):newVisit(appointment.patient_id,appointment.id)
}
export const methodLabels={cash:'Cash',card:'Card',transfer:'Transfer',other:'Other'}
export function initialPayment(visit,today){
 return {amount:visit?.amount_cents==null?'':(visit.amount_cents/100).toFixed(2),
  received:visit?.amount_cents>0?(visit.payment_received==null?'unknown':visit.payment_received?'yes':'no'):'yes',
  method:visit?.method||'',paid_at:visit?.paid_at||(visit?.payment_received?'':today)}
}
export function pricePayload(payment,version){
 const amount_cents=parseUsd(payment.amount)
 if(amount_cents==null)return null
 const payment_received=amount_cents===0||payment.received==='unknown'?null:payment.received==='yes'
 if(payment_received&&!payment.paid_at)throw Error('Enter the date the payment was received.')
 return {amount_cents,payment_received,method:payment_received?payment.method||null:null,paid_at:payment_received?payment.paid_at:null,version:version||null}
}
export function quickFillFields(previous,patient,draft){
 if(!previous)return []
 const options=[
   ['symptoms','Reported symptoms',previous.symptoms],
   ['assessment','Assessment findings',previous.assessment],
   ['pain_management','Pain management',previous.pain_management||patient.pain_management],
   ['treatment','Treatment performed',previous.treatment],
   ['plan','Next session plan',previous.plan]
 ]
 return options.filter(([key,,v])=>v?.trim()&&!draft[key]?.trim())
}
export function carryForward(previous,patient,draft,selected){
 const fields=quickFillFields(previous,patient,draft)
 return Object.fromEntries(fields.filter(([k])=>selected.includes(k)).map(([k,,v])=>[k,v]))
}
