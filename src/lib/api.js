import { supabase } from './supabase'

import { apiOrigin, native } from '../platform/runtime'
export async function api(path, { method = 'GET', body, version } = {}) {
  if (!navigator.onLine)
    throw new Error('Offline. Reconnect and try again. Your changes have not been saved.')
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')
  if (native && !import.meta.env.CLINIC_LOCAL && !apiOrigin?.startsWith('https://'))
    throw new Error('Configure the secure API address for this mobile build.')
  let response
  try {
    response = await fetch(`${apiOrigin}/api${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        ...(version ? { 'X-Record-Version': version } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
    })
  } catch {
    throw new Error('The Express server could not be reached. Check your connection and try again.')
  }
  const data =
    response.status === 204
      ? null
      : await response.json().catch(() => {
          throw new Error('The Express API is unavailable. Check the server configuration.')
        })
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
    const error = new Error(data.error || 'This request could not be completed.')
    error.status = response.status
    throw error
  }
  return data
}
export function calendarApi(action, parameters = {}) {
  if (action === 'connect') return api('/calendar/connect', { method: 'POST' })
  if (action === 'disconnect') return api('/calendar/connection', { method: 'DELETE' })
  const query = new URLSearchParams(parameters).toString()
  return api(`/calendar/${action}${query ? `?${query}` : ''}`)
}
