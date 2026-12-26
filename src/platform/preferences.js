import { Capacitor,SystemBars,SystemBarsStyle } from '@capacitor/core'
import { useSyncExternalStore } from 'react'
const system = window.matchMedia('(prefers-color-scheme: dark)')
let preference = 'light'
try {
  const saved = localStorage.getItem('physio-clinic-theme')
  if (['light', 'dark', 'system'].includes(saved)) preference = saved
} catch {
  /* device storage unavailable */
}
function paint() {
  const dark = preference === 'dark' || (preference === 'system' && system.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  if(Capacitor.isNativePlatform())void SystemBars.setStyle({style:dark?SystemBarsStyle.Dark:SystemBarsStyle.Light}).catch(()=>{})
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#151719' : '#258878')
}
system.addEventListener('change', paint)
paint()
const subscribe = (callback) => {
  window.addEventListener('appearance', callback)
  return () => window.removeEventListener('appearance', callback)
}
export function useTheme() {
  return useSyncExternalStore(subscribe, () => preference)
}
export function chooseTheme(value) {
  preference = value
  try {
    localStorage.setItem('physio-clinic-theme', value)
  } catch {
    /* apply for this session */
  }
  paint()
  window.dispatchEvent(new Event('appearance'))
}
