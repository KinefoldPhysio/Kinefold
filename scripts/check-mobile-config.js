import {loadEnv} from 'vite'

const env=loadEnv('production',process.cwd(),'')
env.VITE_SUPABASE_URL ||= env.SUPABASE_URL
env.VITE_SUPABASE_PUBLISHABLE_KEY ||= env.SUPABASE_PUBLISHABLE_KEY
const missing = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_API_URL'].filter(
  (name) => !env[name]?.trim(),
)
if (missing.length) {
  console.error('Mobile build needs these public settings in .env.local or the build environment:')
  for (const name of missing) console.error(`  ${name}`)
  console.error('\nVITE_API_URL must be the HTTPS origin of the deployed Physio Manager Express API.')
  console.error('Use the API server deployed from this project. A legacy app URL may not support its API.')
  process.exit(1)
}
for (const name of ['VITE_SUPABASE_URL', 'VITE_API_URL']) {
  let url
  try { url = new URL(env[name]) } catch { throw Error(`${name} must be a valid HTTPS origin.`) }
  if (url.protocol !== 'https:' || url.origin !== env[name])
    throw Error(`${name} must be an HTTPS origin without a path or trailing slash.`)
}
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!/^sb_publishable_[a-zA-Z0-9_-]{16,}$/.test(key)) {
  let role
  try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role } catch {}
  if (role !== 'anon') throw Error('VITE_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.')
}
if (key.startsWith('sb_secret_')) throw Error('Never put a Supabase secret key in a mobile build.')
console.log('Mobile client configuration is present and contains no Supabase secret key.')
