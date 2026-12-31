// Tests the hosted client build using the actual Supabase JS SDK against
// an isolated HTTP double. A real Supabase project is never contacted.
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import {build} from 'vite'
import assert from 'node:assert/strict'
import {chromium,expect as testExpect} from '@playwright/test'
import {createApp} from '../server/app.js'
import {supabaseIdentity} from '../server/identity.js'
import {authFixture} from '../tests/clinic/auth-fixture.js'
const expect=testExpect.configure({timeout:10000})
const fixture=await authFixture()
let app,browser,page
const server=createServer((req,res)=>app?app(req,res):res.writeHead(503).end())
server.listen(0,'127.0.0.1')
await once(server,'listening')
const address=server.address()
if(!address||typeof address==='string')throw Error('No auth test port.')
const origin='http://127.0.0.1:'+address.port
const distPath=resolve('artifacts/auth-test')
let stage='build'
try{
 Object.assign(process.env,{SUPABASE_URL:origin,SUPABASE_PUBLISHABLE_KEY:fixture.key,
 VITE_SUPABASE_URL:origin,VITE_SUPABASE_PUBLISHABLE_KEY:fixture.key,VITE_API_URL:'',VITE_APP_URL:''})
 await build({mode:'authqa',logLevel:'warn',build:{outDir:distPath,emptyOutDir:true}})
 const database=fixture.db
 const verify=supabaseIdentity({supabaseUrl:origin,publishableKey:fixture.key,database})
 app=createApp({database,verify,origin,supabaseUrl:origin,publicApiUrl:origin,distPath,publicRoutes:app=>app.use('/auth/v1',fixture.router)})
 browser=await chromium.launch()
 page=await browser.newPage({baseURL:origin,viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 page.setDefaultTimeout(12000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.name))
 const offsite=[]
 await page.route('**/*',route=>{
  if(!route.request().url().startsWith(origin+'/')){offsite.push(true);return route.abort()}
  return route.continue()
 })
 const access=async token=>(await page.request.get('/api/access',{headers:{Authorization:'Bearer '+token}})).status()
 const button=name=>page.getByRole('button',{name,exact:true})
 const heading=name=>page.getByRole('heading',{name,exact:true})
 const field=name=>page.getByLabel(name,{exact:true})
 const email=randomUUID()+'@example.test'
 let secret=randomUUID()
 const login=async()=>{
   await field('Email address').fill(email)
   await field('Password').fill(secret)
   await button('Sign in').click()
 }
 async function screenshot(name){
   await page.evaluate(()=>document.fonts.ready)
   await mkdir('output/playwright',{recursive:true})
   await page.screenshot({path:'output/playwright/mobile-'+name+'.png',animations:'disabled'})
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 }
 stage='sign up'
 await page.goto('/')
 await page.getByRole('button',{name:/^Clinic/}).click()
 await button('Create account').click()
 await field('Email address').fill(email)
 await field('Password').fill(secret)
 await button('Create account').click()
 await expect(heading('Check your inbox')).toBeVisible()
 await field('Email code').fill('000000')
 await button('Verify email').click()
 await expect(page.getByRole('alert')).toContainText('Check your code')
 await button('Resend code').click()
 await expect(page.getByRole('status')).toContainText('latest code')
 await field('Email code').fill(fixture.emailCode)
 await button('Verify email').click()
 stage='practice'
 await field('Your name').fill('Test User')
 await field('Practice name').fill('Synthetic Studio')
 await button('Create practice').click()
 await expect(heading('My Day')).toBeVisible()
 const basic=fixture.latest()
 assert.equal(await access(basic),200)
 console.log('Supabase SDK sign-up, rejected code, resend, confirmation and practice creation passed.')
 stage='enrollment'
 await page.goto('/#/settings')
 await button('Set up').click()
 await button('Cancel').click()
 await button('Set up').click()
 await expect(page.getByRole('dialog')).toBeVisible()
 await page.getByText('Show setup key').click()
 await expect(page.getByText('Synthetic key')).toBeVisible()
 await field('Authenticator code').fill(fixture.factorCode)
 await button('Enable').click()
 await expect(page.getByText(/Authenticator 1, Enabled/)).toBeVisible()
 assert.equal(await access(basic),428)
 const strong=fixture.latest()
 assert.equal(await access(strong),200)
 await button('Sign out').click()
 await expect(heading('Welcome back')).toBeVisible()
 assert.equal(await access(strong),401)
 console.log('Enrollment, cancellation, second-factor enforcement and server-side revocation passed.')
 stage='two-step sign-in'
 await login()
 await expect(heading('Two-step verification')).toBeVisible()
 await expect(page.locator('.pm-frame')).toHaveCount(0)
 await expect(field('Authenticator code')).toBeVisible()
 await screenshot('two-step')
 await field('Authenticator code').fill('000000')
 await button('Verify code').click()
 await expect(page.getByRole('alert')).toContainText('Unable to verify')
 await field('Authenticator code').fill(fixture.factorCode)
 await button('Verify code').click()
 await expect(heading('My Day')).toBeVisible()
 await page.reload()
 await expect(heading('My Day')).toBeVisible()
 await page.goto('/#/settings')
 await button('Sign out').click()
 stage='isolated recovery'
 await button('Forgot password?').click()
 await field('Email address').fill(email)
 await button('Send code').click()
 await field('Email code').fill(fixture.emailCode)
 await button('Verify code').click()
 await expect(heading('Two-step verification')).toBeVisible()
 await field('Authenticator code').fill(fixture.factorCode)
 await button('Verify code').click()
 await expect(heading('Reset your password')).toBeVisible()
 await expect(page.locator('.pm-frame')).toHaveCount(0)
 secret=randomUUID()
 await field('New password').fill(secret)
 await button('Update password').click()
 await expect(heading('Welcome back')).toBeVisible()
 await expect(page.getByRole('status')).toContainText('Password updated')
 console.log('Failed and successful code login, reload, recovery OTP and second-factor password reset passed.')
 stage='device removal'
 await login()
 await field('Authenticator code').fill(fixture.factorCode)
 await button('Verify code').click()
 await expect(heading('My Day')).toBeVisible()
 await page.goto('/#/settings')
 await button('Remove').click()
 await field('Authenticator code').fill(fixture.factorCode)
 await button('Verify and remove').click()
 await expect(button('Set up')).toBeVisible()
 await button('Sign out').click()
 await login()
 await expect(heading('My Day')).toBeVisible()
 stage='remote revocation'
 await fixture.revoke()
 await page.reload()
 await expect(heading('Welcome back')).toBeVisible()
 assert.deepEqual(offsite,[])
 assert.deepEqual(errors,[])
 console.log('Verified device removal, fresh login and remotely revoked session. No external requests.')
}catch(error){
 console.error('Auth simulation failed at '+stage+'.')
 if(page){
  console.error(await page.locator('h1,[role=alert]').allTextContents().catch(()=>[]))
  console.error(error.message.split('\n').slice(0,8).join('\n'))
 }else console.error(error.name)
 process.exitCode=1
}finally{
 await browser?.close()
 server.close()
 server.closeAllConnections()
 await fixture.db.close()
}
