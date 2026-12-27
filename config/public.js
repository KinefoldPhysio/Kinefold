// Explicit public settings only. This module runs in Node during builds or setup.
export function origin(value,label,allowLocal=false){
 let url
 try{url=new URL(value)}catch{throw Error(label+' must be a valid origin.')}
 const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
 if(![url.origin,url.origin+'/'].includes(value)||url.username||url.password||
   !(url.protocol==='https:'||allowLocal&&loopback&&url.protocol==='http:')||
   loopback&&!allowLocal)throw Error(label+' must be an HTTPS origin without credentials, a path or query.')
 return url.origin
}

export function publicKey(key){
 if(/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key))return
 if(/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)){
   try{
     if(JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role==='anon')return
   }catch{ /* Invalid legacy key */ }
 }
 throw Error('Use a Supabase publishable key. Never expose a privileged server key.')
}

export function clientConfig(env,{sandbox=false,required=false,mobile=false,local=false}={}){
 if(sandbox)return {supabaseUrl:'',publishableKey:'',apiUrl:''}
 const url=env.VITE_SUPABASE_URL||env.SUPABASE_URL
 const key=env.VITE_SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_PUBLISHABLE_KEY
 if((url||key||required||mobile)&&!(url&&key))throw Error('Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for this build.')
 if(mobile&&!env.VITE_API_URL)throw Error('Set VITE_API_URL to the new Express HTTPS origin for mobile.')
 const supabaseUrl=url?origin(url,'VITE_SUPABASE_URL',local):''
 if(key)publicKey(key)
 const apiUrl=env.VITE_API_URL?origin(env.VITE_API_URL,'VITE_API_URL'):''
 if(apiUrl&&apiUrl===supabaseUrl)throw Error('VITE_API_URL must be the Express service, separate from Supabase Auth.')
 for(const [label,value] of [['SUPABASE_URL',supabaseUrl],['SUPABASE_PUBLISHABLE_KEY',key]]){
   if(env[label]&&(label==='SUPABASE_URL'?origin(env[label],label,local):env[label])!==value)
    throw Error(label+' and the public build settings refer to different Supabase projects.')
 }
 return {supabaseUrl,publishableKey:key||'',apiUrl}
}
