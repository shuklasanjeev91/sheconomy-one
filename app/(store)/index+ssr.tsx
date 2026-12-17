import { useCallback, useEffect, useState } from 'react'
import { useLoader } from 'one'

import { toUserFacingError } from '~/lib/errors/user-facing'
import { peekAppCache } from '~/lib/cache/app-cache'
import { CACHE_KEYS } from '~/lib/bootstrap/cache-keys'
import { homeLoader, HomeScreen } from '~/commerce/screens/HomeScreen'

type HomeLoaderResult = Awaited<ReturnType<typeof homeLoader>>

/** Serve warm server cache when available; cold requests must not wait on marketplace APIs. */
export function loader(): HomeLoaderResult | null {
  const cached = peekAppCache<HomeLoaderResult>(CACHE_KEYS.home)
  return cached?.data ? cached : null
}

export default function StoreHomePage() {
  const cachedResult = useLoader(loader)
  const [result, setResult] = useState(cachedResult)
  const [loading, setLoading] = useState(!cachedResult?.data)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => {
    setLoading(true)
    setAttempt((value) => value + 1)
  }, [])

  useEffect(() => {
    let active = true
    void homeLoader().then(
      (nextResult) => {
        if (!active) return
        setResult((previous) => ({
          ...nextResult,
          data: nextResult.data ?? previous?.data ?? null,
        }))
        setLoading(false)
      },
      (error: unknown) => {
        if (!active) return
        setResult((previous) => ({
          data: previous?.data ?? null,
          error: toUserFacingError(error, 'The marketplace is temporarily unavailable. Please try again.'),
        }))
        setLoading(false)
      },
    )
    return () => {
      active = false
    }
  }, [attempt])

  return (
    <HomeScreen
      data={result?.data ?? null}
      error={result?.error ?? null}
      loading={loading}
      onRetry={retry}
    />
  )
}
