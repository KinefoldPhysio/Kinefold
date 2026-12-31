import { day, night, Theme, type Mode } from './palette'
import React, { useEffect, useState } from 'react'
import { AccessibilityInfo, Appearance, useColorScheme } from 'react-native'
import * as SecureStore from 'expo-secure-store'

export function ThemeProvider({ children }: React.PropsWithChildren) {
  const [mode, setMode] = useState<Mode>('system')
  const system = useColorScheme()
  const [reduced, motion] = useState(false)
  useEffect(() => {
    SecureStore.getItemAsync('kinefold-mode')
      .then((v) => {
        if (v === 'light' || v === 'dark') setMode(v)
      })
      .catch(() => {})
    AccessibilityInfo.isReduceMotionEnabled()
      .then(motion)
      .catch(() => {})
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', motion)
    return () => sub.remove()
  }, [])
  useEffect(() => {
    Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode)
  }, [mode])
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark')
  function change(m: Mode) {
    setMode(m)
    void SecureStore.setItemAsync('kinefold-mode', m).catch(() => {})
  }
  return (
    <Theme.Provider value={{ ...(dark ? night : day), reduced, mode, change }}>
      {children}
    </Theme.Provider>
  )
}
