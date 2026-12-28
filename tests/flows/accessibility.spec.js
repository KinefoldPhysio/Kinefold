import {test,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {start,nav,call,createCaseload} from './common.js'

test('keyboard and screen reader checks across clinical, reception and management pages',async({page},info)=>{
 test.setTimeout(540000)
 const dark=['mobile','tablet'].includes(info.project.name)
 await page.emulateMedia({colorScheme:dark?'dark':'light',reducedMotion:'reduce'})
 await page.addInitScript(()=>localStorage.setItem('physio-clinic-theme','system'))
 const failures={}
 const report='artifacts/accessibility-'+info.project.name+'.json'
 await mkdir('artifacts',{recursive:true})
 async function check(name){
  await test.step('Audit '+name, async()=>{
   await expect(page.locator('html')).toHaveAttribute('data-theme',dark?'dark':'light')
   await expect(page.locator('.load-status:visible,.boot-wait:visible')).toHaveCount(0)
   await page.evaluate(()=>document.fonts.ready)
   const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()
   const items=result.violations.map(({id,nodes})=>({
    id,count:nodes.length,samples:nodes.slice(0,5).map(({target,failureSummary})=>({target,failureSummary}))
   }))
   if(items.length)failures[name]=items
   await writeFile(report,JSON.stringify({theme:dark?'dark':'light',lastPage:name,failures},null,2))
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
  })
 }
 await page.goto('/')
 await expect(page.getByRole('heading',{name:'Welcome to Kinefold'})).toBeVisible()
 await check('choose access')
 await page.getByRole('button',{name:'Clinic',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible()
 await check('sign in')
 await start(page)
 await page.getByRole('button',{name:'Skip to workspace'}).focus()
 await page.keyboard.press('Enter')
 await expect(page.getByRole('main')).toBeFocused()
 await page.keyboard.press('Control+k')
 await expect(page.getByRole('dialog').getByRole('textbox',{name:'Search workspace'})).toBeFocused()
 await page.keyboard.press('Escape')
 await expect(page.getByRole('dialog')).toHaveCount(0)
 const {patients,today}=await createCaseload(page)
 const patient=patients[0]
 await call(page,'visits','POST',{patient_id:patient.id,session_date:today,status:'complete',treatment:'First record',pain_score:3})
 await page.reload()
 for(const [key,title] of [
  ['day','My Day'],['calendar','Calendar'],['patients','Patients'],['patients/'+patient.id,patient.name],
  ['visits','Visits'],['visits/new/'+patient.id,'Record visit'],['payments','Payments'],
  ['messages','Messages'],['reports','Reports'],['inventory','Inventory'],['expenses','Expenses'],
  ['assessments','Assessment library'],['team','Team'],['settings','Settings']
 ]){
  await nav(page,key)
  await expect(page.getByRole('heading',{name:title,exact:true,level:1}).first()).toBeVisible()
  await check(title)
  if(key==='calendar'){
   await page.getByRole('button',{name:'Appointment',exact:true}).click()
   await expect(page.getByRole('dialog')).toBeVisible()
   await check('appointment form')
   await page.getByRole('button',{name:'Close',exact:true}).click()
  }
  if(key==='patients'){
   await page.getByRole('link',{name:'New patient'}).click()
   await expect(page.getByLabel('Full name *',{exact:true})).toBeVisible()
   await check('registration')
  }
 }
 const results=Object.fromEntries(Object.entries(failures).map(([page,items])=>[page,items.map(x=>x.id)]))
 expect(results,'See '+report+' for affected elements').toEqual({})
})
