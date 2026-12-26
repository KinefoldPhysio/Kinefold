const validId=/^[A-Za-z0-9_-]{11}$/
export function videoCode(link){
 if(!link?.trim())return ''
 try{
  const u=new URL(link.trim())
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null
  const [kind,key,extra]=u.pathname.split('/').slice(1)
  const id=u.hostname==='youtu.be'&&!key?kind:/^(www\.|m\.)?youtube\.com$/.test(u.hostname)
   ?kind==='watch'&&!key?u.searchParams.get('v'):['shorts','embed'].includes(kind)&&!extra?key:null:null
  return typeof id==='string'&&validId.test(id)?id:null
 }catch{return null}
}
export const watchLink=id=>id&&validId.test(id)?'https://www.youtube.com/watch?v='+id:''
export function dose({sets,reps,seconds,frequency,resistance}){
 return [sets+' '+(sets===1?'set':'sets'),reps?reps+(reps===1?' rep':' reps'):'',seconds?seconds+' sec'+(reps?' per rep':''):'',frequency,resistance].filter(Boolean).join(' · ')
}
export function drafted(entry){
 return {reference:entry?.reference??entry?.id??null,name:entry?.name||'',sets:entry?.sets||'',reps:entry?.reps||'',
 seconds:entry?.seconds||'',frequency:entry?.frequency||'',resistance:entry?.resistance||'',cue:entry?.cue||'',video:watchLink(entry?.video)}
}
export function parseExercise(edit){
 const video=videoCode(edit.video)
 if(video===null)throw Error('Use an HTTPS YouTube video link or leave it blank.')
 const n=key=>edit[key]===''?null:Number(edit[key])
 const sets=n('sets'),reps=n('reps'),seconds=n('seconds')
 if(!edit.name.trim()||!edit.cue.trim()||!edit.frequency.trim())throw Error('Include a name, frequency and written instructions.')
 if(!sets||(!reps&&!seconds))throw Error('Add sets and either repetitions or duration.')
 return {...edit,name:edit.name.trim(),frequency:edit.frequency.trim(),cue:edit.cue.trim(),resistance:edit.resistance.trim(),sets,reps,seconds,video}
}
