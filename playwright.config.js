import {defineConfig,devices} from '@playwright/test'
export default defineConfig({
 testDir:'./tests/flows', timeout:90000, expect:{timeout:12000},workers:2,
 use:{actionTimeout:14000,trace:'retain-on-failure',screenshot:'only-on-failure',baseURL:'http://127.0.0.1:4191'},
 projects:[
  {name:'desktop',use:{browserName:'chromium',viewport:{width:1440,height:950}}},
  {name:'tablet',use:{browserName:'chromium',viewport:{width:820,height:1100},hasTouch:true}},
  {name:'mobile',use:{browserName:'chromium',viewport:{width:375,height:812},isMobile:true,hasTouch:true}},
  {name:'iphone',use:{...devices['iPhone 13'],browserName:'webkit'}}
 ],
 webServer:{command:'node scripts/local.js --test',url:'http://127.0.0.1:4191/api/health',timeout:180000,reuseExistingServer:false}
})
