import { describe, expect, it } from 'vitest'

import {
  MEDIA_CDN_HOST,
  preferCdnPublicUrl,
  rewriteSupabasePublicUrlToCdn,
  supabasePublicFallback,
  toCdnPublicUrl,
} from '~/lib/media/cdn-url'

const SUPA = 'https://zsaqrrzwygzwrlzgymxk.supabase.co'

describe('cdn-url', () => {
  it('builds CloudFront URLs for public buckets', () => {
    expect(toCdnPublicUrl('post-media', 'a/b.jpg')).toBe(
      `https://${MEDIA_CDN_HOST}/post-media/a/b.jpg`,
    )
  })

  it('rewrites Supabase public object URLs to CDN', () => {
    const raw = `${SUPA}/storage/v1/object/public/listing-images/shop/photo.jpg`
    expect(rewriteSupabasePublicUrlToCdn(raw)).toBe(
      `https://${MEDIA_CDN_HOST}/listing-images/shop/photo.jpg`,
    )
  })

  it('rewrites render/image URLs to CDN object path', () => {
    const raw = `${SUPA}/storage/v1/render/image/public/post-images/u/1.jpg?width=640`
    expect(rewriteSupabasePublicUrlToCdn(raw)).toBe(
      `https://${MEDIA_CDN_HOST}/post-images/u/1.jpg`,
    )
  })

  it('leaves signed URLs untouched', () => {
    const raw = `${SUPA}/storage/v1/object/sign/chat-files/meetings/a.pdf?token=t`
    expect(rewriteSupabasePublicUrlToCdn(raw)).toBe(raw)
  })

  it('leaves private bucket public URLs untouched', () => {
    const raw = `${SUPA}/storage/v1/object/public/visual-previews/x.png`
    expect(rewriteSupabasePublicUrlToCdn(raw)).toBe(raw)
  })

  it('leaves CloudFront URLs unchanged', () => {
    const raw = `https://${MEDIA_CDN_HOST}/images/detailed/11/Floor.png`
    expect(rewriteSupabasePublicUrlToCdn(raw)).toBe(raw)
  })

  it('maps CDN listing path back to Supabase for fallback', () => {
    const cdn = `https://${MEDIA_CDN_HOST}/listing-images/shop/photo.jpg`
    expect(supabasePublicFallback(cdn, SUPA)).toBe(
      `${SUPA}/storage/v1/object/public/listing-images/shop/photo.jpg`,
    )
  })

  it('preferCdnPublicUrl uses CDN for allowlisted buckets', () => {
    const supabaseUrl = `${SUPA}/storage/v1/object/public/shop-images/logo.png`
    expect(preferCdnPublicUrl('shop-images', supabaseUrl, 'logo.png')).toBe(
      `https://${MEDIA_CDN_HOST}/shop-images/logo.png`,
    )
  })
})
