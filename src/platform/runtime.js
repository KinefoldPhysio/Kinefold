import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { SecureStorage, KeychainAccess } from '@aparajita/capacitor-secure-storage'

export const native = Capacitor.isNativePlatform()
export const apiOrigin = native ? import.meta.env.VITE_API_URL : ''
export const storage = native
  ? {
      getItem: (key) => SecureStorage.get(key, false, false),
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
    if (dialog) {
      if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close()
    } else if (canGoBack) window.history.back()
    else App.minimizeApp()
  })
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[target="_blank"]')
    if (!link) return
    event.preventDefault()
    if (link.protocol === 'https:') Browser.open({ url: link.href })
  })
}

export const shareTemplate=blob=>shareTextFile(blob,'physiomanager-assessment-tabs.json','Assessment tabs')
export async function shareTextFile(blob,filename,title) {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  const file = { directory: Directory.Cache, path: filename }
  const { uri } = await Filesystem.writeFile({
    ...file,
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

export async function shareExerciseFile(data) {
  return sharePrivateFile(data, 'exercises', 'kinefold', 'Exercise plan')
}
export async function sharePrivateFile(data, name, extension, title) {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  const file = {
    directory: Directory.Cache,
    path: 'Kinefold-' + name + '-' + crypto.randomUUID() + '.' + extension,
  }
  const { uri } = await Filesystem.writeFile({ ...file, data, encoding: Encoding.UTF8 })
  try {
    await Share.share({ title, files: [uri] })
  } finally {
    await Filesystem.deleteFile(file)
  }
}
