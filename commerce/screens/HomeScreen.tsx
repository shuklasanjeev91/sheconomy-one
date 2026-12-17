import { useMemo } from 'react'
import { Platform } from 'react-native'
import { AppLink } from '~/components/navigation/AppLink'

import { AvailableOffersCard } from '~/commerce/components/AvailableOffersCard'
import { CommerceSection } from '~/commerce/components/CommerceSection'
import { FollowedShopDigestEntryCard } from '~/commerce/components/FollowedShopDigestEntryCard'
import { FollowedShopsRail } from '~/commerce/components/FollowedShopsRail'
import { HomeHeroSlider, buildHomeHeroSlides } from '~/commerce/components/HomeHeroSlider'
import { InfiniteHorizontalSection } from '~/commerce/components/InfiniteHorizontalSection'
import { ShopByCategorySection } from '~/commerce/components/ShopByCategorySection'
import { InfiniteListingSection } from '~/commerce/components/InfiniteListingSection'
import { BuyerInTransitHomeStrip } from '~/commerce/components/BuyerInTransitHomeStrip'
import { BuyerPendingPaymentHomeStrip } from '~/commerce/components/BuyerPendingPaymentHomeStrip'
import { CartHomeStrip } from '~/commerce/components/CartHomeStrip'
import { CreateShopHomeStrip } from '~/commerce/components/CreateShopHomeStrip'
import { ExpiringOffersHomeStrip } from '~/commerce/components/ExpiringOffersHomeStrip'
import { SaleEventsHomeStrip } from '~/commerce/components/SaleEventsHomeStrip'
import { BuyerListingInquiryHomeStrip } from '~/commerce/components/BuyerListingInquiryHomeStrip'
import { BuyerOrderAttentionStrip } from '~/commerce/components/BuyerOrderAttentionStrip'
import { PendingReviewsHomeStrip } from '~/commerce/components/PendingReviewsHomeStrip'
import { PostPurchaseHomeStrip } from '~/commerce/components/PostPurchaseHomeStrip'
import { SavedForLaterHomeStrip } from '~/commerce/components/SavedForLaterHomeStrip'
import { VendorDraftListingsHomeStrip } from '~/commerce/components/VendorDraftListingsHomeStrip'
import { VendorLowStockHomeStrip } from '~/commerce/components/VendorLowStockHomeStrip'
import { VendorPausedListingsHomeStrip } from '~/commerce/components/VendorPausedListingsHomeStrip'
import { VendorSaleEventsHomeStrip } from '~/commerce/components/VendorSaleEventsHomeStrip'
import { VendorInquiriesHomeStrip } from '~/commerce/components/VendorInquiriesHomeStrip'
import { VendorReviewsHomeStrip } from '~/commerce/components/VendorReviewsHomeStrip'
import { VendorSetupHomeStrip } from '~/commerce/components/VendorSetupHomeStrip'
import { VendorIssuesHomeStrip } from '~/commerce/components/VendorIssuesHomeStrip'
import { VendorFulfillmentHomeStrip } from '~/commerce/components/VendorFulfillmentHomeStrip'
import { VendorSlaHomeStrip } from '~/commerce/components/VendorSlaHomeStrip'
import { WishlistPriceDropHomeStrip } from '~/commerce/components/WishlistPriceDropHomeStrip'
import { RecentlyViewedRail } from '~/commerce/components/RecentlyViewedRail'
import { ForYouHomeRail } from '~/commerce/components/ForYouHomeRail'
import { SaleEventBanner } from '~/commerce/components/SaleEventBanner'
import { ShopSpotlightCard } from '~/commerce/components/ShopSpotlightCard'
import { SponsoredListingsRail } from '~/commerce/components/SponsoredListingsRail'
import {
  Button,
  Card,
  Paragraph,
  Spinner,
  Text,
  Theme,
  XStack,
  YStack,
} from '~/components/ui'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { IdleMount } from '~/components/IdleMount'
import { FullWidthLayout, PageSection } from '~/components/layout'
import { NearbyShopsSection, NearYouLocationChip } from '~/components/location'
import { BRAND_THEME, radius } from '~/config/tokens'
import { useAppUi } from '~/lib/theme/useAppUi'
import { useCategoriesFeed } from '~/commerce/hooks/useCategoriesFeed'
import { useShopsFeed } from '~/commerce/hooks/useShopsFeed'
import {
  type CommerceStats,
  type HomeBootstrapData,
  type HomeHeroImageSet,
} from '~/commerce/lib/commerce'
import { commerceRoutes } from '~/lib/routes'
import { useAccess } from '~/hooks/useAccess'

import { BRAND_NAME } from '~/config/brand'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { organizationJsonLd } from '~/lib/seo/json-ld'
import { DEFAULT_DESCRIPTION, SITE_NAME } from '~/lib/seo/seo'

export { homeLoader } from '~/commerce/lib/home-loader'
export type { HomeBootstrapData }

type HomeScreenProps = {
  data: HomeBootstrapData | null
  error: string | null
  loading?: boolean
  onRetry?: () => void
}

const EMPTY_STATS: CommerceStats = {
  total_active_listings: 0,
  shops_with_listings: 0,
  total_featured_listings: 0,
  new_listings_this_week: 0,
  physical_listings: 0,
  digital_listings: 0,
}

const EMPTY_HERO_IMAGES: HomeHeroImageSet = {
  shops: [],
  physical: [],
  digital: [],
  trending: [],
  sell: [],
  categories: [],
  products: [],
  categoryHref: null,
}

/**
 * Marketplace home — one UI for web, iOS, and Android.
 * Route files only differ on how loader data is fetched (SSR vs native).
 *
 * Never swaps the home return for `public/splash.png` / a brand splash.
 * Paint the home shell immediately; sections fill in as feeds resolve.
 */
export function HomeScreen({ data, error, loading = false, onRetry }: HomeScreenProps) {
  const ui = useAppUi()
  const { canManageShops } = useAccess()
  const homeSeo = useMemo(
    () => ({
      title: `${SITE_NAME} — Marketplace & Community for Women`,
      description: DEFAULT_DESCRIPTION,
      jsonLd: organizationJsonLd(),
    }),
    [],
  )
  usePageSeo(homeSeo)
  // Always keep the independently loaded sections available. A statistics or
  // bootstrap failure must not replace the home shell or disable these feeds.
  const categoriesFeed = useCategoriesFeed(true, data?.categories)
  const shopsFeed = useShopsFeed()
  const retry = () => {
    onRetry?.()
    categoriesFeed.refresh()
    shopsFeed.refresh()
  }

  const stats = data?.stats ?? EMPTY_STATS
  const statsAvailable = !!data && !data.statsUnavailable
  // Cached native home payloads may predate categories/products hero fields.
  const heroImages = {
    ...EMPTY_HERO_IMAGES,
    ...(data?.heroImages ?? null),
  }
  const heroSlides = buildHomeHeroSlides(stats, {
    includeSellerSlide: canManageShops,
    includeAppSlide: Platform.OS === 'web' && process.env.EXPO_PUBLIC_APP_ENV === 'production',
    statsAvailable,
    images: heroImages,
  })

  return (
    <FullWidthLayout
      scroll
      onRefresh={async () => retry()}
      refreshing={categoriesFeed.isRefreshing || shopsFeed.isRefreshing}
    >
      <YStack
        gap="$5"
        paddingBottom="$2"
        width="100%"
        backgroundColor={ui.background}
        testID="tab-home-commerce"
      >
        <PageSection bleed paddingTop={0}>
          <HomeHeroSlider slides={heroSlides} />
        </PageSection>

        {!loading && error ? (
          <PageSection>
            <Card>
              <YStack gap="$2">
                <Text fontWeight="600" color={ui.text}>Marketplace temporarily unavailable</Text>
                <Paragraph color={ui.textSecondary}>
                  {toUserFacingError(error, 'Some information could not be updated. You can still browse available sections.')}
                </Paragraph>
                <Button tone="outline" size="$3" alignSelf="flex-start" onPress={retry}>Try again</Button>
              </YStack>
            </Card>
          </PageSection>
        ) : null}

        {categoriesFeed.items.length > 0 || categoriesFeed.isLoading ? (
          <PageSection paddingTop="$2">
            <ShopByCategorySection
              categories={categoriesFeed.items}
              hasMore={categoriesFeed.hasMore}
              isLoading={categoriesFeed.isLoading}
              isLoadingMore={categoriesFeed.isLoadingMore}
              onLoadMore={categoriesFeed.loadMore}
            />
          </PageSection>
        ) : categoriesFeed.error ? (
          <PageSection>
            <CommerceSection title="Shop by category">
              <Paragraph color={ui.textSecondary}>Categories are temporarily unavailable.</Paragraph>
              <Button tone="outline" size="$3" alignSelf="flex-start" onPress={categoriesFeed.refresh}>Try again</Button>
            </CommerceSection>
          </PageSection>
        ) : null}

        {/* These return null when empty — do not wrap in PageSection or empty gaps stack. */}
        <IdleMount>
          <SaleEventBanner inset />
          <SaleEventsHomeStrip inset />
          <AvailableOffersCard
            title="Offers for you"
            maxItems={8}
            layout="row"
            bordered={false}
            inset
          />
          <ExpiringOffersHomeStrip inset />
          <RecentlyViewedRail inset />
          <ForYouHomeRail inset />
          <SponsoredListingsRail placement="commerce_home" limit={2} inset />
          <CartHomeStrip inset />
          <WishlistPriceDropHomeStrip inset />
          <SavedForLaterHomeStrip inset />
          <PendingReviewsHomeStrip inset />
          <CreateShopHomeStrip inset />
          <VendorSaleEventsHomeStrip inset />
          <VendorSlaHomeStrip inset />
          <VendorFulfillmentHomeStrip inset />
          <VendorIssuesHomeStrip inset />
          <VendorReviewsHomeStrip inset />
          <VendorInquiriesHomeStrip inset />
          <VendorSetupHomeStrip inset />
          <VendorLowStockHomeStrip inset />
          <VendorDraftListingsHomeStrip inset />
          <VendorPausedListingsHomeStrip inset />
          <BuyerListingInquiryHomeStrip inset />
          <PostPurchaseHomeStrip inset />
          <BuyerOrderAttentionStrip inset />
          <BuyerInTransitHomeStrip inset />
          <BuyerPendingPaymentHomeStrip inset />
          <FollowedShopDigestEntryCard inset />
          <FollowedShopsRail inset />
          <NearYouLocationChip />
          <NearbyShopsSection />
        </IdleMount>

        <InfiniteListingSection
          kind="physical"
          title="Physical goods"
          subtitle={statsAvailable ? `${formatCount(stats.physical_listings)} active listings` : 'Explore physical goods'}
          actionLabel="See more"
          actionHref={commerceRoutes.browse('physical')}
          inset
        />

        <InfiniteListingSection
          kind="digital"
          title="Instant delivery"
          subtitle={statsAvailable ? `${formatCount(stats.digital_listings)} active listings` : 'Explore digital goods'}
          actionLabel="See more"
          actionHref={commerceRoutes.browse('digital')}
          inset
        />

        <IdleMount>
          <InfiniteListingSection
            kind="featured"
            title="Recommended for you"
            subtitle="Ranked by your activity, location, and demand"
            actionLabel="See more"
            actionHref={commerceRoutes.browse('featured')}
            inset
          />

          <InfiniteListingSection
            kind="trending"
            title="Popular right now"
            actionLabel="See more"
            actionHref={commerceRoutes.browse('trending')}
            inset
          />

          {shopsFeed.items.length > 0 ? (
            <PageSection>
              <CommerceSection title="Shops to explore" actionLabel="See more" actionHref={commerceRoutes.shops}>
                <InfiniteHorizontalSection
                  hasMore={shopsFeed.hasMore}
                  isLoadingMore={shopsFeed.isLoadingMore}
                  onLoadMore={shopsFeed.loadMore}
                >
                  {shopsFeed.items.map((shop) => (
                    <ShopSpotlightCard key={shop.id} shop={shop} />
                  ))}
                </InfiniteHorizontalSection>
              </CommerceSection>
            </PageSection>
          ) : (
            <PageSection>
              <CommerceSection title="Shops to explore" actionLabel="See more" actionHref={commerceRoutes.shops}>
                {shopsFeed.isLoading ? (
                  <YStack alignItems="center" gap="$2" paddingVertical="$4">
                    <Spinner size="small" />
                    <Text color={ui.textSecondary}>Loading shops…</Text>
                  </YStack>
                ) : shopsFeed.error ? (
                  <YStack gap="$2" paddingVertical="$3">
                    <Paragraph color={ui.textSecondary}>Shops are temporarily unavailable.</Paragraph>
                    <Button tone="outline" size="$3" alignSelf="flex-start" onPress={shopsFeed.refresh}>Try again</Button>
                  </YStack>
                ) : (
                  <Paragraph color={ui.textSecondary} paddingVertical="$3">No shops to show yet.</Paragraph>
                )}
              </CommerceSection>
            </PageSection>
          )}

          <InfiniteListingSection
            kind="latest"
            title="New arrivals"
            actionLabel="See more"
            actionHref={commerceRoutes.browse('latest')}
            inset
          />
        </IdleMount>
        {canManageShops ? (
          <PageSection>
            <YStack
              width="100%"
              borderRadius={radius.surface}
              padding="$6"
              gap="$4"
              borderWidth={1}
              borderColor={ui.borderSubtle}
              overflow="hidden"
              position="relative"
              style={{
                backgroundColor: ui.roseSurface,
                ...(Platform.OS === 'web'
                  ? { background: `linear-gradient(135deg, ${ui.roseSurface} 0%, ${ui.surface} 100%)` }
                  : {}),
              }}
            >
              <YStack gap="$2" width="100%">
                <Text fontWeight="800" fontSize={20} color={ui.text} letterSpacing={-0.4}>
                  Ready to start selling?
                </Text>
                <Paragraph color={ui.textSecondary} fontSize={15} lineHeight={22}>
                  {statsAvailable ? `Join ${formatCount(stats.shops_with_listings)} sellers on ${BRAND_NAME}.` : `Join sellers on ${BRAND_NAME}.`} List your
                  products and reach shoppers across India.
                </Paragraph>
              </YStack>
              <XStack gap="$3" flexWrap="wrap">
                <AppLink href={commerceRoutes.createShop} asChild>
                  <Theme name={BRAND_THEME}>
                    <Button tone="primary" size="$4" borderRadius={999}>
                      Start selling
                    </Button>
                  </Theme>
                </AppLink>
                <AppLink href={commerceRoutes.shops} asChild>
                  <Button tone="outline" size="$4" borderRadius={999} backgroundColor={ui.surface}>
                    Browse shops
                  </Button>
                </AppLink>
              </XStack>
            </YStack>
          </PageSection>
        ) : null}
      </YStack>
    </FullWidthLayout>
  )
}

function formatCount(value: number) {
  return new Intl.NumberFormat('en-IN').format(value)
}
