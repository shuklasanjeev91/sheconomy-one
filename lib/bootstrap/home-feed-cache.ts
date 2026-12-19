import { writeAppCache } from '~/lib/cache/app-cache'
import { markFeedFresh } from '~/lib/cache/feed-freshness'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import type {
  CategorySummary,
  ListingSummary,
  PaginatedResult,
  ShopSummary,
} from '~/commerce/lib/commerce'

type FeedSnapshot<T> = {
  items: T[]
  page: number
  hasMore: boolean
}

function toSnapshot<T>(result: PaginatedResult<T>): FeedSnapshot<T> {
  return {
    items: result.items,
    page: 0,
    hasMore: result.hasMore,
  }
}

/** Write first-page home feeds so section hooks reuse bootstrap work. */
export function seedHomeFeedCaches(input: {
  shops: PaginatedResult<ShopSummary>
  physical: PaginatedResult<ListingSummary>
  digital: PaginatedResult<ListingSummary>
  trending: PaginatedResult<ListingSummary>
  categories: PaginatedResult<CategorySummary>
}): void {
  if (!input.shops.error) {
    void writeAppCache(CACHE_KEYS.shops, toSnapshot(input.shops))
  }
  if (!input.physical.error) {
    void writeAppCache(CACHE_KEYS.listingFeed('physical'), toSnapshot(input.physical))
  }
  if (!input.digital.error) {
    void writeAppCache(CACHE_KEYS.listingFeed('digital'), toSnapshot(input.digital))
  }
  if (!input.trending.error) {
    void writeAppCache(CACHE_KEYS.listingFeed('trending'), toSnapshot(input.trending))
  }
  if (!input.categories.error) {
    void writeAppCache(CACHE_KEYS.categories, toSnapshot(input.categories))
    // Stop useCategoriesFeed from re-running the cover crawl right after bootstrap.
    markFeedFresh(CACHE_KEYS.categories)
  }
  if (!input.shops.error && input.shops.items.length > 0) {
    markFeedFresh(CACHE_KEYS.shops)
  }
  if (!input.physical.error && input.physical.items.length > 0) {
    markFeedFresh(CACHE_KEYS.listingFeed('physical'))
  }
  if (!input.digital.error && input.digital.items.length > 0) {
    markFeedFresh(CACHE_KEYS.listingFeed('digital'))
  }
  if (!input.trending.error && input.trending.items.length > 0) {
    markFeedFresh(CACHE_KEYS.listingFeed('trending'))
  }
}
