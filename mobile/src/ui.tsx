import { useTabSwipe, useModalGestures } from './SwipeTabs'
import { FormFlow } from './FormFlow'
import { useFormField } from './field-order'
import { row, grow, center, useKeyboard, type Options } from './controls'
import React, { type ReactNode, useEffect, useState } from 'react'
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Animated,
  Platform,
  AppState,
  KeyboardAvoidingView,
  RefreshControl,
  Switch,
  Keyboard,
  Easing,
  FlatList,
  Modal,
  type TextProps,
  type TextInputProps,
  type ViewStyle,
  type StyleProp,
} from 'react-native'
import { useSafeAreaInsets, SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Check,
  Clock3,
  X,
  Search,
  ChevronLeft,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react-native'
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import Svg, { ClipPath, Defs, Path } from 'react-native-svg'
import { ampm } from '../../src/lib/schedule.js'
import { initials } from '../../src/lib/dates.js'
import { friendlyDate } from '../../src/lib/date-selection.js'
import { CalendarPanel } from './CalendarPanel'
import { useTheme, faces, buzz } from './palette'
import { useNav, useSpace } from './data'

export function T({
  size = 16,
  weight = 0,
  muted,
  color,
  style,
  ...rest
}: TextProps & { size?: number; weight?: number; muted?: boolean; color?: string }) {
  const c = useTheme()
  return (
    <Text
      {...rest}
      style={[
        {
          color: color || (muted ? c.muted : c.ink),
          fontSize: size,
          fontFamily: faces[weight],
          lineHeight: Math.ceil(size * (size >= 22 ? 1.16 : 1.36)),
          letterSpacing: size >= 22 ? -0.65 : 0,
        },
        style,
      ]}
    />
  )
}
// Same paths, timing curve and stagger as public/kinefold-flow.svg.
const foldPath =
  'M1 10Q1 2 9 2H28Q35 2 35 10V27L57 5Q60 2 65 2H96C99 2 100 5 97 8L78 27Q70 35 62 39L26 58C21 61 20 66 24 70L41 87Q39 98 33 98H9Q1 98 1 90Z'
const tailPath = 'M58 48 97 90C100 94 98 98 93 98H62Q58 98 55 95L34 70Q30 65 36 61Z'
const MovingPath = Animated.createAnimatedComponent(Path)
const glide = Easing.bezier(0.42, 0, 0.35, 1)
function Stroke({ lower = false }: { lower?: boolean }) {
  const [progress] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1750,
        easing: Easing.linear,
        useNativeDriver: false,
        isInteraction: false,
      }),
    )
    const start = setTimeout(() => loop.start(), lower ? 420 : 0)
    return () => {
      clearTimeout(start)
      loop.stop()
    }
  }, [progress, lower])
  const length = lower ? 133 : 207
  return (
    <MovingPath
      clipPath={lower ? 'url(#lower)' : 'url(#upper)'}
      d={lower ? 'M19 25 L108 124' : 'M19 135 V65 Q19 50 33 41 L123 -18'}
      fill="none"
      strokeWidth={39}
      strokeLinecap="round"
      stroke={lower ? '#0c695e' : '#3ec6a3'}
      strokeDasharray={[length * 0.26, length * 1.2]}
      strokeDashoffset={progress.interpolate({
        inputRange: [0, 0.82, 1],
        outputRange: [length * 0.3, -1.05 * length, -1.05 * length],
        easing: glide,
      })}
      opacity={progress.interpolate({
        inputRange: [0, 0.23, 0.6, 0.82, 1],
        outputRange: [0, 0.85, 0.7, 0, 0],
        easing: glide,
      })}
    />
  )
}
export function Mark({
  size = 40,
  tint,
  flow = false,
}: {
  size?: number
  tint?: string
  flow?: boolean
}) {
  const c = useTheme()
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessible={false}>
      <Path fill={tint || (c.dark ? '#75d9c3' : '#0c695e')} d={foldPath} />
      <Path fill={tint || '#2ba98e'} d={tailPath} />
      {flow && !c.reduced && (
        <>
          <Defs>
            <ClipPath id="upper">
              <Path d={foldPath} />
            </ClipPath>
            <ClipPath id="lower">
              <Path d={tailPath} />
            </ClipPath>
          </Defs>
          <Stroke />
          <Stroke lower />
        </>
      )}
    </Svg>
  )
}
export function Loading({ delay = 340 }: { delay?: number }) {
  const c = useTheme()
  const [show, set] = useState(!delay)
  useEffect(() => {
    if (!delay) return
    const timer = setTimeout(() => set(true), delay)
    return () => clearTimeout(timer)
  }, [delay])
  return (
    <View
      accessibilityLabel="Loading"
      accessibilityRole="progressbar"
      style={[center, { minHeight: 150, backgroundColor: c.paper }]}
    >
      {(!delay || show) && <Mark flow size={delay ? 34 : 52} />}
    </View>
  )
}
type TapProps = {
  children: ReactNode
  onPress: () => void
  style?: StyleProp<ViewStyle>
  label?: string
  disabled?: boolean
  selected?: boolean
  role?: 'button' | 'tab' | 'radio'
  testID?: string
  expanded?: boolean
}
export function Tap({
  children,
  onPress,
  style,
  label,
  disabled,
  selected,
  role = 'button',
  testID,
  expanded,
}: TapProps) {
  const c = useTheme()
  const [scale] = useState(() => new Animated.Value(1))
  const flex = StyleSheet.flatten(style)?.flex
  function press(toValue: number) {
    if (c.reduced) return
    Animated.spring(scale, {
      toValue,
      stiffness: 550,
      damping: 34,
      mass: 0.65,
      useNativeDriver: true,
    }).start()
  }
  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityState={{ disabled: !!disabled, selected, expanded }}
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={() => press(0.973)}
      onPressOut={() => press(1)}
      style={({ pressed }) => ({ flex, opacity: disabled ? 0.45 : pressed ? 0.71 : 1 })}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  )
}
export function Button({
  title,
  onPress,
  icon: Icon,
  kind = 'primary',
  disabled,
  busy,
  small,
  testID,
}: {
  title: string
  onPress: () => void
  icon?: LucideIcon
  kind?: 'primary' | 'soft' | 'text' | 'danger'
  disabled?: boolean
  busy?: boolean
  small?: boolean
  testID?: string
}) {
  const c = useTheme()
  const color = kind === 'primary' ? 'white' : kind === 'danger' ? c.danger : c.brand
  return (
    <Tap
      testID={testID}
      disabled={disabled || busy}
      label={title}
      onPress={onPress}
      style={[
        row,
        {
          backgroundColor: kind === 'primary' ? c.solid : kind === 'soft' ? c.wash : 'transparent',
          minHeight: small ? 44 : 52,
          justifyContent: 'center',
          paddingHorizontal: small ? 9 : 15,
          borderRadius: 15,
          gap: 7,
        },
      ]}
    >
      {Icon && <Icon color={color} size={19} />}
      <T
        weight={2}
        color={color}
        size={small ? 15 : 16}
        style={{ flexShrink: 1, textAlign: 'center' }}
      >
        {busy ? 'Please wait…' : title}
      </T>
    </Tap>
  )
}
export function IconButton({
  icon: Icon,
  label,
  onPress,
  primary = false,
  disabled = false,
  plain = false,
}: {
  icon: LucideIcon
  label: string
  onPress: () => void
  primary?: boolean
  disabled?: boolean
  plain?: boolean
}) {
  const c = useTheme()
  return (
    <Tap
      label={label}
      onPress={onPress}
      disabled={disabled}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary ? c.solid : plain ? 'transparent' : c.wash,
      }}
    >
      <Icon size={22} color={primary ? 'white' : c.ink} strokeWidth={2} />
    </Tap>
  )
}
export function Title({
  children,
  right,
  small = false,
}: {
  children: ReactNode
  right?: ReactNode
  small?: boolean
}) {
  return (
    <View style={[row, { marginTop: 7, minHeight: 32 }]}>
      <T accessibilityRole="header" style={grow} size={small ? 17 : 20} weight={2}>
        {children}
      </T>
      {right}
    </View>
  )
}
export function Hairline() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: useTheme().rule }} />
}
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const c = useTheme()
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: c.wash,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <T size={Math.round(size * 0.36)} weight={2} color={c.brand}>
        {initials(name)}
      </T>
    </View>
  )
}
export function Line({
  title,
  sub,
  icon: Icon,
  leading,
  trailing,
  onPress,
  disabled,
  label,
  danger = false,
}: {
  title: string
  sub?: string
  icon?: LucideIcon
  leading?: ReactNode
  trailing?: ReactNode
  onPress?: () => void
  disabled?: boolean
  label?: string
  danger?: boolean
}) {
  const c = useTheme()
  const inner = (
    <View style={[row, { paddingVertical: 13, minHeight: 55 }]}>
      {leading ||
        (Icon && <Icon size={21} color={danger ? c.danger : c.brand} strokeWidth={1.8} />)}
      <View style={[grow, { gap: 3 }]}>
        <T weight={1} color={danger ? c.danger : c.ink}>
          {title}
        </T>
        {!!sub && (
          <T muted size={14}>
            {sub}
          </T>
        )}
      </View>
      {trailing}
      {!!onPress && <ChevronRight size={18} color={c.muted} />}
    </View>
  )
  return (
    <View>
      {onPress ? (
        <Tap label={label} onPress={onPress} disabled={disabled}>
          {inner}
        </Tap>
      ) : (
        inner
      )}
      <Hairline />
    </View>
  )
}
export function Empty({
  title,
  detail,
  children,
  icon: Icon,
}: {
  title: string
  detail?: string
  children?: ReactNode
  icon?: LucideIcon
}) {
  const c = useTheme()
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 32 }}>
      {Icon && <Icon color={c.brand} size={29} strokeWidth={1.6} />}
      <T weight={2} size={18} style={{ textAlign: 'center' }}>
        {title}
      </T>
      {!!detail && (
        <T muted size={15} style={{ textAlign: 'center', maxWidth: 320 }}>
          {detail}
        </T>
      )}
      {children}
    </View>
  )
}
export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  const c = useTheme()
  return (
    <View
      style={{ backgroundColor: error ? c.wash : c.mint, padding: 15, gap: 6, borderRadius: 14 }}
    >
      {typeof children === 'string' ? (
        <T size={15} color={error ? c.danger : c.brand}>
          {children}
        </T>
      ) : (
        children
      )}
    </View>
  )
}
export function ErrorText({ error, retry }: { error?: unknown; retry?: () => unknown }) {
  const c = useTheme()
  return error ? (
    <View style={{ gap: 6 }}>
      <T accessibilityRole="alert" size={15} color={c.danger}>
        {error instanceof Error ? error.message : String(error)}
      </T>
      {retry && (
        <Button small title="Try again" kind="soft" onPress={() => retry()} icon={RotateCcw} />
      )}
    </View>
  ) : null
}
export function Result({
  q,
  children,
}: {
  q: { data?: unknown; error: unknown; refetch: () => unknown }
  children: ReactNode
}) {
  if (q.error) return <ErrorText error={q.error} retry={q.refetch} />
  if (q.data === undefined) return <Loading />
  return <>{children}</>
}

type PageProps = React.PropsWithChildren<{
  title: string
  subtitle?: string
  right?: ReactNode
  root?: boolean
  footer?: ReactNode
  plain?: boolean
  refresh?: { refreshing: boolean; onRefresh: () => void }
  onBack?: () => void
  scroll?: boolean
  header?: ReactNode
  scrollEnabled?: boolean
  scrollRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>
}>
export function Page({
  title,
  subtitle,
  right,
  root,
  footer,
  plain,
  refresh,
  onBack,
  children,
  scroll = true,
  header,
  scrollEnabled = true,
  scrollRef,
}: PageProps) {
  const c = useTheme(),
    nav = useNav(),
    inset = useSafeAreaInsets(),
    keyboard = useKeyboard()
  const pad = keyboard ? 12 : root ? 100 + inset.bottom : footer ? 20 : 24 + inset.bottom
  return (
    <FormFlow>
      <KeyboardAvoidingView
        style={[grow, { backgroundColor: c.paper, paddingTop: inset.top }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[grow, { alignSelf: 'center', width: '100%', maxWidth: 820 }]}>
          {!plain && (
            <View
              style={[
                row,
                {
                  gap: 8,
                  paddingTop: root ? 14 : 6,
                  paddingHorizontal: root ? 20 : 12,
                  paddingBottom: root ? 14 : 8,
                  borderBottomWidth: root ? 0 : StyleSheet.hairlineWidth,
                  borderBottomColor: c.rule,
                },
              ]}
            >
              {!root && (
                <IconButton
                  icon={ChevronLeft}
                  label="Back"
                  plain
                  onPress={onBack || (() => nav.goBack())}
                />
              )}
              <View style={grow}>
                <T accessibilityRole="header" size={root ? 30 : 20} weight={2} numberOfLines={2}>
                  {title}
                </T>
                {!!subtitle && (
                  <T muted size={14} numberOfLines={2}>
                    {subtitle}
                  </T>
                )}
              </View>
              {right}
            </View>
          )}
          {header}
          {scroll ? (
            <ScrollView
              ref={scrollRef}
              scrollEnabled={scrollEnabled}
              style={grow}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingTop: root ? 4 : 18,
                paddingHorizontal: 20,
                paddingBottom: pad,
                gap: 16,
                flexGrow: 1,
              }}
              refreshControl={
                refresh ? (
                  <RefreshControl {...refresh} tintColor={c.brand} colors={[c.solid]} />
                ) : undefined
              }
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
          {footer && (
            <View
              style={{
                paddingHorizontal: 18,
                paddingTop: 10,
                paddingBottom: keyboard ? 8 : Math.max(inset.bottom, 13),
                gap: 6,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: c.rule,
                backgroundColor: c.paper,
              }}
            >
              {footer}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </FormFlow>
  )
}
export function Field({
  label,
  multi,
  tail,
  prefix,
  style,
  required = false,
  ...props
}: TextInputProps & {
  label?: string
  multi?: boolean
  tail?: ReactNode
  prefix?: ReactNode
  required?: boolean
}) {
  const c = useTheme()
  const [focus, set] = useState(false)
  const { ref, hasNext, advance } = useFormField(props.editable !== false && !props.readOnly)
  const extraAction =
    multi ||
    ['phone-pad', 'numeric', 'decimal-pad', 'number-pad'].includes(props.keyboardType || '')
  return (
    <View style={{ gap: 7 }}>
      {!!label && (
        <View style={[row, { minHeight: 21 }]}>
          <T weight={1} size={15} style={grow}>
            {label}
            {required ? ' *' : ''}
          </T>
          {focus && extraAction && (
            <Pressable onPress={advance} accessibilityRole="button" hitSlop={10}>
              <T weight={2} size={14} color={c.brand}>
                {hasNext ? 'Next' : 'Done'}
              </T>
            </Pressable>
          )}
        </View>
      )}
      <View
        style={[
          row,
          {
            gap: 0,
            borderRadius: 13,
            borderWidth: 1,
            borderColor: focus ? c.brand : c.rule,
            backgroundColor: props.editable === false ? c.wash : c.paper,
            paddingRight: tail ? 4 : 0,
          },
        ]}
      >
        {prefix}
        <TextInput
          {...props}
          ref={ref}
          returnKeyType={
            multi ? props.returnKeyType : hasNext ? 'next' : props.returnKeyType || 'done'
          }
          submitBehavior={multi ? 'newline' : 'submit'}
          onSubmitEditing={(event) => {
            if (!advance()) props.onSubmitEditing?.(event)
          }}
          accessibilityLabel={props.accessibilityLabel || label || props.placeholder}
          multiline={multi}
          onFocus={(e) => {
            set(true)
            props.onFocus?.(e)
          }}
          onBlur={(e) => {
            set(false)
            props.onBlur?.(e)
          }}
          placeholderTextColor={c.muted}
          selectionColor={c.brand}
          keyboardAppearance={c.dark ? 'dark' : 'light'}
          style={[
            grow,
            {
              fontSize: 16,
              color: c.ink,
              fontFamily: faces[0],
              minHeight: multi ? 94 : 49,
              textAlignVertical: multi ? 'top' : 'center',
              paddingHorizontal: 13,
              paddingVertical: 12,
            },
            style,
          ]}
        />
        {tail}
      </View>
    </View>
  )
}
export function Finder({
  value,
  onChange,
  placeholder = 'Search',
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  const c = useTheme()
  return (
    <View
      style={[
        row,
        { backgroundColor: c.wash, borderRadius: 15, paddingHorizontal: 12, gap: 9, minHeight: 48 },
      ]}
    >
      <Search size={20} color={c.muted} />
      <TextInput
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        value={value}
        onChangeText={onChange}
        returnKeyType="search"
        autoCorrect={false}
        style={[grow, { fontFamily: faces[0], color: c.ink, fontSize: 16, minHeight: 47 }]}
      />
      {!!value && <IconButton icon={X} label="Clear search" onPress={() => onChange('')} plain />}
    </View>
  )
}
export function Toggle({
  label,
  detail,
  value,
  onChange,
  disabled,
}: {
  label: string
  detail?: string
  value: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  const c = useTheme()
  return (
    <View style={[row, { minHeight: 48 }]}>
      <Pressable
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        disabled={disabled}
        onPress={() => onChange(!value)}
        style={({ pressed }) => [
          grow,
          { minHeight: 48, justifyContent: 'center', opacity: pressed ? 0.6 : 1 },
        ]}
      >
        <T weight={1}>{label}</T>
        {!!detail && (
          <T size={14} muted>
            {detail}
          </T>
        )}
      </Pressable>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={detail}
        trackColor={{ true: c.solid, false: c.rule }}
        value={!!value}
        onValueChange={onChange}
        disabled={disabled}
      />
    </View>
  )
}
export function Segment({
  items,
  value,
  onChange,
  label,
}: {
  items: Options
  value: string
  onChange: (s: string) => void
  label?: string
}) {
  const c = useTheme()
  const [width, set] = useState(0)
  const index = items.findIndex(([id]) => id === value)
  const swipe = useTabSwipe(
    index,
    items.map((item) => item[0]),
    onChange,
  )
  const [progress] = useState(() => new Animated.Value(Math.max(index, 0)))
  useEffect(() => {
    if (c.reduced) progress.setValue(index)
    else
      Animated.spring(progress, {
        toValue: index,
        useNativeDriver: true,
        stiffness: 280,
        damping: 28,
        mass: 0.85,
        overshootClamping: true,
      }).start()
  }, [index, c.reduced, progress])
  const count = items.length
  const itemWidth = (width - 8) / Math.max(1, count)
  const steps = Math.max(1, count - 1)
  const stretchInputs: number[] = []
  const stretchOutputs: number[] = []
  for (let i = 0; i < steps; i++) {
    stretchInputs.push(i, i + 0.5)
    stretchOutputs.push(1, 1.07)
  }
  stretchInputs.push(steps)
  stretchOutputs.push(1)
  const stretch = c.reduced
    ? 1
    : progress.interpolate({
        inputRange: stretchInputs,
        outputRange: stretchOutputs,
        extrapolate: 'clamp',
      })
  return (
    <View
      {...swipe}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      onLayout={(e) => set(e.nativeEvent.layout.width)}
      style={{
        flexDirection: 'row',
        backgroundColor: c.wash,
        borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.rule,
        padding: 4,
        alignItems: 'stretch',
      }}
    >
      {width > 0 && index >= 0 && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: 4,
            width: itemWidth,
            borderRadius: 11,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.dark ? '#ffffff14' : '#0000000c',
            backgroundColor: c.dark ? '#333333' : c.paper,
            boxShadow: c.dark ? '0 1px 4px #00000044' : '0 1px 4px #00000017',
            transform: [
              { translateX: Animated.multiply(progress, itemWidth) },
              { scaleX: stretch },
            ],
          }}
        />
      )}
      {items.map(([key, name], i) => (
        <View style={grow} key={key}>
          <Tap
            label={name}
            role="tab"
            selected={index === i}
            onPress={() => {
              if (key !== value) {
                buzz()
                onChange(key)
              }
            }}
            style={{
              minHeight: 40,
              paddingHorizontal: 3,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <T
              size={14}
              weight={index === i ? 2 : 1}
              muted={index !== i}
              style={{ textAlign: 'center' }}
            >
              {name}
            </T>
          </Tap>
        </View>
      ))}
    </View>
  )
}
export function Chips({
  items,
  value,
  onChange,
}: {
  items: Options
  value: string
  onChange: (v: string) => void
}) {
  const c = useTheme()
  const swipe = useTabSwipe(
    items.findIndex((item) => item[0] === value),
    items.map((item) => item[0]),
    onChange,
  )
  return (
    <View {...swipe} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
      {items.map(([key, name]) => (
        <Tap
          key={key}
          onPress={() => {
            buzz()
            onChange(key)
          }}
          selected={value === key}
          style={{
            justifyContent: 'center',
            minHeight: 43,
            paddingHorizontal: 13,
            borderRadius: 23,
            backgroundColor: value === key ? c.solid : c.wash,
          }}
        >
          <T size={15} weight={1} color={value === key ? 'white' : c.ink}>
            {name}
          </T>
        </Tap>
      ))}
    </View>
  )
}

export function Picker({
  label,
  items,
  value,
  onChange,
  placeholder = 'Choose',
  disabled,
  searchable = false,
  compact = false,
  inline,
}: {
  label: string
  inline?: string
  items: Options
  value?: string | null
  onChange: (s: string) => void
  placeholder?: string
  disabled?: boolean
  searchable?: boolean
  compact?: boolean
}) {
  const c = useTheme()
  const [open, set] = useState(false),
    [term, type] = useState('')
  useModalGestures(open)
  useEffect(() => {
    if (!open) return
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') { set(false); type('') }
    })
    return () => sub.remove()
  }, [open])
  const selected = items.find(([v]) => v === value)
  const filtered = term
    ? items.filter(([, n, d]) =>
        (n + ' ' + (d || '')).toLowerCase().includes(term.trim().toLowerCase()),
      )
    : items
  const close = () => {
    set(false)
    type('')
  }
  return (
    <View style={{ gap: 7 }}>
      {!compact && !inline && (
        <T weight={1} size={15}>
          {label}
        </T>
      )}
      <Tap
        disabled={disabled}
        label={label + ', ' + (selected?.[1] || placeholder)}
        onPress={() => {
          Keyboard.dismiss()
          set(true)
        }}
        style={[
          row,
          inline
            ? { minHeight: 46, paddingHorizontal: 11, gap: 5 }
            : {
                borderWidth: 1,
                borderColor: c.rule,
                minHeight: 51,
                paddingHorizontal: 13,
                paddingVertical: 9,
                borderRadius: 13,
              },
        ]}
      >
        <T style={inline ? undefined : grow} muted={!selected} weight={inline ? 1 : 0}>
          {inline || selected?.[1] || placeholder}
        </T>
        <ChevronDown color={c.muted} size={18} />
      </Tap>
      {open && (
        <Modal
          visible
          onRequestClose={close}
          animationType={c.reduced ? 'none' : 'slide'}
          presentationStyle="pageSheet"
          allowSwipeDismissal
        >
          <SafeAreaProvider>
            <SafeAreaView style={[grow, { backgroundColor: c.paper }]}>
              <View style={[row, { padding: 16 }]}>
                <T weight={2} size={22} style={grow}>
                  {label}
                </T>
                <IconButton icon={X} label="Close" onPress={close} />
              </View>
              {(items.length > 8 || searchable) && (
                <View style={{ marginHorizontal: 18, marginBottom: 10 }}>
                  <Finder value={term} onChange={type} />
                </View>
              )}
              <FlatList
                data={filtered}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 28 }}
                keyExtractor={(item) => item[0]}
                ListEmptyComponent={
                  <Empty title={items.length ? 'No results' : 'No options available'} />
                }
                renderItem={({ item: [key, name, detail] }) => (
                  <>
                    <Tap
                      selected={value === key}
                      onPress={() => {
                        buzz()
                        close()
                        onChange(key)
                      }}
                      style={[row, { minHeight: 57, paddingVertical: 13 }]}
                    >
                      <View style={grow}>
                        <T
                          weight={value === key ? 2 : 1}
                          color={value === key ? c.brand : c.ink}
                          size={17}
                        >
                          {name}
                        </T>
                        {!!detail && (
                          <T muted size={14}>
                            {detail}
                          </T>
                        )}
                      </View>
                      {value === key && <Check size={20} color={c.brand} />}
                    </Tap>
                    <Hairline />
                  </>
                )}
              />
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>
      )}
    </View>
  )
}
type DateFieldProps = {
  label: string
  value: string | null
  onChange: (v: string) => void
  time?: boolean
  optional?: boolean
  disabled?: boolean
  min?: string
  max?: string
  display?: string
}

export function DateField({
  label,
  value,
  onChange,
  time = false,
  optional = false,
  disabled = false,
  min,
  max,
  display,
}: DateFieldProps) {
  const c = useTheme()
  const { today } = useSpace()
  const [open, set] = useState(false)
  const [initialDate] = useState(() => new Date())
  useModalGestures(open)
  useEffect(() => {
    if (!open) return
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') set(false)
    })
    return () => sub.remove()
  }, [open])
  const rawTime = time && value ? new Date('2000-01-01T' + value + ':00') : initialDate
  const date = isNaN(rawTime.getTime()) ? initialDate : rawTime
  function pick(d: Date) {
    const pad = (n: number) => String(n).padStart(2, '0')
    onChange(pad(d.getHours()) + ':' + pad(d.getMinutes()))
  }
  const caption =
    display || (time ? (value ? ampm(value) : 'Choose a time') : friendlyDate(value, today))
  function choose() {
    Keyboard.dismiss()
    if (time && Platform.OS === 'android')
      DateTimePickerAndroid.open({ value: date, mode: 'time', onValueChange: (_, d) => pick(d) })
    else set(!open)
  }
  const Icon = time ? Clock3 : CalendarDays
  const invalid = !!(value && !time && ((min && value < min) || (max && value > max)))
  return (
    <View style={{ gap: 7 }}>
      {!display && (
        <T weight={1} size={15}>
          {label}
        </T>
      )}
      <Tap
        onPress={choose}
        disabled={disabled}
        label={label + ', ' + caption}
        style={[
          row,
          display
            ? { alignItems: 'center', minHeight: 44, justifyContent: 'center', gap: 4 }
            : {
                borderRadius: 13,
                paddingHorizontal: 12,
                minHeight: 51,
                borderWidth: 1,
                borderColor: invalid ? c.danger : c.rule,
                gap: 8,
              },
        ]}
      >
        {!display && <Icon size={18} color={c.muted} />}
        <T
          weight={display ? 2 : 0}
          size={display ? 18 : 15}
          style={display ? { flexShrink: 1 } : grow}
          adjustsFontSizeToFit={!!display}
          numberOfLines={display ? 1 : 2}
        >
          {caption}
        </T>
        {!time && !disabled && <ChevronDown size={16} color={c.muted} />}
      </Tap>
      {open && !disabled && !time && (
        <CalendarPanel
          {...{ value, min, max, optional, today }}
          close={() => set(false)}
          apply={(v) => {
            set(false)
            onChange(v)
          }}
        />
      )}
      {open && time && Platform.OS === 'ios' && (
        <View>
          <DateTimePicker
            value={date}
            mode="time"
            display="spinner"
            themeVariant={c.dark ? 'dark' : 'light'}
            accentColor={c.brand}
            onValueChange={(_, d) => pick(d)}
          />
          <Button
            small
            kind="text"
            title="Done"
            onPress={() => {
              pick(date)
              set(false)
            }}
          />
        </View>
      )}
    </View>
  )
}
export function Fold({
  title,
  children,
  initial = false,
  detail,
  icon: Icon,
}: {
  title: string
  children: ReactNode
  initial?: boolean
  detail?: string
  icon?: LucideIcon
}) {
  const [open, set] = useState(initial)
  const [height, measure] = useState(0)
  const [mounted, mount] = useState(initial)
  const c = useTheme()
  const [progress] = useState(() => new Animated.Value(initial ? 1 : 0))
  useEffect(() => {
    if (!height && open) return
    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: c.reduced ? 0 : open ? 245 : 185,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    })
    animation.start(({ finished }) => {
      if (finished && !open) mount(false)
    })
    return () => animation.stop()
  }, [open, height, c.reduced, progress])
  return (
    <View style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.rule }}>
      <Tap
        onPress={() => {
          if (!open) mount(true)
          set(!open)
        }}
        expanded={open}
        style={[row, { minHeight: 52, paddingVertical: 8 }]}
      >
        {Icon && <Icon size={20} color={c.brand} />}
        <T weight={2} size={16} style={grow}>
          {title}
        </T>
        {!!detail && (
          <T size={14} muted>
            {detail}
          </T>
        )}
        <Animated.View
          style={{
            transform: [
              {
                rotate: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '180deg'],
                }),
              },
            ],
          }}
        >
          <ChevronDown size={19} color={c.muted} />
        </Animated.View>
      </Tap>
      {mounted && (
        <Animated.View
          pointerEvents={open ? 'auto' : 'none'}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          style={{
            height: height ? Animated.multiply(progress, height) : initial ? undefined : 0,
            overflow: 'hidden',
            opacity: progress,
          }}
        >
          <View
            style={{
              position: height || !initial ? 'absolute' : 'relative',
              top: 0,
              left: 0,
              right: 0,
              paddingBottom: 16,
              gap: 13,
            }}
            onLayout={(e) => measure(Math.ceil(e.nativeEvent.layout.height))}
          >
            {children}
          </View>
        </Animated.View>
      )}
    </View>
  )
}
export function Facts({ items }: { items: Array<[string, unknown]> }) {
  return (
    <View style={{ gap: 13 }}>
      {items
        .filter(([, v]) => v != null && v !== '' && v !== '-')
        .map(([name, v], i) => (
          <View key={name + i} style={{ gap: 3 }}>
            <T size={14} muted weight={1}>
              {name}
            </T>
            <T selectable>{typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}</T>
          </View>
        ))}
    </View>
  )
}

export function Fade({ children, direction = 1 }: { children: ReactNode; direction?: number }) {
  const c = useTheme(),
    [value] = useState(() => new Animated.Value(c.reduced ? 1 : 0))
  useEffect(() => {
    const a = Animated.timing(value, {
      toValue: 1,
      duration: c.reduced ? 0 : 225,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    a.start()
    return () => a.stop()
  }, [value, c.reduced])
  return (
    <Animated.View
      style={{
        gap: 14,
        opacity: value,
        transform: [
          {
            translateX: value.interpolate({ inputRange: [0, 1], outputRange: [direction * 15, 0] }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  )
}
