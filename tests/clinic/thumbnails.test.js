import {test} from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import {createApp} from '../../server/app.js'
import {videos} from '../../src/lib/library-videos.js'

const url='/api/exercise-thumbnails/'+videos.tuck.id
const jpeg=Buffer.from([255,216,255,224,0,4,1,2,255,217])
const headers={'content-type':'image/jpeg'}
test('preview proxy fetches only reviewed public IDs without client headers and deduplicates',async()=>{
 const calls=[]
 const app=createApp({thumbnailRequest:async(path,options)=>{
   calls.push([path,options])
   return new Response(jpeg,{headers})
 }})
 await request(app).get('/api/exercise-thumbnails/ABCDEFGHIJK').expect(404)
 await request(app).get(url+'?private=example').expect(404)
 assert.equal(calls.length,0)
 const [response]=await Promise.all([1,2].map(()=>request(app).get(url).set('Authorization','Bearer synthetic').set('Cookie','test=private').expect(200)))
 assert.deepEqual(response.body,jpeg)
 assert.equal(response.headers['cross-origin-resource-policy'],'cross-origin')
 assert.match(response.headers['cache-control'],/^private/)
 assert.equal(calls.length,1)
 assert.equal(calls[0][0],'https://i.ytimg.com/vi/'+videos.tuck.id+'/mqdefault.jpg')
 assert.equal(calls[0][1].redirect,'error')
 assert.deepEqual(calls[0][1].headers,{Accept:'image/jpeg'})
})
test('preview endpoint fails closed on oversized, invalid or unavailable images',async()=>{
 for(const handler of [
   ()=>new Response('not an image',{headers}),
   ()=>new Response(jpeg,{headers:{'content-type':'text/html'}}),
   ()=>new Response(Buffer.alloc(300000),{headers}),
   ()=>new Response(null,{status:404}),
   ()=>{throw new Error('private network error')}
 ]){
   const app=createApp({thumbnailRequest:handler})
   const response=await request(app).get(url).expect(502)
   assert.equal(response.text,'')
 }
})
