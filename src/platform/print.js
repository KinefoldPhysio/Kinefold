import {native} from './runtime'
import '../clinic/paper.css'
import printCSS from '../clinic/paper.css?inline'

// Only serialize the deliberately limited document. The WebView also contains
// controls, other patients and the clinical record and must never be printed.
export const nativePrintName={
 receipt:'Payment receipt',
 program:'Home exercises',
 report:'Daily totals',
}

export async function printPaper(node,kind){
 if(!native){window.print();return}
 if(!node?.classList.contains('pm-paper')||!Object.hasOwn(nativePrintName,kind))throw Error('No document to print.')
 const copy=node.cloneNode(true)
 copy.removeAttribute('hidden')
 if(copy.querySelector('script,style,iframe,object,img,video,source,link,a,input,textarea,button,[href],[src]'))
  throw Error('Only the selected document can be printed.')
 const html='<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>'+
  printCSS+'</style></head><body>'+copy.outerHTML+'</body></html>'
 try{
  const {Printer}=await import('@capgo/capacitor-printer')
  await Printer.printHtml({html,name:nativePrintName[kind]})
 }catch{throw Error('The print dialog could not open. Check printing on your device and try again.')}
}
