// Run against the synthetic Android QA package on a 720 x 1600 test emulator.
const { run } = require('./emulator.cjs')
async function test() {
  const {dateKey, formatDate} = await import('../../src/lib/dates.js')
  const {movePeriod} = await import('../../src/lib/schedule.js')
  const today = dateKey(new Date(), 'Asia/Beirut')
  const title = day => formatDate(day, { day:undefined, year:'numeric' })
  const heading = day => 'check:Choose month and year, currently ' + title(day)
  await run([
    'launch','login:admin','wait:3000','tap:Calendar','wait:1500','tap:Go to date','wait:1000',
    heading(today),'swipe:580,781,113,782,500','wait:1000',heading(movePeriod(today,'month',1)),
    'swipe:113,782,580,781,500','wait:1000',heading(today),
    'tap:Choose month and year','check:Confirm month and year',
    'tap:Confirm month and year','tap:Tomorrow','check:Go to date',
    'tap:Go to date','tap:Today','check:Go to date','shot:date-navigation',
  ])
  console.log('Clinic date, swipe both ways, wheels, Tomorrow and Today passed')
}
test().catch(error=>{
  console.error(error.message.replace(/input text .+$/gm,'[entry redacted]'))
  process.exitCode=1
})
