/**
 * Public Supabase Storage → CloudFront CDN URL helpers.
 *
 * Uploads still go to Supabase; public objects are mirrored to
 * s3://sheconomy/{bucket}/… and served from CloudFront.
 * Private/signed buckets are never rewritten.
 */

export const MEDIA_CDN_HOST = 'dfasp73o8frrg.cloudfront.net'
export const MEDIA_CDN_ORIGIN = `https://${MEDIA_CDN_HOST}`

/** Buckets safe to serve publicly via CloudFront. */
export const PUBLIC_CDN_BUCKETS = [
  'businesspage',
  'categories_media',
  'cms-media',
  'company-covers',
  'companypages-logos',
  'cs-cart',
  'digital-products',
  'group-images',
  'job-resumes',
  'listing-images',
  'listing-review',
  'placeholders',
  'post-images',
  'post-media',
  'post-videos',
  'profile-avatars',
  'program-images',
  'program-media',
  'Promotion&Discount',
  'recordings',
  'sale-event-banners',
  'sheconomy-banner',
  'sheconomy-logo',
  'shop-images',
  'social-media-icon',
  'status-media',
  'user-avatars',
] as const

export type PublicCdnBucket = (typeof PUBLIC_CDN_BUCKETS)[number]

const PUBLIC_CDN_BUCKET_SET = new Set<string>(PUBLIC_CDN_BUCKETS)

/** Never rewrite these to a public CDN. */
export const PRIVATE_STORAGE_BUCKETS = [
  'chat-files',
  'cms-private',
  'gender-verification-images',
  'listing-compliance',
  'meeting-backgrounds',
  'meeting-recordings',
  'shop-gst-documents',
  'shop-kyc-documents',
  'visual-previews',
] as const

const OBJECT_PUBLIC_PREFIX = '/storage/v1/object/public/'
const OBJECT_SIGN_PREFIX = '/storage/v1/object/sign/'
const RENDER_PUBLIC_PREFIX = '/storage/v1/render/image/public/'

export function isPublicCdnBucket(bucket: string): boolean {
  return PUBLIC_CDN_BUCKET_SET.has(bucket)
}

function encodeObjectPath(path: string): string {
  return path
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

function decodeObjectPath(path: string): string {
  return path
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment)
      } catch {
        return segment
      }
    })
    .join('/')
}

/** Build CloudFront URL for a public storage object. */
export function toCdnPublicUrl(bucket: string, path: string): string {
  const cleanBucket = bucket.replace(/^\/+|\/+$/g, '')
  const cleanPath = path.replace(/^\/+/, '')
  return `${MEDIA_CDN_ORIGIN}/${encodeObjectPath(`${cleanBucket}/${cleanPath}`)}`
}

/**
 * Rewrite a Supabase public object/render URL to CloudFront when the bucket
 * is allowlisted. Signed URLs and private buckets are returned unchanged.
 */
export function rewriteSupabasePublicUrlToCdn(url: string | null | undefined): string {
  if (!url) return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/') ||
    !/^https?:\/\//i.test(trimmed)
  ) {
    return trimmed
  }

  try {
    const parsed = new URL(trimmed)

    if (parsed.hostname === MEDIA_CDN_HOST) {
      return trimmed
    }

    if (parsed.pathname.includes(OBJECT_SIGN_PREFIX)) {
      return trimmed
    }

    let pathname = parsed.pathname
    if (pathname.includes(RENDER_PUBLIC_PREFIX)) {
      pathname = pathname.replace(RENDER_PUBLIC_PREFIX, OBJECT_PUBLIC_PREFIX)
    }

    const markerIndex = pathname.indexOf(OBJECT_PUBLIC_PREFIX)
    if (markerIndex < 0) return trimmed

    const rest = pathname.slice(markerIndex + OBJECT_PUBLIC_PREFIX.length)
    const slash = rest.indexOf('/')
    if (slash <= 0) return trimmed

    const bucket = decodeObjectPath(rest.slice(0, slash))
    const objectPath = decodeObjectPath(rest.slice(slash + 1))
    if (!bucket || !objectPath || !isPublicCdnBucket(bucket)) {
      return trimmed
    }

    return toCdnPublicUrl(bucket, objectPath)
  } catch {
    return trimmed
  }
}

/**
 * When a CloudFront URL fails, fall back to the Supabase public object URL.
 * Requires knowing the project origin (pass from caller or env).
 */
export function supabasePublicFallback(
  url: string | null | undefined,
  supabaseOrigin: string,
): string | null {
  if (!url) return null
  const trimmed = url.trim()
  if (!trimmed || !supabaseOrigin) return null

  try {
    const parsed = new URL(trimmed)
    if (parsed.hostname !== MEDIA_CDN_HOST) {
      if (parsed.pathname.includes(OBJECT_PUBLIC_PREFIX)) {
        parsed.search = ''
        return parsed.toString()
      }
      return null
    }

    const path = decodeObjectPath(parsed.pathname.replace(/^\/+/, ''))
    const slash = path.indexOf('/')
    if (slash <= 0) return null
    const bucket = path.slice(0, slash)
    const objectPath = path.slice(slash + 1)
    if (!isPublicCdnBucket(bucket) || !objectPath) return null

    const origin = supabaseOrigin.replace(/\/$/, '')
    const encoded = encodeObjectPath(`${bucket}/${objectPath}`)
    return `${origin}${OBJECT_PUBLIC_PREFIX}${encoded}`
  } catch {
    return null
  }
}

/** Prefer CDN for new public URLs returned after upload. */
export function preferCdnPublicUrl(bucket: string, supabasePublicUrl: string, path: string): string {
  if (isPublicCdnBucket(bucket)) {
    return toCdnPublicUrl(bucket, path)
  }
  return rewriteSupabasePublicUrlToCdn(supabasePublicUrl) || supabasePublicUrl
}
