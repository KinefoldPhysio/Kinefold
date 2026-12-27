// User-invoked local review. Never run during a normal build or a normal test.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {pathToFileURL} from 'node:url'

const apk='android/app/build/outputs/apk/preview/app-preview.apk'
const packageName='app.physiomanager.clinic.preview'
const origin='http://127.0.0.1:5187'
const socket='tcp:5187'
const command=promisify(execFile)
const windows=process.platform==='win32'
function findAdb(){
 const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT||(windows?
  join(process.env.LOCALAPPDATA||homedir(),'Android','Sdk'):
  join(homedir(),process.platform==='darwin'?'Library':'','Android',process.platform==='darwin'?'sdk':'Sdk'))
 const full=join(sdk,'platform-tools',windows?'adb.exe':'adb')
 return existsSync(full)?full:'adb'
}

export function usbTarget(args){
 if(args.length===0)return ['-d'] // ADB rejects zero or more than one USB device.
 if(args.length===3&&args[0]==='--emulator'&&/^emulator-\d{4,5}$/.test(args[1])&&
    /^[1-9]\d{3,4}$/.test(args[2])&&args[2]!=='5037'&&Number(args[2])<=65535)
   return ['-P',args[2],'-s',args[1]]
 throw Error('Use a single USB phone or specify the isolated PhysioQA emulator and dedicated ADB port.')
}
export function tunnelState(list){
 const pair=list.split(/\r?\n/).map(line=>line.trim().split(/\s+/).slice(-2)).find(([from])=>from===socket)
 if(!pair)return 'free'
 return pair[1]===socket?'active':'other'
}
async function checkPreview(){
 let app=false
 try{
   const r=await fetch(origin,{redirect:'error',signal:AbortSignal.timeout(4000)})
   const html=await r.text()
   app=r.ok&&html.includes('<title>Kinefold</title>')&&html.includes('data-kinefold-sandbox')
 }catch{/* A disconnected preview is expected. */}
 if(!app)throw Error('First start npm run local on this computer. Leave that terminal open.')
}

export async function connectPreview(mode,adb){
 if(!['install','open','connect','disconnect'].includes(mode))throw Error('Choose phone:android, phone:app, phone:connect or phone:disconnect.')
 const state=tunnelState(await adb('reverse','--list'))
 if(state==='other')throw Error('The phone already uses port 5187 for a different connection. It was left unchanged.')
 if(mode==='disconnect'){
  if(state==='active')await adb('reverse','--remove',socket)
  return 'Kinefold USB forwarding is off.'
 }
 if(mode==='install'){
  if(!existsSync(apk))throw Error('Build the preview first. See docs/MOBILE.md.')
  if(!/Success/.test(await adb('install','-r',apk)))throw Error('The preview could not be installed. Check your phone for a permission prompt.')
 }
 if(state==='free')await adb('reverse','--no-rebind',socket,socket)
 if(mode==='connect')return 'Kinefold USB forwarding is on. Return to the app and retry. Your current screen was left open.'
 try{
   const args=mode==='install'?['-n',packageName+'/app.physiomanager.clinic.MainActivity']:['-a','android.intent.action.VIEW','-d',origin]
   const opened=await adb('shell','am','start','-W',...args)
   if(/Error|Exception|Status: timeout/i.test(opened))throw Error('Android could not open Kinefold.')
 }catch(error){
   if(state==='free')await adb('reverse','--remove',socket).catch(()=>{})
   throw error
 }
 return 'Kinefold preview opened. Use only fictional records. Keep the USB cable connected. Run npm run phone:disconnect when finished.'
}

async function main(){
 const [mode,...args]=process.argv.slice(2)
 const target=usbTarget(args)
 const adbPath=findAdb()
 const adb=async(...params)=>{
   try{
    const {stdout,stderr}=await command(adbPath,[...target,...params],{windowsHide:true,timeout:90000})
    if(/^Error:/im.test(stderr))throw Error('The Android action could not be completed.')
    return stdout.trim()
   }catch(error){
    if(error.code==='ENOENT')throw Error('Install Android SDK Platform Tools, then set ANDROID_HOME or add adb to PATH.')
    if(params[0]==='install')throw Error('Android could not install Kinefold Preview. Unlock the selected device and accept the install prompt.')
    throw Error('Check that exactly one unlocked USB phone is connected and that you allowed USB debugging for this computer.')
   }
 }
 if(mode!=='disconnect')await checkPreview()
 if(target[0]==='-P'){
   if((await adb('emu','avd','name')).split(/[\r\n]+/)[0]!=='PhysioQA'||
      await adb('shell','getprop','ro.kernel.qemu')!=='1')throw Error('Unexpected emulator.')
 }else{
   // Resolve once. Hot-plugging another phone must not redirect later commands.
   const serial=await adb('get-serialno')
   if(!serial||serial==='unknown'||!/^[a-zA-Z0-9_.-]+$/.test(serial))throw Error('Connect one authorized Android phone by USB.')
   target.splice(0,1,'-s',serial)
 }
 if(await adb('get-state')!=='device')throw Error('Unlock and authorize USB debugging, then retry.')
 console.log(await connectPreview(mode,adb))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
 main().catch(error=>{console.error(error.message);process.exitCode=1})
