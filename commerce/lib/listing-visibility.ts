import { supabase } from '~/lib/supabase/client'

export const ACTIVE_LISTING_STATUS = 'active' as const

/** Buyer-facing catalog rules — listing must be active and published. */
export const ACTIVE_LISTING_FILTER = {
  is_active: true,
  listing_status: ACTIVE_LISTING_STATUS,
} as const

/**
 * Shop must be active AND verified for its listings to appear in the storefront.
 * Applied as `.eq('shops.is_active', true).eq('shops.verified', true)` on queries
 * that join `shops!inner(...)`.
 * Test stores (`shop_metadata.is_test_store`) are excluded by RLS / RPCs; clients
 * should also skip them when metadata is already loaded.
 */
export const ACTIVE_SHOP_FILTER = {
  is_active: true,
  verified: true,
} as const

export type ListingVisibilityFields = {
  is_active?: boolean | null
  listing_status?: string | null
}

export function isTestStoreMetadata(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return false
  return (metadata as Record<string, unknown>).is_test_store === true
}

export function isShopStorefrontVisible(shop: {
  is_active?: boolean | null
  verified?: boolean | null
  shop_metadata?: unknown
} | null | undefined): boolean {
  if (!shop) return false
  return (
    shop.is_active === true &&
    shop.verified === true &&
    !isTestStoreMetadata(shop.shop_metadata)
  )
}

export function isListingStorefrontVisible(
  listing: ListingVisibilityFields | null | undefined,
): boolean {
  return listing?.is_active === true && listing?.listing_status === ACTIVE_LISTING_STATUS
}

/** Returns the subset of listing IDs that are visible on the storefront. */
export async function fetchActiveListingIdSet(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set()

  const { data, error } = await supabase
    .from('listings')
    .select('id, shops!inner(is_active, verified, shop_metadata)')
    .in('id', ids)
    .eq('is_active', ACTIVE_LISTING_FILTER.is_active)
    .eq('listing_status', ACTIVE_LISTING_FILTER.listing_status)
    .eq('shops.is_active', ACTIVE_SHOP_FILTER.is_active)
    .eq('shops.verified', ACTIVE_SHOP_FILTER.verified)

  // Fail open on query errors so checkout/cart never bounce empty after a transient RLS/network blip.
  if (error) return new Set(ids)
  if (!data?.length) return new Set()

  return new Set(
    data
      .filter((row) => {
        const shop = Array.isArray(row.shops) ? row.shops[0] : row.shops
        return !isTestStoreMetadata(
          shop && typeof shop === 'object' ? (shop as { shop_metadata?: unknown }).shop_metadata : null,
        )
      })
      .map((row) => row.id),
  )
}
