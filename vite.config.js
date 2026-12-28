import {clientConfig,origin} from './config/public.js'
import { themeTokens } from './scripts/theme.js'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const sandbox=['sandbox','usb'].includes(mode)
  const {supabaseUrl,publishableKey,apiUrl}=clientConfig(env,{sandbox,local:['development','authqa'].includes(mode)})
  const handoutOrigin=!sandbox&&env.VITE_APP_URL?origin(env.VITE_APP_URL,'VITE_APP_URL'):'' 
  return {
    css: { postcss: { plugins: [themeTokens()] } },
    envPrefix: 'PUBLIC_PLATFORM_UNUSED_',
    define: {
      'import.meta.env.CLINIC_LOCAL': JSON.stringify(sandbox),
      'import.meta.env.CLINIC_USB': JSON.stringify(mode === 'usb'),
      'import.meta.env.VITE_APP_URL':JSON.stringify(handoutOrigin),
      'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(publishableKey),
    },
    server: {
      fs:{deny:['.env','.env.*','**/private/**','**/artifacts/**','**/server/**','**/database/**','**/android/**','**/ios/**','**/scripts/**','**/config/**','**/output/**','**/tests/**','**/test-results/**','**/.git/**','*.pem','*.key']},
      watch: {
        ignored: [
          '**/.gradle*/**',
          '**/android/**',
          '**/private/**',
          '**/ios/**',
          '**/artifacts/**',
          '**/test-results/**',
        ],
      },
      proxy: sandbox?{}:{ '/api': 'http://127.0.0.1:' + (env.PORT || 3001) },
    },
    plugins: [react(),sandbox&&{
     name:'identify-isolated-review',
     transformIndexHtml:html=>html.replace('<html lang="en">','<html lang="en" data-kinefold-sandbox>')
    }],
  }
})
