// The request can only select an entry from this tenant's server-owned list.
// Never fall back to a different number if the selected sender is removed.
export function senders(transport,org){
 const channel=transport?.channels?.get(org)
 return channel?[channel,...(channel.additional||[])]:[]
}
export function activeSender(transport,org,number){
 const options=senders(transport,org)
 return number?options.find(c=>c.number===number):options[0]
}
export async function businessSender(db,transport,org){
 if(!transport?.channels?.has(org))return null
 const row=await db.need('select whatsapp_sender from practices where id=$1',[org])
 return activeSender(transport,org,row.whatsapp_sender)
}
export async function senderSettings(db,transport,org){
 const current=await businessSender(db,transport,org)
 return {
   connected:!!current,automated:!!current?.template,number:current?.number??null,
   options:senders(transport,org).map(c=>({number:c.number,automated:!!c.template}))
 }
}
