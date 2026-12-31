import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  Animated,
  I18nManager,
  Keyboard,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Context as FormContext } from './field-order'
import { PagerTouch, overlayOwnsGesture } from './SwipeTabs'
import { buzz, faces, useTheme } from './palette'
import { T } from './ui'

const TAB_TRACK_INSET = 4
const PAGER_SPRING = {
  stiffness: 280,
  damping: 28,
  mass: 0.85,
  overshootClamping: true,
  useNativeDriver: true,
}

export type SwipeTabOption<T extends string = string> = readonly [T, string, (string | undefined)?]

export interface SwipeTabPagerProps<T extends string> {
  items: readonly SwipeTabOption<T>[]
  value: T
  onChange: (next: T) => void
  renderPage: (value: T, index: number) => React.ReactNode
  label?: string
  swipeEnabled?: boolean
  fill?: boolean
  headerPaddingHorizontal?: number
  tabBarStyle?: StyleProp<ViewStyle>
  renderBelowTabBar?: React.ReactNode
  gap?: number
}

function buildStretchCurve(count: number) {
  const inputRange: number[] = []
  const outputRange: number[] = []
  const steps = Math.max(1, count - 1)
  for (let i = 0; i < steps; i++) {
    inputRange.push(i, i + 0.5)
    outputRange.push(1, 1.07)
  }
  inputRange.push(steps)
  outputRange.push(1)
  return { inputRange, outputRange }
}

export function TabLabel({
  label,
  index,
  progress,
  activeColor,
  inactiveColor,
  size = 14,
}: {
  label: string
  index: number
  progress: Animated.Value
  activeColor: string
  inactiveColor: string
  size?: number
}) {
  const selectedOpacity = progress.interpolate({
    inputRange: [index - 1, index, index + 1],
    outputRange: [0, 1, 0],
    extrapolate: 'clamp',
  })
  const baseOpacity = progress.interpolate({
    inputRange: [index - 1, index, index + 1],
    outputRange: [1, 0, 1],
    extrapolate: 'clamp',
  })
  return (
    <View pointerEvents="none" style={styles.labelWrap}>
      {/* Active (bold) face sets the label width so both layers stay aligned. */}
      <Animated.View style={{ opacity: selectedOpacity }}>
        <T
          size={size}
          weight={2}
          color={activeColor}
          numberOfLines={1}
          style={{ textAlign: 'center', fontFamily: faces[2] }}
        >
          {label}
        </T>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, { opacity: baseOpacity }]}
      >
        <T
          size={size}
          weight={1}
          color={inactiveColor}
          numberOfLines={1}
          style={{ textAlign: 'center', fontFamily: faces[1] }}
        >
          {label}
        </T>
      </Animated.View>
    </View>
  )
}

function AnimatedSwipePage({
  index,
  active,
  pageWidth,
  progress,
  reduced,
  fill,
  children,
}: {
  index: number
  active: boolean
  pageWidth: number
  progress: Animated.Value
  reduced: boolean
  fill?: boolean
  children: React.ReactNode
}) {
  const opacity = reduced
    ? 1
    : progress.interpolate({
        inputRange: [index - 1, index - 0.65, index, index + 0.65, index + 1],
        outputRange: [0.42, 0.68, 1, 0.68, 0.42],
        extrapolate: 'clamp',
      })
  const scale = reduced
    ? 1
    : progress.interpolate({
        inputRange: [index - 1, index, index + 1],
        outputRange: [0.96, 1, 0.96],
        extrapolate: 'clamp',
      })
  const translateY = reduced
    ? 0
    : progress.interpolate({
        inputRange: [index - 1, index, index + 1],
        outputRange: [8, 0, 8],
        extrapolate: 'clamp',
      })
  const form = useContext(FormContext)
  return (
    <Animated.View
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[
        { width: pageWidth },
        fill && styles.fillPage,
        !fill && !active && { position: 'absolute', left: index * pageWidth, top: 0 },
        !fill && active && { marginLeft: index * pageWidth },
        { opacity, transform: [{ scale }, { translateY }] },
      ]}
    >
      <FormContext.Provider value={active ? form : null}>{children}</FormContext.Provider>
    </Animated.View>
  )
}

/**
 * Unified Pochette-style SwipeTabPager (exact choreography from MoneyExpenseTracker):
 * - Single horizontal gesture owner on root tabs (outer Home PagerView disables user drag
 *   on tabs that mount a SwipeTabPager, eliminating Android ViewPager2 / ComposePagerView races).
 * - Continuous finger-tracked pill translation + elastic 1.07x stretch + two-layer label crossfade
 *   + page depth (opacity, scale, translateY).
 * - Outward swipe past the first or last inner tab cleanly calls pager.stepPage(-1 | 1).
 */
export function SwipeTabPager<T extends string>({
  items,
  value,
  onChange,
  renderPage,
  label,
  swipeEnabled = true,
  fill = false,
  headerPaddingHorizontal = 0,
  tabBarStyle,
  renderBelowTabBar,
  gap = 12,
}: SwipeTabPagerProps<T>) {
  const c = useTheme()
  const pager = useContext(PagerTouch)
  const { width: windowWidth } = useWindowDimensions()
  const count = items.length
  const activeIdx = Math.max(
    0,
    items.findIndex(([id]) => id === value),
  )

  const [tabBarWidth, setTabBarWidth] = useState(0)
  const [pageWidth, setPageWidth] = useState(Math.max(240, windowWidth))
  const [progress] = useState(() => new Animated.Value(activeIdx))
  useEffect(() => {
    if (c.reduced) {
      progress.setValue(activeIdx)
      return
    }
    const spring = Animated.spring(progress, { ...PAGER_SPRING, toValue: activeIdx })
    spring.start()
    return () => spring.stop()
  }, [activeIdx, c.reduced, progress])

  const switchToIndex = useCallback(
    (nextIdx: number, velocity?: number) => {
      const clamped = Math.max(0, Math.min(count - 1, nextIdx))
      if (clamped !== activeIdx) {
        Keyboard.dismiss()
        buzz()
        onChange(items[clamped][0])
        return
      }
      if (c.reduced) {
        progress.setValue(clamped)
      } else {
        Animated.spring(progress, {
          ...PAGER_SPRING,
          toValue: clamped,
          velocity: velocity ?? 0,
        }).start()
      }
    },
    [activeIdx, count, items, onChange, c.reduced, progress],
  )

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => {
          if (overlayOwnsGesture()) return false
          if (!swipeEnabled || count <= 1) return false
          return Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.25
        },
        onPanResponderGrant: () => {
          progress.stopAnimation()
        },
        onPanResponderMove: (_, g) => {
          if (pageWidth <= 0 || c.reduced) return
          const sign = I18nManager.isRTL ? -1 : 1
          const raw = activeIdx - (g.dx * sign) / pageWidth
          // Keep edge pages flush so the outer pager slides cleanly without exposing an empty strip.
          const clamped = Math.max(0, Math.min(count - 1, raw))
          progress.setValue(clamped)
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          const w = pageWidth || 1
          const sign = I18nManager.isRTL ? -1 : 1
          const dx = g.dx * sign
          const vx = g.vx * sign
          const forward = dx < -w * 0.18 || (dx < -20 && vx < -0.3)
          const back = dx > w * 0.18 || (dx > 20 && vx > 0.3)
          const rawTarget = activeIdx + (forward ? 1 : back ? -1 : 0)
          if (rawTarget < 0 || rawTarget >= count) {
            progress.setValue(activeIdx)
            pager.stepPage(rawTarget < 0 ? -1 : 1)
            return
          }
          const velocity = Math.max(-4, Math.min(4, (-vx * 1000) / w))
          switchToIndex(rawTarget, velocity)
        },
        onPanResponderTerminate: () => {
          switchToIndex(activeIdx)
        },
      }),
    [activeIdx, count, pageWidth, c.reduced, pager, progress, swipeEnabled, switchToIndex],
  )

  const slotW = Math.max(0, (tabBarWidth - TAB_TRACK_INSET * 2) / Math.max(1, count))
  const stretchCurve = useMemo(() => buildStretchCurve(count), [count])
  const stretchScale = c.reduced
    ? 1
    : progress.interpolate({
        inputRange: stretchCurve.inputRange,
        outputRange: stretchCurve.outputRange,
        extrapolate: 'clamp',
      })
  const trackTranslateX = progress.interpolate({
    inputRange: [0, Math.max(1, count - 1)],
    outputRange: [0, -Math.max(1, count - 1) * pageWidth],
    extrapolate: 'clamp',
  })

  return (
    <View
      {...panResponder.panHandlers}
      style={[fill && styles.fillContainer, { gap }]}
    >
      <View
        style={{
          paddingHorizontal: headerPaddingHorizontal,
          gap: renderBelowTabBar ? gap : 0,
        }}
      >
        <View
          accessibilityRole="tablist"
          accessibilityLabel={label}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width
            if (w > 0 && w !== tabBarWidth) setTabBarWidth(w)
          }}
          style={[
            styles.tabTrack,
            {
              backgroundColor: c.wash,
              borderColor: c.rule,
            },
            tabBarStyle,
          ]}
        >
          {slotW > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.tabPill,
                {
                  width: slotW,
                  backgroundColor: c.dark ? '#333333' : c.paper,
                  borderColor: c.dark ? '#ffffff14' : '#0000000c',
                  boxShadow: c.dark ? '0 1px 4px #00000044' : '0 1px 4px #00000017',
                  transform: [
                    { translateX: Animated.multiply(progress, slotW) },
                    { scaleX: stretchScale },
                  ],
                },
              ]}
            />
          )}
          {items.map(([key, name], i) => {
            const active = i === activeIdx
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityLabel={name}
                accessibilityState={{ selected: active }}
                onPress={() => switchToIndex(i)}
                style={styles.tabButton}
              >
                <TabLabel
                  label={name}
                  index={i}
                  progress={progress}
                  activeColor={c.ink}
                  inactiveColor={c.muted}
                />
              </Pressable>
            )
          })}
        </View>
        {renderBelowTabBar}
      </View>

      <View
        style={[styles.pagerViewport, fill ? styles.fillContainer : styles.inlineViewport]}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width)
          if (w > 0 && w !== pageWidth) setPageWidth(w)
        }}
      >
        <Animated.View
          style={[
            styles.pagerTrack,
            fill && styles.fillTrack,
            {
              width: pageWidth * count,
              transform: [{ translateX: trackTranslateX }],
            },
          ]}
        >
          {items.map(([key], i) => (
            <AnimatedSwipePage
              key={key}
              index={i}
              active={i === activeIdx}
              pageWidth={pageWidth}
              progress={progress}
              reduced={c.reduced}
              fill={fill}
            >
              {renderPage(key, i)}
            </AnimatedSwipePage>
          ))}
        </Animated.View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  fillContainer: {
    flex: 1,
  },
  fillTrack: {
    flex: 1,
    alignItems: 'stretch',
  },
  fillPage: {
    flex: 1,
  },
  inlineViewport: {
    minHeight: 280,
  },
  tabTrack: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 14,
    padding: TAB_TRACK_INSET,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tabPill: {
    position: 'absolute',
    top: TAB_TRACK_INSET,
    bottom: TAB_TRACK_INSET,
    left: TAB_TRACK_INSET,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tabButton: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 3,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  labelWrap: {
    maxWidth: '100%',
  },
  pagerViewport: {
    width: '100%',
    overflow: 'hidden',
  },
  pagerTrack: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
})
