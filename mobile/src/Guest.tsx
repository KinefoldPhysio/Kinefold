import React, { useState, useEffect, useRef, useCallback } from 'react'
import { View, AppState, Keyboard, Platform } from 'react-native'
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { Dumbbell } from 'lucide-react-native'
import { origin, type Login } from './auth'
import { programGrant } from '../../src/lib/handout-link.js'
import { useTheme, buzz } from './palette'
import { SignIn } from './SignIn'
import { ProgramContent } from './Exercises'
import { Page, Field, Button, ErrorText, T, Toggle, Notice } from './ui'
import { shortDate } from './logic'
import type { Program } from './types'

type Handout = {
  practice: string
  program: Program
  done: number[]
  today: string
  expires: string
}
const Stack = createNativeStackNavigator<{ Start: undefined; Plan: undefined }>()
export function Guest({ notice, onSession }: { notice: string; onSession: (s: Login) => void }) {
  const c = useTheme()
  return (
    <NavigationContainer theme={c.dark ? DarkTheme : DefaultTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          gestureEnabled: true,
          animation: c.reduced
            ? 'none'
            : Platform.OS === 'android'
              ? 'slide_from_right'
              : 'default',
          contentStyle: { backgroundColor: c.paper },
        }}
      >
        <Stack.Screen name="Start">
          {({ navigation }) => (
            <SignIn
              notice={notice}
              onSession={onSession}
              openProgram={() => navigation.push('Plan')}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="Plan" component={Plan} />
      </Stack.Navigator>
    </NavigationContainer>
  )
}
function Plan() {
  const [input, set] = useState(''),
    [plan, display] = useState<Handout | null>(null),
    [busy, spin] = useState(false),
    [error, warn] = useState('')
  const token = useRef(''),
    inflight = useRef<AbortController | null>(null)
  const clear = useCallback((message: string) => {
    inflight.current?.abort()
    inflight.current = null
    token.current = ''
    display(null)
    spin(false)
    set('')
    warn(message)
  }, [])
  const request = useCallback(
    async (
      value: string,
      action: { index: number; checked: boolean } | Record<string, never> = {},
    ) => {
      if (inflight.current) return
      if (!value) {
        warn('Paste the complete private link you received from this clinic.')
        return
      }
      const controller = new AbortController()
      inflight.current = controller
      spin(true)
      warn('')
      const timer = setTimeout(() => controller.abort(), 30000)
      try {
        const r = await fetch(origin + '/api/program', {
          method: 'POST',
          redirect: 'error',
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
          headers: { Authorization: 'Program ' + value, 'Content-Type': 'application/json' },
          body: JSON.stringify(action),
        })
        if (inflight.current !== controller) return
        if (r.status === 404)
          return clear(
            'This plan has expired or was withdrawn. Ask your practitioner for a new link.',
          )
        if (!r.ok) throw Error()
        const next = (await r.json()) as Handout
        if (inflight.current !== controller) return
        if (
          !Array.isArray(next.program?.items) ||
          !Array.isArray(next.done) ||
          !Number.isFinite(Date.parse(next.expires))
        )
          throw Error()
        token.current = value
        display(next)
        set('')
        if ('index' in action) buzz()
      } catch {
        if (inflight.current === controller)
          warn('Unable to confirm your plan. Reconnect and try again.')
      } finally {
        clearTimeout(timer)
        if (inflight.current === controller) {
          inflight.current = null
          spin(false)
        }
      }
    },
    [clear],
  )
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && token.current) void request(token.current)
    })
    return () => {
      sub.remove()
      inflight.current?.abort()
      inflight.current = null
      token.current = ''
    }
  }, [request])
  useEffect(() => {
    if (!plan) return
    const timer = setInterval(() => {
      if (Date.parse(plan.expires) <= Date.now())
        clear('This plan has expired. Ask your practitioner for a new link.')
    }, 1000)
    return () => clearInterval(timer)
  }, [plan, clear])
  function open() {
    Keyboard.dismiss()
    void request(programGrant(input, origin))
  }
  return (
    <Page
      title="Home exercises"
      subtitle={plan?.practice}
      refresh={
        plan ? { refreshing: false, onRefresh: () => void request(token.current) } : undefined
      }
    >
      {!plan ? (
        <>
          <T>Paste the private link your physiotherapist shared with you. No account is needed.</T>
          <Field
            label="Exercise link"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
            keyboardType="default"
            secureTextEntry
            placeholder="Paste link"
            maxLength={512}
            value={input}
            onChangeText={set}
            onSubmitEditing={open}
          />
          <ErrorText error={error} />
          <Button
            title="Open plan"
            icon={Dumbbell}
            busy={busy}
            disabled={!input.trim()}
            onPress={open}
          />
          <T muted>Keep your link private. We forget it when you close this page.</T>
        </>
      ) : (
        <>
          <Notice>
            <T weight={2}>
              {plan.done.length} of {plan.program.items.length} done today
            </T>
            <T size={14}>Your physiotherapist can see the exercises you mark as done.</T>
          </Notice>
          <ErrorText error={error} retry={() => void request(token.current)} />
          <ProgramContent
            program={plan.program}
            completion={(index) => (
              <Toggle
                label="Done today"
                value={plan.done.includes(index)}
                disabled={!!error || busy}
                onChange={(checked) => void request(token.current, { index, checked })}
              />
            )}
          />
          <View>
            <T muted>Access ends {shortDate(plan.expires.slice(0, 10))}.</T>
            <Button kind="text" title="Close plan" onPress={() => clear('')} />
          </View>
        </>
      )}
    </Page>
  )
}
