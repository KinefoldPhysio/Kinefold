import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, type LayoutChangeEvent } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { faces, useTheme } from './palette'
import { Mark, T } from './ui'

interface LaunchSplashProps {
  /** True once fonts and initial session check have completed. */
  isReady: boolean
  /** Called once laid out so the native splash screen can hide seamlessly. */
  onReadyToDisplay?: () => void
  /** Called right as the exit dissolve starts so the main app renders underneath. */
  onExitStart?: () => void
  /** Called after the exit dissolve finishes so the overlay can unmount. */
  onFinish?: () => void
}

const MARK_SIZE = 34
const LOCKUP_GAP = 1
const ESTIMATED_TAIL_WIDTH = 112

const MARK_ENTER_DURATION_MS = 280
const REVEAL_DELAY_MS = 220
const REVEAL_DURATION_MS = 480
const MIN_DISPLAY_MS = 780
const EXIT_DURATION_MS = 340
const REDUCED_EXIT_DURATION_MS = 100

const WORDMARK_TAIL = 'inefold'

/**
 * Brand launch overlay ported from Pochette (MoneyExpenseTracker AppLoadingScreen):
 * the Kinefold "K" mark settles dead-center, then glides left as "inefold" reveals
 * from its right edge, before dissolving into the app.
 */
export function LaunchSplash({
  isReady,
  onReadyToDisplay,
  onExitStart,
  onFinish,
}: LaunchSplashProps) {
  const c = useTheme()
  const insets = useSafeAreaInsets()
  const [isExiting, setIsExiting] = useState(false)
  const [tailWidth, setTailWidth] = useState(ESTIMATED_TAIL_WIDTH)

  const mountedAtRef = useRef<number | null>(null)
  const exitStartedRef = useRef(false)
  const finishedRef = useRef(false)
  const layoutNotifiedRef = useRef(false)
  const exitFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [containerOpacity] = useState(() => new Animated.Value(1))
  const [stageScale] = useState(() => new Animated.Value(1))
  const [stageY] = useState(() => new Animated.Value(0))
  const [stagePulse] = useState(() => new Animated.Value(1))

  const [markOpacity] = useState(() => new Animated.Value(c.reduced ? 1 : 0))
  const [markScale] = useState(() => new Animated.Value(c.reduced ? 1 : 0.86))
  const [revealProgress] = useState(() => new Animated.Value(c.reduced ? 1 : 0))

  const [footerOpacity] = useState(() => new Animated.Value(c.reduced ? 1 : 0))
  const [footerY] = useState(() => new Animated.Value(c.reduced ? 0 : 6))

  useEffect(() => {
    mountedAtRef.current = Date.now()
    return () => {
      if (exitFallbackRef.current) clearTimeout(exitFallbackRef.current)
    }
  }, [])

  // Guarantee native splash handoff even if onLayout fires late
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!layoutNotifiedRef.current) {
        layoutNotifiedRef.current = true
        onReadyToDisplay?.()
      }
    }, 50)
    return () => clearTimeout(timer)
  }, [onReadyToDisplay])

  // Choreography: K mark settles dead-center, then glides left as "inefold" reveals from its edge
  useEffect(() => {
    if (c.reduced) {
      markOpacity.setValue(1)
      markScale.setValue(1)
      revealProgress.setValue(1)
      footerOpacity.setValue(1)
      footerY.setValue(0)
      stagePulse.setValue(1)
      return
    }

    const settleEase = Easing.out(Easing.cubic)
    const glideEase = Easing.bezier(0.22, 1, 0.36, 1)

    const intro = Animated.parallel([
      Animated.timing(markOpacity, {
        toValue: 1,
        duration: MARK_ENTER_DURATION_MS,
        easing: settleEase,
        useNativeDriver: true,
      }),
      Animated.timing(markScale, {
        toValue: 1,
        duration: MARK_ENTER_DURATION_MS + 60,
        easing: glideEase,
        useNativeDriver: true,
      }),
      Animated.timing(revealProgress, {
        toValue: 1,
        delay: REVEAL_DELAY_MS,
        duration: REVEAL_DURATION_MS,
        easing: glideEase,
        useNativeDriver: true,
      }),
      Animated.timing(footerOpacity, {
        toValue: 1,
        delay: REVEAL_DELAY_MS + 260,
        duration: 420,
        easing: settleEase,
        useNativeDriver: true,
      }),
      Animated.timing(footerY, {
        toValue: 0,
        delay: REVEAL_DELAY_MS + 260,
        duration: 420,
        easing: settleEase,
        useNativeDriver: true,
      }),
    ])

    let pulseLoop: Animated.CompositeAnimation | null = null
    const pulseTimer = setTimeout(() => {
      if (exitStartedRef.current) return
      pulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(stagePulse, {
            toValue: 0.76,
            duration: 750,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(stagePulse, {
            toValue: 1,
            duration: 750,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      )
      pulseLoop.start()
    }, REVEAL_DELAY_MS + REVEAL_DURATION_MS + 180)

    intro.start()
    return () => {
      clearTimeout(pulseTimer)
      intro.stop()
      pulseLoop?.stop()
    }
  }, [c.reduced, markOpacity, markScale, revealProgress, footerOpacity, footerY, stagePulse])

  // Dissolve cleanly into the app once ready and the reveal choreography has completed
  useEffect(() => {
    if (!isReady || exitStartedRef.current) return

    const mountedAt = mountedAtRef.current ?? Date.now()
    const elapsed = Date.now() - mountedAt
    const minHold = c.reduced ? 0 : MIN_DISPLAY_MS
    const remaining = Math.max(0, minHold - elapsed)

    let raf1 = 0
    let raf2 = 0
    const timer = setTimeout(() => {
      // Wait two animation frames after the workspace mounts so layout settles
      // before starting the crossfade — prevents any frame drop or abrupt pop-in.
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          if (exitStartedRef.current) return
          exitStartedRef.current = true
          setIsExiting(true)
          onExitStart?.()

          stagePulse.stopAnimation()
          stagePulse.setValue(1)

          const exitDuration = c.reduced ? REDUCED_EXIT_DURATION_MS : EXIT_DURATION_MS
          const notifyFinished = () => {
            if (finishedRef.current) return
            finishedRef.current = true
            if (exitFallbackRef.current) {
              clearTimeout(exitFallbackRef.current)
              exitFallbackRef.current = null
            }
            onFinish?.()
          }

          exitFallbackRef.current = setTimeout(notifyFinished, exitDuration + 160)

          const animations: Animated.CompositeAnimation[] = [
            Animated.timing(containerOpacity, {
              toValue: 0,
              duration: exitDuration,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]
          if (!c.reduced) {
            animations.push(
              Animated.timing(stageScale, {
                toValue: 1.04,
                duration: exitDuration,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }),
              Animated.timing(stageY, {
                toValue: -6,
                duration: exitDuration,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }),
            )
          }
          Animated.parallel(animations).start(() => notifyFinished())
        })
      })
    }, remaining)

    return () => {
      clearTimeout(timer)
      if (raf1) cancelAnimationFrame(raf1)
      if (raf2) cancelAnimationFrame(raf2)
    }
  }, [isReady, c.reduced, onExitStart, onFinish, containerOpacity, stageScale, stageY, stagePulse])

  const handleLayout = useCallback(() => {
    if (!layoutNotifiedRef.current) {
      layoutNotifiedRef.current = true
      onReadyToDisplay?.()
    }
  }, [onReadyToDisplay])

  const handleTailLayout = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width
    if (width > 0) setTailWidth(width)
  }, [])

  const halfTravel = (tailWidth + LOCKUP_GAP) / 2
  const markTranslateX = revealProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [halfTravel, 0],
    extrapolate: 'clamp',
  })
  const tailClipTranslateX = revealProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [halfTravel - tailWidth, 0],
    extrapolate: 'clamp',
  })
  const tailTextTranslateX = revealProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [tailWidth, 0],
    extrapolate: 'clamp',
  })
  const tailTextOpacity = revealProgress.interpolate({
    inputRange: [0, 0.2],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  })

  return (
    <Animated.View
      onLayout={handleLayout}
      pointerEvents={isExiting ? 'none' : 'auto'}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Kinefold"
      style={[
        StyleSheet.absoluteFill,
        styles.container,
        { backgroundColor: c.paper, opacity: containerOpacity },
      ]}
    >
      <StatusBar style={c.dark ? 'light' : 'dark'} />

      <Animated.View
        style={[
          styles.lockup,
          {
            opacity: stagePulse,
            transform: [{ translateY: stageY }, { scale: stageScale }],
          },
        ]}
      >
        <Animated.View
          style={[
            styles.markWrap,
            {
              opacity: markOpacity,
              transform: [{ translateX: markTranslateX }, { scale: markScale }],
            },
          ]}
        >
          <Mark size={MARK_SIZE} flow />
        </Animated.View>

        <Animated.View
          collapsable={false}
          onLayout={handleTailLayout}
          style={[styles.tailClip, { transform: [{ translateX: tailClipTranslateX }] }]}
        >
          <Animated.View
            style={{
              opacity: tailTextOpacity,
              transform: [{ translateX: tailTextTranslateX }],
            }}
          >
            <T
              style={[
                styles.wordmarkTail,
                { color: c.ink, fontFamily: faces[2] },
              ]}
            >
              {WORDMARK_TAIL}
            </T>
          </Animated.View>
        </Animated.View>
      </Animated.View>

      <Animated.View
        style={[
          styles.footer,
          {
            bottom: Math.max(insets.bottom, 16) + 24,
            opacity: footerOpacity,
            transform: [{ translateY: footerY }],
          },
        ]}
      >
        <T size={13} muted>
          Physiotherapy workspace
        </T>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10000,
    elevation: 10000,
  },
  lockup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markWrap: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  tailClip: {
    marginLeft: LOCKUP_GAP,
    overflow: 'hidden',
    zIndex: 1,
  },
  wordmarkTail: {
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.9,
    includeFontPadding: false,
  },
  footer: {
    position: 'absolute',
    alignItems: 'center',
  },
})
