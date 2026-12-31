// Printable companion to the staff handbook. Only local documentation, logo and fonts are read.
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
const file=name=>readFileSync(name,'utf8').replaceAll('\r','')
const parts=file('docs/CLINIC_GUIDE.md').split('\n## ')
const chapters=parts.slice(1).map(s=>s.trim().split('\n'))
const fonts=[400,600].map(w=>'@font-face{font-family:Outfit;font-weight:'+w+';src:url(data:font/woff2;base64,'+readFileSync('node_modules/@fontsource/outfit/files/outfit-latin-'+w+'-normal.woff2').toString('base64')+')}').join('')
const mark=file('public/kinefold-flow.svg')
const format=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
const number=i=>String(i).padStart(2,'0')
const header='<header>'+mark+' Kinefold</header>'
const contents=chapters.map(([h],i)=>'<a href="#ch'+i+'"><b>'+number(i+1)+'</b>'+format(h)+'</a>').join('')
const pages=chapters.map(([h,...lines],i)=>'<section id="ch'+i+'">'+header+'<main><b>CHAPTER '+number(i+1)+'</b><h2>'+format(h)+'</h2>'+
lines.filter(Boolean).map(s=>s.startsWith('- ')?'<p class="item">'+format(s.slice(2))+'</p>':'<p>'+format(s)+'</p>').join('')+
'</main><footer><a href="#top">Back to contents</a><span>'+number(i+1)+' / '+chapters.length+'</span></footer></section>').join('')
const css=fonts+`
@page {size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;font:16px/1.53 Outfit,Arial,sans-serif;color:#172f34}
section{width:210mm;height:296mm;break-after:page;padding:16mm 19mm;position:relative}
section:last-child{break-after:auto}
header,footer,a{display:flex;align-items:center;gap:9px}
header{font-size:22px;font-weight:600;margin-bottom:42px}
svg{width:30px;height:30px}
footer{position:absolute;bottom:14mm;left:19mm;right:19mm;justify-content:space-between;border-top:1px solid #cbdad9;padding-top:12px;font-size:14px;color:#526367}
a{text-decoration:none;color:#176957}
b{font-size:13px;letter-spacing:1.4px;color:#176957}
strong,b{font-weight:600}
h1,h2{font-weight:600;letter-spacing:-1px;font-size:35px;line-height:1.13;margin:10px 0 28px}
h1{font-size:55px}
p{margin:0 0 14px}
.item{padding-left:17px;border-left:2px solid #a1d6c4}
nav{margin-top:32px}
nav a{padding:9px 0;border-bottom:1px solid #dee8e6;color:#172f34;gap:25px}
`
const browser=await chromium.launch()
try{
 const page=await browser.newPage()
 await page.setContent('<!doctype html><html lang="en"><meta charset="utf-8"><title>Kinefold clinic guide</title><style>'+css+'</style><section id="top">'+header+'<main><b>STAFF HANDBOOK</b><h1>Clinic guide</h1><p>'+format(parts[0].split('\n')[2])+'</p><nav>'+contents+'</nav></main></section>'+pages+'</html>')
 await page.evaluate(async()=>{
  await document.fonts.ready
  for(const node of document.querySelectorAll('main')){
   for(let n=16;n>=13 && node.offsetTop+node.offsetHeight>995;n-=.25)node.style.fontSize=n+'px'
   if(node.offsetTop+node.offsetHeight>995)throw Error('Review page layout '+node.parentElement.id)
  }
 })
 await page.pdf({path:'docs/Kinefold-Clinic-Guide.pdf',preferCSSPageSize:true,printBackground:true,tagged:true,outline:true})
 console.log(chapters.length+' chapters plus contents')
}finally{await browser.close()}
