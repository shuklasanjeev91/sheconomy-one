/**
 * listing-image-url.ts
 *
 * Resolves any listing image URL to a displayable URL.
 *
 * Rules:
 *  - Supabase Storage URLs → optional render/image resize when display size known
 *  - Cloudfront CDN paths  → rewrite to Supabase render when sizing (same objects)
 *  - ibb.co / dropbox.com  → route through image-proxy Edge Function
 *  - Other allowed hosts   → direct
 *  - Known broken URLs     → placeholder SVG
 *  - Empty / null          → placeholder SVG
 *
 * Works on both Web (Vite) and Native (Expo) — no Next.js dependency.
 */

import { PUBLIC_SUPABASE_URL, DEV_SUPABASE_URL } from '~/config/supabase-public'
import { resolvePreviewFixtureImageUrl } from './preview-fixture-url'
import {
  LISTING_IMAGE_PROXY_REQUIRED_HOSTS,
  isAllowedListingImageHost,
} from '~/lib/config/listing-image-import-rules'

// ─── Constants ───────────────────────────────────────────────────────────────

const production = () => process.env.EXPO_PUBLIC_APP_ENV === 'production'
const supabaseProjectUrl = () => production() ? PUBLIC_SUPABASE_URL : DEV_SUPABASE_URL

/** Your Supabase Edge Function proxy URL */
const imageProxyFunctionUrl = () => `${supabaseProjectUrl()}/functions/v1/image-proxy`

/** Cloudfront CDN for uploaded listing images */
const CLOUDFRONT_CDN_HOST = 'dfasp73o8frrg.cloudfront.net'
const CLOUDFRONT_CDN_URL = `https://${CLOUDFRONT_CDN_HOST}/listing-images`

const OBJECT_PUBLIC_PREFIX = '/storage/v1/object/public/'
const RENDER_PUBLIC_PREFIX = '/storage/v1/render/image/public/'

/** Default edge for marketplace listing cards (~2x a ~280–320px tile). */
export const LISTING_CARD_IMAGE_EDGE = 640

/** Default edge for product detail hero / gallery. */
export const LISTING_GALLERY_IMAGE_EDGE = 1200

const PLACEHOLDER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">' +
  '<rect width="400" height="400" fill="#f3f4f6"/>' +
  '<path d="M120 250l60-80 60 80 40-50 60 80H120z" fill="#e5e7eb"/>' +
  '<circle cx="170" cy="150" r="20" fill="#e5e7eb"/>' +
  '</svg>'

export const LISTING_IMAGE_PLACEHOLDER = `data:image/svg+xml;utf8,${encodeURIComponent(PLACEHOLDER_SVG)}`

export type ListingImageDisplaySize = {
  /** Target CSS/layout width in px (retina already accounted for by caller). */
  width?: number
  height?: number
  /** 1–100, default 72 */
  quality?: number
  resize?: 'cover' | 'contain' | 'fill'
}

// ─── Module-level broken image cache ─────────────────────────────────────────

const BROKEN_IMAGE_CACHE = new Set<string>()

export function markListingImageBroken(url: string): void {
  if (url) BROKEN_IMAGE_CACHE.add(url)
}

export function isListingImageBroken(url: string): boolean {
  return BROKEN_IMAGE_CACHE.has(url)
}

// ─── URL classification ───────────────────────────────────────────────────────

function isHttpUrl(value: string): boolean {
  return value.startsWith('http://') || value.startsWith('https://')
}

function isLocalAsset(value: string): boolean {
  return value.startsWith('/') || value.startsWith('data:') || value.startsWith('blob:')
}

function needsProxy(hostname: string): boolean {
  return LISTING_IMAGE_PROXY_REQUIRED_HOSTS.has(hostname.toLowerCase().trim())
}

function buildProxyUrl(originalUrl: string): string {
  return `${imageProxyFunctionUrl()}?url=${encodeURIComponent(originalUrl)}`
}

/**
 * Prefer original object/CDN URLs. Supabase Storage Image Transformations are
 * capped (Pro includes 100); rewriting every card to `/render/image` exhausted
 * the org quota and tripped the spend-cap lockdown (521 / blank shops).
 * Keep `size` in the API for callers; only strip existing render params back
 * to object URLs so we stop counting transforms.
 */
export function withListingImageDisplaySize(
  url: string,
  _size?: ListingImageDisplaySize | null,
): string {
  if (!url) return url
  if (url.startsWith('data:') || url.startsWith('blob:')) return url
  if (url.includes('/functions/v1/image-proxy')) return url

  try {
    const parsed = new URL(url)
    if (parsed.pathname.includes(RENDER_PUBLIC_PREFIX)) {
      parsed.pathname = parsed.pathname.replace(RENDER_PUBLIC_PREFIX, OBJECT_PUBLIC_PREFIX)
      parsed.search = ''
      return parsed.toString()
    }
  } catch {
    return url
  }

  return url
}

// ─── Main resolver ────────────────────────────────────────────────────────────

/**
 * Resolve a raw listing image URL to a displayable URL.
 *
 * @param rawUrl   - The URL stored in the DB (may be ibb.co, dropbox, CDN path, etc.)
 * @param fallback - Optional fallback URL if rawUrl is empty/broken (defaults to placeholder)
 * @param size     - Optional display size (ignored for transforms; kept for API compat)
 */
export function getListingImageUrl(
  rawUrl: string | null | undefined,
  fallback?: string,
  size?: ListingImageDisplaySize | null,
): string {
  const placeholder = fallback ?? LISTING_IMAGE_PLACEHOLDER

  if (!rawUrl) return placeholder

  const url = rawUrl.trim()
  if (!url) return placeholder
  const fixture = resolvePreviewFixtureImageUrl(url)
  if (fixture !== undefined) return fixture ?? placeholder

  if (BROKEN_IMAGE_CACHE.has(url)) return placeholder

  if (isLocalAsset(url)) return url

  if (isHttpUrl(url)) {
    let hostname: string
    try {
      hostname = new URL(url).hostname
    } catch {
      return placeholder
    }

    if (!production() && (hostname === new URL(PUBLIC_SUPABASE_URL).hostname || hostname === CLOUDFRONT_CDN_HOST)) return placeholder
    if (needsProxy(hostname)) {
      return buildProxyUrl(url)
    }

    if (isAllowedListingImageHost(hostname)) {
      return withListingImageDisplaySize(url, size)
    }

    return placeholder
  }

  // Relative storage key — serve via CloudFront/object URL (no image transforms).
  return production() ? `${CLOUDFRONT_CDN_URL}/${url}` : `${supabaseProjectUrl()}${OBJECT_PUBLIC_PREFIX}listing-images/${url}`
}

/**
 * Get a fallback URL to try when the primary image fails to load.
 * Prefer the full object URL (no transform) so a bad render request can still show.
 */
export function getListingImageFallbackUrl(
  rawUrl: string | null | undefined,
  _size?: ListingImageDisplaySize | null,
): string {
  if (!rawUrl) return LISTING_IMAGE_PLACEHOLDER

  const url = rawUrl.trim()
  if (!url) return LISTING_IMAGE_PLACEHOLDER

  if (isHttpUrl(url)) {
    try {
      const parsed = new URL(url)

      if (!production() && (parsed.hostname === new URL(PUBLIC_SUPABASE_URL).hostname || parsed.hostname === CLOUDFRONT_CDN_HOST)) return LISTING_IMAGE_PLACEHOLDER
      if (needsProxy(parsed.hostname)) {
        return LISTING_IMAGE_PLACEHOLDER
      }

      if (parsed.pathname.includes(RENDER_PUBLIC_PREFIX)) {
        parsed.pathname = parsed.pathname.replace(RENDER_PUBLIC_PREFIX, OBJECT_PUBLIC_PREFIX)
        parsed.search = ''
        return parsed.toString()
      }

      if (parsed.pathname.includes(OBJECT_PUBLIC_PREFIX)) {
        parsed.search = ''
        return parsed.toString()
      }

      // CloudFront `/listing-images/...` mirrors Supabase storage; other CF paths
      // (e.g. `/images/detailed/...`) are the canonical source — use them as-is.
      if (parsed.hostname === CLOUDFRONT_CDN_HOST) {
        const path = parsed.pathname.replace(/^\/+/, '')
        if (path.startsWith('listing-images/')) {
          return `${supabaseProjectUrl()}${OBJECT_PUBLIC_PREFIX}${path}`
        }
        return url
      }

      return url
    } catch {
      return LISTING_IMAGE_PLACEHOLDER
    }
  }

  return `${supabaseProjectUrl()}${OBJECT_PUBLIC_PREFIX}listing-images/${url}`
}
