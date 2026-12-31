import * as SecureStore from 'expo-secure-store'
import Constants from 'expo-constants'
import { createClient, processLock } from '@supabase/supabase-js'
import { createVault } from './vault'

const settings = Constants.expoConfig?.extra?.clinic
export const QA = settings?.qa === true
export const origin = String(settings?.apiUrl || '')
if (QA ? origin !== 'http://127.0.0.1:5189' : !origin.startsWith('https://'))
  throw Error('Missing Kinefold address.')
const key = 'kinefold-native-' + (QA ? 'qa' : new URL(settings.supabaseUrl).hostname.split('.')[0])
const storage = createVault({
  getItemAsync: SecureStore.getItemAsync,
  setItemAsync: (k, v) =>
    SecureStore.setItemAsync(k, v, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  deleteItemAsync: SecureStore.deleteItemAsync,
})
export const hosted = QA
  ? null
  : createClient(settings.supabaseUrl, settings.publishableKey, {
      auth: {
        storage,
        storageKey: key,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        lock: processLock,
        flowType: 'pkce',
      },
    }).auth
export type Login = { user: { id: string; email?: string }; access_token: string }
let sandbox: Login | null = null
export async function current() {
  if (!hosted) return sandbox
  const { data, error } = await hosted.getSession()
  if (error) throw error
  return data.session
}
export async function login(email: string, password: string, register = false) {
  if (QA) {
    const r = await fetch(origin + '/api/local/' + (register ? 'register' : 'login'), {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      headers: { 'Content-Type': 'application/json' },
    })
    const data = await r.json()
    if (!r.ok) throw Error(data.error || 'Could not sign in.')
    sandbox = data
    return sandbox
  }
  const credentials = { email, password }
  const { data, error } = register
    ? await hosted!.signUp(credentials)
    : await hosted!.signInWithPassword(credentials)
  if (error) throw error
  return data.session
}
export async function challenge(client: NonNullable<typeof hosted>, code: string) {
  const { data, error } = await client.mfa.listFactors()
  if (error) throw error
  const factor = data.totp[0]
  if (!factor) throw Error('Open your account on the web to check the authenticator.')
  const result = await client.mfa.challengeAndVerify({ factorId: factor.id, code })
  if (result.error) throw result.error
}
export async function resetPassword(
  email: string,
  token: string,
  password: string,
  factor: string,
) {
  const client = createClient(settings.supabaseUrl, settings.publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'kinefold-recover',
    },
  }).auth
  const { data, error } = await client.verifyOtp({ type: 'recovery', email, token })
  if (error || !data.session) throw Error('Check the recovery code or request a new one.')
  try {
    if (data.user?.factors?.some((f) => f.status === 'verified')) await challenge(client, factor)
    const change = await client.updateUser({ password })
    if (change.error) throw change.error
  } finally {
    await client.signOut().catch(() => {})
  }
}
export async function logout() {
  if (!hosted) {
    const token = sandbox?.access_token
    sandbox = null
    if (token)
      void fetch(origin + '/api/local/logout', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
      }).catch(() => {})
    return
  }
  try {
    await hosted.signOut({ scope: 'local' })
  } finally {
    await Promise.all([key, key + '-code-verifier', key + '-user'].map(storage.removeItem))
  }
}
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}
export type Request = {
  method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  attempt?: string
  signal?: AbortSignal
}
export async function api<T = any>(
  expected: string,
  path: string,
  options: Request = {},
): Promise<T> {
  const session = await current()
  if (!session || session.user.id !== expected)
    throw new ApiError('Sign in again to continue.', 401)
  const { signal, method = 'GET', body, attempt } = options
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal?.aborted) abort()
  signal?.addEventListener('abort', abort)
  const timer = setTimeout(abort, path.startsWith('/google') ? 75000 : 45000)
  try {
    const r = await fetch(origin + '/api' + path, {
      method,
      signal: controller.signal,
      redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + session.access_token,
        Accept: 'application/json',
        ...(body != null ? { 'Content-Type': 'application/json' } : {}),
        ...(attempt ? { 'Idempotency-Key': attempt } : {}),
      },
      body: body == null ? undefined : JSON.stringify(body),
    })
    const latest = await current()
    if (latest?.user.id !== expected || signal?.aborted)
      throw new ApiError('The workspace changed. Open it again.', 0)
    if (r.status === 204) return null as T
    const data = await r.json()
    if (!r.ok) {
      if ((r.status === 401 || r.status === 428) && latest.access_token !== session.access_token)
        throw new ApiError('Your session refreshed. Try again.', 0)
      const field = data.fields?.[0]
      throw new ApiError(
        field
          ? field.field.replaceAll('_', ' ') + '. ' + field.message
          : data.error || 'Could not complete this request.',
        r.status,
      )
    }
    return data
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError(
      method === 'GET'
        ? 'Could not reach the clinic. Check your connection and try again.'
        : 'Could not confirm the save. Check your connection and review the record before retrying.',
      0,
    )
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}
