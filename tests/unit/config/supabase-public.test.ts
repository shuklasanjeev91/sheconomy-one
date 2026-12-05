import { describe, expect, it } from 'vitest'

import {
  DEV_SUPABASE_URL,
  PUBLIC_SUPABASE_URL,
  resolveAppEnv,
  resolvePublicSupabase,
} from '~/config/supabase-public'

describe('resolveAppEnv', () => {
  it('maps production aliases', () => {
    expect(resolveAppEnv('production')).toBe('production')
    expect(resolveAppEnv('prod')).toBe('production')
  })

  it('defaults non-production to development', () => {
    expect(resolveAppEnv('preview')).toBe('preview')
    expect(resolveAppEnv('development')).toBe('development')
    expect(resolveAppEnv(undefined)).toBe('development')
  })
})

describe('resolvePublicSupabase', () => {
  it('uses production sheconomy_db for production', () => {
    expect(resolvePublicSupabase('production').url).toBe(PUBLIC_SUPABASE_URL)
  })

  it('uses developer branch for preview and development', () => {
    expect(resolvePublicSupabase('preview').url).toBe(DEV_SUPABASE_URL)
    expect(resolvePublicSupabase('development').url).toBe(DEV_SUPABASE_URL)
  })
})
