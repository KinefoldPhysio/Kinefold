import { useState, useEffect } from 'react'
import { Keyboard, type ViewStyle } from 'react-native'
import { openDialog } from './dialog-actions'
export const row: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12 }
export const grow = { flex: 1 }
export const col: ViewStyle = { gap: 14 }
export const center: ViewStyle = { flex: 1, alignItems: 'center', justifyContent: 'center' }

export function useKeyboard() {
  const [visible, set] = useState(Keyboard.isVisible())
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => set(true)),
      b = Keyboard.addListener('keyboardDidHide', () => set(false))
    return () => {
      a.remove()
      b.remove()
    }
  }, [])
  return visible
}
export type Options = Array<[string, string, string?]>
export const options = (labels: Record<string, string>) => Object.entries(labels) as Options

export function confirm(
  title: string,
  detail: string,
  action: string,
  run: () => void,
  danger = false,
  cancelLabel = 'Go back',
) {
  openDialog({
    title,
    message: detail,
    confirmLabel: action,
    cancelLabel,
    destructive: danger,
    onConfirm: run,
  })
}

export function noticeAlert(title: string, detail?: string) {
  openDialog({
    title,
    message: detail,
    confirmLabel: 'OK',
    cancelLabel: null,
  })
}
