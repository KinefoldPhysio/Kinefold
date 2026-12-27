// Avoid downloading a medical file until its chart or visit is opened.
export function recordsPath(route){
 const [screen,key,action]=route.split('/')
 if(screen==='patients'){
   if(!key)return '/records?view=directory'
   if(key==='new')return '/records'
   return '/records?view='+(action==='edit'?'edit':'chart')+'&patient='+encodeURIComponent(key)
 }
 if(screen==='visits'){
   if(key==='new'&&action)return '/records?view=chart&patient='+encodeURIComponent(action)
   if(!key||['pending','drafts','complete','new'].includes(key))return '/records?view=visits'
   return '/records?view=visit&visit='+encodeURIComponent(key)
 }
 if(['day','calendar','payments','messages'].includes(screen))return '/records'
 return null
}
