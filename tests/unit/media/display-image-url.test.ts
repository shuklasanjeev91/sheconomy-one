import { describe, expect, it } from 'vitest'

import { MEDIA_CDN_HOST } from '~/lib/media/cdn-url'
import {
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
    expect(originalUrlFromOptimized(out)).toBe(raw)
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
      expect(out.startsWith('https://sheconomy-one-git-develop-sanjeev-shuklas-projects.vercel.app/api/image?')).toBe(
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
          'https://sheconomy-one-git-develop-sanjeev-shuklas-projects.vercel.app/api/image?',
        ),
      ).toBe(true)
    } finally {
      Platform.OS = previousOs
      process.env.EXPO_PUBLIC_APP_ENV = previousEnv
      process.env.EXPO_PUBLIC_WEB_APP_URL = previousUrl
    }
  })

  it('keeps native production images on CloudFront while /api/image is unavailable', async () => {
    const { Platform } = await import('react-native')
    const previousOs = Platform.OS
    const previousEnv = process.env.EXPO_PUBLIC_APP_ENV
    const previousUrl = process.env.EXPO_PUBLIC_WEB_APP_URL
    Platform.OS = 'ios'
    process.env.EXPO_PUBLIC_APP_ENV = 'production'
    process.env.EXPO_PUBLIC_WEB_APP_URL = 'https://www.sheconomy.in'
    try {
      const raw = `https://${MEDIA_CDN_HOST}/listing-images/shop/photo.jpg`
      expect(withDisplayImageSize(raw, 320)).toBe(raw)
    } finally {
      Platform.OS = previousOs
      process.env.EXPO_PUBLIC_APP_ENV = previousEnv
      process.env.EXPO_PUBLIC_WEB_APP_URL = previousUrl
    }
  })

  it('leaves gifs, local assets, and already optimized urls alone', () => {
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
})
