import {videos} from '../src/lib/library-videos.js'

// Only public catalogue IDs may leave the service. Neither a handout token,
// a patient ID nor a clinician's own video link ever enters the upstream URL.
const publicIds=new Set(Object.values(videos).map(video=>video.id))
const maxBytes=256*1024

async function thumbnail(id,request){
 const response=await request('https://i.ytimg.com/vi/'+id+'/mqdefault.jpg',{
  signal:AbortSignal.timeout(4500),redirect:'error',credentials:'omit',
  headers:{Accept:'image/jpeg'}
 })
 if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='image/jpeg'||
    Number(response.headers.get('content-length'))>maxBytes||!response.body){
   await response.body?.cancel()
   return null
 }
 const chunks=[]
 let size=0
 for await(const chunk of response.body){
   size+=chunk.length
   if(size>maxBytes)return null
   chunks.push(chunk)
 }
 const image=Buffer.concat(chunks)
 return image.length>4&&image[0]===255&&image[1]===216&&image[2]===255&&image.at(-2)===255&&image.at(-1)===217?image:null
}

export function exerciseThumbnails(app,request=fetch){
 // Bounded by the reviewed catalogue. Share simultaneous lookups and briefly
 // suppress retries during upstream outages. Never store media on disk.
 const cache=new Map()
 app.get('/api/exercise-thumbnails/:id',async(req,res)=>{
   const {id}=req.params
   if(!publicIds.has(id)||Object.keys(req.query).length)return res.sendStatus(404)
   let entry=cache.get(id)
   if(!entry||entry.until<=Date.now()){
     const image=thumbnail(id,request).catch(()=>null)
     entry={image,until:Infinity}
     cache.set(id,entry)
     image.then(data=>{entry.until=Date.now()+(data?3600000:30000)})
   }
   const bytes=await entry.image
   if(!bytes)return res.status(502).end()
   res.set('Cross-Origin-Resource-Policy','cross-origin')
   res.set('Cache-Control','private, max-age=3600')
   return res.type('jpeg').send(bytes)
 })
}
