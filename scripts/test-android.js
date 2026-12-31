// Opt-in. This script can only address the isolated PhysioQA emulator.
import {execFile,fork} from 'node:child_process'
import {join} from 'node:path'
import {once} from 'node:events'
import {promisify} from 'node:util'
import {setTimeout as wait} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {chromium,expect as testExpect} from '@playwright/test'
const expect=testExpect.configure({timeout:45000})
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
 page.setDefaultTimeout(45000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.name))
 const button=name=>page.getByRole('button',{name,exact:true})
 const field=name=>page.getByLabel(name,{exact:true})
 const link=name=>page.getByRole('link',{name,exact:true})
 const clinic=button('Clinic')
 await expect(clinic.or(button('Create account'))).toBeVisible()
 if(await clinic.isVisible())await clinic.click()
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
 await expect(page.getByRole('heading',{name:'My Day',level:1})).toBeVisible()
 // Drive the emulator's Android input stack, rather than dispatching DOM events.
 const gesture=await page.getByRole('heading',{name:'My Day',level:1}).evaluate(el=>{
   const y=el.getBoundingClientRect().top+el.getBoundingClientRect().height/2
   return [innerWidth*.74,y,innerWidth*.18,y].map(v=>String(Math.round(v*devicePixelRatio)))
 })
 await run('shell','input','swipe',...gesture,'230')
 await expect(page.getByRole('heading',{name:'Calendar',level:1})).toBeVisible()
 await button('Appointment').click()
 const booking=page.getByRole('dialog',{name:'New appointment'})
 await expect(booking).toBeVisible()
 await expect.poll(()=>booking.evaluate(el=>Math.abs(el.getBoundingClientRect().height-innerHeight))).toBeLessThanOrEqual(1)
 await expect(dock).toBeHidden()
 await run('shell','input','keyevent','KEYCODE_BACK')
 await expect(booking).toHaveCount(0)
 await expect(dock).toBeVisible()
 console.log('Android swipe and full-screen appointment Back passed.')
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
 const sheet=page.getByRole('dialog')
 await button('Exercise library').click()
 await sheet.getByRole('searchbox').fill('chin tuck')
 await button('Chin tuck').click()
 await button('Use this exercise').click()
 await sheet.getByLabel('Sets').fill('2')
 await sheet.getByLabel('Reps').fill('4')
 await sheet.getByLabel('Frequency').fill('Test frequency')
 await button('Add to program').click()
 await field('Amount (USD)').fill('25')
 await button('Complete visit').click()
 await expect(link('Edit visit')).toBeVisible()
 await page.reload()
 await expect(page.getByText('Synthetic test note',{exact:true})).toBeVisible()
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
 console.log('Reloaded saved visit. Checking native back.')
 await dock.getByRole('link',{name:'More'}).click()
 await expect(page.getByRole('heading',{name:'More',exact:true})).toBeVisible()
 await expect(sheet).toHaveCount(0)
 const keyboardOpen=async()=>/mInputShown=true/.test(await run('shell','dumpsys','input_method'))
 // Android consumes Back to dismiss the IME first.
 if(await keyboardOpen()){
  console.log('Dismissing native keyboard')
  await run('shell','input','keyevent','KEYCODE_BACK')
  await expect.poll(keyboardOpen).toBe(false)
 }
 await run('shell','input','keyevent','KEYCODE_BACK')
 await expect(sheet).toHaveCount(0)
 await expect(link('Edit visit')).toBeVisible()
 console.log('Native Back returned from More to the visit.')
 // Open only the local system dialog. Never select a printer or save a file.
 async function preview(name){
  const activity=async()=>{
   const top=(await run('shell','dumpsys','activity','activities')).split('\n').find(line=>/(?:mResumedActivity|topResumedActivity)/.test(line))
   return top?.includes('printspooler')?'print':top?.includes(id)?'clinic':'other'
  }
  await button(name).click()
  await expect.poll(activity).toBe('print')
  await run('shell','input','keyevent','KEYCODE_BACK')
  await expect.poll(activity).toBe('clinic')
  console.log('Android system preview opened and cancelled for',name)
 }
 await button('Print exercises').click()
 await expect(sheet.locator('.pm-paper')).toContainText('Test frequency')
 await preview('Print plan')
 await sheet.getByRole('button',{name:'Close',exact:true}).click()
 await page.locator('main').getByRole('link',{name:/Payments/}).click()
 await page.locator('.ledger').getByRole('button',{name:/Synthetic Patient/}).click()
 await preview('Print receipt')
 await sheet.getByRole('button',{name:'Close',exact:true}).click()
 await dock.getByRole('link',{name:'More'}).click()
 await page.getByRole('main').getByRole('link',{name:'Reports',exact:true}).click()
 await button('Export').click()
 await preview('Print daily totals')
 await sheet.getByRole('button',{name:'Close',exact:true}).click()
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
