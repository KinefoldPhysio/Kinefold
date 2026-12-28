import {expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {mkdir} from 'node:fs/promises'
export const creds=()=>({email:'check-'+randomUUID()+'@example.test',password:randomUUID()})
export async function snapshot(page,info,key){
 await mkdir('output/playwright',{recursive:true})
 await page.evaluate(()=>document.fonts.ready)
 await page.screenshot({path:'output/playwright/'+info.project.name+'-'+key+'.png',animations:'disabled'})
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(1)
}
export async function register(page,credentials=creds()){
 await page.goto('/')
 const clinic=page.getByRole('button',{name:'Clinic',exact:true})
 const register=page.getByRole('button',{name:'Create account'})
 await expect(clinic.or(register)).toBeVisible()
 if(await clinic.isVisible())await clinic.click()
 await register.click()
 await page.getByLabel('Email address').fill(credentials.email)
 await page.getByLabel('Password',{exact:true}).fill(credentials.password)
 await page.getByRole('button',{name:'Create account'}).click()
 return credentials
}
export async function start(page){
 const credentials=await register(page)
 await page.getByLabel('Your name').fill('Dr Mira')
 await page.getByLabel('Practice name').fill('Harbor Physiotherapy')
 await page.getByRole('button',{name:'Create practice'}).click()
 await expect(page.locator('.pm-frame')).toBeVisible()
 return credentials
}
export async function nav(page,key){
 await page.evaluate(k=>location.hash='/'+k,key)
 await expect(page.locator('[aria-current=page][href="#/'+key.split('/')[0]+'"]').first()).toBeAttached()
}

export async function call(page,path,method='GET',data){
 const token=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('pm-sandbox')).access_token)
 const result=await page.request.fetch('/api/'+path,{method,headers:{Authorization:'Bearer '+token},data})
 expect(result.ok(),path+' returned '+result.status()).toBe(true)
 return result.status()===204?null:result.json()
}
export async function createCaseload(page){
 const {practice,member}=await call(page,'access')
 const hours=Object.fromEntries(Array.from({length:7},(_,i)=>[i,['08:00','19:00']]))
 const {name,zone,address,phone,partnership,faq,reminder_hours,reminders}=practice
 await call(page,'practice','PUT',{revision:practice.revision,name,zone,address,phone,partnership,faq,reminder_hours,reminders,hours})
 const patients=[]
 for(const [index,label] of ['Riley Hart','Alex Lee','Chris Park','Robin James'].entries()){
  patients.push(await call(page,'patients','POST',{name:label,phone:'+1202555012'+index,practitioner:member.id,condition:'Shoulder review',assessment:'Patient goal recorded',contact_allowed:true}))
 }
 const {today}=await call(page,'day')
 const appointments=[]
 for(const [index,status] of ['pending','confirmed','completed','arrived'].entries()){
  const data={day:today,time:['09:00','10:00','11:30','16:00'][index],duration:index===0?45:60,patient_id:patients[index].id,practitioner:member.id,status,service:index===0?'Initial visit':'Follow-up'}
  appointments.push(...await call(page,'appointments','POST',data))
 }
 await page.reload()
 await expect(page.locator('.pm-frame')).toBeVisible()
 return {today,patients,appointments,member,practice}
}
