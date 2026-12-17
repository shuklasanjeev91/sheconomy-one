import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolvePreviewFixtureImageUrl } from '~/commerce/lib/images/preview-fixture-url'

describe('isolated fixture image URLs', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('never fetches the inert hostname and keeps staging assets on the preview origin', () => {
    vi.stubEnv('EXPO_PUBLIC_APP_ENV', 'preview')
    vi.stubEnv('EXPO_PUBLIC_WEB_APP_URL', 'https://preview.vercel.app')
    expect(resolvePreviewFixtureImageUrl('https://staging-fixtures.invalid/preview-fixtures/linen-tote.png')).toBe('https://preview.vercel.app/preview-fixtures/linen-tote.png')
    expect(resolvePreviewFixtureImageUrl('https://preview.vercel.app/preview-fixtures/planter.png')).toBe('https://preview.vercel.app/preview-fixtures/planter.png')
    expect(resolvePreviewFixtureImageUrl('https://staging-fixtures.invalid/preview-fixtures/unknown.png')).toBeNull()
    expect(resolvePreviewFixtureImageUrl('https://staging-fixtures.invalid/preview-fixtures/planter.png?bad=1')).toBeNull()
  })
  it('rejects fixture images in production; ordinary images are unaffected', () => {
    vi.stubEnv('EXPO_PUBLIC_APP_ENV', 'production')
    expect(resolvePreviewFixtureImageUrl('https://staging-fixtures.invalid/preview-fixtures/planter.png')).toBeNull()
    expect(resolvePreviewFixtureImageUrl('/preview-fixtures/earrings.png')).toBeNull()
    expect(resolvePreviewFixtureImageUrl('https://images.example.org/item.png')).toBeUndefined()
  })
})
