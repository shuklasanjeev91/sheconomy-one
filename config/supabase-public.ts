/**
 * Public Supabase client config (anon key is safe in client bundles; RLS protects data).
 *
 * Production fallbacks point at sheconomy_db. Preview / development builds must set
 * EXPO_PUBLIC_SUPABASE_URL + EXPO_PUBLIC_SUPABASE_ANON_KEY to sheconomy_db_dev
 * (dev branch (data clone) ref gltdpaejvweihkpvfozd) via Vercel / EAS — never rely on these
 * constants for non-production.
 */

/** Production: sheconomy_db */
export const PUBLIC_SUPABASE_URL = 'https://zsaqrrzwygzwrlzgymxk.supabase.co'

export const PUBLIC_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpzYXFycnp3eWd6d3Jsemd5bXhrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTEyNTYwMzMsImV4cCI6MjA2NjgzMjAzM30.cFeln0b7EtzPaNmuGTCr3sDn_nU_8uNjaIYL9ER1_U0'

/** Developer / Preview: sheconomy_db dev branch (data clone) */
export const DEV_SUPABASE_URL = 'https://gltdpaejvweihkpvfozd.supabase.co'

export const DEV_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdsdGRwYWVqdndlaWhrcHZmb3pkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NjQwMzgsImV4cCI6MjExMjA0MDAzOH0.jHKoadHSf_zCSozj7eAH0VxxlzyzoFRIEw4ZCCSrrHc'

export type AppEnvLabel = 'development' | 'preview' | 'production'

export function resolveAppEnv(raw?: string | null): AppEnvLabel {
  const value = (raw ?? '').trim().toLowerCase()
  if (value === 'preview' || value === 'staging') return 'preview'
  if (value === 'production' || value === 'prod') return 'production'
  return 'development'
}

/** Prefer env; fall back to prod constants only for production, else developer project. */
export function resolvePublicSupabase(appEnv?: string | null): {
  url: string
  anonKey: string
} {
  const env = resolveAppEnv(appEnv ?? process.env.EXPO_PUBLIC_APP_ENV)
  if (env === 'production') {
    return { url: PUBLIC_SUPABASE_URL, anonKey: PUBLIC_SUPABASE_ANON_KEY }
  }
  return { url: DEV_SUPABASE_URL, anonKey: DEV_SUPABASE_ANON_KEY }
}
