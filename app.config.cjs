/**
 * Dynamic Expo config — keeps app.json as source of truth, but switches
 * OneSignal APS mode for cloud device builds (preview/production need
 * `production` entitlements; local USB installs stay on `development`).
 */
const appJson = require('./app.json')
const { checkEnvironment } = require('./scripts/environment-guard.cjs')

const profile = process.env.EAS_BUILD_PROFILE || ''
if (profile && !['development', 'preview', 'production'].includes(profile)) throw new Error('Unknown EAS profile')
if (process.env.EAS_BUILD || profile) {
  checkEnvironment(process.env)
  if (profile !== 'production' && process.env.SHECONOMY_NATIVE_ISOLATION_VERIFIED !== 'true') {
    throw new Error('Native testing blocked: verify separate app identifiers, extensions and credentials first')
  }
}
const onesignalMode =
  profile === 'preview' || profile === 'production' ? 'production' : 'development'

const expo = JSON.parse(JSON.stringify(appJson.expo))

// Keep OTA updates pinned to the channel for the selected EAS profile.
// app.json historically hard-coded "production", which could let non-production
// builds request production updates. Local non-EAS builds disable OTA below.
const updateChannel =
  profile === 'production' ? 'production' :
  profile === 'preview' ? 'preview' : 'development'

expo.updates = {
  ...(expo.updates || {}),
  enabled: Boolean(profile),
  checkAutomatically: profile ? 'ON_LOAD' : 'NEVER',
  requestHeaders: {
    ...((expo.updates && expo.updates.requestHeaders) || {}),
    'expo-channel-name': updateChannel,
  },
}

// Allow targeting an older store runtime for OTA (e.g. App Store 5.0.14)
// without permanently changing app.json. Used by CI / manual publish:
//   EAS_UPDATE_RUNTIME_VERSION=5.0.14 yarn update:production
if (process.env.EAS_UPDATE_RUNTIME_VERSION) {
  throw new Error('Runtime overrides disabled. Publish only to the tested app.json runtime.')
}
if (profile && profile !== 'production') {
  expo.runtimeVersion = String(expo.runtimeVersion) + '-' + profile
}

// Local USB Release/Debug installs must run the bundled JS. Otherwise
// expo-updates can pull the production channel OTA on launch and wipe local fixes.
if (!profile) {
  expo.updates = {
    ...(expo.updates || {}),
    enabled: false,
    checkAutomatically: 'NEVER',
  }
}

expo.plugins = (expo.plugins || []).map((plugin) => {
  if (Array.isArray(plugin) && plugin[0] === 'onesignal-expo-plugin') {
    return [
      'onesignal-expo-plugin',
      {
        ...(plugin[1] || {}),
        mode: onesignalMode,
      },
    ]
  }
  return plugin
})

module.exports = { expo }
