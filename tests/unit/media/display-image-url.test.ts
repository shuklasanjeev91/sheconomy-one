import { describe, expect, it } from 'vitest'

import { MEDIA_CDN_HOST } from '~/lib/media/cdn-url'
import {
  isOptimizableMediaUrl,
  optimizerRetryUrl,
  optimizerSizes,
  optimizerSrcSet,
  originalUrlFromOptimized,
  snapDisplayWidth,
  withDisplayImageSize,
} from '~/lib/media/display-image-url'

describe('display image urls', () => {
  it('snaps widths onto cache buckets', () => {
    expect(snapDisplayWidth(144)).toBe(160)
    expect(snapDisplayWidth(500)).toBe(640)
    expect(snapDisplayWidth(2000)).toBe(1600)
  })

  it('rewrites CloudFront originals to the display optimizer', () => {
    const raw = `https://${MEDIA_CDN_HOST}/listing-images/shop/photo.jpg`
    const out = withDisplayImageSize(raw, { width: 480, height: 600, quality: 70 })
    expect(out.startsWith('/api/image?')).toBe(true)
    expect(out).toContain('w=640')
    expect(out).toContain('q=70')
    expect(out).toContain('v=5')
    expect(originalUrlFromOptimized(out)).toBe(raw)
    expect(optimizerRetryUrl(out)).toContain('retry=1')
    expect(optimizerRetryUrl(`${out}&retry=1`)).toBeNull()
  })

  it('uses the Vercel image optimizer for web SSR on Vercel', () => {
    const previous = process.env.VERCEL
    process.env.VERCEL = '1'
    try {
      const raw = `https://${MEDIA_CDN_HOST}/listing-images/shop/photo.jpg`
      const out = withDisplayImageSize(raw, { width: 480, quality: 70 })
      expect(out).toBe(`/_vercel/image?url=${encodeURIComponent(raw)}&w=480&q=70`)
      expect(originalUrlFromOptimized(out)).toBe(raw)
      expect(optimizerRetryUrl(out)).toBeNull()
      expect(optimizerSrcSet(out)).toContain('/_vercel/image?url=')
      expect(optimizerSrcSet(out)).toContain('w=320&q=70 320w')
    } finally {
      if (previous === undefined) delete process.env.VERCEL
      else process.env.VERCEL = previous
    }
  })

  it('rewrites legacy Supabase object URLs through CloudFront first', () => {
    const raw =
      'https://zsaqrrzwygzwrlzgymxk.supabase.co/storage/v1/object/public/post-media/listings/x.jpg'
    const out = withDisplayImageSize(raw, 144)
    expect(originalUrlFromOptimized(out)).toBe(
      `https://${MEDIA_CDN_HOST}/post-media/listings/x.jpg`,
    )
    expect(out).toContain('w=160')
  })

  it('sends native develop builds to the preview optimizer host', async () => {
    const { Platform } = await import('react-native')
    const previousOs = Platform.OS
    const previousEnv = process.env.EXPO_PUBLIC_APP_ENV
    const previousUrl = process.env.EXPO_PUBLIC_WEB_APP_URL
    Platform.OS = 'ios'
    process.env.EXPO_PUBLIC_APP_ENV = 'development'
    process.env.EXPO_PUBLIC_WEB_APP_URL = 'https://sheconomy-one-eight.vercel.app'
    try {
      const raw = `https://${MEDIA_CDN_HOST}/listing-images/shop/photo.jpg`
      const out = withDisplayImageSize(raw, 320)
      expect(out.startsWith('https://sheconomy-one-git-develop-sanjeev-shuklas-projects.vercel.app/_vercel/image?url=')).toBe(
        true,
      )
    } finally {
      Platform.OS = previousOs
      process.env.EXPO_PUBLIC_APP_ENV = previousEnv
      process.env.EXPO_PUBLIC_WEB_APP_URL = previousUrl
    }
  })

  it('sends native PR preview builds to the develop optimizer host', async () => {
    const { Platform } = await import('react-native')
    const previousOs = Platform.OS
    const previousEnv = process.env.EXPO_PUBLIC_APP_ENV
    const previousUrl = process.env.EXPO_PUBLIC_WEB_APP_URL
    Platform.OS = 'android'
    process.env.EXPO_PUBLIC_APP_ENV = 'preview'
    process.env.EXPO_PUBLIC_WEB_APP_URL = 'https://www.sheconomy.in'
    try {
      const raw = `https://${MEDIA_CDN_HOST}/listing-images/shop/photo.jpg`
      const out = withDisplayImageSize(raw, 320)
      expect(
        out.startsWith(
          'https://sheconomy-one-git-develop-sanjeev-shuklas-projects.vercel.app/_vercel/image?url=',
        ),
      ).toBe(true)
    } finally {
      Platform.OS = previousOs
      process.env.EXPO_PUBLIC_APP_ENV = previousEnv
      process.env.EXPO_PUBLIC_WEB_APP_URL = previousUrl
    }
  })

  it('sends native production images through the production Vercel image optimizer', async () => {
    const { Platform } = await import('react-native')
    const previousOs = Platform.OS
    const previousEnv = process.env.EXPO_PUBLIC_APP_ENV
    const previousUrl = process.env.EXPO_PUBLIC_WEB_APP_URL
    Platform.OS = 'ios'
    process.env.EXPO_PUBLIC_APP_ENV = 'production'
    process.env.EXPO_PUBLIC_WEB_APP_URL = 'https://www.sheconomy.in'
    try {
      const raw = `https://${MEDIA_CDN_HOST}/listing-images/shop/photo.jpg`
      expect(withDisplayImageSize(raw, 320)).toBe(
        `https://www.sheconomy.in/_vercel/image?url=${encodeURIComponent(raw)}&w=320&q=72`,
      )
    } finally {
      Platform.OS = previousOs
      process.env.EXPO_PUBLIC_APP_ENV = previousEnv
      process.env.EXPO_PUBLIC_WEB_APP_URL = previousUrl
    }
  })

  it('leaves transparent brand logos on the original PNG url', () => {
    const logo = `https://${MEDIA_CDN_HOST}/sheconomy-logo/brand/logo-wordmark.png`
    expect(withDisplayImageSize(logo, 320)).toBe(logo)
    expect(isOptimizableMediaUrl(logo)).toBe(false)
  })

  it('leaves gifs, local assets, and already optimized urls alone', () => {
    expect(withDisplayImageSize('/home-lcp.webp', 800)).toBe('/home-lcp.webp')
    expect(withDisplayImageSize('/home-lcp.jpg', 800)).toBe('/home-lcp.jpg')
    expect(
      withDisplayImageSize(`https://${MEDIA_CDN_HOST}/post-media/fun.gif`, 640),
    ).toBe(`https://${MEDIA_CDN_HOST}/post-media/fun.gif`)
    const optimized = withDisplayImageSize(
      `https://${MEDIA_CDN_HOST}/listing-images/a.jpg`,
      640,
    )
    expect(withDisplayImageSize(optimized, 320)).toBe(optimized)
  })

  it('builds a srcset of smaller optimizer buckets for cards', () => {
    const optimized = withDisplayImageSize(
      `https://${MEDIA_CDN_HOST}/listing-images/a.jpg`,
      480,
    )
    const srcSet = optimizerSrcSet(optimized)
    expect(srcSet).toContain('w=160&')
    expect(srcSet).toContain('160w')
    expect(srcSet).toContain('w=320&')
    expect(srcSet).toContain('320w')
    expect(srcSet).toContain('w=480&')
    expect(srcSet).toContain('480w')
    expect(srcSet).not.toContain('w=640')
    expect(optimizerSizes(optimized)).toContain('180px')
  })

  it('keeps featured and gallery images on a full-bleed sizes hint', () => {
    const optimized = withDisplayImageSize(
      `https://${MEDIA_CDN_HOST}/cms-media/cover.png`,
      640,
    )
    expect(optimizerSizes(optimized)).toContain('100vw')
  })
})
