import { lazy, Suspense, useMemo } from 'react'
import { Platform } from 'react-native'
import { AppLink } from '~/components/navigation/AppLink'

import { CommerceSection } from '~/commerce/components/CommerceSection'
import { HomeHeroSlider, buildHomeHeroSlides } from '~/commerce/components/HomeHeroSlider'
import { InfiniteHorizontalSection } from '~/commerce/components/InfiniteHorizontalSection'
import { ShopByCategorySection } from '~/commerce/components/ShopByCategorySection'
import { InfiniteListingSection } from '~/commerce/components/InfiniteListingSection'
import { ShopSpotlightCard } from '~/commerce/components/ShopSpotlightCard'
import {
  Button,
  Icons,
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
import { BRAND_THEME, radius } from '~/config/tokens'
import { useAppUi } from '~/lib/theme/useAppUi'
import { useCategoriesFeed } from '~/commerce/hooks/useCategoriesFeed'
import { useShopsFeed } from '~/commerce/hooks/useShopsFeed'
import { useAppLayout } from '~/hooks/useAppLayout'

const HomePersonalizationRails = lazy(() =>
  import('~/commerce/components/HomePersonalizationRails').then((m) => ({
    default: m.HomePersonalizationRails,
  })),
)
import {
  type CommerceStats,
  type HomeBootstrapData,
  type HomeHeroImageSet,
} from '~/commerce/lib/commerce'
import { commerceRoutes, routes } from '~/lib/routes'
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
 * Web is SSR (`index+ssr`); native uses `useNativeLoader`. Listing/shop/category stay +ssr for OG.
 *
 * Never swaps the home return for `public/splash.png` / a brand splash.
 * Paint the home shell immediately; sections fill in as feeds resolve.
 */
export function HomeScreen({ data, error, loading = false }: HomeScreenProps) {
  const ui = useAppUi()
  const { isDesktop } = useAppLayout()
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
  // Categories are the critical above-fold feed; shops wait until categories settle.
  const categoriesFeed = useCategoriesFeed(true, data?.categories)
  const shopsFeed = useShopsFeed(true)

  const stats = data?.stats ?? EMPTY_STATS
  // Cached native home payloads may predate categories/products hero fields.
  const heroImages = {
    ...EMPTY_HERO_IMAGES,
    ...(data?.heroImages ?? null),
  }
  // Static LCP on web immediately (even while loading); app CTAs only on desktop.
  const heroSlides = buildHomeHeroSlides(stats, {
    includeSellerSlide: canManageShops,
    includeAppSlide: Platform.OS === 'web' && isDesktop,
    images: heroImages,
  })
  // Soft-fail notice only after load finished with nothing usable — never a blank root.
  const softFailNotice =
    !loading && error
      ? toUserFacingError(error, 'Some marketplace sections are taking longer than usual.')
      : !loading &&
          !data &&
          !categoriesFeed.isLoading &&
          categoriesFeed.items.length === 0
        ? 'Some marketplace sections are taking longer than usual.'
        : null
  const secondaryIdleMs = Platform.OS === 'web' ? 80 : 80
  const gridsIdleMs = Platform.OS === 'web' ? 160 : 120

  return (
    <FullWidthLayout
      scroll
      onRefresh={async () => {
        categoriesFeed.refresh()
        shopsFeed.refresh()
      }}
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

        {softFailNotice ? (
          <PageSection paddingTop="$2">
            <XStack
              gap="$2"
              alignItems="center"
              paddingHorizontal="$3"
              paddingVertical="$2.5"
              borderRadius={radius.card}
              backgroundColor={ui.roseSurface}
              borderWidth={1}
              borderColor={ui.borderSubtle}
            >
              <Icons.AlertCircle size={16} color={ui.brand} />
              <Paragraph flex={1} color={ui.textSecondary} fontSize={13} lineHeight={18}>
                {softFailNotice}
              </Paragraph>
              <AppLink href={routes.home} asChild>
                <Button tone="outline" size="$3" borderRadius={999}>
                  Refresh
                </Button>
              </AppLink>
            </XStack>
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
        ) : null}

        <IdleMount timeoutMs={secondaryIdleMs}>
          <Suspense fallback={null}>
            <HomePersonalizationRails />
          </Suspense>
        </IdleMount>

        <IdleMount timeoutMs={gridsIdleMs}>
          <InfiniteListingSection
            kind="physical"
            title="Physical goods"
            subtitle={`${formatCount(stats.physical_listings)} active listings`}
            actionLabel="See more"
            actionHref={commerceRoutes.browse('physical')}
            inset
          />

          <InfiniteListingSection
            kind="digital"
            title="Instant delivery"
            subtitle={`${formatCount(stats.digital_listings)} active listings`}
            actionLabel="See more"
            actionHref={commerceRoutes.browse('digital')}
            inset
          />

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
          ) : shopsFeed.isLoading && shopsFeed.items.length === 0 ? (
            <PageSection>
              <Spinner size="small" />
            </PageSection>
          ) : null}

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
                  {stats.shops_with_listings > 0
                    ? `Join ${formatCount(stats.shops_with_listings)} sellers on ${BRAND_NAME}. List your products and reach shoppers across India.`
                    : `Start selling on ${BRAND_NAME}. List your products and reach shoppers across India.`}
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
