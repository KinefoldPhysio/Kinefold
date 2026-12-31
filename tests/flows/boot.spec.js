import {test,expect} from '@playwright/test'

test('cold start keeps one centered K through module and account loading',async({page},info)=>{
 const dark=['tablet','iphone'].includes(info.project.name)
 await page.addInitScript(mode=>localStorage.setItem('physio-clinic-theme',mode),dark?'dark':'light')
 let entry,app
 const waitEntry=new Promise(r=>{entry=r})
 const waitApp=new Promise(r=>{app=r})
 await page.route(/\/assets\/(index|App)-[^/]+\.js$/,async r=>{
   await (r.request().url().includes('/App-')?waitApp:waitEntry)
   await r.continue()
 })
 try{
   await page.goto('/',{waitUntil:'commit'})
   const logo=page.locator('.boot-wait img')
   await expect(logo).toBeVisible()
   await expect(logo).toHaveCSS('opacity','1')
   const original=await logo.elementHandle()
   const frame=()=>original.evaluate(el=>{
     const rect=el.getBoundingClientRect()
     return [el.isConnected,rect.x,rect.y,rect.width,rect.height,getComputedStyle(el).opacity,getComputedStyle(el.parentElement).backgroundColor]
   })
   const before=await frame()
   expect(before[6]).toBe(dark?'rgb(20, 24, 27)':'rgb(255, 255, 255)')
   entry()
   await expect(page.locator('[data-boot-pending]')).toBeAttached()
   expect(await frame()).toEqual(before)
   app()
   await expect(page.getByRole('heading',{name:'Welcome to Kinefold'})).toBeVisible()
   await expect(logo).toBeHidden()
 }finally{entry();app()}
})
