// Disposable provider double. Never imported by a production entry point.
import {randomBytes} from 'node:crypto'
import {googleClient} from '../../server/google-client.js'
export function fakeGoogle(callbackUrl){
 const reads=[],writes=[],requests=[],grants=new Map(),events=new Map(),revoked=[]
 const info={deny:false,fail:false}
 let seq=1
 function add(id,summary,start,end,extra={}){
  const item={id,summary,start:{dateTime:start},end:{dateTime:end},etag:String(seq++),status:'confirmed',htmlLink:'https://calendar.google.com/calendar/event?eid=synthetic',...extra}
  events.set(id,item)
  return item
 }
 function factory(){
  return {
    generateCodeVerifierAsync:()=>({codeVerifier:'synthetic-pkce',codeChallenge:'test-challenge'}),
    generateAuthUrl(options){
     requests.push(options)
     const code='test'+requests.length
     grants.set(code,{scope:options.scope.join(' '),refresh_token:'test-only-'+code})
     return (callbackUrl||'https://accounts.google.com/o/oauth2/v2/auth')+'?state='+options.state+'&code='+code
    },
    getToken({code,codeVerifier}){
     if(codeVerifier!=='synthetic-pkce')throw Error('Wrong verifier')
     return {tokens:grants.get(code)}
    },
    setCredentials(c){this.credentials=c},
    revokeToken(v){revoked.push(v)},
    request(options){
      if(info.fail)throw {response:{status:503}}
      const url=new URL(options.url)
      reads.push(url.pathname)
      const page=url.searchParams.get('pageToken')
      const who=this.credentials.refresh_token
      if(!who||info.deny)throw {response:{status:403}}
      if(url.pathname.endsWith('/calendarList'))return {data:page?{items:[{id:'shared',summary:'Shared read',accessRole:'reader'},{id:'team',summary:'Shared write',accessRole:'writer'}]}:{items:[{id:who.slice(-1)+'@example.test',summary:'Primary',accessRole:'owner',primary:true}],nextPageToken:'page2'}}
      const id=url.pathname.split('/').at(-1)
      if(options.method==='GET'&&id==='events')return {data:{items:[...events.values()]}}
      if(options.method==='GET'){
       if(!events.has(id))throw {response:{status:404}}
       return {data:events.get(id)}
      }
      writes.push(options)
      const body=options.data
      if(options.method==='POST'){
        if(events.has(body.id))throw {response:{status:409}}
        return {data:add(body.id,body.summary,body.start.dateTime,body.end.dateTime,body)}
      }
      if(options.headers?.['If-Match']!==events.get(id)?.etag)throw {response:{status:412}}
      if(options.method==='DELETE'){events.delete(id);return {data:{}}}
      if(options.method!=='PATCH')throw Error('Invalid verb')
      const data={...events.get(id),...body,etag:String(seq++)}
      events.set(id,data)
      return {data}
    }
  }
 }
 return {client:googleClient({encryptionKey:randomBytes(32).toString('base64')},factory),add,reads,writes,events,requests,grants,revoked,info}
}
