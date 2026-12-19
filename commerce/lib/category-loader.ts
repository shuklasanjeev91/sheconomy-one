import type { LoaderProps } from 'one'

import {
  COMMERCE_PAGE_SIZE,
  fetchCategoryBySlug,
  fetchCategoryListingsPage,
  type CategorySummary,
  type ListingSummary,
} from '~/commerce/lib/commerce'
import {
  listingBrowseFiltersFromRouteParams,
  type ListingBrowseFilters,
} from '~/commerce/lib/filters'
import { BRAND_NAME } from '~/config/brand'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { writeAppCache } from '~/lib/cache/app-cache'
import { commerceRoutes } from '~/lib/routes'
import { pageSeo } from '~/lib/seo/seo-helpers'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import { primeSsrCommerceMoney } from '~/lib/currency/ssr-exchange-rates'
import { toUserFacingError } from '~/lib/errors/user-facing'

export type CategoryLoaderResult = {
  category: CategorySummary | null
  listings: ListingSummary[]
  hasMore: boolean
  filters: ListingBrowseFilters
  error: string | null
}

export function categoryListingsCacheKey(categoryId: string, filters: ListingBrowseFilters) {
  return `${CACHE_KEYS.categoryListings(categoryId)}:${JSON.stringify(filters)}`
}

export async function fetchCategoryPageData(
  slug: string,
  filters: ListingBrowseFilters = {},
): Promise<CategoryLoaderResult> {
  let category: CategorySummary | null = null
  let error: string | null = null
  try {
    ;({ data: category, error } = await fetchCategoryBySlug(slug))
  } catch (err) {
    return {
      category: null,
      listings: [],
      hasMore: false,
      filters,
      error: toUserFacingError(err, 'This category could not be loaded.'),
    }
  }
  if (error) {
    return { category: null, listings: [], hasMore: false, filters, error }
  }
  if (!category) {
    return { category: null, listings: [], hasMore: false, filters, error: null }
  }

  const page = await fetchCategoryListingsPage(category.category_id, 0, COMMERCE_PAGE_SIZE, filters)
  if (!page.error) {
    void writeAppCache(categoryListingsCacheKey(category.category_id, filters), {
      items: page.items,
      page: 0,
      hasMore: page.hasMore,
    })
  }
  return {
    category,
    listings: page.items,
    hasMore: page.hasMore,
    filters,
    error: page.error,
  }
}

function publishCategorySeo(result: CategoryLoaderResult, slug: string) {
  if (!result.category) {
    publishSsrPageSeo(null)
    return
  }
  const name = result.category.category || result.category.seo_name
  publishSsrPageSeo(
    pageSeo({
      title: name,
      description: `Shop ${name} from women-led businesses on ${BRAND_NAME}.`,
      image: result.category.category_image_url,
      canonicalPath: String(commerceRoutes.category(slug)),
    }),
  )
}

export async function categoryLoader({
  params,
  path,
  search,
}: LoaderProps<{ slug?: string }>): Promise<CategoryLoaderResult> {
  const slug = typeof params.slug === 'string' ? params.slug : params.slug?.[0]
  if (!slug) {
    return { category: null, listings: [], hasMore: false, filters: {}, error: 'Category not found' }
  }

  let filters: ListingBrowseFilters = {}
  const query = search ?? (typeof path === 'string' && path.includes('?') ? path.slice(path.indexOf('?') + 1) : '')
  if (query) {
    filters = listingBrowseFiltersFromRouteParams(Object.fromEntries(new URLSearchParams(query)))
  }

  try {
    const [result] = await Promise.all([fetchCategoryPageData(slug, filters), primeSsrCommerceMoney()])
    publishCategorySeo(result, slug)
    return result
  } catch (err) {
    return {
      category: null,
      listings: [],
      hasMore: false,
      filters,
      error: toUserFacingError(err, 'This category could not be loaded.'),
    }
  }
}
