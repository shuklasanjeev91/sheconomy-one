import { Platform } from 'react-native'

import { fetchHomeBootstrap } from '~/commerce/lib/commerce'
import { seedHomeFeedCaches } from '~/lib/bootstrap/home-feed-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { writeAppCache } from '~/lib/cache/app-cache'
import { toUserFacingError } from '~/lib/errors/user-facing'

const HOME_SSR_CACHE_TTL_MS = 20_000
const HOME_SSR_BUDGET_MS = 2_200
const HOME_SSR_CACHE_KEY = '__sheconomyHomeSsrCache'

type HomeLoaderPayload = {
  data: Awaited<ReturnType<typeof fetchHomeBootstrap>>['data']
  error: string | null
}

type HomeSsrCacheEntry = { at: number; result: HomeLoaderPayload }

function homeSsrCache(): { current?: HomeSsrCacheEntry } {
  const g = globalThis as typeof globalThis & {
    [HOME_SSR_CACHE_KEY]?: { current?: HomeSsrCacheEntry }
  }
  if (!g[HOME_SSR_CACHE_KEY]) g[HOME_SSR_CACHE_KEY] = {}
  return g[HOME_SSR_CACHE_KEY]!
}

async function loadHomePayload(): Promise<HomeLoaderPayload> {
  const { data, error, feedSeeds } = await fetchHomeBootstrap()
  if (feedSeeds) {
    seedHomeFeedCaches(feedSeeds)
  }
  const payload: HomeLoaderPayload = {
    data,
    error: error
      ? toUserFacingError(error, 'We couldn’t load shops right now. Please try again shortly.')
      : null,
  }
  void writeAppCache(CACHE_KEYS.home, payload)
  return payload
}

/** Fetch home bootstrap; persist for next cold start / offline paint. */
export async function homeLoader() {
  if (Platform.OS !== 'web') {
    return loadHomePayload()
  }

  const cached = homeSsrCache().current
  if (cached && Date.now() - cached.at < HOME_SSR_CACHE_TTL_MS && cached.result.data) {
    return cached.result
  }

  const pending = loadHomePayload()
  const timed = await Promise.race([
    pending,
    new Promise<HomeLoaderPayload>((resolve) => {
      setTimeout(() => resolve({ data: null, error: null }), HOME_SSR_BUDGET_MS)
    }),
  ])

  void pending
    .then((payload) => {
      if (payload.data) homeSsrCache().current = { at: Date.now(), result: payload }
    })
    .catch(() => {})

  if (timed.data) homeSsrCache().current = { at: Date.now(), result: timed }
  return timed
}
