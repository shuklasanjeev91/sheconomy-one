import { describe, expect, it } from 'vitest'

import { optimizeDisplayImage } from '~/lib/media/image-optimizer'

describe('image optimizer', () => {
  it('rejects non-CloudFront sources', async () => {
    const res = await optimizeDisplayImage(
      new Request('http://localhost:8081/api/image?u=https%3A%2F%2Fexample.com%2Fa.jpg&w=640'),
    )
    expect(res.status).toBe(400)
  })

  it('resizes a CloudFront original below the source payload', async () => {
    const source =
      'https://dfasp73o8frrg.cloudfront.net/listing-images/17b57bce-e772-42df-afc1-f560c6c8b902/1788353627206-fqum0adu.jpg'
    const res = await optimizeDisplayImage(
      new Request(
        `http://localhost:8081/api/image?u=${encodeURIComponent(source)}&w=480&q=72`,
      ),
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/image\//)
    const bytes = Buffer.from(await res.arrayBuffer())
    expect(bytes.byteLength).toBeGreaterThan(1000)
    expect(bytes.byteLength).toBeLessThan(180_000)
  }, 20_000)

  it('redirects to CloudFront when the resize library is unavailable', async () => {
    const source =
      'https://dfasp73o8frrg.cloudfront.net/listing-images/17b57bce-e772-42df-afc1-f560c6c8b902/1788353627206-fqum0adu.jpg'
    const { vi } = await import('vitest')
    vi.resetModules()
    vi.doMock('jimp', () => {
      throw new Error('Cannot find package jimp')
    })
    const { optimizeDisplayImage: optimizeWithoutJimp } = await import('~/lib/media/image-optimizer')
    const res = await optimizeWithoutJimp(
      new Request(
        `http://localhost:8081/api/image?u=${encodeURIComponent(source)}&w=480&q=72`,
      ),
    )
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe(source)
    vi.doUnmock('jimp')
    vi.resetModules()
  }, 20_000)
})
