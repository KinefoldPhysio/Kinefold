import {OAuth2Client,CodeChallengeMethod} from 'google-auth-library'
import {HttpError} from './errors.js'
import {encryptToken,decryptToken} from './google-calendar.js'
const listScope='https://www.googleapis.com/auth/calendar.calendarlist.readonly'
const eventScope='https://www.googleapis.com/auth/calendar.events'
const scopes=write=>[listScope,write?eventScope:eventScope+'.readonly']
const base='https://www.googleapis.com/calendar/v3/'
const eventFields='id,etag,start,end,summary,status,htmlLink,recurringEventId,organizer(self),eventType,attendeesOmitted,attendees(self),extendedProperties/private'
const authError=()=>new HttpError(409,'Calendar permission expired or was denied. Reconnect this Google account.')
export const canWrite=c=>c.allow_write&&c.available&&['owner','writer'].includes(c.role)
const validColor=v=>/^#[0-9a-f]{6}$/i.test(v)?v:'#49668e'
const eventPath=(calendar,key)=>'calendars/'+encodeURIComponent(calendar)+'/events'+(key?'/'+encodeURIComponent(key):'')
function handleError(e){
 const status=e?.response?.status
 if([400,401,403].includes(status))throw authError()
 if([409,412].includes(status))throw new HttpError(412,'Google has a newer version. Review both times before changing this event.')
 if([404,410].includes(status))throw new HttpError(404,'The Google event or calendar no longer exists.')
 throw new HttpError(503,'Google Calendar did not respond. Try again later.')
}
export function googleClient(config,factory){
 const {googleClientId,googleClientSecret,callbackUrl,encryptionKey}=config
 const configured=!!((factory||(googleClientId&&googleClientSecret&&callbackUrl))&&Buffer.from(encryptionKey||'','base64').length===32)
 const getClient=()=>{
  if(!configured)throw new HttpError(503,'Google Calendar is not configured on this server.')
  return factory?factory():new OAuth2Client(googleClientId,googleClientSecret,callbackUrl)
 }
 async function request(client,method,path,params={},data,etag){
   const options={url:base+path+'?'+new URLSearchParams(params),method,timeout:12000,retry:false}
   if(data)options.data=data
   if(etag)options.headers={'If-Match':etag}
   try{return (await client.request(options)).data}
   catch(e){handleError(e)}
 }
 async function pages(client,path,params){
   const result=[]
   let token
   do{
    const page=await request(client,'GET',path,{...params,...(token?{pageToken:token}:{})})
    result.push(...(page.items||[]))
    if(result.length>25000||page.nextPageToken&&page.nextPageToken===token)throw new HttpError(409,'Choose a smaller date range.')
    token=page.nextPageToken
   }while(token)
   return result
 }
 function accountClient(account){
   const client=getClient()
   let saved
   try{saved=JSON.parse(decryptToken(account.secret,encryptionKey))}catch{throw authError()}
   if(saved.practitioner!==account.practitioner||saved.principal!==account.principal||!saved.token)throw authError()
   client.setCredentials({refresh_token:saved.token})
   return client
 }
 async function list(client){
   const items=await pages(client,'users/me/calendarList',{maxResults:'250',minAccessRole:'reader',showHidden:'true',fields:'nextPageToken,items(id,summary,primary,backgroundColor,accessRole)'})
   return items.filter(c=>c.id&&['owner','writer','reader'].includes(c.accessRole)).map(c=>({id:c.id,name:c.summary||c.id,primary:!!c.primary,role:c.accessRole,color:validColor(c.backgroundColor)}))
 }
 return {
  configured,
  async start(write,state){
    const client=getClient()
    const {codeVerifier,codeChallenge}=await client.generateCodeVerifierAsync()
    return {
      verifier:encryptToken(codeVerifier,encryptionKey),
      url:client.generateAuthUrl({access_type:'offline',prompt:'select_account consent',scope:scopes(write),state,code_challenge:codeChallenge,code_challenge_method:CodeChallengeMethod.S256})
    }
  },
  async exchange(state,code){
   const client=getClient()
   let tokens
   try{
    tokens=(await client.getToken({code,codeVerifier:decryptToken(state.verifier,encryptionKey)})).tokens
   }catch{throw authError()}
   const granted=new Set((tokens?.scope||'').split(' '))
   if(!tokens?.refresh_token||!granted.has(listScope)||(!granted.has(eventScope)&&(!granted.has(eventScope+'.readonly')||state.allow_write)))throw authError()
   client.setCredentials(tokens)
   const calendars=await list(client)
   const principal=calendars.find(c=>c.primary)?.id
   if(!principal)throw authError()
   const saved=JSON.stringify({principal,practitioner:state.practitioner,token:tokens.refresh_token})
   return {principal,secret:encryptToken(saved,encryptionKey),calendars}
  },
  calendars:account=>list(accountClient(account)),
  async revoke(account){await getClient().revokeToken(accountClient(account).credentials.refresh_token)},
  events:(c,min,max)=>pages(accountClient(c),eventPath(c.calendar_id),{singleEvents:'true',timeMin:min,timeMax:max,orderBy:'startTime',showDeleted:'false',maxResults:'2500',fields:'nextPageToken,items('+eventFields+')'}),
  fetch:(c,key)=>request(accountClient(c),'GET',eventPath(c.calendar_id,key),{fields:eventFields}),
  async write(c,key,action,body,etag){
    if(!canWrite(c))throw new HttpError(403,'Calendar write access is required.')
    if(action!=='POST'&&!etag)throw new HttpError(412,'Review changes on Google before retrying.')
    return request(accountClient(c),action,eventPath(c.calendar_id,action==='POST'?null:key),{sendUpdates:'none',...(action==='DELETE'?{}:{fields:eventFields})},body,etag)
  }
 }
}
export async function saveCalendars(db,account,calendars){
 await db.query('update google_calendars set available=false where account_id=$1',[account.id])
 for(const c of calendars)await db.query(
   'insert into google_calendars(org_id,practitioner,account_id,calendar_id,name,role,color,visible) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(account_id,calendar_id) do update set name=excluded.name,role=excluded.role,color=excluded.color,available=true',
   [account.org_id,account.practitioner,account.id,c.id,c.name,c.role,c.color,c.primary])
}
