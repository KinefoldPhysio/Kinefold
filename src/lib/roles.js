export const roleNames={admin:'Administrator',secretary:'Secretary',senior:'Senior physiotherapist',junior:'Junior physiotherapist',independent:'Independent practitioner'}
export function permissions(person){
 const job=person?.job
 const admin=job==='admin'
 const desk=admin||job==='secretary'
 const clinical=admin||job==='senior'||job==='junior'
 return {admin,desk,clinical,payments:desk||job==='senior',prescribe:clinical&&(job!=='junior'||person.prescribe===true),remove:admin||job==='senior'}
}
export const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
export const defaultHours=Object.fromEntries(['1','2','3','4','5'].map(n=>[n,['09:00','17:00']]))
export function hoursText(hours) {
 return Object.entries(hours).map(([day,[start,end]])=>days[Number(day)].slice(0,3)+' '+start+'–'+end).join(', ')
}

export function clinicianList(team){return team.filter(m=>m.job!=='secretary'&&!m.suspended)}
export const canRead=(person,ctx)=>ctx.rights.clinical&&[person.practitioner,person.cover].includes(ctx.member.id)
