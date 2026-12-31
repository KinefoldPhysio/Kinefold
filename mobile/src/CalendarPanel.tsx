import React, { useEffect, useRef, useState } from 'react'
import {
  Animated,
  Easing,
  FlatList,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  type LucideIcon,
} from 'lucide-react-native'
import { datePanel, readableDay, selectionMonth, weekdays } from '../../src/lib/date-selection.js'
import { faces, useTheme, buzz } from './palette'

type Option = { key: string; label: string }
function Wheel({
  label,
  options,
  value,
  choose,
}: {
  label: string
  options: Option[]
  value: string
  choose: (k: string) => void
}) {
  const c = useTheme()
  const ref = useRef<FlatList<Option>>(null)
  const index = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  )
  const position = useRef(index * 40)
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const dragging = useRef(false)
  const selectIndex = (i: number) => {
    dragging.current = false
    clearTimeout(idle.current)
    const item = options[Math.min(options.length - 1, Math.max(0, i))]
    if (item && item.key !== value) choose(item.key)
  }
  useEffect(() => {
    clearTimeout(idle.current)
    dragging.current = false
    ref.current?.scrollToOffset({ offset: index * 40, animated: false })
    return () => clearTimeout(idle.current)
  }, [index, options.length])
  const scroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    position.current = e.nativeEvent.contentOffset.y
    if (!dragging.current) return
    clearTimeout(idle.current)
    idle.current = setTimeout(() => selectIndex(Math.round(position.current / 40)), 125)
  }
  return (
    <View
      style={{ flex: label === 'Month' ? 1.35 : 1, height: 200 }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: options[index]?.label }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) =>
        selectIndex(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
      }
    >
      <FlatList
        ref={ref}
        data={options}
        extraData={value}
        keyExtractor={(o) => o.key}
        contentContainerStyle={{ paddingVertical: 80 }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        snapToInterval={40}
        decelerationRate="fast"
        bounces={false}
        nestedScrollEnabled
        getItemLayout={(_, i) => ({ length: 40, offset: i * 40 + 80, index: i })}
        contentOffset={{ x: 0, y: index * 40 }}
        onScrollBeginDrag={() => {
          clearTimeout(idle.current)
          dragging.current = false
        }}
        onScrollEndDrag={(e) => {
          dragging.current = true
          scroll(e)
        }}
        onScroll={scroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          if (dragging.current) selectIndex(Math.round(e.nativeEvent.contentOffset.y / 40))
        }}
        renderItem={({ item, index: i }) => (
          <Pressable onPress={() => selectIndex(i)} style={styles.wheelItem}>
            <Text
              maxFontSizeMultiplier={1.4}
              style={{
                color: i === index ? c.brand : c.muted,
                fontSize: 16,
                fontFamily: faces[i === index ? 2 : 0],
                opacity: Math.abs(i - index) > 1 ? 0.66 : 1,
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        )}
      />
    </View>
  )
}

function Control({
  label,
  icon: Icon,
  action,
}: {
  label: string
  icon: LucideIcon
  action: (() => void) | null
}) {
  const c = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!action}
      accessibilityState={{ disabled: !action }}
      onPress={action ?? undefined}
      style={({ pressed }) => [
        styles.control,
        { opacity: action ? 1 : 0.32, backgroundColor: pressed ? c.wash : 'transparent' },
      ]}
    >
      <Icon color={c.muted} size={19} />
    </Pressable>
  )
}

export type CalendarProps = {
  value: string | null
  today: string
  min?: string
  max?: string
  optional?: boolean
  close: () => void
  apply: (day: string) => void
}

export function CalendarPanel({ value, today, min, max, optional, close, apply }: CalendarProps) {
  const c = useTheme()
  const [month, setMonth] = useState(() => selectionMonth(value || today, min, max))
  const [wheels, toggle] = useState(false)
  const panel = datePanel(month, today, min, max)
  const [motion] = useState(() => new Animated.Value(1))
  const [direction, setDirection] = useState(1)
  const go = (target: string | null) => {
    if (!target || target === month) return
    setDirection(month > target ? -1 : 1)
    setMonth(target)
    if (!wheels && !c.reduced) {
      motion.setValue(0)
      Animated.timing(motion, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start()
    }
    buzz()
  }
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) =>
      Math.abs(g.dx) > 10 && Math.abs(g.dx) > 1.5 * Math.abs(g.dy),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 34 && Math.abs(g.dx) > 1.4 * Math.abs(g.dy))
        go(g.dx < 0 ? panel.next : panel.previous)
    },
  })
  const pick = (day: string) => {
    buzz()
    apply(day)
  }
  return (
    <Modal
      visible
      transparent
      animationType={c.reduced ? 'none' : 'fade'}
      onRequestClose={close}
      statusBarTranslucent
    >
      <SafeAreaProvider>
        <SafeAreaView style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={close}>
          <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
          <View style={[styles.panel, { backgroundColor: c.paper, borderColor: c.rule }]}>
            <ScrollView
              bounces={false}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.line}>
                {wheels ? (
                  <View style={styles.control} />
                ) : (
                  <Control
                    label="Previous month"
                    icon={ChevronLeft}
                    action={panel.previous ? () => go(panel.previous) : null}
                  />
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    wheels
                      ? 'Back to calendar days'
                      : 'Choose month and year, currently ' + panel.title
                  }
                  accessibilityState={{ expanded: wheels }}
                  onPress={() => toggle(!wheels)}
                  style={[
                    styles.line,
                    { flex: 1, gap: 6, minHeight: 44, justifyContent: 'center' },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.25}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{ fontFamily: faces[2], color: c.ink, fontSize: 17, flexShrink: 1 }}
                  >
                    {panel.title}
                  </Text>
                  <ChevronDown
                    size={15}
                    color={c.muted}
                    style={{ transform: [{ rotate: wheels ? '180deg' : '0deg' }] }}
                  />
                </Pressable>
                {wheels ? (
                  <Control
                    icon={Check}
                    label="Confirm month and year"
                    action={() => toggle(false)}
                  />
                ) : (
                  <Control
                    label="Next month"
                    icon={ChevronRight}
                    action={panel.next ? () => go(panel.next) : null}
                  />
                )}
              </View>
              {wheels ? (
                <View style={[styles.line, { height: 298 }]}>
                  <View
                    pointerEvents="none"
                    style={{
                      height: 40,
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      borderRadius: 13,
                      backgroundColor: c.wash,
                    }}
                  />
                  <Wheel
                    label="Month"
                    value={panel.current}
                    options={panel.availableMonths}
                    choose={go}
                  />
                  <Wheel
                    label="Year"
                    value={String(panel.year)}
                    options={panel.years.map((key) => ({ key: String(key), label: String(key) }))}
                    choose={(year) => go(selectionMonth(year + month.slice(4), min, max))}
                  />
                </View>
              ) : (
                <View {...swipe.panHandlers} style={{ overflow: 'hidden' }}>
                  <View style={[styles.line, { height: 34 }]}>
                    {weekdays.map((key) => (
                      <Text
                        key={key}
                        maxFontSizeMultiplier={1.35}
                        style={{
                          textAlign: 'center',
                          flex: 1,
                          fontFamily: faces[1],
                          fontSize: 13,
                          color: c.muted,
                        }}
                      >
                        {key}
                      </Text>
                    ))}
                  </View>
                  <Animated.View
                    style={{
                      opacity: motion,
                      transform: [
                        {
                          translateX: motion.interpolate({
                            inputRange: [0, 1],
                            outputRange: [direction * 18, 0],
                          }),
                        },
                      ],
                    }}
                  >
                    {Array.from({ length: 6 }, (_, i) => (
                      <View key={i} style={styles.line}>
                        {panel.days.slice(i * 7, i * 7 + 7).map((day) => {
                          const current = day === today,
                            chosen = day === value,
                            enabled = panel.valid(day)
                          return (
                            <Pressable
                              key={day}
                              onPress={() => pick(day)}
                              disabled={!enabled}
                              accessibilityRole="button"
                              accessibilityLabel={(current ? 'Today, ' : '') + readableDay(day)}
                              accessibilityState={{ selected: chosen, disabled: !enabled }}
                              style={[styles.day, { opacity: enabled ? 1 : 0.34 }]}
                            >
                              {({ pressed }) => (
                                <View
                                  style={[
                                    styles.circle,
                                    {
                                      backgroundColor: chosen
                                        ? c.solid
                                        : pressed
                                          ? c.wash
                                          : 'transparent',
                                      borderColor: current ? c.brand : 'transparent',
                                    },
                                  ]}
                                >
                                  <Text
                                    allowFontScaling
                                    maxFontSizeMultiplier={1.35}
                                    style={{
                                      color: chosen
                                        ? 'white'
                                        : day.slice(0, 7) === panel.current.slice(0, 7)
                                          ? c.ink
                                          : c.muted,
                                      fontFamily: faces[chosen || current ? 2 : 0],
                                      fontSize: 15,
                                    }}
                                  >
                                    {Number(day.slice(-2))}
                                  </Text>
                                </View>
                              )}
                            </Pressable>
                          )
                        })}
                      </View>
                    ))}
                  </Animated.View>
                </View>
              )}
              <View
                style={[
                  styles.line,
                  {
                    flexWrap: 'wrap',
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderColor: c.rule,
                    marginTop: 7,
                    paddingTop: 5,
                  },
                ]}
              >
                {[
                  ...panel.shortcuts,
                  ...(optional && value ? [{ key: '', label: 'Clear' }] : []),
                ].map((s) => (
                  <Pressable
                    key={s.key}
                    accessibilityRole="button"
                    accessibilityLabel={s.key ? s.label : 'Clear date'}
                    onPress={() => pick(s.key)}
                    style={({ pressed }) => ({
                      opacity: pressed ? 0.55 : 1,
                      paddingHorizontal: 6,
                      minHeight: 44,
                      justifyContent: 'center',
                    })}
                  >
                    <Text style={{ color: c.brand, fontFamily: faces[1], fontSize: 14 }}>
                      {s.label}
                    </Text>
                  </Pressable>
                ))}
                <View style={{ marginLeft: 'auto' }}>
                  <Control icon={X} label="Close calendar" action={close} />
                </View>
              </View>
            </ScrollView>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#091d2a62',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  panel: {
    width: '100%',
    maxWidth: 370,
    maxHeight: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    padding: 12,
  },
  control: {
    height: 44,
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  day: { flex: 1, height: 44, justifyContent: 'center', alignItems: 'center' },
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelItem: { height: 40, justifyContent: 'center', alignItems: 'center' },
  line: { flexDirection: 'row', alignItems: 'center' },
})
