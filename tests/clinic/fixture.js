import {randomUUID} from 'node:crypto'
import request from 'supertest'
import {createApp} from '../../server/app.js'
import {localDB} from '../../scripts/local-db.js'
import {HttpError} from '../../server/errors.js'
export async function fixture(options={}){
 const db=options.database??await localDB()
 const users={}
 const app=createApp({database:db,debug:true,limit:10000,verify:async token=>{
  if(!users[token])throw new HttpError(401,'Unknown account')
  return users[token]
 },...options})
 function user(key){
   const info=users[key]??={id:randomUUID(),email:key.toLowerCase()+'@example.test'}
   const api={...info}
   for(const verb of ['get','post','delete','patch','put']){
    api[verb]=(path,body)=>{
     const req=request(app)[verb]('/api/'+path).set('Authorization','Bearer '+key)
     if(body)req.send(body)
     return req
    }
   }
   api.as=fn=>db.as(info.id,fn)
   return api
 }
 async function practice(key){
   const u=user(key)
   const {body}=await u.post('practice',{practice:key+' clinic',name:key,zone:'Asia/Beirut'}).expect(201)
   u.org=body.org_id
   return u
 }
 async function join(owner,key,job,terms={}){
   const u=user(key)
   const {body}=await owner.post('invitations',{email:u.email,job,name:key,...terms}).expect(201)
   await u.post('invitations/'+body.id+'/respond',{accept:true}).expect(204)
   u.org=(await u.get('access').expect(200)).body.member.org_id
   return u
 }
 return {db,app,user,practice,join,close:()=>db.close()}
}
