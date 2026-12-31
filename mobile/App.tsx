import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, AppState, Easing, Platform, View, StyleSheet, Keyboard, Modal } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native'
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
  focusManager,
  onlineManager,
} from '@tanstack/react-query'
import NetInfo from '@react-native-community/netinfo'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import * as LocalAuth from 'expo-local-authentication'
import * as ScreenCapture from 'expo-screen-capture'
import * as SecureStore from 'expo-secure-store'
import {
  useFonts,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
} from '@expo-google-fonts/outfit'
import { permissions } from '../src/lib/roles.js'
import { ThemeProvider } from './src/theme'
import { useTheme } from './src/palette'
import { Entry, Factor, Welcome } from './src/SignIn'
import { api, ApiError, hosted, current, logout, QA, type Login } from './src/auth'
import { Loading, Button, ErrorText, T, Mark } from './src/ui'
import { center, grow, noticeAlert } from './src/controls'
import { Space, useToday } from './src/data'
import type { Access } from './src/types'
import { Routes } from './src/Navigation'
import { Guest } from './src/Guest'
import { LaunchSplash } from './src/LaunchSplash'
import { DialogHost } from './src/Dialog'
void SplashScreen.preventAutoHideAsync().catch(() => {})
function Clinic({
  session,
  exit,
  onReady,
}: {
  session: Login
  exit: (reason?: string) => void
  onReady?: () => void
}) {
  const theme = useTheme(),
    cache = useQueryClient()
  const [factor, requireFactor] = useState(false)
  const [privacy, shield] = useState(false)
  const [lock, toggle] = useState<boolean | null>(null)
  const [locked, block] = useState(false)
  const [online, network] = useState(true)
  const attempted = useRef(false)
  const away = useRef(0)
  const key = 'kinefold-lock-' + session.user.id
  const signOut = () => exit()
  const expire = useCallback(
    (status: number) => {
      if (status === 401 || status === 423)
        exit(
          status === 423
            ? 'Contact your administrator to check clinic access.'
            : 'Your session expired. Please sign in again.',
        )
      if (status === 428) requireFactor(true)
    },
    [exit],
  )
  useEffect(() => {
    let alive = true
    SecureStore.getItemAsync(key)
      .then((v) => {
        if (alive) {
          block(v === 'yes')
          toggle(v === 'yes')
        }
      })
      .catch(() => {
        if (alive) exit('Unlock your device and sign in again.')
      })
    return () => {
      alive = false
    }
  }, [key, exit])
  const access = useQuery<Access>({
    queryKey: ['/access'],
    queryFn: ({ signal }) => api(session.user.id, '/access', { signal }),
    enabled: lock !== null && !locked && !factor,
    staleTime: 30000,
    refetchInterval: 120000,
    refetchIntervalInBackground: false,
  })
  const data = access.data
  const today = useToday(data?.practice?.zone || 'UTC')
  const error = access.error
  const roleKey = data?.member
    ? [data.member.id, data.member.org_id, data.member.job, data.member.prescribe].join(':')
    : ''
  useEffect(() => {
    if (roleKey)
      cache.removeQueries({
        predicate: (q) => q.queryKey[0] !== '/access' && q.queryKey[1] !== roleKey,
      })
  }, [cache, roleKey])
  useEffect(() => {
    if (error instanceof ApiError) void Promise.resolve().then(() => expire(error.status))
  }, [error, expire])
  useEffect(() => {
    const off = NetInfo.addEventListener((s) => {
      const connected = s.isConnected !== false && s.isInternetReachable !== false
      network(connected)
      onlineManager.setOnline(connected)
    })
    return off
  }, [])
  useEffect(() => {
    if (online && !locked && !factor)
      void cache.invalidateQueries({
        refetchType: 'active',
        predicate: (q) => q.state.data !== undefined || q.state.status === 'error',
      })
  }, [online, locked, factor, cache])
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        Keyboard.dismiss()
        away.current = Date.now()
        if (lock && !attempted.current) block(true)
        focusManager.setFocused(false)
        hosted?.stopAutoRefresh()
      }
      if (state === 'active') {
        if (away.current && Date.now() - away.current > 900000)
          exit('Sign in again after 15 minutes away.')
        away.current = 0
        focusManager.setFocused(true)
        hosted?.startAutoRefresh()
      }
      shield(state !== 'active')
    })
    return () => sub.remove()
  }, [exit, lock])
  async function authenticate() {
    if (attempted.current) return false
    attempted.current = true
    try {
      const r = await LocalAuth.authenticateAsync({
        promptMessage: 'Unlock Kinefold',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      })
      return r.success
    } catch {
      return false
    } finally {
      attempted.current = false
    }
  }
  async function toggleLock() {
    if (!lock && !(await LocalAuth.isEnrolledAsync())) {
      noticeAlert(
        'Set up device protection',
        'Enable fingerprint or face recognition in your device settings first.',
      )
      return
    }
    if (await authenticate()) {
      await SecureStore.setItemAsync(key, lock ? 'no' : 'yes')
      toggle(!lock)
    }
  }
  const clinicReady = lock !== null && (!access.isPending || locked || factor)
  useEffect(() => {
    if (clinicReady) onReady?.()
  }, [clinicReady, onReady])
  if (lock === null || (access.isPending && !locked && !factor)) return <Loading delay={400} />
  const unlock = locked ? (
    <Entry>
      <T size={26} weight={2}>
        Workspace locked
      </T>
      <Button
        title="Unlock"
        onPress={async () => {
          if (await authenticate()) block(false)
        }}
      />
      <Button kind="text" title="Sign out" onPress={signOut} />
    </Entry>
  ) : null
  if (locked && !data?.member) return unlock
  if (factor)
    return (
      <Factor
        retry={() => {
          requireFactor(false)
          void access.refetch()
        }}
        exit={signOut}
      />
    )
  if (
    !data ||
    (error instanceof ApiError && error.status > 0 && error.status < 500 && error.status !== 429)
  )
    return (
      <Entry>
        <T size={24} weight={2}>
          Clinic unavailable
        </T>
        <ErrorText error={error} retry={access.refetch} />
        <Button title="Sign out" kind="text" onPress={signOut} />
      </Entry>
    )
  if (!data.member)
    return (
      <>
      <Welcome
        access={data}
        session={session}
        reload={() => void access.refetch()}
        exit={signOut}
      />
      {!privacy && <DialogHost />}
      </>
    )
  const base = theme.dark ? DarkTheme : DefaultTheme
  return (
    <Space.Provider
      value={{
        ...data,
        rights: permissions(data.member),
        today,
        zone: data.practice.zone,
        email: session.user.email || '',
        signOut,
        expire,
        lock,
        toggleLock,
      }}
    >
      <View
        style={grow}
        accessibilityElementsHidden={privacy || locked}
        importantForAccessibility={privacy || locked ? 'no-hide-descendants' : 'auto'}
      >
        <NavigationContainer
          key={roleKey}
          theme={{
            ...base,
            colors: {
              ...base.colors,
              background: theme.paper,
              primary: theme.brand,
              card: theme.paper,
              text: theme.ink,
              border: theme.rule,
            },
          }}
        >
          <Routes />
        </NavigationContainer>
        {!online && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              alignItems: 'center',
              backgroundColor: theme.wash,
              paddingTop: Platform.OS === 'ios' ? 48 : 24,
            }}
          >
            <T size={13} color={theme.danger}>
              Offline. Reconnect to save changes.
            </T>
          </View>
        )}
        {privacy && (
          <View style={[StyleSheet.absoluteFill, center, { backgroundColor: theme.paper }]}>
            <Mark />
          </View>
        )}
      </View>
      {!locked && !privacy && <DialogHost key={roleKey} />}
      {locked && (
        <Modal
          visible
          transparent={false}
          statusBarTranslucent
          onRequestClose={() => {}}
          animationType="none"
        >
          <View style={[grow, { backgroundColor: theme.paper }]}>{unlock}</View>
        </Modal>
      )}
    </Space.Provider>
  )
}
function Account({
  session,
  exit,
  onReady,
}: {
  session: Login
  exit: (reason?: string) => void
  onReady?: () => void
}) {
  const [cache] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { networkMode: 'always', retry: false, refetchOnWindowFocus: true },
          mutations: { retry: false },
        },
      }),
  )
  useEffect(
    () => () => {
      cache.clear()
    },
    [cache],
  )
  return (
    <QueryClientProvider client={cache}>
      <Clinic session={session} exit={exit} onReady={onReady} />
    </QueryClientProvider>
  )
}
function Root() {
  const theme = useTheme()
  const [session, set] = useState<Login | null | undefined>()
  const [notice, say] = useState('')
  const [splashDone, finishSplash] = useState(false)
  const [clinicReady, setClinicReady] = useState(false)
  const [appReveal] = useState(() => new Animated.Value(0))
  const [fonts, fontError] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
  })
  const exiting = useRef(false)
  const hideSplash = useCallback(() => {
    void SplashScreen.hideAsync().catch(() => {})
  }, [])
  const handleClinicReady = useCallback(() => setClinicReady(true), [])
  const handleSplashExitStart = useCallback(() => {
    if (theme.reduced) {
      appReveal.setValue(1)
      return
    }
    Animated.timing(appReveal, {
      toValue: 1,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start()
  }, [appReveal, theme.reduced])
  const appReady =
    session === null || (Boolean(session) && clinicReady)
  const exit = useCallback((reason = '') => {
    if (exiting.current) return
    exiting.current = true
    say(reason)
    set(undefined)
    void logout()
      .catch(() => say('Could not finish signing out. Check your connection and sign out again.'))
      .finally(() => {
        set(null)
        exiting.current = false
      })
  }, [])
  useEffect(() => {
    if (!QA) {
      void ScreenCapture.preventScreenCaptureAsync().catch(() => {})
      if (Platform.OS === 'ios')
        void ScreenCapture.enableAppSwitcherProtectionAsync().catch(() => {})
    }
    let alive = true
    current()
      .then((s) => {
        if (alive) set(s)
      })
      .catch(() => {
        if (alive) {
          set(null)
          say('Sign in to resume your clinic.')
        }
      })
    const sub = hosted?.onAuthStateChange((event, s) => {
      if (!alive || exiting.current) return
      if (event === 'SIGNED_OUT') set(null)
      else if (s && event !== 'INITIAL_SESSION') set(s)
    })
    return () => {
      alive = false
      sub?.data.subscription.unsubscribe()
    }
  }, [])
  if (!fonts && !fontError) return null
  const contentStyle = splashDone
    ? grow
    : [
        grow,
        {
          opacity: appReveal,
          transform: theme.reduced
            ? []
            : [
                {
                  translateY: appReveal.interpolate({
                    inputRange: [0, 1],
                    outputRange: [14, 0],
                  }),
                },
                {
                  scale: appReveal.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.985, 1],
                  }),
                },
              ],
        },
      ]
  return (
    <View style={[grow, { backgroundColor: theme.paper }]}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Animated.View style={contentStyle}>
        {session !== undefined ? (
          session ? (
            <Account
              key={session.user.id}
              session={session}
              exit={exit}
              onReady={handleClinicReady}
            />
          ) : (
            <Guest notice={notice} onSession={set} />
          )
        ) : null}
      </Animated.View>
      {session === null && <DialogHost />}
      {!splashDone && (
        <LaunchSplash
          isReady={appReady}
          onReadyToDisplay={hideSplash}
          onExitStart={handleSplashExitStart}
          onFinish={() => finishSplash(true)}
        />
      )}
    </View>
  )
}
class Boundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <View style={[center, { padding: 28, backgroundColor: 'white', gap: 14 }]}>
        <T color="#182e31" size={18}>
          Kinefold could not open this screen.
        </T>
        <Button title="Reopen workspace" onPress={() => this.setState({ failed: false })} />
      </View>
    ) : (
      this.props.children
    )
  }
}
export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Boundary>
          <Root />
        </Boundary>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
