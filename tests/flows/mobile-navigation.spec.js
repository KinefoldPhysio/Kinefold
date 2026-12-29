import {test,expect} from '@playwright/test'
import {start,nav,snapshot,createCaseload} from './common.js'

async function swipe(page,from,to,selector='main h1'){
 await page.locator(selector).first().evaluate((el,{from,to})=>{
   const event=(type,x)=>{
     const data={identifier:1,target:el,clientX:x,clientY:165,pageX:x,pageY:165,screenX:x,screenY:165}
     const e=new Event(type,{bubbles:true,cancelable:true})
     Object.defineProperties(e,{touches:{value:type==='touchend'?[]:[data]},changedTouches:{value:[data]}})
     el.dispatchEvent(e)
   }
   event('touchstart',from)
   event('touchmove',from*.65+to*.35)
   event('touchmove',to)
   event('touchend',to)
 },{from,to})
}
test('phone swipes and More preserve the workspace through a delayed tab request',async({page},info)=>{
 test.skip(!['mobile','iphone'].includes(info.project.name))
 await start(page)
 await expect(page.getByText('Your day is open')).toBeVisible()
 const menu=page.getByRole('navigation',{name:'Mobile menu'})
 const title=name=>page.getByRole('heading',{name,level:1,exact:true})
 const main=page.getByRole('main')
 await swipe(page,6,260)
 await expect(title('My Day')).toBeVisible()
 await swipe(page,310,55)
 await expect(title('Calendar')).toBeVisible()
 const grid=page.locator('.calendar-paper')
 await expect(grid).toBeVisible()
 let release
 const hold=new Promise(resolve=>{release=resolve})
 let loading=false
 await page.route('**/api/records?view=directory',async route=>{loading=true;await hold;await route.continue()})
 try{
   await menu.getByRole('link',{name:'Patients'}).click()
   await expect.poll(()=>loading).toBe(true)
   await expect(page.locator('main')).toHaveAttribute('aria-busy','true')
   await expect(grid).toBeVisible()
   await expect(page.locator('main .load-status')).toHaveCount(0)
 }finally{release()}
 await expect(title('Patients')).toBeVisible()
 await swipe(page,320,66)
 await expect(title('Visits')).toBeVisible()
 await swipe(page,308,40)
 await expect(title('More')).toBeVisible()
 await expect(page.getByRole('dialog')).toHaveCount(0)
 await expect(main.getByRole('link',{name:'Settings',exact:true})).toBeVisible()
 await snapshot(page,info,'more')
 await main.getByRole('link',{name:'Reports',exact:true}).click()
 await expect(title('Reports')).toBeVisible()
 await page.goBack()
 await expect(title('More')).toBeVisible()
 await swipe(page,60,310)
 await expect(title('Visits')).toBeVisible()
 await swipe(page,60,315,'input[type=search]')
 await expect(title('Visits')).toBeVisible()
})

test('booking times stay in one fixed row while loading, when empty, and after retry',async({page},info)=>{
 await start(page)
 await createCaseload(page)
 await nav(page,'calendar')
 let release
 const hold=new Promise(resolve=>{release=resolve})
 let attempt=0
 await page.route('**/api/slots?*',async r=>{
   const index=attempt++
   if(index===0)await hold
   if(index===2)return r.fulfill({status:503,json:{error:'Temporarily unavailable'}})
   await r.fulfill({json:index===1?[]:Array.from({length:12},(_,i)=>({time:String(i+8).padStart(2,'0')+':15'}))})
 })
 await page.getByRole('button',{name:'Appointment',exact:true}).click()
 const dialog=page.getByRole('dialog',{name:'New appointment'})
 await expect(dialog).toBeVisible()
 const strip=dialog.locator('.slot-options')
 const stable=()=>strip.evaluate(el=>[el.offsetTop,el.offsetHeight,el.nextElementSibling.offsetTop,el.closest('dialog').offsetHeight])
 await page.evaluate(()=>document.fonts.ready)
 const shape=await stable()
 try{
   await expect(strip).toHaveAttribute('aria-busy','true')
   await expect(dialog.locator('.load-status')).toHaveCount(0)
 }finally{release()}
 await expect(strip.getByRole('button',{name:'Later times'})).toBeVisible()
 expect(await stable()).toEqual(shape)
 await snapshot(page,info,'booking-page')
 if(page.viewportSize().width<=760){
   expect(shape[3]).toBeCloseTo(page.viewportSize().height,0)
   await expect(dialog.getByRole('button',{name:'Schedule visit'})).toBeInViewport()
   await expect(page.locator('.pm-dock')).toBeHidden()
 }
 await dialog.getByLabel('Minutes').fill('45')
 await expect(strip).toContainText('No remaining openings')
 expect(await stable()).toEqual(shape)
 await dialog.getByLabel('Minutes').fill('30')
 await expect(strip).toContainText('Times unavailable')
 expect(await stable()).toEqual(shape)
 await strip.getByRole('button',{name:'Retry'}).click()
 await strip.getByRole('button',{name:'Later times'}).click()
 await strip.getByRole('button',{name:'7:15 pm'}).click()
 await expect(dialog.getByLabel('Start time')).toHaveValue('19:15')
 page.once('dialog',d=>d.dismiss())
 await dialog.getByRole('button',{name:'Close'}).click()
 await expect(dialog).toBeVisible()
 page.once('dialog',d=>d.accept())
 await dialog.getByRole('button',{name:'Close'}).click()
 await expect(dialog).toHaveCount(0)
})

test('report and calendar period changes preserve the frame and never export stale results',async({page})=>{
 await start(page)
 await createCaseload(page)
 const button=name=>page.getByRole('button',{name,exact:true})
 await nav(page,'reports')
 await expect(page.locator('.rep-stats')).toBeVisible()
 const filters=button('Filters')
 if(await filters.isVisible())await filters.click()
 const stats=await page.locator('.rep-stats').elementHandle()
 const chart=await page.locator('.trend-grid').elementHandle()
 let release
 const wait=new Promise(resolve=>{release=resolve})
 await page.route('**/api/reports?period=week*',async r=>{await wait;await r.continue()})
 try{
   await button('Week').click()
   await expect(page.locator('.rep-results')).toHaveAttribute('aria-busy','true')
   await expect(button('Export')).toBeDisabled()
   await expect(page.locator('.load-status')).toHaveCount(0)
 }finally{release()}
 await expect(button('Export')).toBeEnabled()
 expect(await stats.evaluate(el=>el.isConnected)).toBe(true)
 expect(await chart.evaluate(el=>el.isConnected)).toBe(true)
 await nav(page,'calendar')
 await button('Week').click()
 const grid=page.locator('.calendar-paper')
 await expect(grid).toHaveAttribute('aria-busy','false')
 const panel=await grid.elementHandle()
 const axis=await page.locator('.time-axis').elementHandle()
 const prior=await page.locator('.grid-header button').first().getAttribute('data-day')
 await grid.evaluate(el=>el.scrollTop=130)
 const deferred=new Promise(resolve=>{release=resolve})
 await page.route('**/api/calendar?*',async r=>{await deferred;await r.continue()})
 try{
   await button('Next period').click()
   await expect(grid).toHaveAttribute('inert','')
   await expect(page.locator('.load-status')).toHaveCount(0)
 }finally{release()}
 await expect(grid).toHaveAttribute('aria-busy','false')
 await expect(page.locator('.grid-header button').first()).not.toHaveAttribute('data-day',prior)
 expect(await panel.evaluate(el=>el.isConnected)).toBe(true)
 expect(await axis.evaluate(el=>el.isConnected)).toBe(true)
 expect(await grid.evaluate(el=>el.scrollTop)).toBeCloseTo(130,0)
})

test('an admin sees only the approved sender choices and can discard a pending change',async({page},info)=>{
 await start(page)
 const first='+12025550101',second='+12025550102'
 await page.route('**/api/integrations',route=>route.fulfill({json:{
   clinicalAssistant:{enabled:false},
   whatsapp:{connected:true,automated:false,number:first,options:[{number:first,automated:false},{number:second,automated:true}]}
 }}))
 await nav(page,'settings')
 const section=page.locator('#settings-reminders')
 const sender=section.getByRole('combobox',{name:'WhatsApp Business number'})
 await expect(sender).toContainText(first)
 await expect(section).toContainText('need an approved template')
 await sender.click()
 await page.getByRole('option',{name:second}).click()
 await expect(section).toContainText('Scheduled reminders and automatic replies are available')
 await section.getByText('What does WhatsApp handle?').click()
 await expect(section).toContainText('Staff approve cancellations')
 await snapshot(page,info,'whatsapp-settings')
 await page.getByRole('button',{name:'Discard changes',exact:true}).click()
 await expect(sender).toContainText(first)
})
