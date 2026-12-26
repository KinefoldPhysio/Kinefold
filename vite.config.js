import { themeTokens } from './scripts/theme.js'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Only these PUBLIC values and notification flags may enter the browser bundle. Keep server secrets out.
  const supabaseUrl = env.VITE_SUPABASE_URL ?? env.SUPABASE_URL ?? ''
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.SUPABASE_PUBLISHABLE_KEY ?? ''
  const apiUrl = env.VITE_API_URL || ''
  if (apiUrl && (new URL(apiUrl).origin !== apiUrl || !apiUrl.startsWith('https://')))
    throw Error('VITE_API_URL must be an HTTPS origin')
  if (
    publishableKey &&
    !publishableKey.startsWith('sb_publishable_') &&
    !(publishableKey === 'test-publishable-key' && supabaseUrl === 'http://127.0.0.1:54321')
  ) {
    let role
    try {
      role = JSON.parse(Buffer.from(publishableKey.split('.')[1], 'base64url').toString()).role
    } catch {
      role = null
    }
    if (role !== 'anon') throw Error('Use a Supabase publishable key, never a server key.')
  }
  return {
    css: { postcss: { plugins: [themeTokens()] } },
    envPrefix: 'PUBLIC_PLATFORM_UNUSED_',
    define: {
      'import.meta.env.CLINIC_LOCAL': JSON.stringify(mode === 'sandbox'),
      'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(publishableKey),
    },
    server: {
      fs:{deny:['.env','.env.*','**/private/**','**/artifacts/**','**/server/**','**/.git/**','*.pem','*.key']},
      watch: {
        ignored: [
          '**/.gradle*/**',
          '**/android/**',
          '**/ios/**',
          '**/artifacts/**',
          '**/test-results/**',
        ],
      },
      proxy: mode==='sandbox'?{}:{ '/api': 'http://127.0.0.1:' + (env.PORT || 3001) },
    },
    plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
  }
})
