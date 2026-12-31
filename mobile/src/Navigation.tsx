import React, { useRef, useState, useCallback, useMemo, useEffect } from 'react'
import {
  View,
  Animated,
  StyleSheet,
  BackHandler,
  Keyboard,
  Platform,
  useWindowDimensions,
} from 'react-native'
import { PagerTouch } from './SwipeTabs'
import PagerView from 'react-native-pager-view'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { useFocusEffect } from '@react-navigation/native'
import { BlurView, BlurTargetView } from 'expo-blur'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  Sun,
  CalendarDays,
  UsersRound,
  NotebookPen,
  Ellipsis,
  MessagesSquare,
  Wallet,
  ChartNoAxesCombined,
  Package,
  ReceiptText,
  ClipboardList,
  Users,
  Settings,
  Dumbbell,
  LogOut,
  CalendarSync,
} from 'lucide-react-native'
import { useTheme, buzz } from './palette'
import { useNav, useSpace } from './data'
import { Page, Tap, T, Line, Title, Avatar } from './ui'
import { grow, useKeyboard, confirm } from './controls'
import { roleNames, clinicianList } from '../../src/lib/roles.js'
import { Day, Calendar, Appointment } from './Schedule'
import { Patients, PatientScreen, IntakeScreen, History } from './Patients'
import { Visits, VisitScreen, Note } from './Visits'
import { Library, ProgramScreen } from './Exercises'
import { Inbox, Conversation } from './Inbox'
import { Payments, Charge, Reports, Rent } from './Finance'
import { Expenses, Cost, Inventory, Stock } from './Operations'
import { Team, Staff, Preferences, Clinic, Rooms, Security } from './Practice'
import { Google } from './Google'
import { Assessments, Template } from './Templates'
import type { Pages } from './types'
const Stack = createNativeStackNavigator<Pages>()
const Pager = Animated.createAnimatedComponent(PagerView)

function More() {
  const { member, practice, rights, signOut } = useSpace()
  const nav = useNav()
  return (
    <Page root title="More" subtitle={practice.name}>
      <Line
        title={member.name}
        sub={roleNames[member.job]}
        leading={<Avatar name={member.name} size={50} />}
        onPress={() => nav.push('Settings')}
      />
      <View>
        <Title small>Workspace</Title>
        {rights.clinical && (
          <Line title="Messages" icon={MessagesSquare} onPress={() => nav.push('Inbox')} />
        )}
        {rights.clinical && (
          <Line title="Exercise library" icon={Dumbbell} onPress={() => nav.push('Library')} />
        )}
        {rights.clinical && (
          <Line title="Google Calendar" icon={CalendarSync} onPress={() => nav.push('Google')} />
        )}
        {rights.payments && (
          <Line title="Payments" icon={Wallet} onPress={() => nav.push('Payments', {})} />
        )}
        <Line title="Reports" icon={ChartNoAxesCombined} onPress={() => nav.push('Reports')} />
      </View>
      {rights.admin && (
        <View>
          <Title small>Manage clinic</Title>
          <Line title="Inventory" icon={Package} onPress={() => nav.push('Inventory')} />
          <Line title="Expenses" icon={ReceiptText} onPress={() => nav.push('Expenses')} />
          <Line
            title="Assessment templates"
            icon={ClipboardList}
            onPress={() => nav.push('Assessments')}
          />
          <Line title="Team" icon={Users} onPress={() => nav.push('Team')} />
        </View>
      )}
      <View>
        <Line title="Settings" icon={Settings} onPress={() => nav.push('Settings')} />
        <Line
          title="Sign out"
          danger
          icon={LogOut}
          onPress={() =>
            confirm('Sign out?', 'Close this workspace on your phone.', 'Sign out', signOut, true)
          }
        />
      </View>
    </Page>
  )
}
function Home() {
  const { rights, team } = useSpace()
  const c = useTheme(),
    insets = useSafeAreaInsets(),
    keyboard = useKeyboard(),
    { width } = useWindowDimensions()
  const [index, select] = useState(0)
  const [visited, mark] = useState(() => new Set([0]))
  useEffect(() => {
    const timer = setTimeout(() => {
      mark((prev) => (prev.has(1) ? prev : new Set([...prev, 1])))
    }, 450)
    return () => clearTimeout(timer)
  }, [])
  const pager = useRef<PagerView>(null)
  const supportsBlur = Platform.OS === 'ios' || Number(Platform.Version) >= 31
  const backdrop = useRef<React.ComponentRef<typeof View>>(null)
  const [base] = useState(() => new Animated.Value(0))
  const [offset] = useState(() => new Animated.Value(0))
  const position = Animated.add(base, offset)
  const dayHasTabs = Boolean(rights.desk && rights.clinical && clinicianList(team).length > 1)
  const tabs = [
    { label: 'My Day', Icon: Sun, Screen: Day, ownsSwipe: dayHasTabs },
    { label: 'Calendar', Icon: CalendarDays, Screen: Calendar, ownsSwipe: true },
    { label: 'Patients', Icon: UsersRound, Screen: Patients, ownsSwipe: true },
    rights.clinical
      ? { label: 'Visits', Icon: NotebookPen, Screen: Visits, ownsSwipe: true }
      : { label: 'Inbox', Icon: MessagesSquare, Screen: Inbox, ownsSwipe: true },
    { label: 'More', Icon: Ellipsis, Screen: More, ownsSwipe: false },
  ]
  const activeOwnsSwipe = tabs[index]?.ownsSwipe ?? false
  const pageRef = useRef({ index: 0, count: tabs.length, activeOwnsSwipe: false })
  useEffect(() => {
    pageRef.current = { index, count: tabs.length, activeOwnsSwipe }
  }, [index, tabs.length, activeOwnsSwipe])
  const move = useCallback(
    (i: number) => {
      const clamped = Math.max(0, Math.min(pageRef.current.count - 1, i))
      if (clamped === pageRef.current.index) return
      Keyboard.dismiss()
      mark((old) => new Set([...old, clamped]))
      if (c.reduced) {
        base.setValue(clamped)
        offset.setValue(0)
        pager.current?.setPageWithoutAnimation(clamped)
      } else pager.current?.setPage(clamped)
    },
    [c.reduced, base, offset],
  )
  const pagerControl = useMemo(
    () => ({
      setEnabled: (enabled: boolean) => {
        if (!pageRef.current.activeOwnsSwipe) pager.current?.setScrollEnabled(enabled)
      },
      stepPage: (delta: 1 | -1) => move(pageRef.current.index + delta),
    }),
    [move],
  )
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        if (index === 0) return false
        if (c.reduced) pager.current?.setPageWithoutAnimation(0)
        else pager.current?.setPage(0)
        return true
      })
      return () => listener.remove()
    }, [index, c.reduced]),
  )
  const w = Math.min(width - 24, 530)
  const unit = (w - 12) / tabs.length
  return (
    <PagerTouch.Provider value={pagerControl}>
      <View style={[grow, { backgroundColor: c.paper }]}>
        <BlurTargetView ref={backdrop} style={grow}>
          <Pager
            ref={pager}
            initialPage={0}
            scrollEnabled={!activeOwnsSwipe}
            style={grow}
            keyboardDismissMode="on-drag"
            offscreenPageLimit={4}
            overScrollMode="never"
            onPageScroll={Animated.event([{ nativeEvent: { position: base, offset } }], {
              useNativeDriver: true,
            })}
            onPageSelected={({ nativeEvent: { position: i } }) => {
              if (i !== index) buzz()
              select(i)
              mark((prev) => new Set([...prev, i, i - 1, i + 1]))
            }}
          >
            {tabs.map(({ label, Screen }, i) => (
              <View
                key={label}
                collapsable={false}
                style={grow}
                accessibilityElementsHidden={i !== index}
                importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}
              >
                {visited.has(i) && <Screen />}
              </View>
            ))}
          </Pager>
        </BlurTargetView>
        {!keyboard && (
          <View
            style={{
              position: 'absolute',
              alignSelf: 'center',
              bottom: Math.max(10, insets.bottom + 5),
              width: w,
              borderRadius: 34,
              boxShadow: c.dark ? '0 6px 23px #00000055' : '0 6px 22px #18353620',
            }}
          >
            <View
              accessibilityRole="tablist"
              style={{
                overflow: 'hidden',
                borderRadius: 34,
                backgroundColor: supportsBlur ? (c.dark ? '#0b0e0e63' : '#ffffff42') : c.paper,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: c.dark ? '#ffffff48' : '#ffffffdc',
              }}
            >
              <BlurView
                pointerEvents="none"
                tint={c.dark ? 'dark' : 'light'}
                intensity={72}
                blurReductionFactor={2.5}
                blurTarget={backdrop}
                blurMethod="dimezisBlurViewSdk31Plus"
                style={StyleSheet.absoluteFill}
              />
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: c.dark ? '#05090944' : '#ffffff32',
                    borderRadius: 34,
                    boxShadow: c.dark ? 'inset 0 1px 1px #ffffff26' : 'inset 0 1px 2px #ffffffff',
                  },
                ]}
              />
              <View style={{ flexDirection: 'row', padding: 5 }}>
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: 5,
                    bottom: 5,
                    left: 5,
                    width: unit,
                    backgroundColor: c.dark ? '#63bfa740' : '#c7eadd9c',
                    borderColor: c.dark ? '#98ffeb35' : '#ffffffad',
                    borderWidth: StyleSheet.hairlineWidth,
                    boxShadow: 'inset 0 1px 1px #ffffff44, 0 1px 5px #122c2b12',
                    borderRadius: 28,
                    transform: [
                      { translateX: Animated.multiply(c.reduced ? index : position, unit) },
                      {
                        scaleX: c.reduced
                          ? 1
                          : offset.interpolate({
                              inputRange: [0, 0.5, 1],
                              outputRange: [1, 1.1, 1],
                              extrapolate: 'clamp',
                            }),
                      },
                    ],
                  }}
                />
                {tabs.map(({ label, Icon }, i) => {
                  const active = index === i
                  return (
                    <View key={label} style={grow}>
                      <Tap
                        role="tab"
                        label={label}
                        selected={active}
                        onPress={() => move(i)}
                        style={{
                          height: 57,
                          alignItems: 'center',
                          gap: 3,
                          justifyContent: 'center',
                        }}
                      >
                        <Animated.View
                          style={{
                            transform: [
                              {
                                scale: c.reduced
                                  ? 1
                                  : position.interpolate({
                                      inputRange: [i - 1, i, i + 1],
                                      outputRange: [1, 1.09, 1],
                                      extrapolate: 'clamp',
                                    }),
                              },
                            ],
                          }}
                        >
                          <Icon
                            color={active ? c.brand : c.muted}
                            size={22}
                            strokeWidth={active ? 2.25 : 1.85}
                          />
                        </Animated.View>
                        <T
                          size={width < 365 ? 10.5 : 11.5}
                          maxFontSizeMultiplier={1.2}
                          color={active ? c.brand : c.muted}
                          weight={active ? 2 : 1}
                          numberOfLines={1}
                        >
                          {label}
                        </T>
                      </Tap>
                    </View>
                  )
                })}
              </View>
            </View>
          </View>
        )}
      </View>
    </PagerTouch.Provider>
  )
}
export function Routes() {
  const c = useTheme()
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: c.reduced ? 'none' : Platform.OS === 'android' ? 'slide_from_right' : 'default',
        gestureEnabled: true,
        contentStyle: { backgroundColor: c.paper },
      }}
    >
      <Stack.Screen name="Home" component={Home} />
      <Stack.Screen name="Appointment" component={Appointment} />
      <Stack.Screen name="Patient" component={PatientScreen} />
      <Stack.Screen name="Intake" component={IntakeScreen} />
      <Stack.Screen name="Visit" component={VisitScreen} />
      <Stack.Screen name="Note" component={Note} />
      <Stack.Screen name="Library" component={Library} />
      <Stack.Screen name="Program" component={ProgramScreen} />
      <Stack.Screen name="Inbox" component={Inbox} />
      <Stack.Screen name="Conversation" component={Conversation} />
      <Stack.Screen name="Payments" component={Payments} />
      <Stack.Screen name="Charge" component={Charge} />
      <Stack.Screen name="Reports" component={Reports} />
      <Stack.Screen name="Inventory" component={Inventory} />
      <Stack.Screen name="Stock" component={Stock} />
      <Stack.Screen name="Expenses" component={Expenses} />
      <Stack.Screen name="Cost" component={Cost} />
      <Stack.Screen name="Team" component={Team} />
      <Stack.Screen name="Staff" component={Staff} />
      <Stack.Screen name="Settings" component={Preferences} />
      <Stack.Screen name="Clinic" component={Clinic} />
      <Stack.Screen name="Rooms" component={Rooms} />
      <Stack.Screen name="Google" component={Google} />
      <Stack.Screen name="Assessments" component={Assessments} />
      <Stack.Screen name="Template" component={Template} />
      <Stack.Screen name="Rent" component={Rent} />
      <Stack.Screen name="History" component={History} />
      <Stack.Screen name="Security" component={Security} />
    </Stack.Navigator>
  )
}
