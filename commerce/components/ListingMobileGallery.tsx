import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'
import { useStableWindowDimensions } from '~/hooks/useStableWindowDimensions'
import { listingMobileGalleryHeight } from '~/commerce/lib/listing-mobile-gallery-layout'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'

const MediaLightbox = lazy(() =>
  import('~/components/media/MediaLightbox').then((module) => ({
    default: module.MediaLightbox,
  })),
)
import {
  Icons,
  ScrollView,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { useAppUi } from '~/lib/theme/useAppUi'
import { feedback } from '~/lib/platform/feedback'

import { FavoriteButton } from '~/commerce/components/FavoriteButton'
import { ListingImage } from '~/commerce/components/ListingImage'
import { listingMediaKind } from '~/commerce/lib/listing-media'
import { getListingImageUrl } from '~/commerce/lib/images/listing-image-url'
import {
  LISTING_GALLERY_DISPLAY_SIZE,
  prefetchListingGalleryImages,
} from '~/commerce/lib/images/prefetch-listing-images'
import { LcpImagePreload } from '~/components/media/LcpImagePreload'
import { scheduleIdle } from '~/lib/schedule-idle'

type GalleryImage = {
  id: string
  image_url: string
  image_type?: string | null
  alt_text?: string | null
}

type ListingMobileGalleryProps = {
  images: GalleryImage[]
  title: string
  listingId: string
  activeIndex: number
  onIndexChange: (index: number) => void
}

const glassButtonStyle = (ui: ReturnType<typeof useAppUi>) =>
  Platform.select({
    web: {
      backgroundColor: 'rgba(255,255,255,0.88)',
      backdropFilter: 'blur(12px) saturate(160%)',
      WebkitBackdropFilter: 'blur(12px) saturate(160%)',
      boxShadow: '0 4px 16px rgba(16, 12, 14, 0.12)',
    },
    default: {
      backgroundColor: ui.deliveryBg,
    },
  })

const PDP_GALLERY_AUTOPLAY_MS = 4000

/**
 * Full-bleed swipeable PDP gallery for phone + tablet.
 * Keeps ScrollView position in sync with dots / parent index (HomeHeroSlider pattern).
 */
export function ListingMobileGallery({
  images,
  title,
  listingId,
  activeIndex,
  onIndexChange,
}: ListingMobileGalleryProps) {
  const ui = useAppUi()
  const { width: windowWidth, height: windowHeight } = useStableWindowDimensions()
  const cappedGalleryHeight = listingMobileGalleryHeight(windowWidth, windowHeight)
  const lcpHref = images[0]?.image_url
    ? getListingImageUrl(images[0].image_url, undefined, {
        width: 640,
        height: 640,
        quality: 72,
        resize: 'cover',
      })
    : null
  const scrollRef = useRef<ScrollView>(null)
  const [viewportWidth, setViewportWidth] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [autoplayPaused, setAutoplayPaused] = useState(false)
  // First paint keeps only the LCP photo. Neighbor slides wait until idle or swipe
  // so a second srcset image cannot compete with the gallery LCP request.
  const [neighborsReady, setNeighborsReady] = useState(Platform.OS !== 'web')
  const dragMoved = useRef(false)
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Pixel width is only reliable after layout. Web SSR reports 0, so slides use
  // 100vw on web — identical on the server and the first client paint.
  const measuredWidth =
    viewportWidth > 0 ? viewportWidth : windowWidth > 0 ? windowWidth : 0
  const slideWidth = measuredWidth > 0 ? measuredWidth : 0
  const slideSize = Platform.OS === 'web' ? ('100vw' as const) : slideWidth
  const slideHeight = cappedGalleryHeight ?? (Platform.OS === 'web' ? ('100vw' as const) : slideWidth)
  /** Last index we scrolled to — skip redundant parent→scroll loops during swipe. */
  const lastScrolledIndex = useRef(activeIndex)

  const pauseAutoplayBriefly = useCallback(() => {
    setAutoplayPaused(true)
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
    resumeTimerRef.current = setTimeout(() => setAutoplayPaused(false), PDP_GALLERY_AUTOPLAY_MS * 2)
  }, [])

  const goTo = useCallback(
    (index: number, animated = true) => {
      if (!slideWidth || images.length === 0) return
      const next = Math.max(0, Math.min(images.length - 1, index))
      lastScrolledIndex.current = next
      scrollRef.current?.scrollTo({ x: next * slideWidth, animated })
      if (next !== activeIndex) onIndexChange(next)
    },
    [activeIndex, images.length, onIndexChange, slideWidth],
  )

  // Parent-driven index (e.g. listing change) → scroll without fighting swipe updates.
  useEffect(() => {
    if (!slideWidth || images.length === 0) return
    const clamped = Math.max(0, Math.min(images.length - 1, activeIndex))
    if (clamped === lastScrolledIndex.current) return
    lastScrolledIndex.current = clamped
    scrollRef.current?.scrollTo({ x: clamped * slideWidth, animated: true })
  }, [activeIndex, images.length, slideWidth])

  // Auto-advance gallery when the listing has multiple photos.
  useEffect(() => {
    if (Platform.OS === 'web') return
    if (images.length < 2 || autoplayPaused || lightboxOpen || !slideWidth) return
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }
    const timer = setInterval(() => {
      const next = (activeIndex + 1) % images.length
      goTo(next, true)
    }, PDP_GALLERY_AUTOPLAY_MS)
    return () => clearInterval(timer)
  }, [activeIndex, autoplayPaused, goTo, images.length, lightboxOpen, slideWidth])

  useEffect(() => {
    if (Platform.OS !== 'web') return
    return scheduleIdle(() => setNeighborsReady(true), 1800)
  }, [])

  const galleryKey = images.map((image) => image.image_url).join('|')
  useEffect(() => {
    if (!galleryKey) return
    return scheduleIdle(() => prefetchListingGalleryImages(galleryKey.split('|')), 1200)
  }, [galleryKey])

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
    }
  }, [])

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!slideWidth) return
    const index = Math.round(event.nativeEvent.contentOffset.x / slideWidth)
    if (index < 0 || index >= images.length || index === activeIndex) return
    lastScrolledIndex.current = index
    onIndexChange(index)
  }

  function handleMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!slideWidth) return
    const index = Math.round(event.nativeEvent.contentOffset.x / slideWidth)
    if (index >= 0 && index < images.length && index !== activeIndex) {
      void feedback('selection')
      onIndexChange(index)
    }
  }

  return (
    <YStack
      width="100%"
      backgroundColor={ui.imagePlaceholder}
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width)
        if (next > 0 && next !== viewportWidth) setViewportWidth(next)
      }}
    >
      <LcpImagePreload href={lcpHref} />
      <YStack
        width="100%"
        aspectRatio={cappedGalleryHeight ? undefined : 1}
        height={cappedGalleryHeight ?? undefined}
        position="relative"
        overflow="hidden"
      >
        {images.length > 0 ? (
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            directionalLockEnabled
            disableIntervalMomentum
            showsHorizontalScrollIndicator={false}
            onScroll={handleScroll}
            onMomentumScrollEnd={Platform.OS === 'web' ? undefined : handleMomentumEnd}
            onScrollBeginDrag={() => {
              dragMoved.current = false
              setNeighborsReady(true)
              pauseAutoplayBriefly()
            }}
            onScrollEndDrag={(event) => {
              const offset = event.nativeEvent.contentOffset.x
              if (Math.abs(offset - activeIndex * slideWidth) > 8) {
                dragMoved.current = true
              }
            }}
            scrollEventThrottle={16}
            decelerationRate="fast"
            width="100%"
            height="100%"
            // Web: snap + pan so swipe works inside the page’s vertical scroller.
            {...(Platform.OS === 'web'
              ? {
                  style: {
                    width: '100%',
                    height: '100%',
                    overflowX: 'auto',
                    overflowY: 'hidden',
                    scrollSnapType: 'x mandatory',
                    WebkitOverflowScrolling: 'touch',
                    touchAction: 'pan-x',
                  } as object,
                }
              : null)}
          >
            {images.map((image, index) => (
              <YStack
                key={image.id}
                width={slideSize}
                height={slideHeight}
                flexShrink={0}
                position="relative"
                overflow="hidden"
                cursor="pointer"
                {...(Platform.OS === 'web'
                  ? {
                      style: {
                        scrollSnapAlign: 'start',
                        flexShrink: 0,
                        width: '100vw',
                        minWidth: '100vw',
                        height: cappedGalleryHeight ?? '100vw',
                        position: 'relative',
                        overflow: 'hidden',
                      } as object,
                    }
                  : null)}
                onPress={() => {
                  // Ignore tap that was really a swipe.
                  if (dragMoved.current) {
                    dragMoved.current = false
                    return
                  }
                  onIndexChange(index)
                  setLightboxOpen(true)
                }}
              >
                {index === 0 ||
                index === activeIndex ||
                (neighborsReady && Math.abs(index - activeIndex) <= 1) ? (
                  <ListingImage
                    imageUrls={[image.image_url]}
                    imageType={image.image_type}
                    alt={image.alt_text ?? title}
                    width="100%"
                    height="100%"
                    objectFit="cover"
                    placeholderIconSize={48}
                    displaySize={LISTING_GALLERY_DISPLAY_SIZE}
                    priority={index === 0}
                  />
                ) : (
                  <YStack flex={1} width="100%" height="100%" backgroundColor={ui.imagePlaceholder} />
                )}
              </YStack>
            ))}
          </ScrollView>
        ) : (
          <YStack flex={1} alignItems="center" justifyContent="center">
            <Icons.Image size={48} color={ui.textMuted} />
          </YStack>
        )}

        {images.length > 1 ? (
          <XStack
            position="absolute"
            top={16}
            right={16}
            zIndex={3}
            paddingHorizontal={12}
            paddingVertical={6}
            borderRadius={999}
            style={glassButtonStyle(ui)}
            pointerEvents="none"
          >
            <Text fontSize={12} fontWeight="700" color={ui.text} letterSpacing={0.2}>
              {activeIndex + 1} / {images.length}
            </Text>
          </XStack>
        ) : null}

        <FavoriteButton listingId={listingId} size={18} />
      </YStack>

      {images.length > 1 ? (
        <XStack justifyContent="center" gap={6} paddingVertical="$3">
          {images.map((image, index) => (
            <YStack
              key={image.id}
              width={index === activeIndex ? 20 : 6}
              height={6}
              borderRadius={999}
              backgroundColor={index === activeIndex ? ui.brand : ui.borderSubtle}
              animation="quick"
              cursor="pointer"
              hitSlop={{ top: 12, bottom: 12, left: 3, right: 3 }}
              onPress={() => {
                void feedback('selection')
                pauseAutoplayBriefly()
                goTo(index)
              }}
              {...(Platform.OS === 'web'
                ? { role: 'button' as const, 'aria-label': `Go to image ${index + 1}` }
                : {
                    accessibilityRole: 'button' as const,
                    accessibilityLabel: `Go to image ${index + 1}`,
                  })}
            />
          ))}
        </XStack>
      ) : null}

      {images.length > 0 && lightboxOpen ? (
        <Suspense fallback={null}>
          <MediaLightbox
            items={images.map((image) => ({
              url: image.image_url,
              kind: listingMediaKind(image.image_url, image.image_type),
              alt: image.alt_text ?? title,
            }))}
            open={lightboxOpen}
            onOpenChange={setLightboxOpen}
            initialIndex={activeIndex}
          />
        </Suspense>
      ) : null}
    </YStack>
  )
}
