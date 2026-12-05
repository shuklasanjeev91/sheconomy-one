import { fetchHomeBootstrap } from '~/commerce/lib/commerce'
import { seedHomeFeedCaches } from '~/lib/bootstrap/home-feed-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { writeAppCache } from '~/lib/cache/app-cache'
import { toUserFacingError } from '~/lib/errors/user-facing'

/** Always fetch fresh home bootstrap; persist for next cold start / offline paint. */
export async function homeLoader() {
  const { data, error, feedSeeds } = await fetchHomeBootstrap()
  if (feedSeeds) {
    seedHomeFeedCaches(feedSeeds)
  }
  const payload = {
    data,
    error: error
      ? toUserFacingError(error, 'We couldn’t load shops right now. Please try again shortly.')
      : null,
  }
  void writeAppCache(CACHE_KEYS.home, payload)
  return payload
}
