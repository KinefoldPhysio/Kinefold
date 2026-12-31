// The short confirmation vocabulary and free-window grouping come from CustomerAutomation.
// Only exact actions are executable. Local text retrieval is limited to administrative information.
import {minutes,ampm,timeOf} from '../src/lib/schedule.js'
import {dateKey,formatDate} from '../src/lib/dates.js'
import {hoursText} from '../src/lib/roles.js'
const confirm=new Set(['YES','CONFIRM','TAMAM','EHH','AKID','OUI','نعم','أكيد','اكيد','تمام','تأكيد','CONFIRM APPOINTMENT','JE CONFIRME','تأكيد الموعد','تاكيد الموعد','تأكيد موعدي','تاكيد موعدي','تاكيد','JE CONFIRME MON RDV'])
const cancel=new Set(['CANCEL','CANCEL APPOINTMENT','CANCEL RESERVATION','ILGHA','LAGHE','MA BADDI MAW3AD','ANNULER','ANNULER MON RDV','الغاء','إلغاء','إلغاء الموعد','الغاء الموعد','إلغاء موعدي','الغاء موعدي','بدي الغي موعدي','بدي ألغي موعدي','ANNULER MON RENDEZ-VOUS','JE VEUX ANNULER MON RDV'])
const move=new Set(['RESCHEDULE','MOVE','TA2JEEL','GHAYYIR','REPORTER','DÉPLACER','تأجيل','تغيير الموعد','تاجيل','تأجيل موعدي','تغيير موعدي','بدي غير موعدي','بدي غيّر موعدي','بدي اجل موعدي','بدي أجل موعدي','DÉPLACER MON RDV','DEPLACER MON RDV','REPORTER MON RENDEZ-VOUS'])
const off=new Set(['STOP','UNSUBSCRIBE','QUIT','END','OPTOUT','STOPALL','إيقاف','توقف','ARRET','ARRÊT','STOP ALL','STOP PLEASE','OPT OUT','OPT-OUT','DÉSABONNER','DESABONNER','ME DÉSABONNER','ARRÊTER','وقف','وقف الرسائل','توقف عن الارسال','إيقاف الرسائل','ايقاف الرسائل','ايقاف','إلغاء الاشتراك','الغاء الاشتراك','ما بدي رسائل','ما بدي رسايل'])
const questionExamples={
 hours:['Hours','What are your opening hours','Opening hours','When does the clinic open','Are you open','When do you close','What time do you open','What days are you open','Clinic hours','Quels sont vos horaires','Horaires','متى تفتح العيادة','ما هي ساعات العمل','اوقات الدوام','أوقات الدوام','إمتى بتفتحوا','امتى بتفتحوا','شو وقت بتفتحوا','شو وقت بتسكروا','شو أوقات الدوام','ايمتى بتفتحوا','شو مواعيد الدوام'],
 location:['What is the clinic address','Where is the clinic','Where are you located','Send location','Location','Address','Where can I find you','Directions','Adresse','Où est la clinique','العنوان','وين العيادة','موقع العيادة','وين موقعكن','وين موقعكم','وينكن','وين العياده','شو عنوان العيادة','بعتلي اللوكيشن','وين العنوان'],
 faq:['FAQ','General information','How can I contact you','Clinic phone number','Parking','Do you have parking','Do you accept insurance','How much is a session','What is the price','How much does it cost','Prices','Informations','Parking disponible','Combien coûte une séance','معلومات','كم سعر الجلسة','قديش الجلسة','قديش حق الجلسة','قديش سعر الجلسة'],
 appointment:['Appointments','Appointment','What is my next appointment','When is my appointment','When is my next visit','My appointments','Next appointment','Upcoming appointments','When is my booking','What time is my visit','Rendez-vous','Mon prochain rendez-vous','موعدي','ايمتى موعدي','متى موعدي','إمتى موعدي','امتى موعدي','ايمتا موعدي','شو وقت موعدي','إيمتى موعدي','عالساعة قديش موعدي','Quand est mon rendez-vous','Mon rendez-vous','Mon rdv','Mon prochain RDV','RDV'],
}
function tokens(s){
 const words=s.normalize('NFKC').toLocaleLowerCase('en').match(/[\p{L}\p{N}]+/gu)||[]
 return new Set([...words,...words.slice(1).map((w,i)=>words[i]+' '+w)])
}
const directQuestions=new Map(Object.entries(questionExamples).flatMap(([topic,phrases])=>phrases.map(p=>[normalizedReply(p),topic])))
const examples=Object.entries(questionExamples).flatMap(([topic,phrases])=>phrases.map(p=>[topic,tokens(p)]))
const frequencies=new Map()
for(const [,terms] of examples)for(const term of terms)frequencies.set(term,1+(frequencies.get(term)||0))
const weight=token=>Math.log(1+examples.length/(1+(frequencies.get(token)||0)))**2
const norm=words=>Math.sqrt([...words].reduce((s,w)=>s+weight(w),0))
function nearest(input){
 const words=tokens(input.replace(/^(please|hello|hi|hey|bonjour)[, ]+|[ ,]+(please|thanks|thank you)$/gi,''))
 if(!words.size||words.size>28)return null
 const length=norm(words)
 const rank={}
 for(const [topic,terms] of examples){
   const matches=[...terms].reduce((s,w)=>s+(words.has(w)?weight(w):0),0)
   rank[topic]=Math.max(rank[topic]||0,matches/(norm(terms)*length))
 }
 const [first,second]=Object.entries(rank).sort((a,b)=>b[1]-a[1])
 return first[1]>=.68&&first[1]-second[1]>=.12?first[0]:null
}
// Normalize the command, never the private text a clinician may need to read.
export function normalizedReply(text){
 return text.normalize('NFKC')
   .replace(/[٠-٩۰-۹]/gu,n=>String(n.charCodeAt(0)&15))
   .replace(/(?:\u0640|[\u064b-\u065f]|\u0670|\u061c|\u200e|\u200f|\ufe0f)/gu,'')
   .replace(/\s+/gu,' ').trim().replace(/[.!]+$/u,'').trim().toUpperCase()
}
export function interpret(text){
 const input=normalizedReply(text)
 if(off.has(input.replace(/[?؟]+$/u,'').trim())||/^STOP (MESSAGES|REMINDERS|PLEASE|SENDING.*)$/u.test(input))return 'stop'
 if(confirm.has(input))return 'confirm'
 if(/^(?:(?:CAN|COULD) I (?:PLEASE )?|I (?:WANT|NEED|WOULD LIKE) TO |PLEASE )?CANCEL MY (?:APPOINTMENT|VISIT|BOOKING)[?]?$/u.test(input))return 'cancel'
 if(/^(?:(?:CAN|COULD) I (?:PLEASE )?|I (?:WANT|NEED|WOULD LIKE) TO |PLEASE )?(?:RESCHEDULE|MOVE|CHANGE) MY (?:APPOINTMENT|VISIT|BOOKING)[?]?$/u.test(input))return 'reschedule'
 if(cancel.has(input))return 'cancel'
 if(move.has(input))return 'reschedule'
 if(/^[123]$/.test(input))return 'choice'
 if(/^(HUMAN|PERSON|STAFF|SPEAK TO (SOMEONE|A PERSON)|RECEPTION|CALL ME|AGENT|SECRETARY|HELP ME|موظف|مساعدة|بدي احكي مع حدا|بدي أحكي مع حدا|بدي احكي مع السكرتيرة|بدي احكي مع الدكتور|ممكن حدا يحكيني|PARLER À QUELQU’UN|SECRÉTARIAT)$/.test(input))return 'handoff'
 if(/^(HELP|MENU|HI|HELLO|HI THERE|مرحبا|مرحبة|اهلا|أهلا|السلام عليكم|القائمة|BONJOUR|BONSOIR)$/.test(input))return 'question'
 const exact=input.replace(/^(?:HELLO|HI|PLEASE|BONJOUR|مرحبا)[,، ]+/u,'').replace(/[?؟]+$/u,'').replace(/[ ,]+(?:PLEASE|THANKS|THANK YOU|MERCI)$/u,'').trim()
 if(directQuestions.has(exact))return directQuestions.get(exact)
 if(/[0-9]|\b(?:NOT|DON|NO|CANCEL|LATER|CHANGE|MOVE|PAIN|DRUG|PILL|SICK|MEDIC|HURT|EMERGENCY|TREATMENT|INJURY|BLEEDING|PREGNANT)\b/u.test(input))return 'unknown'
 if(/(?:^|\s)(?:مش|ما|لا|عم|وجع|ألم|الم|وجعني|دوا|دواء|اصابة|نزيف|علاج|طارئ|PAS|NE|NON|DOULEUR|MAL|MÉDICAMENT)(?=\s|[?؟!،.,]|$)/u.test(input))return 'unknown'
 const topic=nearest(input)
 // Even read-only appointment times require an explicit request. Only public clinic facts use fuzzy retrieval.
 return topic && topic!=='appointment'?topic:'unknown'
}
export const intentText={
 appointment:'Asked about upcoming appointments',confirm:'Confirmation',cancel:'Cancellation requested',reschedule:'Change of time requested',
 question:'Asked for assistance',unknown:'Private message for the assigned practitioner',handoff:'Asked to speak with staff',
 choice:'Replied to time options',stop:'Stopped appointment messages',location:'Asked for the address',hours:'Asked for clinic hours',faq:'Asked for general information'
}
export const handoffText='A staff member needs to review your message. This inbox handles appointments only and is not monitored for urgent needs. Your schedule is unchanged.'
export function adminInfo(topic,clinic){
 if(topic==='hours')return Object.keys(clinic.hours).length?'Regular opening times ('+clinic.zone+')\n'+hoursText(clinic.hours):null
 if(topic==='location')return clinic.address||null
 if(topic==='faq')return [clinic.faq,clinic.phone].filter(Boolean).join('\n')||null
 if(topic==='question')return 'I can help with appointments and clinic information. Reply APPOINTMENTS, HOURS, LOCATION or FAQ. Reply HUMAN for staff or STOP to stop appointment messages.'
 return null
}
export function stamp(start,zone){
 return formatDate(dateKey(start,zone),{weekday:'short',month:'short',year:'numeric'})+' at '+ampm(timeOf(start,zone))+' ('+zone+')'
}
export const reminderText=when=>'Your appointment is on '+when+'. Reply CONFIRM, RESCHEDULE or CANCEL. Reply STOP to stop appointment messages.'
// Keep exact valid start times. A gap in any required resource starts a new window.
export function freeWindows(slots){
 const groups=[]
 for(const slot of slots){
   const last=groups.at(-1)
   if(!last||last[0].day!==slot.day||minutes(slot.time)-minutes(last.at(-1).time)>15)groups.push([slot])
   else last.push(slot)
 }
 return groups
}
export function suggestions(slots,preferredTime){
 if(slots.length<=3)return slots
 const earliest=slots[0]
 const times=[earliest]
 const want=preferredTime?minutes(preferredTime):minutes(earliest.time)
 // A similar time on the next open day, then a distinct part of the day.
 const nextDay=slots.find(s=>s.day!==earliest.day)?.day
 if(nextDay){
  const nearest=slots.filter(s=>s.day===nextDay).sort((a,b)=>Math.abs(minutes(a.time)-want)-Math.abs(minutes(b.time)-want))
  times.push(nearest[0])
 }
 const openings=freeWindows(slots)
 const candidates=[...new Set(openings.flatMap(w=>[w[0],w[Math.floor(w.length/2)],w.at(-1)]))]
 while(times.length<3){
  const score=slot=>Math.min(...times.map(s=>Math.abs(minutes(s.time)-minutes(slot.time))))+(slot.day===earliest.day?15:0)
  const next=candidates.filter(s=>!times.includes(s)).sort((a,b)=>score(b)-score(a)||(nextDay?minutes(b.time)-minutes(a.time):minutes(a.time)-minutes(b.time)))[0]
  if(!next)break
  times.push(next)
 }
 return times.sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time))
}
