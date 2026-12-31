import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {createCaseload,start,call,nav,snapshot} from './common.js'
import {addDays} from '../../src/lib/dates.js'
import {shiftMonth} from '../../src/lib/operations.js'

test('report views, timing, keyboard, export and scoped drill-down',async({page},info)=>{
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await start(page)
 const {today,patients,member}=await createCaseload(page)
 const month=shiftMonth(today,-1)
 const btn=name=>page.getByRole('button',{name,exact:typeof name==='string'})
 const paid={amount_cents:6750,payment_received:true,method:'cash',paid_at:month,version:null}
 const dates=[0,1,3,4,7,9,15,16,17,20,23,24]
 for(const [i,n] of dates.entries()){
  const patient=patients[i%3],day=addDays(month,n)
  const status=i===4?'cancelled':i===5?'no_show':'completed'
  const [a]=await call(page,'appointments','POST',{day,time:'10:00',practitioner:member.id,patient_id:patient.id,duration:60,service:i%2?'Initial visit':'Follow-up',status})
  if(status==='completed'&&i!==1){
   const price={...paid,...(i===0?{payment_received:false,paid_at:null,method:null}:{paid_at:day})}
   await call(page,'visits','POST',{patient_id:patient.id,appointment_id:a.id,session_date:day,status:'complete',treatment:'Private note',payment:price,pain_score:Math.max(0,8-i)})
  }
 }
 await call(page,'costs','POST',{title:'Marketing activity',category:'marketing',amount_cents:3300,paid_on:month,method:'card',submission_id:randomUUID()})
 await call(page,'costs/budget','PUT',{month,amount_cents:5000,version:null})
 await nav(page,'reports')
 await btn('Previous period').click()
 const showFilters=async()=>{const expand=btn('Filters');if(await expand.isVisible())await expand.click()}
 const stats=page.locator('.rep-stats')
 await expect(stats).toContainText('83.3%')
 const trend=page.getByRole('slider')
 await trend.focus()
 await trend.press('Home')
 await expect(trend).toHaveAttribute('aria-valuenow','1')
 await btn('Later point').click()
 await expect(trend).toHaveAttribute('aria-valuenow','2')
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
 await snapshot(page,info,'report-activity')
 await btn('Clinical').click()
 await expect(stats).toContainText('90%')
 await expect(page.locator('.rep-pain')).toBeVisible()
 await snapshot(page,info,'report-clinical')
 await page.getByRole('link',{name:'My missing notes'}).click()
 await expect(page.getByText('Clear filters')).toBeVisible()
 await expect(page.getByRole('link',{name:/Alex Lee.*Start note/})).toHaveCount(1)
 await expect(page.getByRole('link',{name:/Chris Park.*Start note/})).toHaveCount(0)
 await nav(page,'reports')
 await btn('Previous period').click()
 await btn('Finances').click()
 await expect(stats).toContainText('$507.00')
 await expect(stats).toContainText('$67.50')
 await expect(page.locator('.report-body')).toContainText('$17.00')
 await snapshot(page,info,'report-money')
 if(info.project.name==='desktop'){
  await btn('Export').click()
  const download=page.waitForEvent('download')
  await btn('Download daily CSV').click()
  const file=await download
  const csv=await readFile(await file.path(),'utf8')
  expect(csv).toContain(month+',0.00,0.00,33.00,-33.00')
  expect(csv).not.toMatch(/Alex|Chris|Private|phone|patient_id|Follow-up/)
  await btn('Export').click()
  await page.evaluate(()=>{window.print=()=>window.printed=true})
  await btn('Print or save PDF').click()
  await expect.poll(()=>page.evaluate(()=>window.printed)).toBe(true)
  await page.emulateMedia({media:'print'})
  await expect(page.locator('.report-print')).toBeVisible()
  await expect(page.locator('.pm-rail')).toBeHidden()
  await page.pdf({path:'artifacts/report.pdf',format:'A4',printBackground:true})
  await page.emulateMedia({media:'screen'})
 }
 await showFilters()
 await page.getByRole('combobox',{name:'Report practitioner'}).click()
 await page.getByRole('option',{name:'Dr Mira'}).click()
 await expect(stats).toContainText('Collected')
 await expect(stats).not.toContainText('Expenses')
 await page.getByRole('link',{name:'Outstanding payments'}).click()
 await expect(page.getByText('Clear filters')).toBeVisible()
 await expect(page.locator('.ledger')).toContainText('Riley Hart')
 await nav(page,'reports')
 await showFilters()
 await btn('Week').click()
 await expect(page.getByRole('slider')).toBeVisible()
 await btn('Day').click()
 await expect(page.getByRole('slider')).toHaveAttribute('aria-valuemax','1')
 await btn('Custom').click()
 async function setDate(label,day){
  await page.getByRole('button',{name:new RegExp('^'+label+',')}).click()
  const dialog=page.getByRole('dialog',{name:'Choose '+label.toLowerCase()})
  const cell=dialog.locator('[data-date="'+day+'"]')
  if(!await cell.count())await dialog.getByRole('button',{name:'Previous month'}).click()
  await cell.click()
  await expect(dialog).toHaveCount(0)
 }
 await setDate('Start date',month)
 await setDate('End date',addDays(month,11))
 await expect(page.getByRole('slider')).toHaveAttribute('aria-valuemax','12')
 await setDate('Start date',addDays(month,14))
 await expect(page.getByRole('alert')).toContainText(/End date/)
 await setDate('Start date',month)
 await expect(page.getByRole('slider')).toHaveAttribute('aria-valuemax','12')
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
 await snapshot(page,info,'report-custom')
 expect(errors).toEqual([])
})
