import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { SecureStorage, KeychainAccess } from '@aparajita/capacitor-secure-storage'

export const native = Capacitor.isNativePlatform()
// Only the separate synthetic Android review build uses the USB loopback.
// Keep its code packaged in the APK. Never load remote JS into the native bridge.
export const usbReview=import.meta.env.CLINIC_LOCAL&&import.meta.env.CLINIC_USB&&native
export const apiOrigin = usbReview?'http://127.0.0.1:5187':native&&!import.meta.env.CLINIC_LOCAL ? import.meta.env.VITE_API_URL : ''
export const storage = native
  ? {
      getItem: async (key) => {
        const value = await SecureStorage.get(key, false, false)
        return typeof value==='string'?value:null
      },
      setItem: (key, value) =>
        SecureStorage.set(key, value, false, false, KeychainAccess.whenUnlockedThisDeviceOnly),
      removeItem: async (key) => {
        await SecureStorage.remove(key, false)
      },
    }
  : undefined

export async function openCalendar(url) {
  if (!native) return window.location.assign(url)
  if (new URL(url).origin !== apiOrigin || new URL(url).pathname!=='/api/calendar/start')
    throw new Error('Invalid calendar authorization address.')
  await Browser.open({ url })
}

export function installDeviceEvents() {
  const root = document.documentElement
  const view = window.visualViewport
  const adjust = () =>
    root.classList.toggle(
      'typing',
      !!view &&
        window.innerHeight - view.height > 120 &&
        document.activeElement?.matches('input,textarea,[contenteditable]'),
    )
  view?.addEventListener('resize', adjust)
  document.addEventListener('focusout', () => requestAnimationFrame(adjust))
  if (!native) return
  import('@capacitor/keyboard')
    .then(({ Keyboard }) => {
      Keyboard.addListener('keyboardWillShow', () => root.classList.add('keyboard-open'))
      Keyboard.addListener('keyboardDidHide', () => root.classList.remove('keyboard-open'))
    })
    .catch(() => {})
  document.documentElement.classList.add('native')
  const resume = () => window.dispatchEvent(new Event('focus'))
  App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) resume()
  })
  Browser.addListener('browserFinished', resume)
  App.addListener('backButton', ({ canGoBack }) => {
    const dialog = Array.from(document.querySelectorAll('dialog[open]')).at(-1)
    if (dialog instanceof HTMLDialogElement) {
      if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close()
    } else if (canGoBack) window.history.back()
    else App.minimizeApp()
  })
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const link = event.target.closest('a[target="_blank"]')
    if (!(link instanceof HTMLAnchorElement)) return
    event.preventDefault()
    if (link.protocol === 'https:') Browser.open({ url: link.href })
  })
}

export const shareTemplate=blob=>shareTextFile(blob,'kinefold-assessment-tabs.json','Assessment tabs')
export async function shareTextFile(blob,filename,title) {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  const file = { directory: Directory.Cache, path: 'share/'+filename }
  const { uri } = await Filesystem.writeFile({
    ...file,
    recursive: true,
    data: await blob.text(),
    encoding: Encoding.UTF8,
  })
  try {
    await Share.share({ title, files: [uri] })
  } finally {
    await Filesystem.deleteFile(file)
  }
}

export function tap() {
  if (native && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    import('@capacitor/haptics')
      .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
      .catch(() => {})
  }
}
