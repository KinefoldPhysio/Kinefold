import React, { useState, useEffect } from 'react'
import { Animated, Easing, View } from 'react-native'
import { useTheme } from './palette'

export function Reveal({ open, children }: { open: boolean; children: React.ReactNode }) {
  const { reduced } = useTheme()
  const [amount] = useState(() => new Animated.Value(open ? 1 : 0))
  const [height, size] = useState(0)
  const [present, keep] = useState(open)
  if (open && !present) keep(true)
  useEffect(() => {
    if (!height) return
    const anim = Animated.timing(amount, {
      toValue: open ? 1 : 0,
      duration: reduced ? 0 : open ? 230 : 175,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    })
    anim.start(({ finished }) => {
      if (finished && !open) keep(false)
    })
    return () => anim.stop()
  }, [open, height, amount, reduced])
  if (!present && !open) return null
  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      style={{ overflow: 'hidden', height: Animated.multiply(amount, height), opacity: amount }}
    >
      <View
        onLayout={(e) => size(Math.ceil(e.nativeEvent.layout.height))}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingTop: 12 }}
      >
        {children}
      </View>
    </Animated.View>
  )
}
