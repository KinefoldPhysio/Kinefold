// Opt-in. This script can only address the isolated PhysioQA emulator.
import {execFile,fork} from 'node:child_process'
import {join} from 'node:path'
import {once} from 'node:events'
import {promisify} from 'node:util'
import {setTimeout as wait} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {chromium,expect as testExpect} from '@playwright/test'
const expect=testExpect.configure({timeout:30000})
const [device,port='5147']=process.argv.slice(2)
assert(/^emulator-\d+$/.test(device),'Specify the serial of the PhysioQA emulator.')
assert(/^\d{4,5}$/.test(port)&&port!=='5037','Use a separate ADB server.')
const adb=join(process.env.ANDROID_HOME,'platform-tools',process.platform==='win32'?'adb.exe':'adb')
async function run(...args){
 const {stdout}=await promisify(execFile)(adb,['-P',port,'-s',device,...args],{windowsHide:true,timeout:90000})
 return stdout.trim()
}
const id='app.physiomanager.clinic.qa'
const origin='http://127.0.0.1:5189'
assert.equal((await run('emu','avd','name')).split(/\r|\n/)[0],'PhysioQA')
assert.equal(await run('shell','getprop','sys.boot_completed'),'1')
assert.equal(await run('shell','getprop','ro.kernel.qemu'),'1')
const local=fork('./scripts/local.js',['--device'],{stdio:['ignore','pipe','inherit','ipc']})
let browser,forward,reverse,started
try {
 await new Promise((resolve,reject)=>{
  local.once('exit',()=>reject(new Error('Local server stopped during startup.')))
  local.stdout.on('data',data=>{if(data.toString().includes(origin))resolve()})
 })
 assert.match(await run('install','-r','android/app/build/outputs/apk/qa/app-qa.apk'),/Success/)
 await run('reverse','--no-rebind','tcp:5189','tcp:5189')
 reverse=true
 console.log('QA APK installed. Temporary loopback server bound.')
 await run('shell','am','start','-W','-n',id+'/app.physiomanager.clinic.MainActivity')
 started=true
 const pid=await run('shell','pidof',id)
 assert(/^\d+$/.test(pid))
 forward=await run('forward','tcp:0','localabstract:webview_devtools_remote_'+pid)
 const cdp='http://127.0.0.1:'+forward
 await expect.poll(async()=>{try{
   const pages=await fetch(cdp+'/json/list').then(r=>r.json())
   return pages.some(p=>p.url.startsWith(origin+'/'))
 }catch{return false}}).toBe(true)
 browser=await chromium.connectOverCDP(cdp,{noDefaults:true})
 const page=browser.contexts()[0].pages().find(p=>p.url().startsWith(origin+'/'))
 assert(page)
 page.setDefaultTimeout(30000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.name))
 const button=name=>page.getByRole('button',{name,exact:true})
 const field=name=>page.getByLabel(name,{exact:true})
 const link=name=>page.getByRole('link',{name,exact:true})
 await button('Create account').click()
 assert.equal(await page.evaluate(()=>window.Capacitor?.getPlatform()),'android')
 console.log('Capacitor WebView ready',await page.evaluate(()=>({width:innerWidth,height:innerHeight,scale:devicePixelRatio})))
 await field('Email address').fill('android-'+randomUUID()+'@example.test')
 await field('Password').fill(randomUUID())
 await button('Create account').click()
 await field('Your name').fill('QA Clinician')
 await field('Practice name').fill('Device QA')
 await button('Create practice').click()
 const dock=page.locator('.pm-dock')
 await expect(dock).toBeVisible()
 await dock.getByRole('link',{name:'Patients'}).click()
 await link('New patient').click()
 await field('Full name *').fill('Synthetic Patient')
 await field('Diagnosis').fill('Test finding')
 await field('Phone number').fill('+12025550123')
 await button('Save patient').click()
 await expect(page.getByRole('heading',{name:'Synthetic Patient'})).toBeVisible()
 await link('Record visit').click()
 console.log('Created practice and registered synthetic patient.')
 await field('Reported symptoms').click()
 await field('Reported symptoms').fill('Test entry Android')
 await button('Pain 6 out of 10').click()
 await field('Treatment performed').fill('Synthetic test note')
 await field('Next session plan').fill('Review in emulator')
 await button('Save draft').click()
 await link('Continue note').click()
 await expect(field('Reported symptoms')).toHaveValue('Test entry Android')
 await button('Complete visit').click()
 await expect(link('Edit visit')).toBeVisible()
 await page.reload()
 await expect(page.getByText('Synthetic test note',{exact:true})).toBeVisible()
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
 await dock.getByRole('button',{name:'More'}).click()
 await expect(page.getByRole('dialog')).toBeVisible()
 await run('shell','input','keyevent','KEYCODE_BACK')
 await expect(page.getByRole('dialog')).toHaveCount(0)
 assert.deepEqual(errors,[])
 console.log('Android passed. Saved draft, completed visit, checked reload, mobile navigation and native back.')
}finally{
 await browser?.close()
 if(forward)await run('forward','--remove','tcp:'+forward).catch(()=>{})
 if(started)await run('shell','am','force-stop',id).catch(()=>{})
 if(reverse)await run('reverse','--remove','tcp:5189').catch(()=>{})
 if(local.connected){
  const closed=once(local,'exit')
  local.send('shutdown')
  await Promise.race([closed,wait(10000,null,{ref:false}).then(()=>local.kill())])
 }
}
