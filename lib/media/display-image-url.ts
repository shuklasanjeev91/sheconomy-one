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
/** Vercel's platform optimizer; `images` in `.vercel/output/config.json` must list every width. */
export const VERCEL_IMAGE_PATH = '/_vercel/image'
/** Bump when a bad `/api/image` response was cached (for example a 500 with immutable headers). */
export const IMAGE_OPTIMIZER_CACHE_VERSION = '5'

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
  return url.includes(`${IMAGE_OPTIMIZER_PATH}?`) || url.includes(`${VERCEL_IMAGE_PATH}?`)
}

function isVercelImageUrl(url: string): boolean {
  return url.includes(`${VERCEL_IMAGE_PATH}?`)
}

export function originalUrlFromOptimized(url: string | null | undefined): string | null {
  if (!url || !isOptimizedImageUrl(url)) return null
  try {
    const parsed = url.startsWith('http')
      ? new URL(url)
      : new URL(url, 'https://sheconomy.local')
    const param =
      parsed.pathname === IMAGE_OPTIMIZER_PATH
        ? 'u'
        : parsed.pathname === VERCEL_IMAGE_PATH
          ? 'url'
          : null
    if (!param) return null
    const source = parsed.searchParams.get(param)
    return source?.trim() || null
  } catch {
    return null
  }
}

function isLocalHost(host: string): boolean {
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.local') ||
    /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host)
  )
}

/**
 * Web on Vercel uses the platform optimizer (native resize, WebP, cache that
 * survives deploys). Local dev servers have no `/_vercel/image`, and the server
 * and browser must agree so SSR image URLs hydrate cleanly.
 */
function usesVercelImageOptimizer(): boolean {
  if (Platform.OS !== 'web') return false
  if (typeof window === 'undefined') {
    return typeof process !== 'undefined' && process.env.VERCEL === '1'
  }
  return !isLocalHost(window.location.hostname)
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
    // Brand marks must stay original PNGs so the transparent background survives.
    if (parsed.pathname.includes('/sheconomy-logo/')) return false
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
  if (usesVercelImageOptimizer()) {
    return `${VERCEL_IMAGE_PATH}?url=${encodeURIComponent(cdn)}&w=${width}&q=${quality}`
  }
  const origin = optimizerOrigin()
  // Every app origin is a Vercel deployment, so native uses the same resized,
  // edge-cached variant as web instead of the full CloudFront original.
  if (Platform.OS !== 'web') {
    return `${origin}${VERCEL_IMAGE_PATH}?url=${encodeURIComponent(cdn)}&w=${width}&q=${quality}`
  }
  return `${origin}${IMAGE_OPTIMIZER_PATH}?u=${encodeURIComponent(cdn)}&w=${width}&q=${quality}&v=${IMAGE_OPTIMIZER_CACHE_VERSION}`
}

/** Retry an optimizer URL once so a poisoned browser cache entry is skipped. */
export function optimizerRetryUrl(url: string | null | undefined): string | null {
  // A failed platform image skips the retry and falls back to the CloudFront original.
  if (!url || !isOptimizedImageUrl(url) || isVercelImageUrl(url)) return null
  if (/[?&]retry=1(?:&|$)/.test(url)) return null
  return `${url}${url.includes('?') ? '&' : '?'}retry=1`
}

function rewriteOptimizerWidth(url: string, width: number): string {
  if (/[?&]w=\d+/.test(url)) return url.replace(/([?&]w=)\d+/, `$1${width}`)
  return `${url}${url.includes('?') ? '&' : '?'}w=${width}`
}

function optimizerWidth(url: string): number | null {
  const match = url.match(/[?&]w=(\d+)/)
  if (!match) return null
  const width = Number(match[1])
  return Number.isFinite(width) && width > 0 ? width : null
}

/** Responsive `/api/image` candidates so phones download card-sized files. */
export function optimizerSrcSet(url: string | null | undefined): string | null {
  if (!url || !isOptimizedImageUrl(url)) return null
  const current = optimizerWidth(url)
  if (!current) return null
  const max = snapDisplayWidth(current)
  const widths = DISPLAY_IMAGE_WIDTHS.filter((width) => width <= max)
  if (widths.length < 2) return null
  return widths.map((width) => `${rewriteOptimizerWidth(url, width)} ${width}w`).join(', ')
}

/** Matching `sizes` hint for {@link optimizerSrcSet}. */
export function optimizerSizes(url: string | null | undefined): string | undefined {
  if (!url || !isOptimizedImageUrl(url)) return undefined
  const current = optimizerWidth(url) ?? 480
  // Full-bleed heroes / PDP galleries / featured CMS covers.
  if (current >= 640) return '(max-width: 860px) 100vw, 800px'
  // Pixel sizes keep 2x phones on the 320 bucket. `50vw` on a 412px Lighthouse
  // viewport resolved above 320 CSS px after DPR and pulled the 480 file.
  if (current >= 480) return '(max-width: 860px) 180px, 240px'
  return '(max-width: 860px) 160px, 200px'
}
