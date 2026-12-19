import { forwardRef, useMemo, useState } from 'react'
import { Image as ExpoImage } from 'expo-image'
import { type StyleProp, type ViewStyle } from 'react-native'
import type { GetProps } from 'tamagui'
import { YStack } from 'tamagui'
import { SizableText } from '~/components/ui/Text'
import { BRAND_THEME } from '~/config/tokens'
import { normalizePublicMediaUrl } from '~/lib/media/cdn-url'
import { originalUrlFromOptimized, withDisplayImageSize } from '~/lib/media/display-image-url'

type SizeToken = '$1' | '$2' | '$2.5' | '$3' | '$4' | '$5' | '$6' | '$7' | '$8' | '$10'

export type AvatarProps = Omit<GetProps<typeof YStack>, 'size'> & {
  src?: string | null
  name?: string
  size?: SizeToken | number
  /** Show a subtle ring — useful for active states and profile chrome. */
  ring?: boolean
}

/** Token size → px used for a reliable cover crop. */
const AVATAR_PX: Record<SizeToken, number> = {
  $1: 20,
  $2: 24,
  '$2.5': 28,
  $3: 28,
  $4: 36,
  $5: 44,
  $6: 52,
  $7: 60,
  $8: 72,
  $10: 96,
}

function resolvePx(size: SizeToken | number | undefined): number {
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) return size
  if (typeof size === 'string' && size in AVATAR_PX) return AVATAR_PX[size as SizeToken]
  return AVATAR_PX.$6
}

/** Trim / reject empty & non-loadable junk so we never mount a broken image. */
export function normalizeAvatarSrc(src?: string | null): string | undefined {
  if (typeof src !== 'string') return undefined
  const trimmed = src.trim()
  if (!trimmed) return undefined
  // Remote URLs, picker previews, and common native photo-library schemes.
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return normalizePublicMediaUrl(trimmed) || trimmed
  }
  if (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('file:') ||
    trimmed.startsWith('ph://') ||
    trimmed.startsWith('assets-library://') ||
    trimmed.startsWith('content://') ||
    trimmed.startsWith('/')
  ) {
    return trimmed
  }
  return undefined
}

/**
 * Initials-fallback avatar — pass `name` to auto-derive the fallback text.
 *
 * Uses expo-image on all platforms for cache + consistent cover crop.
 * Initials sit under the photo until it loads.
 */
export const Avatar = forwardRef<any, AvatarProps>(function Avatar(
  { src, name, size = '$6', ring = false, borderWidth, borderColor, style, ...props },
  ref,
) {
  const normalized = normalizeAvatarSrc(src)
  const px = resolvePx(size)
  const displaySrc = useMemo(
    () => (normalized ? withDisplayImageSize(normalized, px * 2) : undefined),
    [normalized, px],
  )
  const originalSrc = displaySrc ? originalUrlFromOptimized(displaySrc) : null
  // Key fallback/failure to the current display URL so a new src retries
  // without an effect that can fight image onError and loop.
  const [fallbackFor, setFallbackFor] = useState<string | null>(null)
  const [failedFor, setFailedFor] = useState<string | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)

  const failed = Boolean(displaySrc) && failedFor === displaySrc
  const usingFallback = Boolean(displaySrc) && fallbackFor === displaySrc && Boolean(originalSrc)
  const activeSrc = failed ? undefined : usingFallback ? originalSrc ?? displaySrc : displaySrc
  const loaded = Boolean(activeSrc) && loadedFor === activeSrc
  const showImage = !!activeSrc && !failed

  const trimmedName = name?.trim() || ''
  const initials = trimmedName
    ? trimmedName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('') || trimmedName[0]?.toUpperCase() || ''
    : ''

  const ringWidth = ring ? 2 : 0
  const outerBorderWidth =
    typeof borderWidth === 'number' ? borderWidth : ringWidth
  const outerBorderColor = borderColor ?? (ring ? '$color8' : 'transparent')
  const imageSource = useMemo(
    () => (activeSrc ? { uri: activeSrc } : null),
    [activeSrc],
  )

  return (
    <YStack
      ref={ref}
      theme={BRAND_THEME}
      // Explicit relative positioning: on web the absolute-inset fallback and
      // photo layers would otherwise anchor to the page, not this circle.
      position="relative"
      width={px}
      height={px}
      borderRadius={999}
      overflow="hidden"
      borderWidth={outerBorderWidth}
      borderColor={outerBorderColor}
      backgroundColor="$color4"
      alignItems="center"
      justifyContent="center"
      flexShrink={0}
      style={style as StyleProp<ViewStyle>}
      {...props}
    >
      <YStack
        position="absolute"
        top={0}
        right={0}
        bottom={0}
        left={0}
        zIndex={0}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$color4"
        opacity={showImage && loaded ? 0 : 1}
        pointerEvents="none"
      >
        <SizableText
          fontWeight="700"
          color="$color11"
          letterSpacing={0.3}
          fontSize={Math.max(11, Math.round(px * 0.34))}
        >
          {initials || '?'}
        </SizableText>
      </YStack>

      {showImage && imageSource ? (
        <ExpoImage
          key={activeSrc}
          // Object form is more reliable for file:// and remote URLs on native.
          source={imageSource}
          accessibilityLabel={name}
          recyclingKey={activeSrc}
          cachePolicy="memory-disk"
          contentFit="cover"
          transition={0}
          onLoad={() => {
            if (activeSrc) setLoadedFor(activeSrc)
          }}
          onError={() => {
            if (!displaySrc) return
            if (!usingFallback && originalSrc && originalSrc !== activeSrc) {
              setFallbackFor(displaySrc)
              return
            }
            setFailedFor(displaySrc)
          }}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: px,
            height: px,
            zIndex: 1,
          }}
        />
      ) : null}
    </YStack>
  )
})

Avatar.displayName = 'Avatar'
