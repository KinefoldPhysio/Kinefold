// Render the Kinefold vector for each density. The source mark
// remains in public/app-icon.svg. Native launch assets contain no remote images.
import sharp from 'sharp'
import {readFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
const logo=await readFile('public/app-icon.svg')
const background='#ffffff'
const ios='ios/App/App/Assets.xcassets/'
const android='android/app/src/main/res/'
async function launch(file,size){
 const icon=await sharp(logo).resize(size).png().toBuffer()
 await sharp({create:{width:2732,height:2732,channels:4,background:'#00000000'}}).composite([{input:icon}]).png().toFile(file)
}
// Keep the mark clear of the corners that the launcher masks.
async function tile(size,ratio,opaque=true){
 const mark=await sharp(logo).resize(Math.round(size*ratio)).png().toBuffer()
 return sharp({create:{width:size,height:size,channels:opaque?3:4,background:opaque?background:'#00000000'}})
  .composite([{input:mark}]).png().toBuffer()
}
await sharp(await tile(1024,2/3)).removeAlpha().png().toFile(ios+'AppIcon.appiconset/AppIcon-512@2x.png')
for(const name of await readdir(ios+'Splash.imageset')){
 if(name.endsWith('.png'))await launch(ios+'Splash.imageset/'+name,246)
}
const scale={'mdpi':1,'hdpi':1.5,'xhdpi':2,'xxhdpi':3,'xxxhdpi':4}
for(const name of await readdir(android)){
 const folder=join(android,name)
 const factor=scale[name.split('-').at(-1)]
 if(name.startsWith('mipmap-')&&factor){
  for(const type of ['ic_launcher','ic_launcher_round']){
    const image=sharp(await tile(48*factor,type.endsWith('round')?.625:2/3))
    if(type.endsWith('round'))image.composite([{input:Buffer.from('<svg width="512" height="512"><circle cx="256" cy="256" r="256"/></svg>'.replaceAll('512',String(48*factor)).replaceAll('256',String(24*factor))),blend:'dest-in'}])
    await image.png().toFile(join(folder,type+'.png'))
  }
  // Adaptive icons mask the central 66 dp on a 108 dp canvas.
  await sharp(await tile(108*factor,46/108,false)).png().toFile(join(folder,'ic_launcher_foreground.png'))
 }
 if(name==='drawable'||name.startsWith('drawable-land-')||name.startsWith('drawable-port-')){
  const file=join(folder,'splash.png')
  const {width,height}=await sharp(file).metadata()
  const size=Math.round(Math.min(width,height)*.18)
  const content=await sharp(logo).resize(size).png().toBuffer()
  await sharp({create:{width,height,channels:3,background:'#ffffff'}}).composite([{input:content}]).png().toFile(file)
 }
}
console.log('Rendered Android and iOS assets from the Kinefold mark.')
