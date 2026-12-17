/** Approved project URL identities. Credentials are supplied by the deployment environment. */
export const PUBLIC_SUPABASE_URL = 'https://zsaqrrzwygzwrlzgymxk.supabase.co'
export const DEV_SUPABASE_URL = 'https://gltdpaejvweihkpvfozd.supabase.co'
export type AppEnvLabel = 'development' | 'preview' | 'production'
export function resolveAppEnv(raw?: string | null): AppEnvLabel {
  const value = (raw ?? '').trim().toLowerCase()
  if (value === 'preview' || value === 'staging') return 'preview'
  if (value === 'production' || value === 'prod') return 'production'
  return 'development'
}
