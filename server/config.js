import {origin as publicOrigin} from '../config/public.js'
export function resolvePublicUrls(env) {
  const port = Number(env.PORT || 3001)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT must be a valid port number.')
  const local = !['production','preview'].includes(env.NODE_ENV)
  const origin = publicOrigin(env.APP_URL || env.RENDER_EXTERNAL_URL || 'http://localhost:5173','APP_URL',local)
  const publicApiUrl = publicOrigin(env.API_PUBLIC_URL || env.RENDER_EXTERNAL_URL || 'http://localhost:'+port,'API_PUBLIC_URL',local)
  return { port, origin, publicApiUrl, callbackUrl: publicApiUrl+'/api/calendar/callback' }
}
