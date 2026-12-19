import { describe, expect, it } from 'vitest'

import {
  MEDIA_CDN_HOST,
  isPublicStorageOrCdnUrl,
  normalizePublicMediaUrl,
  preferCdnPublicUrl,
  rewriteGoogleDriveImageUrl,
  rewriteSupabasePublicUrlToCdn,
  storagePathToCdnUrl,
  supabasePublicFallback,
  toCdnPublicUrl,
} from '~/lib/media/cdn-url'

const SUPA = 'https://zsaqrrzwygzwrlzgymxk.supabase.co'

describe('cdn-url', () => {
  it('builds CloudFront URLs for any bucket', () => {
    expect(toCdnPublicUrl('post-media', 'a/b.jpg')).toBe(
      `https://${MEDIA_CDN_HOST}/post-media/a/b.jpg`,
    )
    expect(storagePathToCdnUrl('chat-files', 'meetings/m/u/a.pdf')).toBe(
      `https://${MEDIA_CDN_HOST}/chat-files/meetings/m/u/a.pdf`,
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

  it('rewrites signed URLs to CDN (no Supabase delivery)', () => {
    const raw = `${SUPA}/storage/v1/object/sign/chat-files/meetings/a.pdf?token=t`
    expect(rewriteSupabasePublicUrlToCdn(raw)).toBe(
      `https://${MEDIA_CDN_HOST}/chat-files/meetings/a.pdf`,
    )
  })

  it('rewrites formerly-private bucket public URLs to CDN', () => {
    const raw = `${SUPA}/storage/v1/object/public/visual-previews/x.png`
    expect(rewriteSupabasePublicUrlToCdn(raw)).toBe(
      `https://${MEDIA_CDN_HOST}/visual-previews/x.png`,
    )
  })

  it('leaves non-storage CloudFront catalog URLs unchanged', () => {
    const raw = `https://${MEDIA_CDN_HOST}/images/detailed/11/Floor.png`
    expect(rewriteSupabasePublicUrlToCdn(raw)).toBe(raw)
  })

  it('never falls back to Supabase Storage', () => {
    const cdn = `https://${MEDIA_CDN_HOST}/listing-images/shop/photo.jpg`
    expect(supabasePublicFallback(cdn, SUPA)).toBeNull()
  })

  it('preferCdnPublicUrl always uses CDN', () => {
    const supabaseUrl = `${SUPA}/storage/v1/object/public/shop-images/logo.png`
    expect(preferCdnPublicUrl('shop-images', supabaseUrl, 'logo.png')).toBe(
      `https://${MEDIA_CDN_HOST}/shop-images/logo.png`,
    )
    expect(preferCdnPublicUrl('shop-kyc-documents', '', 'u/pan.pdf')).toBe(
      `https://${MEDIA_CDN_HOST}/shop-kyc-documents/u/pan.pdf`,
    )
  })

  it('normalizePublicMediaUrl rewrites docs and media the same way', () => {
    const pdf = `${SUPA}/storage/v1/object/public/digital-products/shop/guide.pdf`
    expect(normalizePublicMediaUrl(pdf)).toBe(
      `https://${MEDIA_CDN_HOST}/digital-products/shop/guide.pdf`,
    )
  })

  it('rewrites Google Drive share links to a loadable thumbnail URL', () => {
    const share =
      'https://drive.google.com/file/d/1G5oL82gh6jG1x0EQggoXlgXgXEwBIJ0Q/view?usp=drivesdk'
    expect(rewriteGoogleDriveImageUrl(share)).toBe(
      'https://lh3.googleusercontent.com/d/1G5oL82gh6jG1x0EQggoXlgXgXEwBIJ0Q=w1600',
    )
    expect(normalizePublicMediaUrl(share)).toBe(
      'https://lh3.googleusercontent.com/d/1G5oL82gh6jG1x0EQggoXlgXgXEwBIJ0Q=w1600',
    )
  })

  it('isPublicStorageOrCdnUrl accepts both origins', () => {
    expect(
      isPublicStorageOrCdnUrl(`${SUPA}/storage/v1/object/public/post-images/a.jpg`),
    ).toBe(true)
    expect(isPublicStorageOrCdnUrl(`https://${MEDIA_CDN_HOST}/post-images/a.jpg`)).toBe(true)
    expect(isPublicStorageOrCdnUrl('https://example.com/x.jpg')).toBe(false)
  })
})
