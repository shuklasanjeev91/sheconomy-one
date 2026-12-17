import { describe, expect, it } from 'vitest'
import { DEV_SUPABASE_URL, PUBLIC_SUPABASE_URL, resolveAppEnv } from '~/config/supabase-public'

describe('resolveAppEnv', () => {
  it('maps production aliases', () => {
    expect(resolveAppEnv('production')).toBe('production')
    expect(resolveAppEnv('prod')).toBe('production')
  })
  it('maps staging and preview to preview without switching to production', () => {
    expect(resolveAppEnv('preview')).toBe('preview')
    expect(resolveAppEnv('staging')).toBe('preview')
    expect(resolveAppEnv('development')).toBe('development')
    expect(resolveAppEnv(undefined)).toBe('development')
  })
  it('keeps staging and production project identities separate', () => {
    expect(DEV_SUPABASE_URL).not.toBe(PUBLIC_SUPABASE_URL)
  })
})
