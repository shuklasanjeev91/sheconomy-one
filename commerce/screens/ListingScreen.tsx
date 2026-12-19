import { useEffect, useMemo, useRef, useState, memo, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { useParams } from 'one'

import { AI_NAME } from '~/config/brand'
import { useAiAssistOptional } from '~/providers/ai-assist-context'
import { useListingAssistHandlersOptional } from '~/providers/listing-assist-handlers'
import { createDirectConversation } from '~/chat/lib/chats'
import { chatRoutes } from '~/lib/routes'
import {
  Button,
  Icons,
  ScrollView,
  Skeleton,
  Text,
  XStack,
  YStack,
  useAppToast,
} from '~/components/ui'
import { MediaLightbox } from '~/components/media/MediaLightbox'
import {
  AvailableOffersCard,
  FavoriteButton,
  GetItByChip,
  ListingDetailsPanel,
  ListingFulfillmentPanel,
  ListingImage,
  ListingMobileGallery,
  ListingMobileStickyBuyBar,
  LISTING_MOBILE_STICKY_BAR_HEIGHT,
  ListingPdpAccordions,
  ListingPriceBlock,
  ListingQuantityStepper,
  ListingRecommendationsSections,
  ListingReturnPolicyCard,
  ListingSellerCard,
  ListingShopPolicies,
  ListingSpecifications,
  ListingVariantPicker,
  LowStockHint,
  MarketplaceBuyBox,
  MarketplaceCard,
  MarketplaceEmptyState,
  MarketplacePage,
  MarketplacePdpSection,
  MarketplacePdpShopLink,
  MarketplacePdpTitle,
  MarketplacePrimaryButton,
  MarketplaceSecondaryButton,
  MarketplaceTrustNote,
  RatingSummary,
  ReviewsSection,
  ShipsToYouWidget,
  StockNotifyButton,
  VerifiedBuyerHighlight,
  ListingVisualPreviewButtons,
  ShopActionButtons,
} from '~/commerce/components'
import {
  ListingBundleOffer,
  ListingPreorderNote,
  ListingReorderScheduleCard,
} from '~/commerce/components/ListingCommerceExtras'
import { fetchListingReturnPolicy, type ListingReturnPolicy } from '~/commerce/lib/return-policies'
import { listingMediaKind } from '~/commerce/lib/listing-media'
import { findCartItemForListing } from '~/commerce/lib/cart-listing'
import { useCart } from '~/commerce/hooks/useCart'
import { useEmailCommerceActions } from '~/commerce/hooks/useEmailCommerceActions'
import { useShopFollow } from '~/commerce/hooks/useShopFollow'
import { recordListingView } from '~/commerce/lib/recently-viewed'
import { LISTING_METADATA_KEYS } from '~/commerce/components/vendor/listing-publish/listing-publish.constants'
import { effectiveUnitPrice, listingSellingPrice } from '~/lib/listing/product-catalog'
import { readMetadataBoolean } from '~/commerce/components/vendor/listing-publish/listing-publish.utils'
import { useListingReviews } from '~/commerce/hooks/useListingReviews'
import { useCanonicalListingSlug } from '~/commerce/hooks/useCanonicalSlug'
import { FullWidthLayout, LAYOUT_STRETCH, PageSection } from '~/components/layout'
import { STICKY_RAIL_TOP } from '~/components/layout/sticky'
import { ShareActionRow, ShareSheet } from '~/components/share'
import { openComposer } from '~/community/lib/composer-store'
import { ShareListingSheet } from '~/chat/components/ShareListingSheet'
import { listingDetailToChatListing } from '~/chat/lib/listing-message'
import { CommunityAttributionStrip } from '~/community/components/CommunityAttributionStrip'
import { PostedAtPriceChip } from '~/community/components/PostedAtPriceChip'
import { PostSiblingProductsRail } from '~/community/components/PostSiblingProductsRail'
import { useCommunityListingAttribution } from '~/community/hooks/useCommunityListingAttribution'
import { radius } from '~/config/tokens'
import { useListing } from '~/hooks/useListing'
import { useAppLayout } from '~/hooks/useAppLayout'
import type { ListingLoaderResult } from '~/commerce/lib/listing-loader'
import {
  buildListingSpecifications,
  filterImagesForVariant,
  getDefaultVariantSelection,
  getSelectedVariations,
  getVariantMrp,
  getVariantPrice,
  getVariantPriceIncludesTax,
  getVariantStock,
  getVariantTaxPercent,
  groupListingVariations,
} from '~/commerce/lib/listing-detail'
import { isSizeVariationGroup } from '~/commerce/lib/fashion-size-chart'
import {
  buildManufacturingSpecifications,
  parseListingProductInfo,
} from '~/commerce/lib/listing-product-info'
import {
  buildListingFulfillmentInfo,
  isDigitalListing,
  resolveDeliveryProfile,
} from '~/commerce/lib/listing-fulfillment'
import { buildListingShopPolicies } from '~/commerce/lib/shop-policies'
import { buildShopShippingSummary } from '~/commerce/lib/shop-shipping'
import { buildListingTrustSnapshot } from '~/commerce/lib/listing-trust-snapshot'
import { mergeReviewSummary } from '~/commerce/lib/reviews'
import { getShopSlug } from '~/lib/supabase/commerce'
import { formatCurrency } from '~/lib/format'
import { commerceRoutes } from '~/lib/routes'
import { buildSignInUrl } from '~/lib/auth/redirect'
import { getListingShareUrl } from '~/lib/share'
import { alertUserFacingError, toUserFacingError } from '~/lib/errors/user-facing'
import { useAppUi } from '~/lib/theme/useAppUi'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { productJsonLd } from '~/lib/seo/json-ld'
import { buildAbsoluteUrl } from '~/lib/platform/url'
import { trackCommerceEvent } from '~/lib/analytics'
import { useSupabase } from '~/providers/SupabaseProvider'

import { BRAND_SHOP_LABEL } from '~/config/brand'
import { navigateApp } from '~/lib/platform/navigate'

type ListingScreenProps = {
  initial?: ListingLoaderResult | null
  awaitingInitial?: boolean
}

/** Large-screen PDP column. Grows beside the buy box, or stays a fixed rail. */
function PdpStickyColumn({
  children,
  grow = false,
  width,
}: {
  children: ReactNode
  grow?: boolean
  width?: number
}) {
  if (Platform.OS === 'web') {
    return (
      <div
        style={{
          flex: grow ? '1 1 0%' : `0 0 ${width ?? 420}px`,
          width: grow ? undefined : width ?? 420,
          minWidth: grow ? 0 : width ?? 420,
          maxWidth: grow ? undefined : width ?? 420,
          alignSelf: 'flex-start',
          position: 'sticky',
          top: STICKY_RAIL_TOP,
        }}
      >
        {children}
      </div>
    )
  }

  return (
    <YStack flex={grow ? 1 : undefined} minWidth={grow ? 0 : undefined} width={grow ? undefined : width} flexShrink={grow ? 1 : 0}>
      {children}
    </YStack>
  )
}

// ─── Memoized thumbnail component for desktop ──────────────────────────────

const ThumbnailImage = memo(function ThumbnailImage({
  image,
  title,
  isActive,
  onPress,
}: {
  image: { id: string; image_url: string; image_type?: string | null; alt_text?: string | null }
  title: string
  isActive: boolean
  onPress: () => void
}) {
  const ui = useAppUi()
  // Memoize the single‑element array so it doesn't change on every render
  const imageUrlArray = useMemo(() => [image.image_url], [image.image_url])

  return (
    <XStack
      width={72}
      height={72}
      borderRadius={radius.chip}
      overflow="hidden"
      borderWidth={isActive ? 2 : 1}
      borderColor={isActive ? ui.text : ui.panelBorder}
      cursor="pointer"
      onPress={onPress}
    >
      <ListingImage
        imageUrls={imageUrlArray}
        imageType={image.image_type}
        alt={image.alt_text ?? title}
        width={72}
        height={72}
        objectFit="cover"
        placeholderIconSize={20}
      />
    </XStack>
  )
})

// ─── Main ListingScreen ──────────────────────────────────────────────────────

export function ListingScreen({
  initial = null,
  awaitingInitial = false,
}: ListingScreenProps = {}) {
  const ui = useAppUi()
  const ai = useAiAssistOptional()
  const { slug } = useParams<{ slug: string }>()
  const { listing, images, variations, attributes, deliveryProfiles, isLoading, error } = useListing(
    slug,
    initial,
    { awaitingInitial },
  )
  useCanonicalListingSlug(slug, listing)
  const {
    reviews,
    summary: reviewSummary,
    isLoading: reviewsLoading,
    error: reviewsError,
  } = useListingReviews(listing?.id, {
    averageRating: listing?.average_rating,
    totalReviews: listing?.total_reviews,
  })
  const {
    addToCart,
    addBundleToCart,
    items: cartItems,
    updateQuantity,
    removeItem,
    refresh: refreshCart,
  } = useCart()
  useEmailCommerceActions({ listingId: listing?.id ?? null })
  const { user } = useSupabase()
  const toast = useAppToast()
  const { hasSideRails, isDesktop } = useAppLayout()
  // Mid/tablet (hasSideRails but not desktop) still needs the swipe gallery —
  // the desktop thumb strip is for large two-column PDPs only.
  const useSwipeGallery = !isDesktop
  const shopFollow = useShopFollow(listing?.shop_id)
  const listingAssistHandlers = useListingAssistHandlersOptional()
  const { fromCommunityPost, communityPostId } = useCommunityListingAttribution(listing?.id)

  usePageSeo(
    useMemo(() => {
      if (!listing) return null
      const primaryImage =
        images.find((image) => image.is_primary)?.image_url ?? images[0]?.image_url ?? null
      const plainDescription = (listing.description ?? '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200)
      const canonicalPath = String(commerceRoutes.listing(slug ?? listing.slug ?? listing.id))
      const url = buildAbsoluteUrl(canonicalPath)
      const stock = listing.stock
      const quantity = listing.quantity
      const inStock =
        listing.listing_status === 'active' &&
        (stock == null || stock > 0) &&
        (quantity == null || quantity > 0)
      return {
        title: listing.title,
        description: plainDescription || undefined,
        image: primaryImage,
        type: 'product' as const,
        canonicalPath,
        jsonLd: productJsonLd({
          name: listing.title,
          description: plainDescription,
          image: primaryImage,
          url,
          price: listingSellingPrice(listing) ?? listing.price,
          currency: listing.shops?.shop_currency,
          inStock,
        }),
      }
    }, [listing, images, slug]),
  )

  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [galleryLightboxOpen, setGalleryLightboxOpen] = useState(false)
  const [desktopGalleryPaused, setDesktopGalleryPaused] = useState(false)
  const [isAddingToCart, setIsAddingToCart] = useState(false)
  const [optimisticInCart, setOptimisticInCart] = useState(false)
  const addingRef = useRef(false)
  const [isUpdatingQuantity, setIsUpdatingQuantity] = useState(false)
  const [shipsToYouLabel, setShipsToYouLabel] = useState<string | null>(null)
  const [returnPolicy, setReturnPolicy] = useState<ListingReturnPolicy | null>(null)
  const [shareChatOpen, setShareChatOpen] = useState(false)
  const [shareMenuOpen, setShareMenuOpen] = useState(false)
  const variationGroups = useMemo(() => groupListingVariations(variations), [variations])
  const variationKey = useMemo(
    () =>
      variations
        .map((variation) => `${variation.id}:${variation.display_order}:${variation.is_available === false ? 0 : 1}`)
        .join('|'),
    [variations],
  )
  const [variantSelection, setVariantSelection] = useState<Record<string, string>>({})

  useEffect(() => {
    setOptimisticInCart(false)
    addingRef.current = false
    setIsAddingToCart(false)
    setShipsToYouLabel(null)
  }, [listing?.id])

  useEffect(() => {
    setGalleryLightboxOpen(false)
  }, [useSwipeGallery])

  useEffect(() => {
    const groups = groupListingVariations(variations)
    const next = getDefaultVariantSelection(groups)
    // Size guard: never auto-pick Size — shopper must choose explicitly
    // (works even when category is a numeric id, not a fashion keyword).
    for (const group of groups) {
      if (isSizeVariationGroup(group.name)) {
        delete next[group.name]
      }
    }
    setVariantSelection(next)
    // `variationKey` changes when options arrive. Depending on the groups array
    // retriggers setState every render (React #185).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by variation ids
  }, [listing?.id, listing?.category, variationKey])

  useEffect(() => {
    if (!listing?.id) return
    recordListingView(listing.id)
    trackCommerceEvent('view_item', {
      currency: listing.shops?.shop_currency ?? 'INR',
      value: listingSellingPrice(listing) ?? listing.price ?? undefined,
      items: [
        {
          id: listing.id,
          name: listing.title,
          category: listing.category ?? undefined,
          price: listingSellingPrice(listing) ?? listing.price ?? undefined,
          quantity: 1,
        },
      ],
    })
  }, [listing?.id])

  useEffect(() => {
    if (!listing?.id) {
      setReturnPolicy(null)
      return
    }
    let active = true
    void fetchListingReturnPolicy(listing.id, listing.shop_id)
      .then((policy) => {
        if (active) setReturnPolicy(policy)
      })
      .catch(() => {
        if (active) setReturnPolicy(null)
      })
    return () => {
      active = false
    }
  }, [listing?.id, listing?.shop_id])

  const selectedVariationsPreview = getSelectedVariations(variations, variantSelection)
  const selectedVariantIdPreview = selectedVariationsPreview[0]?.id ?? null

  // ─── Memoized image sorting and gallery URLs ──────────────────────────────
  const sortedImages = useMemo(() => {
    const scoped = filterImagesForVariant(images, selectedVariantIdPreview)
    return [...scoped].sort(
      (a, b) => (a.is_primary ? -1 : 0) - (b.is_primary ? -1 : 0) || a.display_order - b.display_order,
    )
  }, [images, selectedVariantIdPreview])

  useEffect(() => {
    setActiveImageIndex(0)
  }, [selectedVariantIdPreview, listing?.id])

  // Desktop main image auto-carousel (swipe gallery handles phone/tablet itself).
  useEffect(() => {
    if (useSwipeGallery || sortedImages.length < 2 || galleryLightboxOpen || desktopGalleryPaused) {
      return
    }
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }
    const timer = setInterval(() => {
      setActiveImageIndex((current) => (current + 1) % sortedImages.length)
    }, 4000)
    return () => clearInterval(timer)
  }, [
    desktopGalleryPaused,
    galleryLightboxOpen,
    sortedImages.length,
    useSwipeGallery,
  ])

  const galleryUrls = useMemo(() => sortedImages.map((image) => image.image_url), [sortedImages])

  const activeImage = useMemo(
    () => sortedImages[activeImageIndex] ?? sortedImages[0],
    [sortedImages, activeImageIndex],
  )

  const activeGalleryUrls = useMemo(() => {
    if (!activeImage) return []
    return [activeImage.image_url, ...galleryUrls.filter((url) => url !== activeImage.image_url)]
  }, [activeImage, galleryUrls])

  // Must stay above loading/error early returns — calling useMemo only after
  // listing resolves triggers React #310 ("Rendered more hooks than previous render").
  const chatListing = useMemo(
    () =>
      listing
        ? listingDetailToChatListing({
            id: listing.id,
            title: listing.title,
            price: listingSellingPrice(listing) ?? listing.price,
            currency: listing.currency,
            slug: listing.slug,
            imageUrl: sortedImages[0]?.image_url ?? null,
            shopName: listing.shops?.shop_name ?? null,
          })
        : null,
    [listing, sortedImages],
  )

  // Register PDP handlers so SHERPA can add to cart / checkout / follow / message.
  useEffect(() => {
    if (!listingAssistHandlers || !listing) {
      listingAssistHandlers?.register(null)
      return
    }
    const listingId = listing.id
    const shopId = listing.shop_id
    const ownerUserId = listing.shops?.user_id ?? null
    const shopSlug = listing.shops ? getShopSlug(listing.shops) : null
    const variantId = selectedVariationsPreview[0]?.id ?? null
    const followersOnly = readMetadataBoolean(
      listing.listing_metadata,
      LISTING_METADATA_KEYS.FOLLOWERS_ONLY,
      false,
    )
    const isOwner = Boolean(user?.id && ownerUserId && user.id === ownerUserId)
    const locked = followersOnly && !isOwner && (!shopFollow.isFollowing || !user)

    listingAssistHandlers.register({
      listingId,
      shopId,
      ownerUserId,
      selectedVariantId: variantId,
      addToCart: async () => {
        if (locked) {
          return { ok: false, error: 'Follow this shop to unlock purchase on this listing.' }
        }
        const { error: cartError } = await addToCart(listingId, {
          quantity: 1,
          variantId: variantId ?? undefined,
        })
        return cartError ? { ok: false, error: cartError } : { ok: true }
      },
      checkout: async () => {
        if (locked) {
          return { ok: false, error: 'Follow this shop to unlock purchase on this listing.' }
        }
        const { error: cartError } = await addToCart(listingId, {
          quantity: 1,
          variantId: variantId ?? undefined,
        })
        if (cartError) return { ok: false, error: cartError }
        const href = user
          ? commerceRoutes.checkout
          : buildSignInUrl(String(commerceRoutes.checkout))
        navigateApp(href)
        return { ok: true }
      },
      followShop: async () => {
        if (!user) return { ok: false, error: 'Sign in to follow shops.' }
        const wasFollowing = shopFollow.isFollowing
        const result = await shopFollow.toggleFollow()
        if (result.error) return { ok: false, error: result.error }
        return { ok: true, following: !wasFollowing }
      },
      messageSeller: async () => {
        if (!ownerUserId) return { ok: false, error: 'This seller cannot be messaged right now.' }
        if (!user) return { ok: false, error: 'Sign in to message the seller.' }
        if (user.id === ownerUserId) return { ok: false, error: 'This is your shop.' }
        const { conversationId, error } = await createDirectConversation(ownerUserId)
        if (error || !conversationId) return { ok: false, error: error ?? 'Could not open chat' }
        navigateApp(chatRoutes.conversation(conversationId))
        return { ok: true }
      },
      openShop: shopSlug ? () => navigateApp(commerceRoutes.shop(shopSlug)) : undefined,
    })

    return () => listingAssistHandlers.register(null)
  }, [
    listing,
    listingAssistHandlers,
    addToCart,
    shopFollow,
    user,
    selectedVariationsPreview,
  ])

  if (isLoading && !listing) {
    return (
      <FullWidthLayout scroll>
        <PageSection paddingVertical="$6" {...LAYOUT_STRETCH}>
          <YStack gap="$4" width="100%">
            <Skeleton width="100%" height={360} borderRadius={16} />
            <Skeleton width="72%" height={28} borderRadius={8} />
            <Skeleton width="36%" height={20} borderRadius={8} />
            <Skeleton width="100%" height={88} borderRadius={12} />
            <Skeleton width="100%" height={140} borderRadius={12} />
          </YStack>
        </PageSection>
      </FullWidthLayout>
    )
  }

  if (error || !listing) {
    return (
      <FullWidthLayout scroll>
        <PageSection paddingVertical="$8" {...LAYOUT_STRETCH}>
          <MarketplacePage hasSideRails={hasSideRails}>
            <MarketplaceEmptyState
              hasSideRails={hasSideRails}
              icon={<Icons.Search size={44} color={ui.brand} />}
              title="Listing not found"
              subtitle={error ? toUserFacingError(error, 'This listing could not be loaded.') : 'This listing could not be loaded.'}
              action={
                <YStack width={hasSideRails ? 280 : '100%'}>
                  <MarketplacePrimaryButton onPress={() => navigateApp(commerceRoutes.home)}>
                    Browse marketplace
                  </MarketplacePrimaryButton>
                </YStack>
              }
            />
          </MarketplacePage>
        </PageSection>
      </FullWidthLayout>
    )
  }

  const currency = listing.shops?.shop_currency ?? 'INR'
  const selectedVariations = selectedVariationsPreview
  const offerPrice = getVariantPrice(listing.price, selectedVariations)
  const displayStock = getVariantStock(listing.stock, selectedVariations)
  const displayMrp = getVariantMrp(listing.mrp, selectedVariations)
  const shopAddressForTax = listing.shops?.shop_addresses
  const shopCountryForTax = Array.isArray(shopAddressForTax)
    ? shopAddressForTax[0]?.country
    : shopAddressForTax?.country
  const displayTaxPercent = getVariantTaxPercent(
    listing.tax_percent,
    selectedVariations,
    shopCountryForTax ?? 'IN',
  )
  const displayPriceIncludesTax = getVariantPriceIncludesTax(
    listing.price_includes_tax,
    selectedVariations,
  )
  const selectedVariantId = selectedVariantIdPreview
  const listingMeta =
    listing.listing_metadata && typeof listing.listing_metadata === 'object'
      ? (listing.listing_metadata as Record<string, unknown>)
      : {}
  const salePriceNumber = Number(listingMeta[LISTING_METADATA_KEYS.SALE_PRICE])
  const saleStartsAt = String(listingMeta[LISTING_METADATA_KEYS.SALE_START_AT] ?? '')
  const saleEndsAt = String(listingMeta[LISTING_METADATA_KEYS.SALE_END_AT] ?? '')
  const displayPrice = effectiveUnitPrice(
    offerPrice,
    Number.isFinite(salePriceNumber) ? salePriceNumber : null,
    saleStartsAt,
    saleEndsAt,
  )
  const salePriceProps =
    displayPrice < offerPrice
      ? { salePrice: salePriceNumber, saleStartsAt, saleEndsAt }
      : {}
  const outOfStock = displayStock === 0
  const allowPreorder = readMetadataBoolean(listingMeta, LISTING_METADATA_KEYS.ALLOW_PREORDER, false)
  const cartItem = findCartItemForListing(cartItems, listing.id, selectedVariantId)
  const showInCart = Boolean(cartItem) || optimisticInCart
  const followersOnly = Boolean(listingMeta[LISTING_METADATA_KEYS.FOLLOWERS_ONLY])
  const isShopOwner = Boolean(user?.id && listing.shops?.user_id === user.id)
  const purchaseLocked =
    followersOnly && !isShopOwner && (!shopFollow.isFollowing || !user)

  function handleAddToCart(goToCheckout = false) {
    if (purchaseLocked) {
      toast.show('Followers only', {
        tone: 'info',
        message: 'Follow this shop to unlock purchase on this listing.',
      })
      return
    }
    // Size guard — block add/buy until Size is selected (any category with a size group).
    const sizeGroup = variationGroups.find((group) => isSizeVariationGroup(group.name))
    if (sizeGroup && sizeGroup.options.length > 0 && !variantSelection[sizeGroup.name]) {
      toast.show('Please select a size', {
        tone: 'info',
        message: 'Choose your size before adding this item to cart.',
      })
      return
    }
    if (addingRef.current || (outOfStock && !allowPreorder)) return
    addingRef.current = true

    // Add to cart: unlock CTA immediately (Checkout UI) so the pink button never sticks
    // on a spinner. Buy now still shows a short loading state, but only navigates after
    // the server confirms — otherwise guests land on sign-in with a failed/empty cart.
    if (!goToCheckout) {
      setOptimisticInCart(true)
      setIsAddingToCart(false)
    } else {
      setIsAddingToCart(true)
    }

    const failsafe = setTimeout(() => {
      addingRef.current = false
      setIsAddingToCart(false)
    }, 12_000)

    void (async () => {
      try {
        const { error: cartError } = await addToCart(listing.id, {
          quantity: 1,
          variantId: selectedVariantId,
        })

        if (cartError) {
          setOptimisticInCart(false)
          toast.show('Could not add to cart', { tone: 'danger', message: cartError, duration: 5000 })
          if (Platform.OS !== 'web') {
            alertUserFacingError('Could not add to cart', cartError)
          }
          return
        }

        setOptimisticInCart(true)
        toast.show('Added to cart', { tone: 'success', duration: 2500 })
        if (goToCheckout) {
          // Guests must sign in before checkout — keep cart (session) and return here after auth.
          if (!user) {
            navigateApp(buildSignInUrl(String(commerceRoutes.checkout)))
          } else {
            navigateApp(commerceRoutes.checkout)
          }
        }
      } catch (error) {
        setOptimisticInCart(false)
        const message = toUserFacingError(error, 'Something went wrong. Please try again.')
        toast.show('Could not add to cart', {
          tone: 'danger',
          message,
          duration: 5000,
        })
        if (Platform.OS !== 'web') {
          alertUserFacingError('Could not add to cart', error)
        }
      } finally {
        clearTimeout(failsafe)
        addingRef.current = false
        setIsAddingToCart(false)
      }
    })()
  }

  async function handleQuantityChange(nextQuantity: number) {
    if (!cartItem) return
    setIsUpdatingQuantity(true)
    try {
      const { error: qtyError } =
        nextQuantity <= 0
          ? await removeItem(cartItem.id)
          : await updateQuantity(cartItem.id, nextQuantity)

      if (qtyError) {
        toast.show('Could not update quantity', { tone: 'danger', message: qtyError })
      }
    } catch {
      toast.show('Could not update quantity', {
        tone: 'danger',
        message: 'Something went wrong. Please try again.',
      })
    } finally {
      setIsUpdatingQuantity(false)
    }
  }

  function goToCheckout() {
    // Always open checkout (or sign-in→checkout). Do not no-op when the cart line is
    // still syncing after add — that left buyers stuck on the listing page.
    const href = user
      ? commerceRoutes.checkout
      : buildSignInUrl(String(commerceRoutes.checkout))
    void (async () => {
      if (!cartItem) {
        try {
          await refreshCart()
        } catch {
          // Navigation still proceeds — checkout will re-load the cart.
        }
      }
      navigateApp(href)
    })()
  }

  const baseProductInfo = parseListingProductInfo(listing.product_info, listing.listing_metadata)
  const childHsn = selectedVariations[0]?.hsn_code?.trim()
  const specifications = buildListingSpecifications({
    sku: selectedVariations[0]?.sku ?? listing.sku,
    weight: selectedVariations[0]?.weight ?? listing.weight,
    dimensions: listing.dimensions,
    category: listing.category,
    listingType: listing.listing_type,
    attributes,
    whoMade: listing.who_made,
    whenMade: listing.when_made,
    whatIsIt: listing.what_is_it,
    materials: (listing.listing_materials ?? [])
      .map((row) => row.material_name)
      .filter(Boolean)
      .join(', '),
    personalization: listing.personalization_enabled
      ? [
          listing.personalization_required ? 'Required' : 'Optional',
          listing.personalization_instructions?.trim(),
        ]
          .filter(Boolean)
          .join(' — ')
      : null,
    tags: listing.tags,
    productInfoSpecs: buildManufacturingSpecifications({
      ...baseProductInfo,
      ...(childHsn ? { hsnCode: childHsn } : {}),
    }),
  })

  const shopAddressRaw = listing.shops?.shop_addresses
  const shopWarehouse = Array.isArray(shopAddressRaw) ? shopAddressRaw[0] : shopAddressRaw
  const warehouseOrigin = shopWarehouse
    ? {
        city: shopWarehouse.city ?? null,
        state: shopWarehouse.state ?? null,
        country: shopWarehouse.country ?? null,
        postalCode: shopWarehouse.postal_code ?? null,
        latitude: shopWarehouse.latitude ?? null,
        longitude: shopWarehouse.longitude ?? null,
      }
    : null

  const fulfillmentInput = {
    listingType: listing.listing_type,
    shippingRequired: listing.shipping_required,
    price: displayPrice,
    currency,
    digitalFileType: listing.digital_file_type,
    digitalFileSize: listing.digital_file_size,
    digitalFileUrl: listing.digital_file_url,
    downloadLimit: listing.download_limit,
    listingMetadata: listing.listing_metadata,
    deliveryProfiles,
    listingDeliveryProfiles: deliveryProfiles,
    shopDeliveryProfiles: listing.shops?.delivery_profiles ?? undefined,
    shipsFromCity: warehouseOrigin?.city ?? warehouseOrigin?.state ?? null,
    shopShipping: listing.shops
      ? buildShopShippingSummary({
          shop_metadata: listing.shops.shop_metadata,
          delivery_profiles: listing.shops.delivery_profiles,
          shipping_providers: listing.shops.shipping_providers,
          shop_shipping_accounts: listing.shops.shop_shipping_accounts,
          shipping_rates: listing.shops.shipping_rates,
          shop_addresses: shopWarehouse,
        })
      : null,
  }

  const fulfillmentInfo = buildListingFulfillmentInfo(fulfillmentInput)
  const deliveryProfile = resolveDeliveryProfile(fulfillmentInput)
  // Return policy is already shown as ListingReturnPolicyCard in the buy box —
  // omit it here so "Shop Return Policy" does not render twice on the PDP.
  const shopPolicies = buildListingShopPolicies({
    fulfillment: fulfillmentInfo,
    returnPolicy: null,
    deliveryProfile,
    currency,
  })

  const isDigital = isDigitalListing(listing.listing_type)
  const buyNowLabel = isDigital ? 'Buy & download' : 'Buy it now'
  const mobileBottomInset = LISTING_MOBILE_STICKY_BAR_HEIGHT + 16
  const listingShareSlug = slug ?? listing.id
  const handleShareToCommunity = () => {
    if (!user) {
      toast.show('Sign in to share', {
        tone: 'default',
        message: 'Sign in to share this listing with your community.',
      })
      return
    }
    openComposer({
      mode: 'text',
      listingId: listing.id,
      content: `Check out ${listing.title} on SHEconomy`,
    })
  }
  const handleShareToChat = () => {
    if (!user) {
      toast.show('Sign in to share', {
        tone: 'default',
        message: 'Sign in to share this listing in chat.',
      })
      return
    }
    setShareChatOpen(true)
  }
  const listingSharePayload = {
    url: getListingShareUrl(listingShareSlug),
    title: listing.title,
    text: listing.shops?.shop_name
      ? `${listing.title} from ${listing.shops.shop_name} on SHEconomy`
      : `${listing.title} on SHEconomy`,
  }

  // Single Share control — WhatsApp / copy / social / Community / Chat live in the sheet.
  const listingShareButton = (
    <>
      <Button
        tone="ghost"
        size="$3"
        borderRadius={999}
        icon={<Icons.Share2 size={18} />}
        accessibilityLabel="Share listing"
        onPress={() => setShareMenuOpen(true)}
      />
      <ShareSheet
        open={shareMenuOpen}
        onOpenChange={setShareMenuOpen}
        payload={listingSharePayload}
        title="Share this listing"
        copyLabel="Copy listing link"
        copyToastMessage="Listing link copied to clipboard."
        extraActions={
          <>
            <ShareActionRow
              icon={Icons.PenLine}
              label="Post to Community"
              onPress={() => {
                setShareMenuOpen(false)
                handleShareToCommunity()
              }}
            />
            <ShareActionRow
              icon={Icons.MessageCircle}
              label="Send in Chat"
              onPress={() => {
                setShareMenuOpen(false)
                handleShareToChat()
              }}
            />
          </>
        }
      />
    </>
  )
  const shareListingSheet = (
    <ShareListingSheet
      open={shareChatOpen}
      onOpenChange={setShareChatOpen}
      currentUserId={user?.id ?? null}
      listing={chatListing}
      source="pdp"
    />
  )

  const askSherpaButton = ai ? (
    <Button
      tone="outline"
      size="$4"
      width="100%"
      borderRadius={8}
      borderColor={ui.borderSubtle}
      backgroundColor={ui.surface}
      hoverStyle={{ backgroundColor: ui.surfaceHover, borderColor: ui.brand }}
      icon={<Icons.Sparkles size={16} color={ui.brand} />}
      onPress={() => {
        const listingSlug = slug ?? listing.slug ?? listing.id
        const shop = listing.shops
        const shippingLabel =
          fulfillmentInfo?.kind === 'physical'
            ? [
                fulfillmentInfo.estimatedDeliveryLabel,
                fulfillmentInfo.shippingCostLabel,
                fulfillmentInfo.processingLabel,
              ]
                .filter(Boolean)
                .join('. ')
            : fulfillmentInfo?.kind === 'digital'
              ? fulfillmentInfo.deliveryLabel
              : undefined
        ai.openAssist({
          product: 'commerce',
          contextPage: 'listing',
          context: {
            listing_id: listing.id,
            listing_slug: listingSlug,
            listing_title: listing.title,
            listing_description: listing.description ?? '',
            listing_price: displayPrice ?? listing.price,
            listing_currency: currency,
            listing_price_label: formatCurrency(displayPrice ?? listing.price ?? 0, currency),
            listing_category: listing.category,
            shop_id: listing.shop_id,
            shop_slug: shop ? getShopSlug(shop) : undefined,
            shop_name: shop?.shop_name,
            owner_user_id: shop?.user_id,
            shipping_label: shippingLabel,
            route: `/listing/${listingSlug}`,
          },
          prompt: 'Tell me about this product',
          autoSend: true,
        })
      }}
    >
      Ask {AI_NAME} about this product
    </Button>
  ) : null

  const visualPreviewButtons = (
    <ListingVisualPreviewButtons
      listingId={listing.id}
      listingTitle={listing.title}
      category={listing.category}
      tags={Array.isArray(listing.tags) ? listing.tags : null}
      listingMetadata={
        listing.listing_metadata && typeof listing.listing_metadata === 'object'
          ? (listing.listing_metadata as Record<string, unknown>)
          : null
      }
      hasPrimaryImage={sortedImages.length > 0}
      listingImageUrl={sortedImages[0]?.image_url ?? null}
      listingShareUrl={getListingShareUrl(listingShareSlug)}
    />
  )

  const shopReviewSummary = listing.shops
    ? mergeReviewSummary(
        {
          averageRating: listing.shops.average_rating,
          totalReviews: listing.shops.total_reviews,
        },
        { averageRating: null, totalReviews: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
      )
    : null

  const shopCard = listing.shops ? (
    <ListingSellerCard
      shopId={listing.shops.id}
      shopName={listing.shops.shop_name}
      shopSlug={getShopSlug(listing.shops)}
      logoUrl={listing.shops.logo_url}
      verified={!!listing.shops.verified}
      reviewSummary={shopReviewSummary}
      ownerUserId={listing.shops.user_id}
    />
  ) : null

  const recommendationProps = {
    listingId: listing.id,
    shopId: listing.shop_id,
    shopName: listing.shops?.shop_name ?? null,
    shopSlug: listing.shops ? getShopSlug(listing.shops) : null,
    category: listing.category ?? null,
    listingType: listing.listing_type ?? null,
  }
  const trustSnapshot = buildListingTrustSnapshot({
    reviewSummary,
    reviews,
    returnPolicy,
    fulfillment: fulfillmentInfo,
    shopVerified: !!listing.shops?.verified,
    followersOnly,
    purchaseLocked,
    isDigital,
  })

  const shopSlug = listing.shops ? getShopSlug(listing.shops) : null
  const openShop = shopSlug ? () => navigateApp(commerceRoutes.shop(shopSlug)) : undefined

  const followersOnlyBanner = followersOnly ? (
    <XStack
      gap="$2"
      alignItems="flex-start"
      padding="$3.5"
      borderRadius={14}
      backgroundColor={ui.roseSurface}
      borderWidth={1}
      borderColor={ui.borderSubtle}
    >
      <Icons.Users size={16} color={ui.brand} marginTop={2} />
      <YStack flex={1} gap="$2">
        <Text fontSize={13} fontWeight="700" color={ui.text}>
          Followers-only listing
        </Text>
        <Text fontSize={12} color={ui.textSecondary} lineHeight={18}>
          {purchaseLocked
            ? 'Follow this shop to unlock Add to cart and Buy it now.'
            : 'Thanks for following — you can purchase this perk listing.'}
        </Text>
        {purchaseLocked && listing.shops?.id ? (
          <ShopActionButtons shopId={listing.shops.id} ownerUserId={listing.shops.user_id} />
        ) : null}
      </YStack>
    </XStack>
  ) : null

  const stockAndExtras = (
    <YStack gap="$2.5" width="100%">
      {displayStock != null ? (
        <Text fontSize={13} color={displayStock > 0 ? ui.success : ui.error} fontWeight="600">
          {displayStock > 0
            ? `${displayStock} in stock`
            : allowPreorder
              ? 'Pre-order available'
              : 'Out of stock'}
        </Text>
      ) : null}
      <ListingPreorderNote metadata={listingMeta} />
      {displayStock != null ? <LowStockHint stock={displayStock} /> : null}
      <StockNotifyButton listingId={listing.id} outOfStock={outOfStock && !allowPreorder} />
      <ListingBundleOffer
        listingId={listing.id}
        onAddBundle={async (bundleId) => {
          const { error } = await addBundleToCart(bundleId)
          if (error) toast.show(error, { tone: 'danger' })
          else toast.show('Bundle added to cart', { tone: 'success' })
        }}
      />
      <ListingReorderScheduleCard listingId={listing.id} metadata={listingMeta} />
      {askSherpaButton}
      {visualPreviewButtons}
    </YStack>
  )

  const personalizationBody =
    listing.personalization_enabled && listing.personalization_instructions?.trim() ? (
      <Text fontSize={14} color={ui.textSecondary} lineHeight={21}>
        {listing.personalization_required ? 'Required. ' : ''}
        {listing.personalization_instructions.trim()}
        {listing.personalization_char_limit
          ? ` Up to ${listing.personalization_char_limit} characters.`
          : ''}
      </Text>
    ) : null

  const pdpAccordionSections = [
    ...(listing.description?.trim()
      ? [
          {
            id: 'description',
            title: 'Description',
            content: (
              <ListingDetailsPanel
                description={listing.description}
                showTitle={false}
                collapsible={false}
              />
            ),
            collapsedHeight: 160,
          },
        ]
      : []),
    ...(specifications.length > 0
      ? [
          {
            id: 'specification',
            title: 'Specification',
            content: <ListingSpecifications specifications={specifications} showTitle={false} />,
            collapsedHeight: 180,
          },
        ]
      : []),
    ...(personalizationBody
      ? [
          {
            id: 'personalization',
            title: 'Personalization',
            content: personalizationBody,
            collapsedHeight: 100,
          },
        ]
      : []),
    ...(shopPolicies
      ? [
          {
            id: 'shipping',
            title: 'Shipping & returns',
            content: <ListingShopPolicies policies={shopPolicies} showTitle={false} />,
            collapsedHeight: 160,
          },
        ]
      : []),
  ]

  const lowerSections = (
    <YStack gap="$4" width="100%">
      {pdpAccordionSections.length > 0 ? (
        <MarketplaceCard hasSideRails={hasSideRails} gap="$0">
          <ListingPdpAccordions
            sections={pdpAccordionSections}
            defaultValue={pdpAccordionSections[0]?.id}
          />
        </MarketplaceCard>
      ) : null}

      {trustSnapshot.buyerHighlight ? (
        <MarketplaceCard hasSideRails={hasSideRails}>
          <VerifiedBuyerHighlight snapshot={trustSnapshot} />
        </MarketplaceCard>
      ) : null}

      <MarketplacePdpSection title="Reviews for this item" hasSideRails={hasSideRails}>
        <ReviewsSection
          title="Reviews for this item"
          summary={reviewSummary}
          reviews={reviews}
          isLoading={reviewsLoading}
          error={reviewsError}
          hideTitle
        />
      </MarketplacePdpSection>

      <ListingRecommendationsSections {...recommendationProps} />
    </YStack>
  )

  // Physical PDP paints Get it by inside Marketplace ShipsToYouWidget —
  // chip only when that block is absent (digital / unknown).
  const deliveryChipLabel =
    fulfillmentInfo?.kind === 'physical'
      ? null
      : shipsToYouLabel ||
        (fulfillmentInfo && 'hasDeliveryEstimate' in fulfillmentInfo && fulfillmentInfo.hasDeliveryEstimate
          ? fulfillmentInfo.estimatedDeliveryLabel
          : null)

  const shippingMetaLine = fulfillmentInfo?.kind === 'physical'
    ? [fulfillmentInfo.shippingCostLabel, fulfillmentInfo.shipsFromLabel]
        .filter(Boolean)
        .join(' · ')
    : null

  // Physical: Marketplace deliver-to in the buy box (no duplicate ZIP card).
  // Digital: download panel only.
  const deliveryBlock =
    fulfillmentInfo?.kind === 'digital' ? (
      <ListingFulfillmentPanel info={fulfillmentInfo} />
    ) : fulfillmentInfo?.kind === 'physical' ? (
      <YStack gap="$2" width="100%">
        <ShipsToYouWidget
          variant="pdp"
          listingId={listing.id}
          origin={warehouseOrigin}
          onEstimate={(estimate) => setShipsToYouLabel(estimate?.label ?? null)}
        />
        {shippingMetaLine ? (
          <Text fontSize={12} color={ui.textSecondary} lineHeight={17}>
            {shippingMetaLine}
          </Text>
        ) : null}
      </YStack>
    ) : null

  const deliveryBlockCompact =
    fulfillmentInfo?.kind === 'digital' ? (
      <ListingFulfillmentPanel info={fulfillmentInfo} compact />
    ) : fulfillmentInfo?.kind === 'physical' ? (
      <YStack gap="$2" width="100%">
        <ShipsToYouWidget
          variant="pdp"
          listingId={listing.id}
          origin={warehouseOrigin}
          compact
          onEstimate={(estimate) => setShipsToYouLabel(estimate?.label ?? null)}
        />
        {shippingMetaLine ? (
          <Text fontSize={12} color={ui.textSecondary} lineHeight={17}>
            {shippingMetaLine}
          </Text>
        ) : null}
      </YStack>
    ) : null

  // ─── Phone + tablet layout (swipe gallery) ──────────────────────────────────
  if (useSwipeGallery) {
    return (
      <YStack flex={1} width="100%" backgroundColor={ui.surfaceMuted} position="relative">
        <FullWidthLayout scroll>
          <YStack width="100%" paddingBottom={mobileBottomInset}>
            <ListingMobileGallery
              images={sortedImages}
              title={listing.title}
              listingId={listing.id}
              activeIndex={activeImageIndex}
              onIndexChange={setActiveImageIndex}
            />

            <MarketplacePage hasSideRails={false} paddingBottom={0} flush>
              <MarketplaceCard hasSideRails={false} gap="$4">
                {fromCommunityPost && communityPostId ? (
                  <CommunityAttributionStrip postId={communityPostId} />
                ) : null}
                {fromCommunityPost && communityPostId && listing?.id ? (
                  <PostSiblingProductsRail postId={communityPostId} listingId={listing.id} />
                ) : null}

                <XStack alignItems="center" justifyContent="space-between" gap="$2" width="100%">
                  {listing.shops?.shop_name ? (
                    <MarketplacePdpShopLink shopName={listing.shops.shop_name} onPress={openShop} />
                  ) : (
                    <YStack flex={1} />
                  )}
                  {listingShareButton}
                </XStack>

                <MarketplacePdpTitle hasSideRails={false}>{listing.title}</MarketplacePdpTitle>

                <RatingSummary summary={reviewSummary} size="sm" />

                <YStack gap="$2">
                  <ListingPriceBlock
                    price={offerPrice}
                    mrp={displayMrp}
                    currency={currency}
                    priceIncludesTax={displayPriceIncludesTax}
                    taxPercent={displayTaxPercent}
                    size="lg"
                    {...salePriceProps}
                  />
                  {fromCommunityPost && communityPostId && listing?.id ? (
                    <PostedAtPriceChip
                      listingId={listing.id}
                      postId={communityPostId}
                      livePrice={displayPrice}
                      liveCurrency={currency}
                    />
                  ) : null}
                  {deliveryChipLabel ? <GetItByChip label={deliveryChipLabel} /> : null}
                </YStack>

                {deliveryBlockCompact}

                {followersOnlyBanner}

                <ListingVariantPicker
                  groups={variationGroups}
                  selection={variantSelection}
                  currency={currency}
                  basePrice={listing.price}
                  category={listing.category}
                  variant="mobile"
                  onSelect={(groupName, variationId) =>
                    setVariantSelection((current) => ({ ...current, [groupName]: variationId }))
                  }
                />

                {stockAndExtras}

                {returnPolicy ? <ListingReturnPolicyCard policy={returnPolicy} /> : null}
                <AvailableOffersCard currency={currency} shopId={listing.shop_id} compact />
                <MarketplaceTrustNote>
                  Secure checkout · Buyer protection on eligible orders
                </MarketplaceTrustNote>
                {shopCard}
              </MarketplaceCard>

              {lowerSections}
            </MarketplacePage>
          </YStack>
        </FullWidthLayout>

        {ai?.open ? null : (
          <ListingMobileStickyBuyBar
            price={offerPrice}
            mrp={displayMrp}
            {...salePriceProps}
            priceIncludesTax={displayPriceIncludesTax}
            taxPercent={displayTaxPercent}
            currency={currency}
            disabled={((outOfStock && !allowPreorder) && !showInCart) || purchaseLocked}
            isLoading={isAddingToCart}
            inCart={showInCart}
            quantity={cartItem?.quantity ?? 1}
            maxQuantity={displayStock}
            isUpdatingQuantity={isUpdatingQuantity}
            label="Add to cart"
            buyNowLabel={isDigital ? 'Download' : 'Buy it now'}
            onPress={() => handleAddToCart(false)}
            onBuyNow={() => handleAddToCart(true)}
            onIncreaseQuantity={() => handleQuantityChange((cartItem?.quantity ?? 1) + 1)}
            onDecreaseQuantity={() => handleQuantityChange((cartItem?.quantity ?? 1) - 1)}
            onCheckout={goToCheckout}
          />
        )}
        {shareListingSheet}
      </YStack>
    )
  }

  // ─── Desktop layout ──────────────────────────────────────────────────────────

  const addToCartLabel = purchaseLocked
    ? 'Follow to unlock'
    : outOfStock && !allowPreorder
      ? 'Out of stock'
      : outOfStock
        ? 'Pre-order'
        : 'Add to cart'

  const imageGallery = (
    <PdpStickyColumn grow>
      <MarketplaceCard hasSideRails padding="$3" gap="$3">
        <XStack gap="$3" width="100%" alignItems="flex-start" justifyContent="flex-start">
          {sortedImages.length > 1 ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 560, width: 76, flexShrink: 0, flexGrow: 0 }}
            >
              <YStack gap="$2" width={72}>
                {sortedImages.map((image, index) => (
                  <ThumbnailImage
                    key={image.id}
                    image={image}
                    title={listing.title}
                    isActive={activeImageIndex === index}
                    onPress={() => {
                      setDesktopGalleryPaused(true)
                      setActiveImageIndex(index)
                      setTimeout(() => setDesktopGalleryPaused(false), 8000)
                    }}
                  />
                ))}
              </YStack>
            </ScrollView>
          ) : null}

          {/* Outer flex takes remaining width; inner square uses that width (avoid flex+aspectRatio on one node). */}
          <YStack flex={1} minWidth={0} width="100%" maxWidth="100%">
            <YStack
              width="100%"
              aspectRatio={1}
              borderRadius={14}
              overflow="hidden"
              backgroundColor={ui.imagePlaceholder}
              position="relative"
              borderWidth={1}
              borderColor={ui.borderSubtle}
              cursor={activeGalleryUrls.length > 0 ? 'zoom-in' : undefined}
              onMouseEnter={() => setDesktopGalleryPaused(true)}
              onMouseLeave={() => setDesktopGalleryPaused(false)}
              onPress={
                activeGalleryUrls.length > 0 ? () => setGalleryLightboxOpen(true) : undefined
              }
            >
              <YStack position="absolute" top={0} left={0} right={0} bottom={0}>
                {activeImage ? (
                  <ListingImage
                    key={activeImage.id}
                    imageUrls={[activeImage.image_url]}
                    imageType={activeImage.image_type}
                    alt={activeImage.alt_text ?? listing.title}
                    width="100%"
                    height="100%"
                    objectFit="cover"
                    placeholderIconSize={48}
                    displaySize={{ width: 1200, height: 1200, quality: 78, resize: 'cover' }}
                    priority
                  />
                ) : (
                  <YStack flex={1} alignItems="center" justifyContent="center" width="100%" height="100%">
                    <Icons.Image size={48} color={ui.textMuted} />
                  </YStack>
                )}
              </YStack>
              <FavoriteButton listingId={listing.id} size={20} restockEligible={outOfStock} />
            </YStack>
          </YStack>
        </XStack>

        {sortedImages.length > 0 ? (
          <MediaLightbox
            items={sortedImages.map((image) => ({
              url: image.image_url,
              kind: listingMediaKind(image.image_url, image.image_type),
              alt: image.alt_text ?? listing.title,
            }))}
            open={galleryLightboxOpen}
            onOpenChange={setGalleryLightboxOpen}
            initialIndex={activeImageIndex}
          />
        ) : null}
      </MarketplaceCard>
    </PdpStickyColumn>
  )

  const buyPanel = (
    <PdpStickyColumn width={420}>
      <MarketplaceBuyBox>
        <XStack alignItems="flex-start" justifyContent="space-between" gap="$3" width="100%">
          {listing.shops?.shop_name ? (
            <MarketplacePdpShopLink shopName={listing.shops.shop_name} onPress={openShop} />
          ) : (
            <Text fontSize={13} color={ui.textMuted} fontWeight="600">
              {BRAND_SHOP_LABEL}
            </Text>
          )}
          <XStack flexShrink={0}>{listingShareButton}</XStack>
        </XStack>
        <MarketplacePdpTitle lines={3}>{listing.title}</MarketplacePdpTitle>
        {fromCommunityPost && communityPostId ? (
          <CommunityAttributionStrip postId={communityPostId} />
        ) : null}
        {fromCommunityPost && communityPostId && listing?.id ? (
          <PostSiblingProductsRail postId={communityPostId} listingId={listing.id} />
        ) : null}

        <RatingSummary summary={reviewSummary} />

        <YStack gap="$2" width="100%">
          <ListingPriceBlock
            price={offerPrice}
            mrp={displayMrp}
            currency={currency}
            priceIncludesTax={displayPriceIncludesTax}
            taxPercent={displayTaxPercent}
            size="lg"
            {...salePriceProps}
          />
          {fromCommunityPost && communityPostId && listing?.id ? (
            <PostedAtPriceChip
              listingId={listing.id}
              postId={communityPostId}
              livePrice={displayPrice}
              liveCurrency={currency}
            />
          ) : null}
          {deliveryChipLabel ? <GetItByChip label={deliveryChipLabel} /> : null}
        </YStack>

        {deliveryBlock}

        {followersOnlyBanner}

        <ListingVariantPicker
          groups={variationGroups}
          selection={variantSelection}
          currency={currency}
          basePrice={listing.price}
          category={listing.category}
          onSelect={(groupName, variationId) =>
            setVariantSelection((current) => ({ ...current, [groupName]: variationId }))
          }
        />

        {stockAndExtras}

        {returnPolicy ? <ListingReturnPolicyCard policy={returnPolicy} /> : null}
        <AvailableOffersCard currency={currency} shopId={listing.shop_id} />

        <YStack gap="$2.5" width="100%">
          {showInCart ? (
            <ListingQuantityStepper
              fullWidth
              size="lg"
              quantity={cartItem?.quantity ?? 1}
              maxQuantity={displayStock}
              disabled={isUpdatingQuantity || !cartItem}
              onDecrease={() => cartItem && handleQuantityChange(cartItem.quantity - 1)}
              onIncrease={() => cartItem && handleQuantityChange(cartItem.quantity + 1)}
            />
          ) : (
            <MarketplacePrimaryButton
              disabled={addingRef.current || (outOfStock && !allowPreorder) || purchaseLocked}
              onPress={() => handleAddToCart(false)}
            >
              {addToCartLabel}
            </MarketplacePrimaryButton>
          )}
          {showInCart ? (
            <MarketplacePrimaryButton onPress={goToCheckout}>
              {`Proceed to checkout · Qty ${cartItem?.quantity ?? 1}`}
            </MarketplacePrimaryButton>
          ) : (
            <MarketplaceSecondaryButton
              disabled={addingRef.current || (outOfStock && !allowPreorder) || purchaseLocked}
              onPress={() => handleAddToCart(true)}
            >
              {purchaseLocked ? 'Followers only' : buyNowLabel}
            </MarketplaceSecondaryButton>
          )}
        </YStack>

        <MarketplaceTrustNote>
          Secure checkout · Buyer protection on eligible orders
        </MarketplaceTrustNote>

        {shopCard}
      </MarketplaceBuyBox>
    </PdpStickyColumn>
  )

  return (
    <>
      <FullWidthLayout scroll backgroundColor={ui.surfaceMuted}>
        <PageSection
          paddingVertical="$4"
          paddingHorizontal="$3"
          {...LAYOUT_STRETCH}
        >
          <YStack width="100%" maxWidth="100%" alignSelf="stretch" gap="$4">
            <XStack
              width="100%"
              maxWidth="100%"
              alignSelf="stretch"
              gap="$5"
              alignItems="flex-start"
              flexWrap="nowrap"
            >
              {imageGallery}
              {buyPanel}
            </XStack>

            {lowerSections}
          </YStack>
        </PageSection>
      </FullWidthLayout>
      {shareListingSheet}
    </>
  )
}