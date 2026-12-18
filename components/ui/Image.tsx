import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Image as ExpoImage, type ImageContentFit } from 'expo-image'
import { Platform, type StyleProp, type ImageStyle, type ImageSourcePropType } from 'react-native'
import type { GetProps } from 'tamagui'
import { Image as TamaguiImage } from 'tamagui'

import { PUBLIC_SUPABASE_URL } from '~/config/supabase-public'
import {
  rewriteSupabasePublicUrlToCdn,
  supabasePublicFallback,
} from '~/lib/media/cdn-url'

type TamaguiImageProps = GetProps<typeof TamaguiImage>

export type AppImageProps = Omit<TamaguiImageProps, 'src' | 'source'> & {
  /** Web-friendly alias — mapped to RN `source.uri` on native. */
  src?: string | null
  source?: ImageSourcePropType | TamaguiImageProps['source']
  alt?: string
  width?: number | string
  height?: number | string
  objectFit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down'
  loading?: 'eager' | 'lazy'
  fetchPriority?: 'high' | 'low' | 'auto'
  decoding?: 'async' | 'sync' | 'auto'
  /** Stable recycling key for FlashList / expo-image native cache. */
  recyclingKey?: string
}

function numericDim(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

function contentFitFor(objectFit?: AppImageProps['objectFit']): ImageContentFit {
  switch (objectFit) {
    case 'contain':
      return 'contain'
    case 'fill':
      return 'fill'
    case 'none':
      return 'none'
    case 'scale-down':
      return 'scale-down'
    default:
      return 'cover'
  }
}

function uriFromSource(source: ImageSourcePropType | undefined): string | number | null {
  if (source == null) return null
  if (typeof source === 'number') return source
  if (typeof source === 'object' && !Array.isArray(source) && 'uri' in source && typeof source.uri === 'string') {
    return source.uri
  }
  if (Array.isArray(source)) {
    for (const entry of source) {
      if (entry && typeof entry === 'object' && 'uri' in entry && typeof entry.uri === 'string') {
        return entry.uri
      }
    }
  }
  return null
}

function supabaseOriginForFallback(): string {
  const fromEnv = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
  return fromEnv || PUBLIC_SUPABASE_URL
}

let deferredImageObserver: IntersectionObserver | null = null
const deferredImageCallbacks = new WeakMap<HTMLImageElement, () => void>()

function observeDeferredImage(image: HTMLImageElement, onReveal: () => void) {
  if (typeof IntersectionObserver === 'undefined') {
    onReveal()
    return () => {}
  }

  if (!deferredImageObserver) {
    deferredImageObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const target = entry.target as HTMLImageElement
          const reveal = deferredImageCallbacks.get(target)
          if (!reveal) continue
          deferredImageObserver?.unobserve(target)
          deferredImageCallbacks.delete(target)
          reveal()
        }
      },
      { rootMargin: '200px' },
    )
  }

  deferredImageCallbacks.set(image, onReveal)
  deferredImageObserver.observe(image)
  return () => {
    deferredImageCallbacks.delete(image)
    deferredImageObserver?.unobserve(image)
  }
}

/**
 * Cross-platform image.
 *
 * Native: `expo-image` for disk/memory cache and FlashList recycling.
 * Web: Tamagui Image (DOM-friendly `src` / `alt`).
 * Public Supabase object URLs are rewritten to CloudFront; on error we retry
 * once via the Supabase public object URL.
 */
export const Image = forwardRef<any, AppImageProps>(function Image(
  {
    src,
    source,
    width,
    height,
    alt,
    accessibilityLabel,
    objectFit,
    loading = 'lazy',
    fetchPriority = 'auto',
    decoding = 'async',
    style,
    onError,
    onLoad,
    borderRadius,
    recyclingKey,
    ..._rest
  },
  ref,
) {
  const fromSource = uriFromSource(source as ImageSourcePropType | undefined)
  const rawUri =
    (typeof src === 'string' && src.trim() ? src.trim() : undefined) ||
    (typeof fromSource === 'string' && fromSource.trim() ? fromSource.trim() : undefined)
  const preferredUri = useMemo(
    () => (typeof rawUri === 'string' ? rewriteSupabasePublicUrlToCdn(rawUri) : rawUri),
    [rawUri],
  )
  const [activeUri, setActiveUri] = useState<string | undefined>(
    typeof preferredUri === 'string' ? preferredUri : undefined,
  )
  const [triedFallback, setTriedFallback] = useState(false)

  useEffect(() => {
    setActiveUri(typeof preferredUri === 'string' ? preferredUri : undefined)
    setTriedFallback(false)
  }, [preferredUri])

  const uri = activeUri
  const imageElementRef = useRef<HTMLImageElement | null>(null)
  const [revealedUri, setRevealedUri] = useState<string | null>(null)
  const shouldLoad = loading === 'eager' || revealedUri === uri
  const setWebImageRef = useCallback(
    (node: HTMLImageElement | null) => {
      imageElementRef.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref],
  )

  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      loading === 'eager' ||
      !uri ||
      revealedUri === uri
    ) {
      return
    }

    const image = imageElementRef.current
    if (!image) return

    return observeDeferredImage(image, () => setRevealedUri(uri))
  }, [loading, revealedUri, uri])

  const handleError = useCallback(
    (event?: unknown) => {
      if (typeof activeUri === 'string' && !triedFallback) {
        const fallback = supabasePublicFallback(activeUri, supabaseOriginForFallback())
        if (fallback && fallback !== activeUri) {
          setTriedFallback(true)
          setActiveUri(fallback)
          return
        }
      }
      if (typeof onError === 'function') {
        ;(onError as (event?: unknown) => void)(event)
      }
    },
    [activeUri, triedFallback, onError],
  )

  const label = accessibilityLabel ?? alt
  const percentWidth = typeof width === 'string' && width.includes('%')
  const percentHeight = typeof height === 'string' && height.includes('%')
  /** Fill a sized parent — requires both axes to be fluid (or both unset on native). */
  const fillParentAxes = percentWidth && percentHeight

  if (Platform.OS !== 'web') {
    // Prefer the original `source` for bundled `require()` assets. Packager
    // objects include `__packager_asset` / scale metadata — stripping them down
    // to `{ uri: relativePath }` makes expo-image render blank (e.g. nav BrandLogo).
    const bundledNumber =
      typeof source === 'number'
        ? source
        : typeof fromSource === 'number'
          ? fromSource
          : null
    const packagerSource =
      bundledNumber == null &&
      source != null &&
      typeof source === 'object' &&
      !Array.isArray(source) &&
      typeof preferredUri !== 'string'
        ? source
        : null
    const resolved =
      bundledNumber ??
      packagerSource ??
      (uri != null ? ({ uri } as const) : null)

    if (resolved == null) {
      return null
    }

    const w = numericDim(width)
    const h = numericDim(height)
    const radius = numericDim(borderRadius)
    const fillParent = fillParentAxes || (width == null && height == null)

    const recycleKey =
      recyclingKey ??
      (typeof uri === 'string'
        ? uri
        : typeof bundledNumber === 'number'
          ? String(bundledNumber)
          : 'image')

    return (
      <ExpoImage
        ref={ref}
        source={resolved as never}
        accessibilityLabel={label}
        contentFit={contentFitFor(objectFit)}
        cachePolicy="memory-disk"
        recyclingKey={recycleKey}
        transition={0}
        priority={fetchPriority === 'high' ? 'high' : fetchPriority === 'low' ? 'low' : 'normal'}
        onError={() => handleError()}
        onLoad={
          typeof onLoad === 'function'
            ? (event) => {
                ;(onLoad as (event: unknown) => void)(event)
              }
            : undefined
        }
        style={
          [
            fillParent
              ? {
                  position: 'absolute' as const,
                  top: 0,
                  right: 0,
                  bottom: 0,
                  left: 0,
                  ...(radius != null ? { borderRadius: radius } : null),
                }
              : {
                  width: percentWidth ? ('100%' as unknown as number) : (w ?? (width as number | undefined)),
                  height: percentHeight
                    ? ('100%' as unknown as number)
                    : (h ?? (height as number | undefined)),
                  ...(radius != null ? { borderRadius: radius } : null),
                },
            style as StyleProp<ImageStyle>,
          ] as StyleProp<ImageStyle>
        }
      />
    )
  }

  if (!uri) {
    return null
  }

  return (
    <TamaguiImage
      ref={setWebImageRef}
      {...(_rest as object)}
      src={shouldLoad ? uri : undefined}
      width={width}
      height={height}
      objectFit={objectFit}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding={decoding}
      borderRadius={borderRadius}
      alt={label}
      style={
        fillParentAxes
          ? ({
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              ...(style && typeof style === 'object' ? style : null),
            } as object)
          : percentWidth
            ? ({
                width: '100%',
                height: typeof height === 'number' ? height : height,
                display: 'block',
                maxWidth: '100%',
                ...(style && typeof style === 'object' ? style : null),
              } as object)
            : style
      }
      onError={handleError}
      onLoad={onLoad}
    />
  )
})

Image.displayName = 'Image'
