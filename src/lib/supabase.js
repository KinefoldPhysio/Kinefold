import { createClient } from '@supabase/supabase-js'

import { storage } from '../platform/runtime'
// The browser uses Supabase for authentication only. All data goes through Express.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const storageKey = url ? 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token' : ''
import {localIdentity} from './local-identity'
export const supabase = import.meta.env.CLINIC_LOCAL ? localIdentity() :
  url && key
    ? createClient(url, key, {
        auth: { storageKey, storage, detectSessionInUrl: false, flowType: 'pkce' },
      })
    : null

// A recovery code must never open the workspace before the password is replaced.
export async function recover(email, token, password, type = 'recovery') {
  const { auth } = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'password-recovery',
    },
  })
  const verified = await auth.verifyOtp({ email, token, type })
  if (verified.error || !verified.data.session) throw new Error('Invalid code')
  try {
    const result = await auth.updateUser({ password })
    if (result.error) throw result.error
  } finally {
    await auth.signOut()
  }
}

export async function signOutDevice() {
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) {
    await (storage || localStorage).removeItem(storageKey)
    window.location.replace(window.location.pathname)
  }
}
