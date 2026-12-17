import { resolveAppEnv, PUBLIC_SUPABASE_URL, DEV_SUPABASE_URL } from '~/config/supabase-public'

/**
 * Vite only inlines *static* `process.env.EXPO_PUBLIC_*` / `import.meta.env.*`
 * property access. Dynamic keys and `typeof process` ternaries leave the value
 * undefined in production web bundles, which previously fell through to the
 * developer Supabase fallback and broke sheconomy.in login.
 */
function readStaticEnv(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim()
  }
  return undefined
}

// Keep these as direct member expressions so Vite `define` can replace them.
const appEnv = readStaticEnv(process.env.EXPO_PUBLIC_APP_ENV)
const fromProcessUrl = readStaticEnv(process.env.EXPO_PUBLIC_SUPABASE_URL)
const fromProcessAnon = readStaticEnv(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY)
const fromMetaUrl = readStaticEnv(import.meta.env.EXPO_PUBLIC_SUPABASE_URL)
const fromMetaAnon = readStaticEnv(import.meta.env.EXPO_PUBLIC_SUPABASE_ANON_KEY)
const fromMetaAppEnv = readStaticEnv(import.meta.env.EXPO_PUBLIC_APP_ENV)

// The build guard validates credentials as a pair. A misconfigured runtime
// must never fall through to a different live database or throw during import.
const expectedUrl = resolveAppEnv(appEnv ?? fromMetaAppEnv) === 'production'
  ? PUBLIC_SUPABASE_URL : DEV_SUPABASE_URL
const candidateUrl = fromProcessUrl ?? fromMetaUrl
const candidateKey = fromProcessAnon ?? fromMetaAnon
const configReady = candidateUrl?.replace(/\/$/, '') === expectedUrl && Boolean(candidateKey)
const supabaseUrl = configReady ? expectedUrl : 'https://unconfigured.invalid'
const supabaseAnonKey = configReady ? candidateKey! : 'unconfigured'

function projectIdFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname
    return host.split('.')[0] || 'unknown'
  } catch {
    return 'unknown'
  }
}

const projectId = projectIdFromUrl(supabaseUrl)

export const supabaseConfig = {
  url: supabaseUrl,
  anonKey: supabaseAnonKey,
  projectId,
  configured: configReady,
  projectName: projectId === 'zsaqrrzwygzwrlzgymxk' ? 'sheconomy_db' : 'sheconomy_db_dev',
} as const

export function assertSupabaseConfig(): void {
  if (!supabaseConfig.configured) {
    throw new Error(
      'Missing Supabase environment variables. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in your .env file.',
    )
  }
}
