/**
 * Display-size image URLs.
 *
 * CloudFront currently serves camera originals (often 2–5 MB). Cards and
 * galleries request a resized variant from `/api/image`, which fetches the
 * CloudFront object, resizes, and caches the small file.
 */

import { Platform } from 'react-native'

import { DEFAULT_APP_ORIGIN } from '~/config/app-origin'
import { MEDIA_CDN_HOST, normalizePublicMediaUrl } from '~/lib/media/cdn-url'

/** Develop / PR preview web host that actually serves `/api/image`. */
export const DEVELOP_PREVIEW_ORIGIN =
  'https://sheconomy-one-git-develop-sanjeev-shuklas-projects.vercel.app'
/** Staging preview web host. */
export const STAGING_PREVIEW_ORIGIN =
  'https://sheconomy-one-git-staging-sanjeev-shuklas-projects.vercel.app'

export const IMAGE_OPTIMIZER_PATH = '/api/image'

export const DISPLAY_IMAGE_WIDTHS = [160, 320, 480, 640, 800, 960, 1280, 1600] as const

const SKIP_EXT = /\.(svg|gif|mp4|webm|mov|m4v|pdf|zip|docx?|xlsx?)(?:$|\?)/i

export type DisplayImageSize = {
  width?: number
  height?: number
  quality?: number
}

export function snapDisplayWidth(width: number): number {
  const target = Math.max(1, Math.round(width))
  for (const bucket of DISPLAY_IMAGE_WIDTHS) {
    if (target <= bucket) return bucket
  }
  return DISPLAY_IMAGE_WIDTHS[DISPLAY_IMAGE_WIDTHS.length - 1]
}

export function isOptimizedImageUrl(url: string | null | undefined): boolean {
  if (!url) return false
  return url.includes(`${IMAGE_OPTIMIZER_PATH}?`)
}

export function originalUrlFromOptimized(url: string | null | undefined): string | null {
  if (!url || !isOptimizedImageUrl(url)) return null
  try {
    const parsed = url.startsWith('http')
      ? new URL(url)
      : new URL(url, 'https://sheconomy.local')
    if (parsed.pathname !== IMAGE_OPTIMIZER_PATH) return null
    const source = parsed.searchParams.get('u')
    return source?.trim() || null
  } catch {
    return null
  }
}

export function isOptimizableMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false
  const trimmed = url.trim()
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return false
  if (isOptimizedImageUrl(trimmed)) return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    if (parsed.hostname !== MEDIA_CDN_HOST) return false
    if (SKIP_EXT.test(parsed.pathname)) return false
    return true
  } catch {
    return false
  }
}

function pointsAtProductionWeb(origin: string): boolean {
  const host = origin.replace(/^https?:\/\//, '').replace(/\/$/, '').toLowerCase()
  return (
    !host ||
    host === 'sheconomy.in' ||
    host === 'www.sheconomy.in' ||
    host === 'sheconomy-one-eight.vercel.app'
  )
}

function optimizerOrigin(): string {
  if (Platform.OS === 'web') return ''
  const appEnv =
    (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_APP_ENV?.trim()) || ''
  const fromEnv =
    (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_WEB_APP_URL?.trim()) || ''
  const trimmed = fromEnv.replace(/\/$/, '')
  // Native develop/preview OTAs were baked with the production web host, where
  // `/api/image` currently returns HTML and blanks every card image.
  if (
    (appEnv === 'development' || appEnv === 'preview' || appEnv === '') &&
    pointsAtProductionWeb(trimmed)
  ) {
    return DEVELOP_PREVIEW_ORIGIN
  }
  if (appEnv === 'staging' && pointsAtProductionWeb(trimmed)) {
    return STAGING_PREVIEW_ORIGIN
  }
  return trimmed || DEFAULT_APP_ORIGIN
}

function readQuality(size?: DisplayImageSize | number | null): number {
  if (size && typeof size === 'object' && typeof size.quality === 'number') {
    return Math.min(85, Math.max(50, Math.round(size.quality)))
  }
  return 72
}

function readTargetWidth(size?: DisplayImageSize | number | null): number | null {
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) {
    return snapDisplayWidth(size)
  }
  if (size && typeof size === 'object') {
    const edge = Math.max(size.width ?? 0, size.height ?? 0)
    if (edge > 0) return snapDisplayWidth(edge)
  }
  return null
}

/** Rewrite a CloudFront (or legacy Supabase) image URL to a display-sized variant. */
export function withDisplayImageSize(
  url: string | null | undefined,
  size?: DisplayImageSize | number | null,
): string {
  if (!url) return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/') ||
    isOptimizedImageUrl(trimmed)
  ) {
    return trimmed
  }

  const cdn = normalizePublicMediaUrl(trimmed) || trimmed
  const width = readTargetWidth(size)
  if (!width || !isOptimizableMediaUrl(cdn)) return cdn

  const quality = readQuality(size)
  const origin = optimizerOrigin()
  // Production web still answers `/api/image` with the SPA HTML shell, so native
  // store builds load the CloudFront original instead of a blank card.
  if (Platform.OS !== 'web' && pointsAtProductionWeb(origin)) {
    return cdn
  }
  return `${origin}${IMAGE_OPTIMIZER_PATH}?u=${encodeURIComponent(cdn)}&w=${width}&q=${quality}`
}
