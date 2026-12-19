/**
 * Supabase Storage → CloudFront CDN URL helpers.
 *
 * Uploads may still land in Supabase (auth / RLS); every client-facing
 * image, video, and document URL is served from CloudFront
 * `https://dfasp73o8frrg.cloudfront.net/{bucket}/…` (S3 mirror).
 * The app never loads media from `*.supabase.co/storage` in the UI.
 */

export const MEDIA_CDN_HOST = 'dfasp73o8frrg.cloudfront.net'
export const MEDIA_CDN_ORIGIN = `https://${MEDIA_CDN_HOST}`

/**
 * All storage buckets mirrored to S3 / CloudFront.
 * Includes formerly “private” buckets — delivery is CDN-only; access control
 * relies on unguessable object paths until CloudFront signed URLs are added.
 */
export const PUBLIC_CDN_BUCKETS = [
  'businesspage',
  'categories_media',
  'chat-files',
  'cms-media',
  'cms-private',
  'company-covers',
  'companypages-logos',
  'cs-cart',
  'digital-products',
  'gender-verification-images',
  'group-images',
  'job-resumes',
  'listing-compliance',
  'listing-images',
  'listing-review',
  'meeting-backgrounds',
  'meeting-recordings',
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
  'shop-gst-documents',
  'shop-images',
  'shop-kyc-documents',
  'shop-media',
  'social-media-icon',
  'status-media',
  'user-avatars',
  'visual-previews',
] as const

export type PublicCdnBucket = (typeof PUBLIC_CDN_BUCKETS)[number]

const PUBLIC_CDN_BUCKET_SET = new Set<string>(PUBLIC_CDN_BUCKETS)

/** @deprecated All buckets are CDN-delivered; kept for call-site compatibility. */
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
const OBJECT_AUTHENTICATED_PREFIX = '/storage/v1/object/authenticated/'
const RENDER_PUBLIC_PREFIX = '/storage/v1/render/image/public/'

export function isPublicCdnBucket(bucket: string): boolean {
  return PUBLIC_CDN_BUCKET_SET.has(bucket)
}

/** True when we should serve this bucket from CloudFront (all known buckets). */
export function isCdnBucket(bucket: string): boolean {
  return Boolean(bucket) && (PUBLIC_CDN_BUCKET_SET.has(bucket) || !bucket.includes('/'))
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

function extractBucketAndPath(pathname: string): { bucket: string; objectPath: string } | null {
  let path = pathname
  for (const prefix of [
    RENDER_PUBLIC_PREFIX,
    OBJECT_PUBLIC_PREFIX,
    OBJECT_SIGN_PREFIX,
    OBJECT_AUTHENTICATED_PREFIX,
  ]) {
    const idx = path.indexOf(prefix)
    if (idx < 0) continue
    const rest = path.slice(idx + prefix.length)
    const slash = rest.indexOf('/')
    if (slash <= 0) return null
    const bucket = decodeObjectPath(rest.slice(0, slash))
    const objectPath = decodeObjectPath(rest.slice(slash + 1))
    if (!bucket || !objectPath) return null
    return { bucket, objectPath }
  }
  return null
}

/** Build CloudFront URL for a storage object. */
export function toCdnPublicUrl(bucket: string, path: string): string {
  const cleanBucket = bucket.replace(/^\/+|\/+$/g, '')
  const cleanPath = path.replace(/^\/+/, '')
  return `${MEDIA_CDN_ORIGIN}/${encodeObjectPath(`${cleanBucket}/${cleanPath}`)}`
}

const GOOGLE_DRIVE_FILE_ID =
  /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)|docs\.google\.com\/(?:uc\?id=|file\/d\/))([a-zA-Z0-9_-]+)/i

export function isGoogleDriveMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false
  return /(?:drive|docs)\.google\.com|googleusercontent\.com/i.test(url)
}

/** Turn a Google Drive share/view URL into a directly loadable image URL. */
export function rewriteGoogleDriveImageUrl(url: string | null | undefined): string {
  if (!url) return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  const match = trimmed.match(GOOGLE_DRIVE_FILE_ID)
  const id = match?.[1]
  if (!id) return trimmed
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w1600`
}

/**
 * Rewrite any Supabase Storage URL (public, render, signed, authenticated)
 * to the CloudFront mirror. Non-storage URLs are returned unchanged.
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

    const drive = rewriteGoogleDriveImageUrl(trimmed)
    if (drive !== trimmed) return drive

    // Only rewrite Supabase storage hosts (project or custom domain with storage path).
    const isSupabaseStorage =
      parsed.hostname.endsWith('.supabase.co') ||
      parsed.pathname.includes('/storage/v1/object/') ||
      parsed.pathname.includes('/storage/v1/render/')
    if (!isSupabaseStorage) {
      return trimmed
    }

    const extracted = extractBucketAndPath(parsed.pathname)
    if (!extracted) return trimmed

    return toCdnPublicUrl(extracted.bucket, extracted.objectPath)
  } catch {
    return trimmed
  }
}

/**
 * @deprecated Delivery is CloudFront-only — never fall back to Supabase Storage.
 * Kept as a no-op so older call sites compile; always returns null.
 */
export function supabasePublicFallback(
  _url: string | null | undefined,
  _supabaseOrigin: string,
): string | null {
  return null
}

/** Prefer CDN for every storage URL returned after upload. */
export function preferCdnPublicUrl(bucket: string, _supabasePublicUrl: string, path: string): string {
  return toCdnPublicUrl(bucket, path)
}

/** True when a URL is already on our media CloudFront host. */
export function isMediaCdnUrl(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    return new URL(url.trim()).hostname === MEDIA_CDN_HOST
  } catch {
    return false
  }
}

/**
 * Normalize any media / doc URL for display or download.
 * Always rewrites Supabase Storage URLs to CloudFront.
 */
export function normalizePublicMediaUrl(url: string | null | undefined): string {
  if (!url) return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  const drive = rewriteGoogleDriveImageUrl(trimmed)
  if (drive !== trimmed) return drive
  return rewriteSupabasePublicUrlToCdn(trimmed) || trimmed
}

/** Map a list of media URLs onto CloudFront when possible. */
export function normalizePublicMediaUrls(
  urls: Array<string | null | undefined> | null | undefined,
): string[] {
  if (!urls?.length) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const candidate of urls) {
    const normalized = normalizePublicMediaUrl(candidate)
    if (!normalized || seen.has(normalized)) continue
    seen.add(normalized)
    out.push(normalized)
  }
  return out
}

/**
 * True when a URL points at storage media we serve (legacy Supabase path or CDN).
 */
export function isPublicStorageOrCdnUrl(url: string | null | undefined): boolean {
  if (!url) return false
  const trimmed = url.trim()
  if (!trimmed) return false
  if (
    trimmed.includes(OBJECT_PUBLIC_PREFIX) ||
    trimmed.includes(RENDER_PUBLIC_PREFIX) ||
    trimmed.includes(OBJECT_SIGN_PREFIX)
  ) {
    return true
  }
  return isMediaCdnUrl(trimmed)
}

/**
 * Resolve a storage object path to a CloudFront URL (replaces createSignedUrl
 * for client playback/download).
 */
export function storagePathToCdnUrl(bucket: string, path: string): string {
  return toCdnPublicUrl(bucket, path)
}
