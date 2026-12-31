import React, { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native'
import { AlertTriangle, Info, Trash2 } from 'lucide-react-native'
import { buzz, useTheme } from './palette'
import { T } from './ui'

import { attachDialogHost, type Prompt } from './dialog-actions'

export function DialogHost() {
  const [current, display] = useState<Prompt | null>(null)
  useLayoutEffect(() => attachDialogHost(display), [])
  return current ? <PromptCard spec={current} close={() => display(null)} /> : null
}

function PromptCard({ spec, close }: { spec: Prompt; close: () => void }) {
  const c = useTheme()
  const [visible, setVisible] = useState(true)
  const closing = useRef(false)
  const [progress] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (closing.current) return
    if (c.reduced) {
      progress.setValue(1)
      return
    }
    const opening = Animated.timing(progress, {
      toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    })
    opening.start()
    return () => opening.stop()
  }, [c.reduced, progress])

  const destructive = Boolean(spec.destructive)
  const showCancel = spec.cancelLabel !== null
  const cancelLabel = spec.cancelLabel || 'Cancel'
  const confirmLabel = spec.confirmLabel || 'OK'
  const iconBg = destructive
    ? c.dark
      ? '#431a22'
      : '#fae6ea'
    : c.dark
      ? '#16362c'
      : '#e1f3ec'
  const iconColor = destructive ? c.danger : c.brand
  const cardScale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1],
  })

  function finish(approved: boolean) {
    if (closing.current) return
    closing.current = true
    setVisible(false)
    buzz(approved && destructive)
    const complete = () => {
      close()
      spec.resolve(approved)
    }
    if (c.reduced) return complete()
    Animated.timing(progress, {
      toValue: 0, duration: 150, easing: Easing.in(Easing.cubic), useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) complete()
    })
  }
  const dismiss = () => finish(false)
  const accept = () => finish(true)

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismiss}
    >
      <View style={styles.root} pointerEvents={visible ? 'auto' : 'none'}>
        <Animated.View
          style={[
            styles.backdrop,
            { backgroundColor: c.dark ? '#000000a6' : '#10212466', opacity: progress },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={dismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss dialog"
          />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              backgroundColor: c.dark ? '#171a1a' : c.paper,
              borderColor: c.dark ? '#ffffff1f' : c.rule,
              boxShadow: c.dark ? '0 14px 36px #00000088' : '0 14px 36px #182e3128',
              opacity: progress,
              transform: [{ scale: cardScale }],
            },
          ]}
        >
          <View style={[styles.iconBadge, { backgroundColor: iconBg }]}>
            {destructive ? (
              <Trash2 size={22} color={iconColor} strokeWidth={2.1} />
            ) : showCancel ? (
              <AlertTriangle size={22} color={iconColor} strokeWidth={2.1} />
            ) : (
              <Info size={22} color={iconColor} strokeWidth={2.1} />
            )}
          </View>

          <T size={19} weight={2} style={styles.title} accessibilityRole="header">
            {spec.title}
          </T>

          {!!spec.message && (
            <T size={14.5} muted style={styles.message}>
              {spec.message}
            </T>
          )}

          <View style={styles.actions}>
            {showCancel && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={cancelLabel}
                onPress={dismiss}
                style={({ pressed }) => [
                  styles.btn,
                  {
                    backgroundColor: c.wash,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}
              >
                <T size={15} weight={1} numberOfLines={1}>
                  {cancelLabel}
                </T>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              onPress={accept}
              style={({ pressed }) => [
                styles.btn,
                {
                  backgroundColor: destructive ? c.danger : c.solid,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <T size={15} weight={2} color="#ffffff" numberOfLines={1}>
                {confirmLabel}
              </T>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
    alignItems: 'center',
  },
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  message: {
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 6,
  },
  actions: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
  },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
})
