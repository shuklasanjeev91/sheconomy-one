const { test } = require('node:test')
const assert = require('node:assert/strict')
const { checkEnvironment, assertSupabase, PROD_REF, STAGING_REF } = require('./environment-guard.cjs')
const jwt = (ref, role = 'anon', exp = 4102444800) => ['e30', Buffer.from(JSON.stringify({ref,role,exp})).toString('base64url'), 'fake'].join('.')
const staging = { SHECONOMY_STAGING_DATA_VERIFIED: 'true', EXPO_PUBLIC_APP_ENV: 'preview', EXPO_PUBLIC_SUPABASE_URL: 'https://' + STAGING_REF + '.supabase.co', EXPO_PUBLIC_SUPABASE_ANON_KEY: jwt(STAGING_REF), EXPO_PUBLIC_WEB_APP_URL: 'https://staging.sheconomy.in', ONE_SERVER_URL: 'https://staging.sheconomy.in', SHECONOMY_STAGING_ORIGIN: 'https://staging.sheconomy.in' }
const prod = { EXPO_PUBLIC_APP_ENV: 'production', EXPO_PUBLIC_SUPABASE_URL: 'https://' + PROD_REF + '.supabase.co', EXPO_PUBLIC_SUPABASE_ANON_KEY: jwt(PROD_REF), EXPO_PUBLIC_WEB_APP_URL: 'https://www.sheconomy.in', ONE_SERVER_URL: 'https://www.sheconomy.in', VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main', SHECONOMY_PRODUCTION_BUILD_APPROVED: 'true' }
test('verified staging domain accepted; staging alias normalized', () => { assert.equal(checkEnvironment(staging).appEnv,'preview'); assert.equal(checkEnvironment({...staging, EXPO_PUBLIC_APP_ENV:'staging'}).appEnv,'preview') })
test('production allowed only with correct target and approval', () => assert.equal(checkEnvironment(prod).appEnv,'production'))
for (const [name, changes, base = staging] of [
  ['unverified staging data',{SHECONOMY_STAGING_DATA_VERIFIED:''}],
  ['missing url',{EXPO_PUBLIC_SUPABASE_URL:''}],
  ['missing key',{EXPO_PUBLIC_SUPABASE_ANON_KEY:''}],
  ['prod url',{EXPO_PUBLIC_SUPABASE_URL:prod.EXPO_PUBLIC_SUPABASE_URL}],
  ['prod key',{EXPO_PUBLIC_SUPABASE_ANON_KEY:prod.EXPO_PUBLIC_SUPABASE_ANON_KEY}],
  ['privileged key',{EXPO_PUBLIC_SUPABASE_ANON_KEY:jwt(STAGING_REF,'service_role')}],
  ['expired key',{EXPO_PUBLIC_SUPABASE_ANON_KEY:jwt(STAGING_REF,'anon',1)}],
  ['lookalike project',{EXPO_PUBLIC_SUPABASE_URL:staging.EXPO_PUBLIC_SUPABASE_URL+'.example.com'}],
  ['URL credentials',{EXPO_PUBLIC_SUPABASE_URL:'https://user@'+STAGING_REF+'.supabase.co'}],
  ['production web alias',{EXPO_PUBLIC_WEB_APP_URL:'https://sheconomy.in', ONE_SERVER_URL:'https://sheconomy.in', SHECONOMY_STAGING_ORIGIN:'https://sheconomy.in'}],
  ['known Vercel production alias',{EXPO_PUBLIC_WEB_APP_URL:'https://sheconomy-one-eight.vercel.app',ONE_SERVER_URL:'https://sheconomy-one-eight.vercel.app',VERCEL_ENV:'preview',VERCEL_URL:'sheconomy-one-eight.vercel.app'}],
  ['different server',{ONE_SERVER_URL:'https://sheconomy.in'}],
  ['unapproved preview host',{EXPO_PUBLIC_WEB_APP_URL:'https://unknown.vercel.app',ONE_SERVER_URL:'https://unknown.vercel.app'}],
  ['production AI',{EXPO_PUBLIC_AI_SERVICE_URL:'https://d314vqsvc8rb4h.cloudfront.net'}],
  ['production push',{EXPO_PUBLIC_ONESIGNAL_APP_ID:'d43662df-5e0b-46eb-9ee1-258220fc7e4b'}],
  ['wrong Vercel target',{VERCEL_ENV:'production'}],
  ['wrong native profile',{EAS_BUILD_PROFILE:'production'}],
  ['unknown env',{EXPO_PUBLIC_APP_ENV:'typo'}],
  ['missing production approval',{SHECONOMY_PRODUCTION_BUILD_APPROVED:''},prod],
  ['wrong production branch',{VERCEL_GIT_COMMIT_REF:'feature/test'},prod],
  ['staging db in production',{EXPO_PUBLIC_SUPABASE_URL:staging.EXPO_PUBLIC_SUPABASE_URL},prod],
]) test('rejects '+name, () => assert.throws(() => checkEnvironment({...base,...changes}), /environment isolation/))
test('rejects implicit production build', () => assert.throws(() => checkEnvironment({}, {mode:'production'})))
test('accepts local development on explicit staging DB', () => assert.equal(checkEnvironment({...staging, EXPO_PUBLIC_APP_ENV:'development',EXPO_PUBLIC_WEB_APP_URL:'http://localhost:8081',ONE_SERVER_URL:'http://localhost:8081'}).appEnv,'development'))
test('Vercel unique preview deployment URL is accepted', () => assert.equal(checkEnvironment({...staging,VERCEL_ENV:'preview',VERCEL_URL:'preview-abc.vercel.app',EXPO_PUBLIC_WEB_APP_URL:'https://preview-abc.vercel.app',ONE_SERVER_URL:'https://preview-abc.vercel.app'}).appEnv,'preview'))

test('Vercel preview resolves its actual generated URL even if static origin is absent or stale', () => {
  const base = {...staging, VERCEL_ENV:'preview', VERCEL_URL:'sheconomy-one-new-preview.vercel.app'}
  assert.equal(checkEnvironment({...base,EXPO_PUBLIC_WEB_APP_URL:'',ONE_SERVER_URL:''}).appOrigin,'https://sheconomy-one-new-preview.vercel.app')
  assert.equal(checkEnvironment({...base,EXPO_PUBLIC_WEB_APP_URL:'https://sheconomy.in',ONE_SERVER_URL:'https://old.vercel.app'}).appOrigin,'https://sheconomy-one-new-preview.vercel.app')
})
for (const host of ['', 'sheconomy.in', 'sheconomy-one-sanjeev-shuklas-projects.vercel.app', 'sheconomy-one-git-main-sanjeev-shuklas-projects.vercel.app', 'preview.vercel.app.evil.example', 'https://preview.vercel.app', 'preview.vercel.app:443', 'preview.vercel.app/path']) {
  test('Vercel preview rejects missing, malformed or live hostname: '+(host||'<missing>'), () => {
    assert.throws(() => checkEnvironment({...staging,VERCEL_ENV:'preview',VERCEL_URL:host}), /environment isolation/)
  })
}
test('rejects the provider-reported production URL even if it looks like a valid preview', () => {
  assert.throws(() => checkEnvironment({...staging,VERCEL_ENV:'preview',VERCEL_URL:'live-alias.vercel.app',VERCEL_PROJECT_PRODUCTION_URL:'live-alias.vercel.app'}), /environment isolation/)
})
test('the dynamic preview URL never bypasses staging data verification', () => {
  assert.throws(() => checkEnvironment({...staging,VERCEL_ENV:'preview',VERCEL_URL:'preview.vercel.app',SHECONOMY_STAGING_DATA_VERIFIED:''}), /Staging data and integrations/)
})
