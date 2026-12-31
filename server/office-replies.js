import {formatDate} from '../src/lib/dates.js'
import {ampm} from '../src/lib/schedule.js'
import {adminInfo, handoffText, stamp} from './conversation-language.js'

// Only fixed administrative responses are localized. Clinic-authored address, FAQ,
// approved reminder templates and staff messages are always delivered as authored.
export function replyLanguage(text) {
  if (/\p{Script=Arabic}/u.test(text)) return 'ar'
  if (/\b(?:bonjour|bonsoir|oui|je|mes|mon|adresse|horaires|clinique|annuler|rendez|rdv|reporter|déplacer|deplacer|informations|combien|disponible)\b|secrétariat/iu.test(text))return 'fr'
  return 'en'
}
const local=(language,en,ar,fr)=>language==='ar'?ar:language==='fr'?fr:en
function localTime(language,start,zone) {
  if(language==='en')return stamp(start,zone)
  const formatter=new Intl.DateTimeFormat(language==='ar'?'ar-LB-u-nu-latn':'fr',{
    timeZone:zone,weekday:'short',month:'short',day:'numeric',year:'numeric',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  })
  return formatter.format(new Date(start))+' ('+zone+')'
}

export function appointmentSummary(list,zone,language) {
  if (!list.length)return local(language,
    'No upcoming appointments were found. Reply HUMAN for assistance.',
    'لا توجد مواعيد قادمة. اكتب موظف للتواصل مع العيادة.',
    'Aucun rendez-vous à venir. Répondez SECRÉTARIAT pour parler à l’équipe.')
  const title=local(language,'Upcoming appointments','المواعيد القادمة','Prochains rendez-vous')
  const help=list.length>1?local(language,
    'Reply HUMAN for changes to a specific visit.',
    'لتعديل موعد محدد اكتب موظف.',
    'Répondez SECRÉTARIAT pour modifier un rendez-vous précis.'):local(language,
    'Reply CONFIRM, CANCEL or RESCHEDULE.',
    'اكتب تأكيد أو إلغاء الموعد أو تغيير الموعد.',
    'Répondez JE CONFIRME, ANNULER ou REPORTER.')
  return [title,...list.map(a=>localTime(language,a.starts_at,zone)),help].join('\n')
}

export function officeReply(language,topic,clinic,options=[],start=null) {
  const say=(en,ar,fr)=>local(language,en,ar,fr)
  switch (topic) {
    case 'handoff':return say(handoffText,
      'سيحتاج فريق العيادة إلى مراجعة رسالتك. هذه المحادثة للمواعيد فقط ولا تُراقب للحالات الطارئة. لم يتغير جدولك.',
      'Notre équipe doit examiner votre message. Cette messagerie est réservée aux rendez-vous et ne traite pas les urgences. Votre planning reste inchangé.')
    case 'question':return say(adminInfo(topic,clinic),
      'للمساعدة اكتب موعدي أو أوقات الدوام أو العنوان أو معلومات. اكتب موظف للتواصل مع الفريق أو إيقاف لإلغاء رسائل المواعيد.',
      'Répondez RDV, HORAIRES, ADRESSE ou INFORMATIONS. Répondez SECRÉTARIAT pour parler à l’équipe ou STOP pour arrêter les messages.')
    case 'hours': {
      if(!Object.keys(clinic.hours).length)return null
      if(language==='en')return adminInfo(topic,clinic)
      const days=language==='ar'?['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت']:['Dim','Lun','Mar','Mer','Jeu','Ven','Sam']
      return [say('Hours','أوقات الدوام','Horaires')+' ('+clinic.zone+')',
        ...Object.entries(clinic.hours).map(([n,[a,b]])=>days[Number(n)]+' '+a+'–'+b)].join('\n')
    }
    case 'choice':return say('We received your preference. Your current appointment stays in place until the clinic approves the change.',
      'وصلنا اختيارك. يبقى موعدك الحالي كما هو حتى توافق العيادة على التغيير.',
      'Nous avons reçu votre choix. Le rendez-vous actuel reste en place jusqu’à l’accord de la clinique.')
    case 'confirm': {
      const when=localTime(language,start,clinic.zone)
      return say('Confirmed for '+when+'. Thank you.','تم تأكيد موعدك في '+when+'. شكراً.','Rendez-vous confirmé pour le '+when+'. Merci.')
    }
    case 'offer': {
      const rows=options.map((s,i)=>{
        const date=language==='en'?formatDate(s.day,{weekday:'short',month:'short'})+' at '+ampm(s.time):
          new Intl.DateTimeFormat(language==='ar'?'ar-LB-u-nu-latn':'fr',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'}).format(new Date(s.day+'T12:00:00Z'))+' '+s.time
        return (i+1)+'. '+date
      })
      const prompt=say('Which time would you prefer?','أي وقت يناسبك؟','Quel horaire préférez-vous ?')+' ('+clinic.zone+')'
      const help=say('Reply with the number. These times are not reserved. Your appointment stays unchanged until staff approval.',
        'أرسل رقم الخيار. هذه الأوقات غير محجوزة. يبقى موعدك كما هو حتى موافقة العيادة.',
        'Répondez avec le numéro. Ces créneaux ne sont pas réservés. Votre rendez-vous reste inchangé jusqu’à l’accord de la clinique.')
      return [prompt,...rows,help].join('\n')
    }
    case 'cancel':
    case 'reschedule': {
      const change=topic==='reschedule'
      return say((change?'Rescheduling':'Cancellation')+' requested. Your current appointment stays in place until the clinic approves the change.',
        'وصلنا طلب '+(change?'تغيير الموعد':'إلغاء الموعد')+'. يبقى موعدك كما هو حتى موافقة العيادة.',
        'Demande de '+(change?'modification':'suppression')+' reçue. Le rendez-vous reste inchangé jusqu’à l’accord de la clinique.')
    }
    default:return adminInfo(topic,clinic)
  }
}
