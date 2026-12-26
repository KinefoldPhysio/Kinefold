// Produce local contact sheets for a clinician to review. No external media or patient data.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer} from 'vite'
import sharp from 'sharp'
import {library} from '../src/lib/movements.js'
import {framePosition} from '../src/lib/illustrations.js'
const folder='artifacts/exercise-checks'
const phases=[0,.125,.25,.375,.5,.625,.75,.875]
await mkdir(folder,{recursive:true})
const vite=await createServer({server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}})
try{
 const {Illustration}=await vite.ssrLoadModule('/src/components/MovementDemo.jsx')
 let tiles=[]
 const names=[]
 for(const [index,entry] of library.entries()){
   const variants=phases.map(phase=>{
    const html=renderToStaticMarkup(createElement(Illustration,{id:entry.id,phase,t:framePosition(entry.id,phase)}))
    assert.match(html,/^<svg/,entry.name)
    assert.doesNotMatch(html,/NaN|Infinity|undefined/,entry.name)
    const source=html.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="155" height="126" ')
       .replace(/var\([^,]+,(#[\w]+)\)/g,'$1')
    return source
   })
   if(new Set(variants).size<2)names.push(entry.name)
   const row=(index%8)*281
   const label=entry.name.replaceAll('&','&amp;')
   tiles.push({input:Buffer.from('<svg width="620" height="26"><text x="9" y="19" font-family="Arial" font-size="15">'+(index+1)+'. '+label+'</text></svg>'),left:0,top:row})
   for(const [i,svg] of variants.entries())tiles.push({input:Buffer.from(svg),left:(i%4)*155,top:row+26+Math.floor(i/4)*126})
   if(index%8===7||index===library.length-1){
     await sharp({create:{width:620,height:281*(index%8+1),channels:3,background:'#f6f9fb'}})
      .composite(tiles).png().toFile(folder+'/page-'+(Math.floor(index/8)+1)+'.png')
     tiles=[]
   }
 }
 console.log(library.length+' movements rendered at '+phases.length+' positions. Review sheets in '+folder)
 assert.deepEqual(names,[],'No motion across eight frames for '+names.join(', '))
}finally{await vite.close()}
