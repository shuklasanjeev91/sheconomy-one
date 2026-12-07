import { resolvePublicSupabase } from '~/config/supabase-public'

/**
 * Vite / Metro only inline *static* `process.env.EXPO_PUBLIC_*` access.
 * Dynamic `process.env[key]` stays undefined in production web bundles and
 * incorrectly fell through to the developer Supabase fallback.
 */
function readStaticEnv(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim()
  }
  return undefined
}

const appEnv = readStaticEnv(
  typeof process !== 'undefined' ? process.env.EXPO_PUBLIC_APP_ENV : undefined,
)
const fallback = resolvePublicSupabase(appEnv)

const supabaseUrl =
  readStaticEnv(
    typeof process !== 'undefined' ? process.env.EXPO_PUBLIC_SUPABASE_URL : undefined,
  ) ?? fallback.url
const supabaseAnonKey =
  readStaticEnv(
    typeof process !== 'undefined' ? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY : undefined,
  ) ?? fallback.anonKey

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
