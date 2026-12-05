import { resolvePublicSupabase } from '~/config/supabase-public'

type SupabaseEnvKey = 'EXPO_PUBLIC_SUPABASE_URL' | 'EXPO_PUBLIC_SUPABASE_ANON_KEY'

function readEnv(key: SupabaseEnvKey): string | undefined {
  const candidates = [typeof process !== 'undefined' ? process.env[key] : undefined]

  for (const value of candidates) {
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim()
    }
  }

  return undefined
}

const fallback = resolvePublicSupabase(process.env.EXPO_PUBLIC_APP_ENV)
const supabaseUrl = readEnv('EXPO_PUBLIC_SUPABASE_URL') ?? fallback.url
const supabaseAnonKey = readEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY') ?? fallback.anonKey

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
