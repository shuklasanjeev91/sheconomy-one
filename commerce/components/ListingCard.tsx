import { memo, useState, useMemo, useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { useRouter } from 'one'

import { AppLink } from '~/components/navigation/AppLink'
import { Icons, Text, XStack, YStack, useAppToast } from '~/components/ui'
import { getListingSlug } from '~/lib/supabase/commerce'
import type { ListingSummary } from '~/lib/supabase/commerce'
import { routes } from '~/lib/routes'
import { useCart } from '~/commerce/hooks/useCart'
import { useThemedShadowStyle } from '~/lib/theme/useThemedShadowStyle'
import { ListingCartAction } from '~/commerce/components/ListingCartAction'
import { motion } from '~/lib/theme/motion'
import { prefetchNativeLoader, seedNativeLoaderCache } from '~/lib/bootstrap/native-loader-cache'
import {
  fetchListingDetailById,
  listingLoaderResultFromSummary,
} from '~/commerce/lib/listing-loader'
import { prefetchListingRecommendations } from '~/commerce/lib/listing-recommendations'

import { LISTING_METADATA_KEYS } from '~/commerce/components/vendor/listing-publish/listing-publish.constants'
import { FavoriteButton } from '~/commerce/components/FavoriteButton'
import { ListingBadge } from '~/commerce/components/ListingBadge'
import { ListingImage } from '~/commerce/components/ListingImage'
import { ListingPriceBlock } from '~/commerce/components/ListingPriceBlock'
import { ListingTypeBadge } from '~/commerce/components/ListingTypeBadge'
import { StarRating } from '~/commerce/components/StarRating'
import { useOptionalMarketplacePersonalization } from '~/commerce/context/MarketplacePersonalizationContext'
import { buildListingFulfillmentInputFromSummary, getListingCardFulfillmentLabel } from '~/commerce/lib/listing-fulfillment'
import { useAppUi } from '~/lib/theme/useAppUi'
import { formatRating } from '~/lib/format'

function warmListingRoute(listing: ListingSummary, slug: string) {
  if (Platform.OS === 'web' || !listing.id) return
  const cacheKey = `route:listing:${listing.id}`
  const aliases = slug && slug !== listing.id ? [`route:listing:${slug}`] : undefined
  seedNativeLoaderCache(cacheKey, listingLoaderResultFromSummary(listing), aliases)
  prefetchNativeLoader(cacheKey, () => fetchListingDetailById(listing.id), aliases)
  prefetchListingRecommendations(listing.id, listing.shop_id, undefined, {
    shopId: listing.shop_id,
    category: listing.category,
    listingType: listing.listing_type,
  })
}

type ListingCardProps = {
  listing: ListingSummary
  compact?: boolean
  showQuickAdd?: boolean
  /**
   * Above-the-fold / LCP — eager + high fetch priority.
   * Default false so grids don't compete with the page LCP image.
   */
  priority?: boolean
  /**
   * When set, image / title / price open via this callback instead of AppLink.
   * Use from overlays (e.g. SHERPA) that must close before navigating.
   */
  onOpen?: (listing: ListingSummary) => void
}

/** Portrait tile (width/height) — taller than square for stronger product presence. */
const LISTING_CARD_ASPECT = 4 / 5
/** Auto-advance interval for multi-image product cards (Myntra-style). */
const LISTING_CARD_CAROUSEL_MS = 3200

/**
 * Listing tile — tall image(s), heart overlay, title, optional rating, bold price.
 * Shared by grids, carousels, sponsored rails, and search across the app.
 */
export const ListingCard = memo(function ListingCard({
  listing,
  compact,
  showQuickAdd,
  priority = false,
  onOpen,
}: ListingCardProps) {
  const ui = useAppUi()
  const cardShadow = useThemedShadowStyle('md')
  const cardShadowLg = useThemedShadowStyle('lg')
  const personalization = useOptionalMarketplacePersonalization()
  const badge = personalization?.getBadge(listing) ?? null
  const hasRating =
    listing.average_rating != null &&
    listing.average_rating > 0 &&
    (listing.total_reviews ?? 0) > 0
  const imageUrls = listing.image_urls?.length
    ? listing.image_urls
    : listing.image_url
      ? [listing.image_url]
      : []
  const [previewImageIndex, setPreviewImageIndex] = useState(0)
  const [carouselPaused, setCarouselPaused] = useState(false)
  const pauseResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cardTitle = listing.card_title || listing.title
  const canCarousel = imageUrls.length > 1
  const listingMeta =
    listing.listing_metadata && typeof listing.listing_metadata === 'object'
      ? (listing.listing_metadata as Record<string, unknown>)
      : {}
  const salePriceNumber = Number(listingMeta[LISTING_METADATA_KEYS.SALE_PRICE])
  const saleStartsAt = String(listingMeta[LISTING_METADATA_KEYS.SALE_START_AT] ?? '')
  const saleEndsAt = String(listingMeta[LISTING_METADATA_KEYS.SALE_END_AT] ?? '')

  // Hover previews the next image on web. Touch has no hover and the card body
  // is a link to the product, so there the dots themselves do the switching.
  const dotsAreTouchControl = Platform.OS !== 'web'

  // Auto-rotate images on every multi-photo card (grids, rails, search).
  useEffect(() => {
    if (!canCarousel || carouselPaused) return
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }
    const timer = setInterval(() => {
      setPreviewImageIndex((current) => (current + 1) % imageUrls.length)
    }, LISTING_CARD_CAROUSEL_MS)
    return () => clearInterval(timer)
  }, [canCarousel, carouselPaused, imageUrls.length])

  useEffect(() => {
    return () => {
      if (pauseResumeTimerRef.current) clearTimeout(pauseResumeTimerRef.current)
    }
  }, [])

  const pauseCarouselBriefly = () => {
    setCarouselPaused(true)
    if (pauseResumeTimerRef.current) clearTimeout(pauseResumeTimerRef.current)
    pauseResumeTimerRef.current = setTimeout(() => setCarouselPaused(false), LISTING_CARD_CAROUSEL_MS * 2)
  }

  // Drive the visible frame from the carousel index (avoid reorder tricks that
  // can fight memoized image components / URL normalization).
  const displayUrls = useMemo(() => {
    const active = imageUrls[previewImageIndex] ?? imageUrls[0]
    return active ? [active] : []
  }, [imageUrls, previewImageIndex])

  const listingSlug = getListingSlug(listing)
  const listingHref = routes.listing(Platform.OS === 'web' ? listingSlug : listing.id)

  const deliveryHint = getListingCardFulfillmentLabel(
    buildListingFulfillmentInputFromSummary(listing),
  )

  const warmListing = () => warmListingRoute(listing, listingSlug)
  const openListing = () => {
    warmListing()
    onOpen?.(listing)
  }

  const media = (
    <YStack
      width="100%"
      height="100%"
      position="relative"
      borderRadius={18}
      overflow="hidden"
      backgroundColor={ui.imagePlaceholder}
      borderWidth={1}
      borderColor={ui.borderSubtle}
      {...motion.cardLift}
      hoverStyle={{ ...motion.cardLift.hoverStyle, ...cardShadowLg }}
      style={cardShadow}
      onPressIn={warmListing}
      {...(onOpen
        ? {
            onPress: openListing,
            cursor: 'pointer' as const,
            role: 'link' as const,
            ...(Platform.OS === 'web'
              ? { 'aria-label': cardTitle }
              : { accessibilityRole: 'link' as const, accessibilityLabel: cardTitle }),
          }
        : null)}
    >
      <ListingImage
        key={`${listing.id}:${previewImageIndex}`}
        imageUrls={displayUrls}
        alt={cardTitle}
        width="100%"
        height="100%"
        objectFit="cover"
        displaySize={{ width: 480, height: 600, quality: 70, resize: 'cover' }}
        priority={priority}
      />
    </YStack>
  )

  const details = (
    <YStack
      gap={compact ? 5 : 6}
      cursor="pointer"
      paddingHorizontal={2}
      paddingTop={2}
      animation="quick"
      onPressIn={warmListing}
      {...(onOpen
        ? {
            onPress: openListing,
            role: 'link' as const,
            ...(Platform.OS === 'web'
              ? { 'aria-label': cardTitle }
              : { accessibilityRole: 'link' as const, accessibilityLabel: cardTitle }),
          }
        : null)}
    >
      <Text
        fontSize={compact ? 13 : 15}
        fontWeight="700"
        numberOfLines={2}
        lineHeight={compact ? 18 : 21}
        color={ui.text}
        letterSpacing={-0.25}
        hoverStyle={{ color: ui.brand }}
      >
        {cardTitle}
      </Text>

      {hasRating ? (
        <XStack gap={5} alignItems="center">
          <StarRating rating={listing.average_rating ?? 0} size={compact ? 12 : 13} />
          <Text fontSize={compact ? 12 : 13} color={ui.textSecondary} fontWeight="600">
            {formatRating(listing.average_rating)}
            {listing.total_reviews ? ` (${listing.total_reviews})` : ''}
          </Text>
        </XStack>
      ) : null}

      <YStack gap={2}>
        <ListingPriceBlock
          price={listing.price}
          mrp={listing.mrp}
          currency={listing.currency}
          priceIncludesTax={listing.price_includes_tax}
          taxPercent={listing.tax_percent}
          salePrice={Number.isFinite(salePriceNumber) ? salePriceNumber : null}
          saleStartsAt={saleStartsAt}
          saleEndsAt={saleEndsAt}
          size={compact ? 'sm' : 'md'}
          hideTaxLabel
        />
      </YStack>
    </YStack>
  )

  return (
    <YStack width="100%" gap={compact ? '$2' : '$2.5'}>
      <YStack
        width="100%"
        position="relative"
        aspectRatio={LISTING_CARD_ASPECT}
        onMouseEnter={() => {
          if (canCarousel) {
            setCarouselPaused(true)
            setPreviewImageIndex((current) => (current === 0 ? 1 : current))
          }
          warmListing()
        }}
        onMouseLeave={() => {
          if (canCarousel) setCarouselPaused(false)
        }}
      >
        {onOpen ? media : <AppLink href={listingHref} asChild>{media}</AppLink>}
        <FavoriteButton listingId={listing.id} size={compact ? 18 : 20} />
        {canCarousel ? (
          <XStack
            position="absolute"
            bottom="$2.5"
            left={0}
            right={0}
            justifyContent="center"
            gap={5}
            pointerEvents={dotsAreTouchControl ? 'box-none' : 'none'}
          >
            {imageUrls.slice(0, 5).map((_, index) => (
              <YStack
                key={index}
                width={7}
                height={7}
                borderRadius={999}
                backgroundColor={index === previewImageIndex ? ui.overlayDotActive : ui.overlayDot}
                {...(dotsAreTouchControl
                  ? {
                      hitSlop: { top: 10, bottom: 10, left: 2, right: 2 },
                      onPress: () => {
                        setPreviewImageIndex(index)
                        pauseCarouselBriefly()
                      },
                      accessibilityRole: 'button' as const,
                      accessibilityLabel: `Preview image ${index + 1}`,
                    }
                  : null)}
              />
            ))}
          </XStack>
        ) : null}
        {badge ? (
          <XStack
            position="absolute"
            top="$2"
            left="$2"
            right="$2"
            zIndex={2}
            alignItems="flex-start"
          >
            <ListingBadge badge={badge} />
          </XStack>
        ) : null}
      </YStack>

      {deliveryHint || listing.listing_type ? (
        onOpen ? (
          <YStack onPress={openListing} cursor="pointer">
            <ListingTypeBadge
              listingType={listing.listing_type}
              compact={compact}
              deliveryHint={deliveryHint}
            />
          </YStack>
        ) : (
          <ListingTypeBadge
            listingType={listing.listing_type}
            compact={compact}
            deliveryHint={deliveryHint}
          />
        )
      ) : null}

      {onOpen ? details : <AppLink href={listingHref} asChild>{details}</AppLink>}

      {listing.shop_name && !compact ? (
        listing.shop_slug || listing.shop_id ? (
          onOpen ? (
            <Text
              fontSize={13}
              color={ui.link}
              numberOfLines={1}
              fontWeight="700"
              paddingHorizontal={2}
              cursor="pointer"
              hoverStyle={{ color: ui.brand }}
              onPress={openListing}
              {...(Platform.OS === 'web'
                ? { role: 'link' as const }
                : { accessibilityRole: 'link' as const })}
            >
              {listing.shop_name}
            </Text>
          ) : (
            <AppLink
              href={routes.shop(listing.shop_slug || listing.shop_id!)}
              asChild
            >
              <Text
                fontSize={13}
                color={ui.link}
                numberOfLines={1}
                fontWeight="700"
                paddingHorizontal={2}
                cursor="pointer"
                hoverStyle={{ color: ui.brand }}
              >
                {listing.shop_name}
              </Text>
            </AppLink>
          )
        ) : (
          <Text fontSize={13} color={ui.textMuted} numberOfLines={1} fontWeight="600" paddingHorizontal={2}>
            {listing.shop_name}
          </Text>
        )
      ) : null}

      {showQuickAdd ? <QuickAddCartAction listing={listing} onOpen={onOpen} /> : null}
    </YStack>
  )
})

function QuickAddCartAction({
  listing,
  onOpen,
}: {
  listing: ListingSummary
  onOpen?: (listing: ListingSummary) => void
}) {
  const { addToCart } = useCart()
  const toast = useAppToast()
  const router = useRouter()

  return (
    <ListingCartAction
      listingId={listing.id}
      size="sm"
      maxQuantity={listing.quantity ?? null}
      onAdd={async () => {
        const { error } = await addToCart(listing.id)
        if (error) {
          toast.show('Choose options', {
            tone: 'default',
            message: 'Select options on the product page to add it.',
          })
          if (onOpen) onOpen(listing)
          else router.push(routes.listing(Platform.OS === 'web' ? getListingSlug(listing) : listing.id))
          return { error }
        }
        return { error: null }
      }}
    />
  )
}