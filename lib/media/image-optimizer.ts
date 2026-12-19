/**
 * Server-side CloudFront image resize. Used by `/api/image`.
 * jimp is pure JS so this stays independent of the stubbed `sharp` package.
 */

import { MEDIA_CDN_HOST } from '~/lib/media/cdn-url'
import { snapDisplayWidth } from '~/lib/media/display-image-url'

type JimpModule = typeof import('jimp')

let jimpLoader: Promise<JimpModule['Jimp'] | null> | null = null

/** Load jimp lazily so a missing serverless package redirects to CloudFront instead of crashing `/api/image`. */
async function loadJimp(): Promise<JimpModule['Jimp'] | null> {
  if (!jimpLoader) {
    jimpLoader = import('jimp')
      .then((mod) => mod.Jimp)
      .catch(() => null)
  }
  return jimpLoader
}

const FETCH_TIMEOUT_MS = 7_000
// Cold CloudFront fetch + jimp can take several seconds. Cap just under the
// serverless budget so first-paint cards still receive the resized JPEG.
const RESIZE_TIMEOUT_MS = 9_000
const MAX_SOURCE_BYTES = 15 * 1024 * 1024
const PASSTHROUGH_BYTES = 180_000
const SOURCE_CACHE_LIMIT = 24
const OUTPUT_CACHE_LIMIT = 80
const MAX_CONCURRENT_RESIZES = 8

let activeResizes = 0
const resizeWaiters: Array<() => void> = []

async function withResizeSlot<T>(work: () => Promise<T>): Promise<T> {
  if (activeResizes >= MAX_CONCURRENT_RESIZES) {
    await new Promise<void>((resolve) => resizeWaiters.push(resolve))
  }
  activeResizes += 1
  try {
    return await work()
  } finally {
    activeResizes -= 1
    resizeWaiters.shift()?.()
  }
}

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
  'Access-Control-Allow-Origin': '*',
}

type CachedOutput = { mime: string; bytes: Buffer }

const sourceCache = new Map<string, Buffer>()
const outputCache = new Map<string, CachedOutput>()
const inflight = new Map<string, Promise<CachedOutput | null>>()

function clampQuality(value: string | null): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return 72
  return Math.min(85, Math.max(50, Math.round(parsed)))
}

function redirectToSource(source: string): Response {
  return Response.redirect(source, 302)
}

function remember<T>(cache: Map<string, T>, key: string, value: T, limit: number) {
  if (cache.has(key)) cache.delete(key)
  cache.set(key, value)
  while (cache.size > limit) {
    const oldest = cache.keys().next().value
    if (oldest == null) break
    cache.delete(oldest)
  }
}

function imageResponse(bytes: Buffer, mime: string): Response {
  return new Response(bytes, {
    status: 200,
    headers: {
      ...CACHE_HEADERS,
      'Content-Type': mime,
    },
  })
}

function isAllowedSource(source: string): URL | null {
  try {
    const parsed = new URL(source)
    if (parsed.protocol !== 'https:') return null
    if (parsed.hostname !== MEDIA_CDN_HOST) return null
    return parsed
  } catch {
    return null
  }
}

async function loadSourceBytes(source: string): Promise<{ bytes: Buffer; contentType: string } | null> {
  const cached = sourceCache.get(source)
  if (cached) return { bytes: cached, contentType: '' }

  const upstream = await fetch(source, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { accept: 'image/avif,image/webp,image/*,*/*;q=0.8' },
  })
  if (!upstream.ok) return null

  const contentType = (upstream.headers.get('content-type') || '').toLowerCase()
  const bytes = Buffer.from(await upstream.arrayBuffer())
  if (!bytes.byteLength || bytes.byteLength > MAX_SOURCE_BYTES) return null
  remember(sourceCache, source, bytes, SOURCE_CACHE_LIMIT)
  return { bytes, contentType }
}

async function resizeSource(
  source: string,
  width: number,
  quality: number,
): Promise<CachedOutput | null> {
  const loaded = await loadSourceBytes(source)
  if (!loaded) return null

  const contentType =
    loaded.contentType ||
    (source.toLowerCase().includes('.png') ? 'image/png' : 'image/jpeg')

  if (
    contentType.includes('gif') ||
    contentType.includes('svg') ||
    contentType.startsWith('video/') ||
    contentType.includes('pdf')
  ) {
    return { mime: contentType || 'application/octet-stream', bytes: loaded.bytes }
  }

  const Jimp = await loadJimp()
  if (!Jimp) return null

  const image = await Jimp.read(loaded.bytes)
  const longEdge = Math.max(image.width, image.height)
  const alreadySmall =
    longEdge <= width &&
    loaded.bytes.byteLength <= PASSTHROUGH_BYTES &&
    (contentType.includes('jpeg') || contentType.includes('jpg') || contentType.includes('webp'))

  if (alreadySmall) {
    return { mime: contentType || 'image/jpeg', bytes: loaded.bytes }
  }

  if (image.width > width) {
    image.resize({ w: width })
  }

  const mime = contentType.includes('png') ? 'image/png' : 'image/jpeg'
  const output = await image.getBuffer(mime, mime === 'image/jpeg' ? { quality } : undefined)
  return { mime, bytes: Buffer.from(output) }
}

export async function optimizeDisplayImage(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url)
  const sourceParam = requestUrl.searchParams.get('u')?.trim() || ''
  const source = isAllowedSource(sourceParam)
  if (!source) {
    return new Response('Invalid image source', { status: 400 })
  }

  const width = snapDisplayWidth(Number(requestUrl.searchParams.get('w') || 800) || 800)
  const quality = clampQuality(requestUrl.searchParams.get('q'))
  const cacheKey = `${source.toString()}|${width}|${quality}`

  const cached = outputCache.get(cacheKey)
  if (cached) return imageResponse(cached.bytes, cached.mime)

  try {
    let pending = inflight.get(cacheKey)
    if (!pending) {
      pending = withResizeSlot(() => resizeSource(source.toString(), width, quality)).finally(() => {
        inflight.delete(cacheKey)
      })
      inflight.set(cacheKey, pending)
    }
    const result = await Promise.race([
      pending,
      new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), RESIZE_TIMEOUT_MS)
      }),
    ])
    if (!result) return redirectToSource(source.toString())
    remember(outputCache, cacheKey, result, OUTPUT_CACHE_LIMIT)
    return imageResponse(result.bytes, result.mime)
  } catch {
    return redirectToSource(source.toString())
  }
}
