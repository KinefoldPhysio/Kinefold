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

// Local sign-in deliberately has no reset, enrollment, or email operations.
export function hostedAuth(){
  if(!supabase || !('mfa' in supabase.auth))throw new Error('This operation requires hosted authentication.')
  return supabase.auth
}

// This hint only decides which form to present. Express checks Supabase's
// verified session, factor enrollment and assurance level on every request.
export function needsAuthenticator(session){
 if(!session?.user?.factors?.some(f=>f.status==='verified'))return false
 try{
   const body=session.access_token.split('.')[1].replaceAll('-','+').replaceAll('_','/')
   return JSON.parse(atob(body))?.aal!=='aal2'
 }catch{return true}
}

// A single-use recovery code never signs in to the workspace. The short-lived
// recovery client has no shared storage or token auto-refresh.
export async function beginRecovery(email, token) {
  const { auth } = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'password-recovery',
    },
  })
  const verified = await auth.verifyOtp({ email, token, type: 'recovery' })
  if (verified.error || !verified.data.session) throw new Error('Invalid code')
  return {
    auth,
    challenge:needsAuthenticator(verified.data.session),
    cancel:()=>auth.signOut({scope:'local'}).catch(()=>{}),
    async finish(password){
      const result = await auth.updateUser({ password })
      if (result.error) throw result.error
      await auth.signOut().catch(()=>{})
    }
  }
}

let signingOut
export function signOutDevice() {
  if(signingOut)return signingOut
  signingOut=(async()=>{
    try{
      const {error}=await supabase.auth.signOut({scope:'local'})
      if(!error)return
    }catch{ /* A network failure must still clear the local account. */ }
    const vault=storage||localStorage
    await Promise.allSettled([storageKey,storageKey+'-code-verifier',storageKey+'-user'].map(k=>Promise.resolve().then(()=>vault.removeItem(k))))
    window.location.replace(window.location.pathname)
  })().finally(()=>{signingOut=null})
  return signingOut
}
