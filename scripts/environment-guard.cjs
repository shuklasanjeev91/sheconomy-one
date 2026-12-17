'use strict'
// Build-time checks. Never print URLs, tokens or secret values on failure.
const PROD_REF = 'zsaqrrzwygzwrlzgymxk'
const STAGING_REF = 'zhzuvcwmwwmrxfgascah'
const PROD_HOSTS = new Set(['sheconomy.in', 'www.sheconomy.in', 'sheconomy.com', 'www.sheconomy.com', 'sheconomy-one-eight.vercel.app', 'sheconomy-one-sanjeev-shuklas-projects.vercel.app', 'sheconomy-one-git-main-sanjeev-shuklas-projects.vercel.app'])
const PROD_AI = 'd314vqsvc8rb4h.cloudfront.net'
const PROD_PUSH = 'd43662df-5e0b-46eb-9ee1-258220fc7e4b'
function fail(message) { throw new Error('[environment isolation] ' + message) }
function clean(value) { return typeof value === 'string' ? value.trim() : '' }
function label(value) {
  const v = clean(value).toLowerCase()
  if (v === 'staging') return 'preview'
  if (v === 'prod') return 'production'
  if (!v || v === 'development' || v === 'preview' || v === 'production') return v || 'development'
  fail('Unknown app environment')
}
function origin(value, name, allowLocal = false) {
  let u
  try { u = new URL(clean(value)) } catch { fail(name + ' must be an explicit URL') }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
  if (u.username || u.password || u.search || u.hash || u.pathname !== '/' ||
      (u.protocol !== 'https:' && !(allowLocal && local && u.protocol === 'http:'))) {
    fail(name + ' must be a clean HTTPS origin (HTTP allowed for local development only)')
  }
  return u
}
function assertSupabase(url, key, appEnv) {
  const u = origin(url, 'Supabase URL')
  const ref = label(appEnv) === 'production' ? PROD_REF : STAGING_REF
  if (u.host !== ref + '.supabase.co') fail('Supabase project does not match the selected environment')
  // Legacy anon JWTs have a ref/role claim. Check both offline. Opaque keys require
  // separate authenticated project verification before this guard can support them.
  let payload
  try {
    const parts = clean(key).split('.')
    if (parts.length !== 3 || !parts.every(p => /^[A-Za-z0-9_-]+$/.test(p))) throw new Error()
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
  } catch { fail('Expected the selected project legacy anon JWT (not a secret/service key)') }
  if (payload.ref !== ref || payload.role !== 'anon') fail('Supabase anon key project or role mismatch')
  if (typeof payload.exp !== 'number' || payload.exp <= Date.now() / 1000) fail('Supabase anon key is expired or has no expiry')
  return { url: u.origin, anonKey: clean(key) }
}
function checkEnvironment(env, { mode = 'development' } = {}) {
  const profile = clean(env.EAS_BUILD_PROFILE)
  const vercel = clean(env.VERCEL_ENV)
  if (profile && !['development', 'preview', 'production'].includes(profile)) fail('Unknown EAS profile')
  if (vercel && !['development', 'preview', 'production'].includes(vercel)) fail('Unknown Vercel environment')
  const platformEnv = profile || vercel || ''
  const explicit = clean(env.EXPO_PUBLIC_APP_ENV)
  if (!explicit && (platformEnv || mode === 'production')) fail('EXPO_PUBLIC_APP_ENV must be explicit')
  const appEnv = label(explicit)
  if ((platformEnv && appEnv !== platformEnv) || (profile && vercel && profile !== vercel)) fail('App environment conflicts with deployment target')
  if (appEnv === 'production') {
    if (env.SHECONOMY_PRODUCTION_BUILD_APPROVED !== 'true') fail('Production build approval is required')
    if (vercel === 'production' && env.VERCEL_GIT_COMMIT_REF !== 'main') fail('Production Vercel builds must use main')
    if (!profile && !vercel && env.CI !== 'true') fail('Use the protected release pipeline for production builds')
  }
  if (appEnv !== 'production' && env.SHECONOMY_STAGING_DATA_VERIFIED !== 'true') fail('Staging data and integrations must be verified first')
  const { url, anonKey } = assertSupabase(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_ANON_KEY, appEnv)
  // Vercel provides the immutable hostname for each deployment. Static preview
  // variables can lag behind a deployment and cause requests to hit an old site.
  let previewOrigin
  if (vercel === 'preview') {
    const host = clean(env.VERCEL_URL).toLowerCase()
    const productionHost = clean(env.VERCEL_PROJECT_PRODUCTION_URL).toLowerCase()
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(host) ||
        PROD_HOSTS.has(host) || host === productionHost) {
      fail('Vercel preview requires a valid, non-production deployment hostname')
    }
    previewOrigin = 'https://' + host
  }
  const web = origin(previewOrigin || env.EXPO_PUBLIC_WEB_APP_URL, 'Web app URL', appEnv === 'development')
  const server = origin(previewOrigin || env.ONE_SERVER_URL, 'One server URL', appEnv === 'development')
  if (web.origin !== server.origin) fail('Web and One server origins must match')
  if (appEnv === 'production') {
    if (web.origin !== 'https://www.sheconomy.in' && web.origin !== 'https://sheconomy.in') fail('Production web origin mismatch')
  } else {
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(web.hostname)
    const previewHost = vercel === 'preview' && clean(env.VERCEL_URL).toLowerCase() === web.hostname
    const staging = clean(env.SHECONOMY_STAGING_ORIGIN)
    if (PROD_HOSTS.has(web.hostname) || (!local && !previewHost && web.origin !== staging)) fail('Web origin is not a verified staging/local/preview origin')
    if (local && appEnv !== 'development') fail('Preview must use staging rather than localhost')
  }
  const ai = clean(env.EXPO_PUBLIC_AI_SERVICE_URL)
  const push = clean(env.EXPO_PUBLIC_ONESIGNAL_APP_ID)
  if (appEnv !== 'production') {
    if (ai && (origin(ai, 'AI service URL', appEnv === 'development').hostname === PROD_AI || PROD_HOSTS.has(new URL(ai).hostname))) fail('Production AI service is forbidden outside production')
    if (push.toLowerCase() === PROD_PUSH) fail('Production push configuration is forbidden outside production')
  }
  return { appEnv, supabaseUrl: url, supabaseAnonKey: anonKey, appOrigin: web.origin, ai, push }
}
module.exports = { checkEnvironment, assertSupabase, origin, label, PROD_REF, STAGING_REF }
if (require.main === module) {
  try { checkEnvironment(process.env); console.log('Environment isolation verified') }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
