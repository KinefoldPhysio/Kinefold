const path = require('node:path')
const { existsSync, readFileSync } = require('node:fs')
const { parseEnv } = require('node:util')
const { clientConfig } = require('../config/public.js')
const qa = process.env.KINEFOLD_QA === '1'
const load = (file) =>
  existsSync(path.resolve(__dirname, '..', file))
    ? parseEnv(readFileSync(path.resolve(__dirname, '..', file), 'utf8'))
    : {}
const settings = qa
  ? { apiUrl: 'http://127.0.0.1:5189', qa: true }
  : clientConfig(
      Object.fromEntries(
        ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_API_URL'].map((key) => [
          key,
          process.env[key] || load('.env.production.local')[key] || load('.env.local')[key],
        ]),
      ),
      { mobile: true },
    )
const id = 'com.kinefold.clinic' + (qa ? '.qa' : '')
module.exports = {
  name: qa ? 'Kinefold QA' : 'Kinefold',
  slug: 'kinefold-native',
  version: require('./package.json').version,
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: id,
    supportsTablet: true,
    infoPlist: { NSFaceIDUsageDescription: 'Unlock your Kinefold workspace.' },
  },
  android: {
    package: id,
    versionCode: 3,
    allowBackup: false,
    adaptiveIcon: { foregroundImage: './assets/adaptive.png', backgroundColor: '#ffffff' },
    softwareKeyboardLayoutMode: 'resize',
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
  },
  extra: { clinic: settings },
  plugins: [
    'expo-sharing',
    'expo-web-browser',
    'expo-image',
    '@react-native-community/datetimepicker',
    'expo-secure-store',
    'expo-font',
    ['expo-local-authentication', { faceIDPermission: 'Unlock your Kinefold workspace.' }],
    [
      'expo-splash-screen',
      {
        image: './assets/mark.png',
        imageWidth: 72,
        backgroundColor: '#ffffff',
        dark: { backgroundColor: '#000000', image: './assets/mark.png' },
      },
    ],
    './scripts/android-config.js',
  ],
}
