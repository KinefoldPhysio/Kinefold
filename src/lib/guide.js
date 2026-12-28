import {permissions} from './roles.js'

// Instructions reference real routes and actions. Never choose an individual
// patient, post a mutation or request a chart on behalf of the learner.
export function guideFor(member,agreements=[]){
 const rights=permissions(member)
 const renting=rights.admin&&agreements.some(agreement=>agreement.practitioner===member.id)
 const front=member.job==='secretary'
 const junior=member.job==='junior'
 const scope=renting?'independent':member.job
 const profile={
  admin:['Practice setup','Start with clinic hours, your team and the first visit.'],
  independent:['Independent practice','Set up your own diary and manage shared space privately.'],
  secretary:['Reception','Register a patient, book a time and handle changes.'],
  junior:['Assigned care','Find your patients and document each appointment.'],
  senior:['Clinical practice','Prepare for appointments and keep treatment notes up to date.']
 }[scope]
 const step=(path,title,text)=>({path,title,text})
 const steps=[]
 if(rights.admin){
  steps.push(step('settings','Set your working hours','Check the time zone in Clinic details. Set your weekly hours in Availability, then save.'))
  steps.push(renting?
   step('team','Review your rental agreement','Open Independent agreements. Your host sees room reservations and submitted rent. Charts stay private.'):
   step('team','Invite your team','Choose Invite member, their email and a role. They accept after signing in. Working solo? Skip this step.'))
  steps.push(step('assessments','Prepare an assessment','Create or open a template. Group questions by topic and check answer types before publishing.'))
 }else{
  steps.push(front?
   step('day','Start at the front desk','Check Needs attention for requests. Open a booking to confirm it or update attendance.'):
   step('day','Prepare for the next visit','Open a booking for the last response and plan. Check Needs attention for unfinished notes.'))
 }
 steps.push(step('patients',junior?'Find your assigned patients':'Find or register a patient',junior?
   'Search by name or phone and review the last response. Missing a chart? Check your assignment.':
   front?'Search by name or phone first. For a new patient, add contact details and choose a clinician.':
   'Search by name or phone before choosing New patient. Open a chart to review progress and the next plan.'))
 steps.push(step('calendar','Work with the diary',rights.desk?
   'Choose a free time or Appointment. Check the practitioner, duration and room before saving.':
   'Choose Day, Week or Month. Open an assigned booking to check its status or start a visit note.'))
 if(front){
  steps.push(step('messages','Review patient requests','Check the time with the patient before approving. A suggestion alone does not reserve a slot.'))
 }else{
  steps.push(step('visits','Finish your notes','Check Missing and Drafts for unfinished notes. Review anything carried over with Quick Fill.'))
  if(!rights.admin&&rights.prescribe)
   steps.push(step('visits/complete','Share home exercises','Prescribe during a visit. Open the completed note to print or share a private plan. Check the recipient.'))
 }
 if(!rights.admin&&rights.payments)
  steps.push(step('payments','Record a payment','Open a visit and record the amount received. Check the balance or print a receipt.'))
 const tips=[
  step('search','Find a patient or page','Use Search from any page. On a keyboard, press Ctrl K or ⌘ K. Search by phone, name or page title.'),
  step('calendar','Move a booking','Open the appointment and use Reschedule. On a computer, you can also drag it to a new time and review the change.'),
 ]
 if(rights.clinical)tips.push(step('visits/pending','Catch missing notes','Go straight to completed appointments waiting for documentation. Select one to start a linked note.'))
 if(rights.prescribe)tips.push(step('visits/complete','Return to a program','Open a completed visit with exercises to check progress, print the instructions or revoke a shared link.'))
 if(rights.payments)tips.push(step('payments/pending','Check balances','Open outstanding payments to follow up on the unpaid portion of a visit.'))
 if(rights.admin){
   tips.push(step('inventory','Restock without double entry','Record the purchase cost as you restock. Kinefold adds the linked expense for you.'))
   tips.push(step('reports','Compare periods','Choose a date range to compare activity, documentation or cash flow with the preceding period.'))
 }else if(front)tips.push(step('messages','Handle a conversation yourself','Use Take over when you need to pause automatic replies and reminders. Resume when you are ready.'))
 return {scope,title:profile[0],summary:profile[1],steps,tips}
}

export function readGuide(value,count){
 try{
  const progress=JSON.parse(value)
  if(progress&&['paused','hidden','finished'].includes(progress.status)&&
    Number.isInteger(progress.index)&&progress.index>=0&&progress.index<count)
    return {index:progress.index,status:progress.status}
 }catch{/* Old or unavailable browser preference. */}
 return {index:0,status:'new'}
}

// A device preference, like the theme. Avoid putting identifiers or personal
// details in storage keys, including for staff who share a clinic computer.
export async function guideKey(member,scope){
 const tag=['guide1',member.org_id,member.id,scope,permissions(member).prescribe].join('/')
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(tag))
 return 'kinefold-guide-'+Array.from(new Uint8Array(hash).slice(0,16),b=>b.toString(16).padStart(2,'0')).join('')
}
