import { hasPrivateConfig } from './private-config.js'
import { parseEnv } from 'node:util'
import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'

const config = await readFile('.env.server', 'utf8')
  .then(parseEnv)
  .catch((error) => {
    if (error.code === 'ENOENT') return {}
    throw error
  })
const hosts = process.argv.includes('--native')?['ios/App/App/public', 'android/app/src/main/assets/public']:[]
const paths = await readdir('dist', { recursive: true })
assert(paths.includes('index.html'))
for (const name of paths) {
  const source = join('dist', name)
  if (!(await stat(source)).isFile()) continue
  const bytes = await readFile(source)
  for (const host of hosts) {
    const installed = await readFile(join(host, name))
    assert(bytes.equals(installed), 'Outdated mobile assets. Run npm run mobile:sync.')
  }
  if (/\.(js|css|html|map|json|webmanifest)$/.test(name)) {
    const content = bytes.toString()
    assert(!hasPrivateConfig(content), 'Private configuration marker in build')
    for (const key of [
      'SUPABASE_SERVICE_ROLE_KEY',
      'GEMINI_API_KEY',
      'DATABASE_URL',
      'TWILIO_AUTH_TOKEN',
      'APNS_PRIVATE_KEY',
      'FCM_SERVICE_ACCOUNT_JSON',
      'GOOGLE_CLIENT_SECRET',
      'GOOGLE_TOKEN_ENCRYPTION_KEY',
    ]) {
      for (const secret of [process.env[key], config[key]])
        if (secret) assert(!content.includes(secret), 'Server credential present in build')
    }
  }
}
console.log(hosts.length?'Native assets match the web build. No configured secret markers found.':'Web assets checked. No configured secret markers found.')
