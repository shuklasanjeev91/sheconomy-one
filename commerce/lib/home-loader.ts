import { fetchHomeBootstrap } from '~/commerce/lib/commerce'
import type { HomeBootstrapData } from '~/commerce/lib/commerce'
import { seedHomeFeedCaches } from '~/lib/bootstrap/home-feed-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { peekAppCache, writeAppCache } from '~/lib/cache/app-cache'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { withDeadline } from '~/lib/async/with-deadline'

type HomePayload = { data: HomeBootstrapData | null; error: string | null }

/** Bound the bootstrap; retain last successful data instead of caching failures. */
export async function homeLoader(): Promise<HomePayload> {
  const cached = peekAppCache<HomePayload>(CACHE_KEYS.home)
  try {
    const { data, error, feedSeeds } = await withDeadline(fetchHomeBootstrap, 18_000)
    if (feedSeeds) seedHomeFeedCaches(feedSeeds)
    const payload: HomePayload = {
      data: error && cached?.data ? cached.data : data ?? cached?.data ?? null,
      error: error
        ? toUserFacingError(error, 'The marketplace is temporarily unavailable. Please try again.')
        : null,
    }
    if (payload.data && !payload.error) void writeAppCache(CACHE_KEYS.home, payload)
    return payload
  } catch (error) {
    return {
      data: cached?.data ?? null,
      error: toUserFacingError(error, 'The marketplace took too long to load. Please try again.'),
    }
  }
}
