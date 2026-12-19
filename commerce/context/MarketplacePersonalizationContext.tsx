import {
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { Platform } from 'react-native'
import { usePathname } from 'one'

import { useCart } from '~/commerce/hooks/useCart'
import { scheduleIdle } from '~/lib/schedule-idle'
import { useFavorites } from '~/commerce/hooks/useFavorites'
import { useUserGeo } from '~/commerce/hooks/useUserGeo'
import {
  fetchMarketplaceDemandSignals,
  resolveListingBadge,
  scoreListing,
  personalizeListings,
  type EnrichedListingSummary,
  type ListingBadge,
  type MarketplaceSignals,
} from '~/commerce/lib/marketplace-personalization'
import { useProfile } from '~/hooks/useProfile'
import { useQueryParam } from '~/hooks/useQueryParams'
import { useOptionalRegionPreferences } from '~/lib/locale'
import { createSharedContext } from '~/lib/react/shared-context'

type MarketplacePersonalizationValue = {
  signals: MarketplaceSignals
  isReady: boolean
  getBadge: (listing: EnrichedListingSummary) => ListingBadge | null
  scoreListing: (listing: EnrichedListingSummary) => number
  personalizeListings: <T extends EnrichedListingSummary>(
    listings: T[],
    options?: { sort?: boolean },
  ) => T[]
}

const MarketplacePersonalizationContext =
  createSharedContext<MarketplacePersonalizationValue | null>(
    '__sheconomyMarketplacePersonalizationContext',
    null,
  )

const FALLBACK_PERSONALIZATION: MarketplacePersonalizationValue = {
  signals: {
    userGeo: {},
    searchQuery: '',
    cartListingIds: new Set(),
    favoriteListingIds: new Set(),
    trendingIds: new Set(),
    bestsellerRank: new Map(),
    orderCounts: new Map(),
    interests: [],
    memberIntents: [],
  },
  isReady: false,
  getBadge: () => null,
  scoreListing: () => 0,
  personalizeListings: (listings) => listings,
}

function readSearchQuery(pathname: string, qParam: string | null) {
  if (pathname !== '/search') return ''
  return qParam?.trim() ?? ''
}

export function MarketplacePersonalizationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const searchQuery = useQueryParam('q')
  const { profile } = useProfile()
  const userGeo = useUserGeo(profile?.location)
  const region = useOptionalRegionPreferences()
  const { items: cartItems } = useCart()
  const { favoriteIds } = useFavorites()

  const [trendingIds, setTrendingIds] = useState<ReadonlySet<string>>(new Set())
  const [bestsellerRank, setBestsellerRank] = useState<ReadonlyMap<string, number>>(new Map())
  const [orderCounts, setOrderCounts] = useState<ReadonlyMap<string, number>>(new Map())
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    let active = true
    // Defer demand RPCs so they don't compete with home LCP / category covers.
    const cancel = scheduleIdle(() => {
      void fetchMarketplaceDemandSignals().then((result) => {
        if (!active) return
        setTrendingIds(result.trendingIds)
        setBestsellerRank(result.bestsellerRank)
        setOrderCounts(result.orderCounts)
        setIsReady(true)
      })
    }, Platform.OS === 'web' ? 1600 : 400)

    return () => {
      active = false
      cancel()
    }
  }, [])

  const cartListingKey = cartItems.map((item) => item.listing_id).join('|')
  const favoriteListingKey = favoriteIds.join('|')

  const signals = useMemo<MarketplaceSignals>(
    () => ({
      userGeo: {
        ...userGeo,
        country: region?.countryCode ?? userGeo.country,
      },
      searchQuery: readSearchQuery(pathname, searchQuery),
      cartListingIds: new Set(cartListingKey ? cartListingKey.split('|') : []),
      favoriteListingIds: new Set(favoriteListingKey ? favoriteListingKey.split('|') : []),
      trendingIds,
      bestsellerRank,
      orderCounts,
      interests: profile?.interests ?? [],
      memberIntents: profile?.member_intents ?? [],
    }),
    [
      userGeo,
      region?.countryCode,
      pathname,
      searchQuery,
      cartListingKey,
      favoriteListingKey,
      trendingIds,
      bestsellerRank,
      orderCounts,
      profile?.interests,
      profile?.member_intents,
    ],
  )

  const value = useMemo<MarketplacePersonalizationValue>(
    () => ({
      signals,
      isReady,
      getBadge: (listing) => resolveListingBadge(listing, signals),
      scoreListing: (listing) => scoreListing(listing, signals),
      personalizeListings: (listings, options) =>
        personalizeListings(listings, signals, options),
    }),
    [signals, isReady],
  )

  return (
    <MarketplacePersonalizationContext.Provider value={value}>
      {children}
    </MarketplacePersonalizationContext.Provider>
  )
}

export function useMarketplacePersonalization() {
  return useContext(MarketplacePersonalizationContext) ?? FALLBACK_PERSONALIZATION
}

export function useOptionalMarketplacePersonalization() {
  return useContext(MarketplacePersonalizationContext)
}