import { addDays } from './dates.js'

export const categories={
 rent:'Rent',utilities:'Utilities',marketing:'Marketing',supplies:'Supplies',equipment:'Equipment',
 maintenance:'Maintenance',software:'Software',other:'Other',
}
export const cadences={week:'Weekly',month:'Monthly',year:'Yearly'}
export function shiftMonth(day,amount){
 const d=new Date(day.slice(0,7)+'-01T12:00:00Z')
 d.setUTCMonth(d.getUTCMonth()+amount)
 return d.toISOString().slice(0,10)
}
// Keep the original billing day so a short February does not permanently shift the rule.
export function advanceDue({first_due,next_due,cadence}){
 if(cadence==='week')return addDays(next_due,7)
 const month=shiftMonth(next_due,cadence==='month'?1:12)
 const last=addDays(shiftMonth(month,1),-1)
 const target=month.slice(0,8)+first_due.slice(8)
 return last<target?last:target
}
export const reasons = {
  opening: 'Opening stock',
  received: 'Restock',
  used: 'Use stock',
  discarded: 'Discard',
  count: 'Correct count',
  maintenance: 'Service',
}
export const stockLimit = 1000000

export function nextBalance(current, reason, amount) {
  if (!['count','used','received','discarded'].includes(reason)) return null
  if (!Number.isInteger(amount) || amount < (reason === 'count' ? 0 : 1)) return null
  const next =
    reason === 'count' ? amount : reason === 'received' ? current + amount : current - amount
  return next >= 0 && next <= stockLimit ? next : null
}

export function stockStatus(item, today) {
  const reorder = !item.archived && item.quantity <= item.reorder_at
  const dated = !item.archived && item.quantity > 0 && item.expires_on
  const expiry =
    dated && item.expires_on <= addDays(today, 30)
      ? item.expires_on < today
        ? 'Expired'
        : item.expires_on === today
          ? 'Expires today'
          : 'Expires soon'
      : ''
  const service = !item.archived && item.quantity>0 && item.service_due && item.service_due<=addDays(today,30)
    ? item.service_due<today ? 'Service overdue' : item.service_due===today ? 'Service today' : 'Service soon'
    : ''
  const alerts=[expiry,service,reorder ? item.quantity?'Low stock':'Out of stock':''].filter(Boolean)
  return {reorder, expiry, service, alerts, attention:alerts.length>0}
}
