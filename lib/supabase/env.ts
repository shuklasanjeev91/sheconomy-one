import { resolvePublicSupabase } from '~/config/supabase-public'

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

const fallback = resolvePublicSupabase(appEnv ?? fromMetaAppEnv)

const supabaseUrl = fromProcessUrl ?? fromMetaUrl ?? fallback.url
const supabaseAnonKey = fromProcessAnon ?? fromMetaAnon ?? fallback.anonKey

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
  projectName: projectId === 'zsaqrrzwygzwrlzgymxk' ? 'sheconomy_db' : 'sheconomy_db_dev',
} as const

export function assertSupabaseConfig(): void {
  if (!supabaseConfig.url || !supabaseConfig.anonKey) {
    throw new Error(
      'Missing Supabase environment variables. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in your .env file.',
    )
  }
}
