// Exercise disk-backed local storage across an actual server restart. Runs
// independently of Supabase, the user's local database and Playwright's test DB.
import {fork} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {mkdtemp,realpath,rm} from 'node:fs/promises'
import {basename,dirname,join} from 'node:path'
import assert from 'node:assert/strict'
import {chromium,expect as testExpect} from '@playwright/test'

const expect=testExpect.configure({timeout:15000})
const root=await realpath('artifacts')
assert.equal(dirname(root),await realpath('.'))
const temp=await mkdtemp(join(root,'local-smoke-'))
const url='http://127.0.0.1:5188'
let child,browser
async function run(){
 child=fork('./scripts/local.js',[],{env:{...process.env,PM_LOCAL_PROBE:basename(temp)},stdio:['ignore','pipe','inherit','ipc']})
 await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Local startup timed out')),60000)
   child.once('exit',()=>{clearTimeout(timer);reject(Error('Local server stopped during startup.'))})
   child.stdout.on('data',data=>{if(data.toString().includes(url)){clearTimeout(timer);resolve()}})
 })
}
async function stop(){
 if(!child?.connected)return
 const exited=once(child,'exit')
 child.send('shutdown')
 const [code]=await exited
 child=undefined
 assert.equal(code,0)
}
try {
 await run()
 browser=await chromium.launch()
 const page=await browser.newPage({baseURL:url,viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(15000)
 const errors=[]
 page.on('pageerror',error=>errors.push(error.name))
 const id=randomUUID()
 const password=randomUUID()
 const button=name=>page.getByRole('button',{name,exact:true})
 const login=async name=>{
  await page.getByLabel('Email address').fill(id+'@example.test')
  await page.getByLabel('Password',{exact:true}).fill(password)
  await button(name).click()
 }
 await page.goto('/')
 await page.getByRole('button',{name:/^Clinic/}).click()
 await button('Create account').click()
 await login('Create account')
 await page.getByLabel('Your name').fill('Local user')
 await page.getByLabel('Practice name').fill('Local test office')
 await button('Create practice').click()
 await expect(page.getByRole('heading',{name:'My Day'})).toBeVisible()
 await page.goto('/#/patients')
 await page.getByRole('link',{name:'New patient'}).click()
 await page.getByLabel('Full name *',{exact:true}).fill('Temporary record')
 await page.getByLabel('Diagnosis',{exact:true}).fill('Local check')
 await button('Save patient').click()
 await expect(page.getByRole('heading',{name:'Temporary record'})).toBeVisible()
 for(const path of ['/private/reviewed-template.json','/server/index.js','/database/001_identity.sql','/scripts/local.js','/.env.server']){
   const r=await page.request.get(path)
   assert.ok([403,404].includes(r.status())||r.headers()['content-type']?.startsWith('text/html'),'Private source file served')
 }
 console.log('Clean startup, practice, patient and private asset check passed.')
 await stop()
 await run()
 await page.reload()
 await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible()
 await login('Sign in')
 await expect(page.getByRole('heading',{name:'My Day'})).toBeVisible()
 await page.goto('/#/patients')
 await page.getByRole('link',{name:/Temporary record/}).click()
 await expect(page.getByText('Local check',{exact:true}).first()).toBeVisible()
 await page.goto('/#/settings')
 await button('Sign out').click()
 await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible()
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('pm-sandbox')),null)
 assert.deepEqual(errors,[])
 console.log('Restart, stale session, fresh sign-in, persistent record and sign-out passed.')
} finally {
 await browser?.close()
 await stop()
 if(await realpath(temp)===temp&&dirname(temp)===root&&/^local-smoke-[a-zA-Z0-9]+$/.test(basename(temp)))
  await rm(temp,{recursive:true,maxRetries:4,retryDelay:400})
}
