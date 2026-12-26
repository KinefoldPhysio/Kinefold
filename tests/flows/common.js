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
 await page.getByRole('button',{name:'Create account'}).click()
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
 await expect(page.locator('[aria-current=page][href="#/'+key+'"]').first()).toBeAttached()
}
