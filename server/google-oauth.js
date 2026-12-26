import {randomBytes,createHash} from 'node:crypto'
import {HttpError} from './errors.js'
import {saveCalendars} from './google-client.js'
const badState=()=>new HttpError(400,'This calendar connection has expired. Start again from Settings.')
const digest=value=>createHash('sha256').update(value).digest('hex')
const secret=()=>randomBytes(32).toString('base64url')
const validSecret=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(s)
// Start in the external browser so its cookie binds the callback even on native devices.
export async function connectUrl(db,me,apiUrl,client,write,native){
 if(!client?.configured)throw new HttpError(503,'Google Calendar is not configured.')
 const key=secret()
 await db.query("delete from google_states where practitioner=$1 or expires_at<=now()",[me.id])
 await db.query("insert into google_states(org_id,practitioner,start_hash,allow_write,native,expires_at) values($1,$2,$3,$4,$5,now()+interval '10 minutes')",[me.org_id,me.id,digest(key),write,native])
 return {url:apiUrl+'/api/calendar/start?key='+key}
}
export function oauthRoutes(app,database,client,origin,apiUrl){
 if(!client?.configured||!database)return
 const cookie='pm_calendar'
 const options={httpOnly:true,secure:apiUrl.startsWith('https:'),sameSite:'lax',path:'/api/calendar/callback'}
 app.get('/api/calendar/start',async(req,res)=>{
   const {key}=req.query
   if(!validSecret(key))throw badState()
   const browser=secret(),state=secret()
   const url=await database.worker(async db=>{
    const row=await db.first('select * from google_states where start_hash=$1 and expires_at>now() for update',[digest(key)])
    if(!row)throw badState()
    const auth=await client.start(row.allow_write,state)
    await db.query('update google_states set start_hash=null,state_hash=$1,browser_hash=$2,verifier=$3 where id=$4',[digest(state),digest(browser),auth.verifier,row.id])
    return auth.url
   })
   res.cookie(cookie,browser,{...options,maxAge:600000}).redirect(url)
 })
 app.get('/api/calendar/callback',async(req,res)=>{
   const {state,code}=req.query
   const browser=req.get('cookie')?.split(/;\s*/).find(s=>s.startsWith(cookie+'='))?.split('=')[1]
   if(!validSecret(state)||!validSecret(browser))throw badState()
   const row=await database.worker(db=>db.first('delete from google_states where state_hash=$1 and browser_hash=$2 and expires_at>now() returning *',[digest(state),digest(browser)]))
   if(!row)throw badState()
   res.clearCookie(cookie,options)
   let result='failed'
   try{
    if(req.query.error||typeof code!=='string'||code.length>4096)throw badState()
    const info=await client.exchange(row,code)
    await database.worker(async db=>{
     const active=await db.first('select 1 from members where id=pm.actor() and org_id=$1 and pm.clinical() and not suspended',[row.org_id])
     if(!active)throw badState()
     const account=await db.need('insert into google_accounts(org_id,practitioner,principal,allow_write,secret) values($1,$2,$3,$4,$5) on conflict(practitioner,principal) do update set allow_write=excluded.allow_write,secret=excluded.secret returning id,org_id,practitioner',[row.org_id,row.practitioner,info.principal,row.allow_write,info.secret])
     await saveCalendars(db,account,info.calendars)
    },row.practitioner)
    result='connected'
   }catch{result='failed'}
   if(row.native)return res.type('html').send('<!doctype html><meta name="viewport" content="width=device-width"><title>Physio Manager</title><main style="padding:2rem;font:18px system-ui"><h2>'+(result==='connected'?'Google Calendar connected':'Calendar connection failed')+'</h2>Close this window and return to Physio Manager.</main>')
   res.redirect(origin+'/#/settings/google-'+result)
 })
}
