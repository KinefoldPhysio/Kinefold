const { withAppBuildGradle, withAndroidManifest } = require('expo/config-plugins')
module.exports = (config) => {
  withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application[0]
    app.$['android:usesCleartextTraffic'] = config.extra.clinic.qa ? 'true' : 'false'
    app.$['android:allowBackup'] = 'false'
    return mod
  })
  return withAppBuildGradle(config, (mod) => {
    // Expo's generated release normally uses the debug key. Sign explicitly after assembly.
    mod.modResults.contents = mod.modResults.contents.replace(
      /(release\s*\{[^{}]*?)signingConfig signingConfigs.debug/,
      '$1// Signed outside Gradle',
    )
    if (/release\s*\{[^{}]*signingConfig signingConfigs.debug/.test(mod.modResults.contents))
      throw Error('Unexpected release signing configuration.')
    return mod
  })
}
