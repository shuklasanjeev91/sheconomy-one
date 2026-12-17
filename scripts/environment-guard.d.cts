export function checkEnvironment(env: Record<string, string | undefined>, options?: { mode?: string }): {
  appEnv: 'development' | 'preview' | 'production'
  supabaseUrl: string
  supabaseAnonKey: string
  appOrigin: string
  ai: string
  push: string
}
export function assertSupabase(url: string, key: string, appEnv: string): { url: string; anonKey: string }
export function origin(value: string, name: string, allowLocal?: boolean): URL
export function label(value?: string): 'development' | 'preview' | 'production'
export const PROD_REF: string
export const STAGING_REF: string
