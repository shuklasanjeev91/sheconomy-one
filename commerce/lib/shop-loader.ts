import type { LoaderProps } from 'one'
import { withDeadline } from '~/lib/async/with-deadline'
import { toUserFacingError } from '~/lib/errors/user-facing'

import { isTestStoreMetadata } from '~/commerce/lib/listing-visibility'
import { isUuid, shopSlugMatches, slugifyTitle } from '~/commerce/lib/seo-urls'
import {
  normalizeShopAddress,
  type ShopAddress,
  type ShopOwnerProfile,
} from '~/commerce/lib/shop-location'
import { supabase } from '~/lib/supabase'
import type { Tables } from '~/lib/supabase'
import { BRAND_NAME } from '~/config/brand'
import { commerceRoutes } from '~/lib/routes'
import { pageSeo, plainSnippet } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'

export type ShopDetail = Pick<
  Tables<'shops'>,
  | 'id'
  | 'shop_name'
  | 'shop_description'
  | 'logo_url'
  | 'shop_email'
  | 'shop_phone_number'
  | 'shop_currency'
  | 'average_rating'
  | 'total_reviews'
  | 'verified'
  | 'is_active'
  | 'user_id'
  | 'slug'
  | 'website_url'
  | 'created_at'
  | 'shop_metadata'
> & {
  owner: ShopOwnerProfile | null
  address: ShopAddress | null
}

export const SHOP_DETAIL_SELECT = `
  id,
  shop_name,
  shop_description,
  logo_url,
  shop_email,
  shop_phone_number,
  shop_currency,
  average_rating,
  total_reviews,
  verified,
  is_active,
  user_id,
  slug,
  website_url,
  created_at,
  shop_metadata,
  shop_addresses(city, state, country, postal_code)
`

const OWNER_SELECT =
  'id, full_name, username, avatar_url, headline, location, is_verified, blue_verified'

type ShopRow = Omit<ShopDetail, 'owner' | 'address'> & {
  shop_addresses?: unknown
}

async function loadShopOwner(userId: string): Promise<ShopOwnerProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(OWNER_SELECT)
    .eq('id', userId)
    .maybeSingle()

  if (error || !data) return null
  return data
}

function mapShopRow(row: ShopRow): ShopDetail {
  const { shop_addresses, ...shop } = row
  return {
    ...shop,
    owner: null,
    address: normalizeShopAddress(shop_addresses),
  }
}

export type ShopLoaderResult = {
  data: ShopDetail | null
  error: string | null
}

async function fetchShopDetailInternal(shopRef: string): Promise<ShopLoaderResult> {
  let shopResult = isUuid(shopRef)
    ? await supabase.from('shops').select(SHOP_DETAIL_SELECT).eq('id', shopRef).maybeSingle()
    : await supabase.from('shops').select(SHOP_DETAIL_SELECT).eq('slug', shopRef).maybeSingle()

  if (!shopResult.error && !shopResult.data && !isUuid(shopRef)) {
    const slugGuess = shopRef.replace(/-/g, ' ')
    shopResult = await supabase
      .from('shops')
      .select(SHOP_DETAIL_SELECT)
      .ilike('shop_name', slugGuess)
      .maybeSingle()
  }

  if (!shopResult.error && !shopResult.data && !isUuid(shopRef)) {
    const { data: activeShops } = await supabase
      .from('shops')
      .select(SHOP_DETAIL_SELECT)
      .eq('is_active', true)
      .limit(250)

    const matched =
      activeShops?.find((row) => shopSlugMatches(row, shopRef)) ??
      activeShops?.find((row) => slugifyTitle(row.shop_name) === shopRef.toLowerCase()) ??
      null

    if (matched) {
      shopResult = { data: matched, error: null }
    }
  }

  if (shopResult.error || !shopResult.data) {
    return { data: null, error: shopResult.error ? toUserFacingError(shopResult.error, 'This shop is temporarily unavailable.') : 'Shop not found' }
  }

  const mappedShop = mapShopRow(shopResult.data as ShopRow)

  // Test stores stay private. If RLS returned the row, the viewer is owner/team/admin.
  // Guests never get the row once public shop policies exclude is_test_store.
  if (isTestStoreMetadata(mappedShop.shop_metadata)) {
    const { data: sessionData } = await supabase.auth.getSession()
    if (!sessionData.session?.user?.id) {
      return { data: null, error: 'Shop not found' }
    }
  }

  // Owner profile is optional. Do not block the storefront on a restricted or slow lookup.
  const owner = await withDeadline(() => loadShopOwner(mappedShop.user_id), 2_500).catch(() => null)

  return {
    data: {
      ...mappedShop,
      owner,
    },
    error: null,
  }
}

export async function fetchShopDetail(shopRef: string): Promise<ShopLoaderResult> {
  try {
    return await withDeadline(() => fetchShopDetailInternal(shopRef))
  } catch (error) {
    return { data: null, error: toUserFacingError(error, 'This shop could not be loaded. Please try again.') }
  }
}

export async function shopLoader({
  params,
}: LoaderProps<{ slug?: string }>): Promise<ShopLoaderResult> {
  const slug = typeof params.slug === 'string' ? params.slug : params.slug?.[0]
  if (!slug) return { data: null, error: 'Shop not found' }
  const result = await fetchShopDetail(slug)
  if (result.data) {
    publishSsrPageSeo(
      pageSeo({
        title: result.data.shop_name,
        description:
          plainSnippet(result.data.shop_description) ||
          `Shop ${result.data.shop_name} on ${BRAND_NAME} — browse products from this women-led business.`,
        image: result.data.logo_url ?? null,
        canonicalPath: String(commerceRoutes.shop(result.data.slug ?? slug)),
      }),
    )
  } else {
    publishSsrPageSeo(null)
  }
  return result
}
