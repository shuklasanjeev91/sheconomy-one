import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, useWindowDimensions } from 'react-native'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'

import { MediaLightbox } from '~/components/media/MediaLightbox'
import { Icons, ScrollView, Text, XStack, YStack } from '~/components/ui'
import { useAppUi } from '~/lib/theme/useAppUi'
import { feedback } from '~/lib/platform/feedback'

import { FavoriteButton } from '~/commerce/components/FavoriteButton'
import { ListingImage } from '~/commerce/components/ListingImage'
import { listingMediaKind } from '~/commerce/lib/listing-media'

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
  const { width: windowWidth } = useWindowDimensions()
  const scrollRef = useRef<ScrollView>(null)
  const [viewportWidth, setViewportWidth] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const dragMoved = useRef(false)

  const slideWidth = viewportWidth > 0 ? viewportWidth : windowWidth
  /** Last index we scrolled to — skip redundant parent→scroll loops during swipe. */
  const lastScrolledIndex = useRef(activeIndex)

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
      <YStack width="100%" aspectRatio={1} position="relative" overflow="hidden">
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
                width={slideWidth}
                height="100%"
                flexShrink={0}
                cursor="pointer"
                {...(Platform.OS === 'web'
                  ? {
                      style: {
                        scrollSnapAlign: 'start',
                        flexShrink: 0,
                        width: slideWidth,
                        height: '100%',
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
                <ListingImage
                  imageUrls={[image.image_url]}
                  imageType={image.image_type}
                  alt={image.alt_text ?? title}
                  width="100%"
                  height="100%"
                  objectFit="cover"
                  placeholderIconSize={48}
                  displaySize={{ width: 900, height: 900, quality: 74, resize: 'cover' }}
                />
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
                goTo(index)
              }}
              accessibilityRole="button"
              accessibilityLabel={`Go to image ${index + 1}`}
            />
          ))}
        </XStack>
      ) : null}

      {images.length > 0 ? (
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
      ) : null}
    </YStack>
  )
}
