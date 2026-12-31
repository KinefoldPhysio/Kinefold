import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Animated,
  BackHandler,
  Easing,
  I18nManager,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ArrowRight, Eye, EyeOff, ShieldCheck, Building2, MailCheck } from 'lucide-react-native'
import { useFocusEffect } from '@react-navigation/native'
import { FormFlow } from './FormFlow'
import { hosted, QA, login, challenge, resetPassword, api, type Login } from './auth'
import { Button, ErrorText, Field, IconButton, Mark, T, Notice, Title, Picker } from './ui'
import { row, grow, confirm } from './controls'
import { useTheme } from './palette'
import type { Access } from './types'
import { roleNames } from '../../src/lib/roles.js'

type Mode = 'login' | 'register' | 'confirm' | 'request' | 'reset'
const pages = {
  login: ['Welcome back', 'Sign in to your clinic workspace.', 'Sign in'],
  register: [
    'Create account',
    'Use your invitation email if you’re joining a clinic.',
    'Create account',
  ],
  confirm: ['Check your email', 'Enter the code sent to your email address.', 'Confirm email'],
  request: ['Forgot password?', 'We’ll email you a code to reset your password.', 'Send code'],
  reset: ['Reset password', 'Enter your email code and a new password.', 'Update password'],
}
export function Entry({ children }: { children: React.ReactNode }) {
  const c = useTheme(),
    { width, height } = useWindowDimensions()
  const mark = Math.min(width * 0.7, 259)
  return (
    <SafeAreaView style={[grow, { backgroundColor: c.paper }]}>
      <KeyboardAvoidingView style={grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 20 }}
          style={grow}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 520,
              alignSelf: 'center',
              flexGrow: 1,
              paddingHorizontal: 26,
            }}
          >
            <View
              style={{
                height: Math.min(210, Math.max(112, height * 0.24)),
                justifyContent: 'center',
              }}
            >
              <View
                pointerEvents="none"
                style={{ position: 'absolute', right: -mark * 0.52, top: -mark * 0.17 }}
              >
                <Mark size={mark} />
              </View>
              <View style={[row, { gap: 9 }]}>
                <Mark size={36} />
                <T weight={2} size={28}>
                  Kinefold
                </T>
              </View>
            </View>
            <View style={{ gap: 17, marginTop: 24 }}>
              <FormFlow>{children}</FormFlow>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
export function SignIn({
  onSession,
  notice,
  openProgram,
}: {
  openProgram: () => void
  onSession: (s: Login) => void
  notice: string
}) {
  const [mode, step] = useState<Mode>('login'),
    [address, email] = useState(''),
    [password, pass] = useState(''),
    [code, type] = useState(''),
    [factor, totp] = useState('')
  const [visible, show] = useState(false),
    [error, warn] = useState(''),
    [busy, working] = useState(false),
    [hint, say] = useState(notice)
  const [title, sub, action] = pages[mode]
  const { reduced } = useTheme()
  const [travel] = useState(() => new Animated.Value(0))
  const [leaving, setLeaving] = useState(false)
  const changing = useRef(false)
  const change = useCallback(
    (next: Mode, text = '') => {
      if (changing.current) return
      Keyboard.dismiss()
      const dir = (next === 'login' ? -1 : 1) * (I18nManager.isRTL ? -1 : 1)
      const swap = () => {
        warn('')
        say(text)
        pass('')
        type('')
        totp('')
        show(false)
        step(next)
      }
      if (reduced || mode === next) {
        swap()
        return
      }
      changing.current = true
      setLeaving(true)
      Animated.timing(travel, {
        toValue: -dir,
        duration: 105,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return
        travel.setValue(dir)
        swap()
      })
    },
    [travel, mode, reduced],
  )
  useLayoutEffect(() => {
    if (!changing.current) return
    Animated.timing(travel, {
      toValue: 0,
      duration: reduced ? 0 : 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        changing.current = false
        setLeaving(false)
      }
    })
  }, [mode, travel, reduced])
  useEffect(() => () => travel.stopAnimation(), [travel])
  useFocusEffect(
    useCallback(() => {
      if (mode === 'login') return
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!busy) change('login')
        return true
      })
      return () => listener.remove()
    }, [busy, change, mode]),
  )
  const addressValue = address.trim().toLowerCase()
  const withCode = mode === 'confirm' || mode === 'reset'
  const withPassword = mode === 'login' || mode === 'register' || mode === 'reset'
  async function submit(resend = false) {
    if (busy || changing.current) return
    Keyboard.dismiss()
    working(true)
    warn('')
    say('')
    try {
      if (!/^\S+@\S+\.\S+$/.test(addressValue)) throw Error('Enter a valid email address.')
      if (resend || mode === 'request') {
        const result =
          mode === 'confirm'
            ? await hosted!.resend({ type: 'signup', email: addressValue })
            : await hosted!.resetPasswordForEmail(addressValue)
        if (result.error) throw result.error
        change(mode === 'confirm' ? 'confirm' : 'reset', 'Check your inbox for the latest code.')
        return
      }
      if (withCode && !/^\d{6,10}$/.test(code)) throw Error('Enter the code from your email.')
      if (withPassword && (!password || (mode !== 'login' && password.length < (QA ? 12 : 6))))
        throw Error(
          'Enter ' +
            (mode === 'login' ? 'your password.' : 'at least ' + (QA ? 12 : 6) + ' characters.'),
        )
      if (mode === 'reset') {
        await resetPassword(addressValue, code, password, factor)
        change('login', 'Password updated. Sign in to continue.')
        return
      }
      if (mode === 'confirm') {
        const result = await hosted!.verifyOtp({ email: addressValue, token: code, type: 'signup' })
        if (result.error) throw result.error
        if (result.data.session) onSession(result.data.session)
        else change('login', 'Email confirmed.')
        return
      }
      const session = await login(addressValue, password, mode === 'register')
      if (session) onSession(session)
      else change('confirm')
    } catch (e: any) {
      if (e.code === 'email_not_confirmed') change('confirm')
      else
        warn(
          e.code === 'invalid_credentials'
            ? 'Check your email and password.'
            : e.message || 'Could not reach sign-in. Try again.',
        )
    } finally {
      working(false)
    }
  }
  return (
    <Entry>
      <Animated.View
        pointerEvents={leaving ? 'none' : 'auto'}
        style={{
          opacity: travel.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
          transform: [{ translateX: Animated.multiply(travel, 44) }],
        }}
      >
        <View key={mode} style={{ gap: 14 }}>
          <View style={{ marginBottom: 12, gap: 7 }}>
            <T weight={2} size={32} accessibilityRole="header">
              {title}
            </T>
            <T muted>{sub}</T>
          </View>
          {QA && (
            <T size={13} muted>
              Local testing with fictional data only
            </T>
          )}
          <Field
            label="Email address"
            value={address}
            onChangeText={email}
            autoComplete="email"
            keyboardType="email-address"
            autoCorrect={false}
            autoCapitalize="none"
            editable={!withCode && !busy}
          />
          {withCode && (
            <Field
              label="Email code"
              value={code}
              onChangeText={type}
              autoComplete="one-time-code"
              keyboardType="number-pad"
              maxLength={10}
            />
          )}
          {withPassword && (
            <Field
              label={mode === 'reset' ? 'New password' : 'Password'}
              value={password}
              onChangeText={pass}
              maxLength={256}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry={!visible}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              onSubmitEditing={mode === 'reset' ? undefined : () => void submit()}
              returnKeyType="go"
              tail={
                <IconButton
                  icon={visible ? EyeOff : Eye}
                  plain
                  label={visible ? 'Hide password' : 'Show password'}
                  onPress={() => show(!visible)}
                />
              }
            />
          )}
          {withPassword && mode !== 'login' && (
            <T size={14} muted>
              At least {QA ? 12 : 6} characters
            </T>
          )}
          {mode === 'reset' && (
            <Field
              label="Authenticator code if enabled"
              value={factor}
              keyboardType="number-pad"
              maxLength={6}
              onChangeText={totp}
            />
          )}
          <ErrorText error={error} />
          {!!hint && <Notice>{hint}</Notice>}
          <Button title={action} icon={ArrowRight} onPress={() => void submit()} busy={busy} />
          <View style={[row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
            {mode === 'login' && !QA && (
              <Button
                kind="text"
                small
                title="Forgot password?"
                disabled={busy}
                onPress={() => change('request')}
              />
            )}
            <Button
              title={mode === 'login' ? 'Create account' : 'Back to sign in'}
              kind="text"
              small
              disabled={busy}
              onPress={() => change(mode === 'login' ? 'register' : 'login')}
            />
            {withCode && (
              <Button
                title="Resend code"
                kind="text"
                small
                disabled={busy}
                onPress={() => void submit(true)}
              />
            )}
          </View>
          {mode === 'login' && (
            <Button
              title="Open my exercise plan"
              kind="soft"
              disabled={busy}
              onPress={() => {
                pass('')
                openProgram()
              }}
            />
          )}
        </View>
      </Animated.View>
    </Entry>
  )
}
export function Factor({ retry, exit }: { retry: () => void; exit: () => void }) {
  const [code, set] = useState(''),
    [error, warn] = useState(''),
    [busy, working] = useState(false)
  async function send() {
    working(true)
    try {
      await challenge(hosted!, code)
      retry()
    } catch {
      warn('Check the current code in your authenticator app.')
    } finally {
      working(false)
    }
  }
  return (
    <Entry>
      <Title>Two-step verification</Title>
      <Field
        label="Authenticator code"
        value={code}
        onChangeText={set}
        maxLength={6}
        keyboardType="number-pad"
        autoComplete="one-time-code"
      />
      <ErrorText error={error} />
      <Button
        title="Verify code"
        icon={ShieldCheck}
        onPress={send}
        busy={busy}
        disabled={code.length !== 6}
      />
      <Button title="Sign out" kind="text" onPress={exit} />
    </Entry>
  )
}
export function Welcome({
  access,
  session,
  reload,
  exit,
}: {
  access: Access
  session: Login
  reload: () => void
  exit: () => void
}) {
  const [name, set] = useState(''),
    [practice, label] = useState(''),
    [error, warn] = useState(''),
    [busy, working] = useState(false)
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const [zone, choose] = useState(tz)
  const zones = Array.from(
    new Set([tz, 'UTC', 'Asia/Beirut', ...((Intl as any).supportedValuesOf?.('timeZone') || [])]),
  )
  async function send(path: string, body: unknown) {
    working(true)
    warn('')
    try {
      await api(session.user.id, path, { method: 'POST', body })
      reload()
    } catch (e: any) {
      warn(e.message)
    } finally {
      working(false)
    }
  }
  return (
    <Entry>
      <T size={27} weight={2}>
        Welcome to Kinefold
      </T>
      <T muted>{session.user.email}</T>
      {access.invitations.map((i) => (
        <View key={i.id} style={{ gap: 9 }}>
          <Title>{i.clinic}</Title>
          <T>{roleNames[i.job as keyof typeof roleNames]}</T>
          {i.terms && (
            <T>
              {i.terms === 'fixed'
                ? 'Monthly rent $' + (i.rate / 100).toFixed(2)
                : i.rate / 100 + '% of receipts'}
            </T>
          )}
          <Button
            title="Accept invitation"
            icon={MailCheck}
            busy={busy}
            onPress={() =>
              confirm(
                'Join ' + i.clinic + '?',
                'Accept this clinic role with the signed-in email.',
                'Join',
                () => void send('/invitations/' + i.id + '/respond', { accept: true }),
              )
            }
          />
          <Button
            title="Decline"
            kind="text"
            disabled={busy}
            onPress={() =>
              confirm(
                'Decline invitation?',
                'You will need a new invitation to join.',
                'Decline',
                () => void send('/invitations/' + i.id + '/respond', { accept: false }),
                true,
              )
            }
          />
        </View>
      ))}
      {!access.invitations.length && (
        <>
          <T muted>Joining a team? Ask the administrator to invite this email, then check again.</T>
          <Button title="Check invitations" kind="soft" onPress={reload} />
          <Title>Create your own clinic</Title>
          <Field label="Your full name" value={name} onChangeText={set} maxLength={90} />
          <Field label="Clinic name" value={practice} onChangeText={label} maxLength={90} />
          <Picker
            label="Clinic time zone"
            items={zones.map((v) => [v, v])}
            value={zone}
            onChange={choose}
          />
          <Button
            title="Create clinic"
            disabled={!name.trim() || !practice.trim()}
            busy={busy}
            icon={Building2}
            onPress={() => void send('/practice', { practice, name, zone })}
          />
        </>
      )}
      <ErrorText error={error} />
      <Button title="Sign out" kind="text" onPress={exit} />
    </Entry>
  )
}
