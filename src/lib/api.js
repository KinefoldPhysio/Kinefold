import { supabase } from './supabase'

import { apiOrigin, native, usbReview } from '../platform/runtime'
/**
 * @param {string} path
 * @param {{method?:string, body?:unknown, version?:number|string, attempt?:string, signal?:AbortSignal}} [options]
 */
export async function api(path, { method = 'GET', body, version, attempt, signal } = {}) {
  if (!navigator.onLine&&!usbReview)
    throw new Error(method==='GET'?'Reconnect to load this page.':'Offline. Reconnect and try again. Your changes have not been saved.')
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')
  if (native && !import.meta.env.CLINIC_LOCAL && !apiOrigin?.startsWith('https://'))
    throw new Error('Configure the secure API address for this mobile build.')
  const controller = new AbortController()
  const stop = () => controller.abort()
  const timeout = setTimeout(stop, path==='/clinical-assistant'?135000:path.startsWith('/google')?75000:35000)
  if(signal?.aborted)controller.abort()
  signal?.addEventListener('abort',stop,{once:true})
  let response, data
  try {
    response = await fetch(`${apiOrigin}/api${path}`, {
      method,
      redirect:'error',
      signal:controller.signal,
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        ...(attempt ? { 'Idempotency-Key':attempt } : {}),
        ...(version ? { 'X-Record-Version': String(version) } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
    })
    data = response.status===204?null:await response.json()
  } catch {
    if(signal?.aborted)throw new DOMException('Closed','AbortError')
    if(attempt)throw new Error('The save could not be confirmed. Reconnect and retry here with the same details to check the original save.')
    if(method!=='GET')throw new Error('The change could not be confirmed. Reconnect and review the latest record before trying again.')
    if(usbReview)throw new Error('Reconnect the USB cable and run npm run phone:connect on your computer. Then retry.')
    throw new Error('The service could not be reached. Check your connection and try again.')
  }finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort',stop)
  }
  const latest = await supabase.auth.getSession()
  if (latest.data.session?.user.id !== session.user.id)
    throw new Error('Your account changed. Reopen the workspace.')
  if (response.status === 428 && latest.data.session?.access_token === session.access_token)
    window.dispatchEvent(new Event('authenticator-required'))
  if (response.status === 423)
    window.dispatchEvent(
      new CustomEvent('session-expired', {
        detail: 'Clinic access is suspended. Contact your administrator.',
      }),
    )
  if (response.status === 401 && latest.data.session?.access_token === session.access_token)
    window.dispatchEvent(new Event('session-expired'))
  if (!response.ok) {
    throw Object.assign(new Error(data.error || 'This request could not be completed.'),{status:response.status})
  }
  return data
}
export function calendarApi(action, parameters = {}) {
  if (action === 'connect') return api('/calendar/connect', { method: 'POST' })
  if (action === 'disconnect') return api('/calendar/connection', { method: 'DELETE' })
  const query = new URLSearchParams(parameters).toString()
  return api(`/calendar/${action}${query ? `?${query}` : ''}`)
}
