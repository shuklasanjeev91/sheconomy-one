import { describe, expect, it } from 'vitest'

import {
  getListingImageUrl,
  withListingImageDisplaySize,
} from '~/commerce/lib/images/listing-image-url'
import { originalUrlFromOptimized } from '~/lib/media/display-image-url'

describe('listing image display sizing', () => {
  it('rewrites supabase object URLs to the CloudFront display optimizer', () => {
    const raw =
      'https://zsaqrrzwygzwrlzgymxk.supabase.co/storage/v1/object/public/listing-images/a/b.jpg'
    const out = withListingImageDisplaySize(raw, { width: 640, height: 640, quality: 72 })
    expect(out.startsWith('/api/image?')).toBe(true)
    expect(originalUrlFromOptimized(out)).toBe(
      'https://dfasp73o8frrg.cloudfront.net/listing-images/a/b.jpg',
    )
  })

  it('rewrites existing render/image URLs back through CloudFront sizing', () => {
    const raw =
      'https://zsaqrrzwygzwrlzgymxk.supabase.co/storage/v1/render/image/public/listing-images/a/b.jpg?width=640'
    const out = withListingImageDisplaySize(raw, { width: 640 })
    expect(originalUrlFromOptimized(out)).toBe(
      'https://dfasp73o8frrg.cloudfront.net/listing-images/a/b.jpg',
    )
  })

  it('leaves image-proxy URLs alone', () => {
    const proxy =
      'https://zsaqrrzwygzwrlzgymxk.supabase.co/functions/v1/image-proxy?url=https%3A%2F%2Fibb.co%2Fx'
    expect(withListingImageDisplaySize(proxy, { width: 640 })).toBe(proxy)
  })

  it('rewrites supabase public object URLs to CloudFront via getListingImageUrl', () => {
    const raw =
      'https://zsaqrrzwygzwrlzgymxk.supabase.co/storage/v1/object/public/post-media/listings/x.jpg'
    const out = getListingImageUrl(raw, undefined, { width: 144, height: 144 })
    expect(originalUrlFromOptimized(out)).toBe(
      'https://dfasp73o8frrg.cloudfront.net/post-media/listings/x.jpg',
    )
  })

  it('requests a display-sized cloudfront listing image', () => {
    const raw = 'https://dfasp73o8frrg.cloudfront.net/listing-images/shop/photo.jpg'
    const out = withListingImageDisplaySize(raw, { width: 480, height: 480 })
    expect(originalUrlFromOptimized(out)).toBe(raw)
    expect(out).toContain('w=480')
  })

  it('sizes cloudfront /images/... catalog URLs without rewriting to supabase', () => {
    const raw =
      'https://dfasp73o8frrg.cloudfront.net/images/detailed/11/Floor-Coverings.png?t=1708059337'
    const sized = withListingImageDisplaySize(raw, { width: 640, height: 640 })
    expect(originalUrlFromOptimized(sized)).toBe(raw)
    expect(getListingImageUrl(raw, undefined, { width: 640, height: 640 })).toBe(sized)
    expect(sized.includes('supabase.co')).toBe(false)
  })
})
