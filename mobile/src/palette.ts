import { createContext, useContext } from 'react'
import * as Haptics from 'expo-haptics'
export const day = {
  dark: false,
  paper: '#ffffff',
  ink: '#182e31',
  muted: '#54686b',
  rule: '#e1e7e9',
  wash: '#f3f6f7',
  brand: '#176957',
  solid: '#176957',
  mint: '#e1f3ec',
  danger: '#a53748',
  blue: '#2855a4',
  blueWash: '#eaf1ff',
  veil: '#ffffffed',
}
export const night = {
  dark: true,
  paper: '#000000',
  ink: '#f6f7f7',
  muted: '#b1b9bc',
  rule: '#333333',
  wash: '#191919',
  brand: '#8bdbbd',
  solid: '#166955',
  mint: '#16362c',
  danger: '#ffa7b3',
  blue: '#a5c5ff',
  blueWash: '#1b2e4b',
  veil: '#161616ed',
}
export const faces = [
  'Outfit_400Regular',
  'Outfit_500Medium',
  'Outfit_600SemiBold',
  'Outfit_700Bold',
]
export type Mode = 'system' | 'light' | 'dark'
export const Theme = createContext({
  ...day,
  reduced: false,
  mode: 'system' as Mode,
  change: (_m: Mode) => {},
})
export const useTheme = () => useContext(Theme)

export const buzz = (ok = false) =>
  void (
    ok
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.selectionAsync()
  ).catch(() => {})
