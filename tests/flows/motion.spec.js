import {test,expect} from '@playwright/test'
import {start,nav,call,createCaseload,snapshot} from './common.js'

test('Visit filters slide the results in order, leave the toolbar still, and cancel competing motion',async({page},info)=>{
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 await start(page)
 const {patients,today}=await createCaseload(page)
 for(const [i,status] of ['draft','complete'].entries()){
    await call(page,'visits','POST',{status,patient_id:patients[i].id,session_date:today,treatment:'Example movement review'})
 }
 await page.reload()
 await nav(page,'visits')
 const group=page.getByRole('group',{name:'Documentation'})
 const button=name=>group.getByRole('button',{name,exact:true})
 const results=page.locator('.visit-results')
 const links=results.getByRole('link')
 await expect(links).toHaveCount(2)
 await snapshot(page,info,'visit-switcher')
 expect(await group.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
 const box=await group.boundingBox()
 const before=await page.evaluate(()=>scrollY)
 await page.evaluate(()=>{
   window.panels=[]
   const animate=Element.prototype.animate
   Element.prototype.animate=function(frames,options){
      const effect=animate.call(this,frames,options)
      if(options?.id==='switch-panel')window.panels.push({
        x:new DOMMatrixReadOnly(frames[0].transform).m41,width:this.clientWidth,
        duration:options.duration,
        count:this.getAnimations().filter(a=>a.id==='switch-panel').length
      })
      return effect
   }
 })
 for(const [i,name] of ['Missing','Drafts','Complete','All notes'].entries()){
   await expect(results).not.toHaveAttribute('data-moving','')
   await button(name).click()
   await expect(button(name)).toHaveAttribute('aria-pressed','true')
   await expect(links).toHaveCount(i===3?2:1)
   await expect(results.locator('[data-switch-content]:not([inert])').getByText(/completed visit needs a note/)).toHaveCount(i===3?1:0)
   if(i!==3)await expect(links).toContainText(['Chris Park','Riley Hart','Alex Lee'][i])
   await expect.poll(()=>page.evaluate(()=>window.panels.length)).toBe(i+1)
   expect((await group.boundingBox()).y).toBeCloseTo(box.y,0)
   expect(await page.evaluate(()=>scrollY)).toBeCloseTo(before,0)
 }
 const motions=await page.evaluate(()=>window.panels)
 expect(motions.map(item=>Math.sign(item.x))).toEqual([1,1,1,-1])
 expect(motions.every(item=>Math.abs(item.x)>=item.width-1&&item.count===1&&item.duration>=150&&item.duration<=350)).toBe(true)
 await expect(results).not.toHaveAttribute('data-moving','')
 await group.evaluate(async bar=>{
    for(const index of [1,2,1,3,2]){
      bar.querySelectorAll('button')[index].click()
      await new Promise(resolve=>requestAnimationFrame(resolve))
    }
 })
 await expect(button('Drafts')).toHaveAttribute('aria-pressed','true')
 await expect(links).toHaveCount(1)
 await expect(results).not.toHaveAttribute('data-moving','')
 await expect(links).toContainText('Riley Hart')
 expect(await results.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
 await snapshot(page,info,'visit-drafts')
 const moves=await page.evaluate(()=>window.panels.length)
 await page.getByRole('searchbox',{name:/Search visit/}).fill('unmatched')
 await expect(results).toContainText('No matching visits')
 await page.getByRole('searchbox',{name:/Search visit/}).clear()
 await page.emulateMedia({reducedMotion:'reduce'})
 await button('Complete').focus()
 await page.keyboard.press('Enter')
 await expect(links).toContainText('Alex Lee')
 expect(await page.evaluate(()=>window.panels.length)).toBe(moves)
 await links.click()
 await expect(page.getByRole('heading',{name:'Visit note'})).toBeVisible()
 expect(errors).toEqual([])
})

test('dragging a row follows the finger, snaps back or switches one panel without opening the record',async({page},info)=>{
 await start(page)
 const {patients,today}=await createCaseload(page)
 for(const [i,status] of ['draft','complete'].entries()){
   await call(page,'visits','POST',{status,patient_id:patients[i].id,session_date:today,treatment:'Review'})
 }
 await page.reload()
 await nav(page,'visits')
 const group=page.getByRole('group',{name:'Documentation'})
 const results=page.locator('.visit-results')
 const pressed=name=>expect(group.getByRole('button',{name,exact:true})).toHaveAttribute('aria-pressed','true')
 const atRest=async name=>{
    await pressed(name)
    await expect(results).not.toHaveAttribute('data-moving','')
    await expect(results.locator('[data-switch-content]')).toHaveCount(1)
    await expect(page).toHaveURL(/#\/visits$/)
 }
 const first=results.getByRole('link').first()
 await expect(first).toBeVisible()
 await results.scrollIntoViewIfNeeded()
 const box=await first.boundingBox()
 const midY=box.y+box.height*.5
 const left=box.x+box.width*.25,right=box.x+box.width*.75
 const session=info.project.name==='mobile'||info.project.name==='tablet'?await page.context().newCDPSession(page):null
 // CDP sends actual Chromium touch sequences. Other projects exercise the same
 // Pointer Events path with a mouse, including WebKit with iPhone dimensions.
 const touch=async(type,x=0,y=0)=>{
   if(session)await session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'||type==='Cancel'?[]:[{x,y,id:1}]})
   else if(type==='Start'){await page.mouse.move(x,y);await page.mouse.down()}
   else if(type==='Move')await page.mouse.move(x,y,{steps:5})
   else await page.mouse.up()
 }
 await touch('Start',right,midY)
 await touch('Move',right-18,midY)
 await touch('End')
 await atRest('All notes')
 await touch('Start',right,midY)
 await touch('Move',left,midY)
 await expect(results.locator('[inert]')).toHaveCount(1)
 const h=await results.locator('.swipe-track').evaluate(el=>new DOMMatrixReadOnly(getComputedStyle(el).transform).m41)
 expect(Math.abs(h-(left-right))).toBeLessThan(2)
 await expect(results.getByRole('link')).toHaveCount(2)
 await snapshot(page,info,'mid-swipe')
 await touch('End')
 await atRest('Missing')
 await expect(first).toContainText('Chris Park')
 const b=await first.boundingBox()
 const y=b.y+b.height*.5
 if(session){
   await touch('Start',right,y)
   await touch('Move',left,y)
   await touch('Cancel')
   await atRest('Missing')
 }
 await touch('Start',left,y)
 await touch('Move',right,y)
 await touch('End')
 await atRest('All notes')
 await touch('Start',left,midY)
 await touch('Move',right,midY)
 await touch('End')
 await atRest('All notes')
 await page.emulateMedia({reducedMotion:'reduce'})
 await touch('Start',right,midY)
 await touch('Move',left,midY)
 await expect(results.locator('[inert]')).toHaveCount(0)
 await touch('End')
 await atRest('Missing')
 await first.click()
 await expect(page.getByRole('heading',{name:'Record visit'})).toBeVisible()
})
