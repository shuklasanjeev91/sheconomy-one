import { useCallback, useEffect, useRef, useState } from 'react'

import {
  fetchShopDetail,
  type ShopDetail,
  type ShopLoaderResult,
} from '~/commerce/lib/shop-loader'
import { shopSlugMatches } from '~/commerce/lib/seo-urls'
import { toUserFacingError } from '~/lib/errors/user-facing'

export type { ShopAddress, ShopOwnerProfile } from '~/commerce/lib/shop-location'
export type { ShopDetail } from '~/commerce/lib/shop-loader'

type UseShopOptions = {
  /**
   * Parent route loader is still in flight — wait instead of starting a second
   * fetch (avoids double network + spinner thrash on native shop routes).
   */
  awaitingInitial?: boolean
}

export function useShop(
  shopRef?: string,
  initial?: ShopLoaderResult | null,
  options: UseShopOptions = {},
) {
  const { awaitingInitial = false } = options
  const matchedInitial =
    Boolean(shopRef) &&
    Boolean(initial?.data) &&
    shopSlugMatches(initial!.data!, shopRef!)
  const hasInitial = matchedInitial && Boolean(initial?.data || initial?.error)
  const [shop, setShop] = useState<ShopDetail | null>(
    matchedInitial ? (initial?.data ?? null) : null,
  )
  const [isLoading, setIsLoading] = useState(!hasInitial && Boolean(shopRef))
  const [error, setError] = useState<string | null>(
    matchedInitial ? (initial?.error ?? null) : null,
  )
  const requestGen = useRef(0)

  const load = useCallback(async () => {
    if (!shopRef) {
      setShop(null)
      setIsLoading(false)
      setError(null)
      return
    }

    const gen = ++requestGen.current
    setIsLoading(true)
    setError(null)
    try {
      const result = await fetchShopDetail(shopRef)
      if (requestGen.current !== gen) return
      setShop((previous) => result.data ?? (previous && shopSlugMatches(previous, shopRef) ? previous : null))
      setError(result.error)
    } catch (requestError) {
      if (requestGen.current === gen) setError(toUserFacingError(requestError, 'Please try loading the shop again.'))
    } finally {
      if (requestGen.current === gen) setIsLoading(false)
    }
  }, [shopRef])

  useEffect(() => {
    // Soft-nav: only apply loader payload when it belongs to this shop slug.
    if (matchedInitial && (initial?.data || initial?.error)) {
      setShop(initial.data)
      setError(initial.error)
      setIsLoading(false)
      return
    }

    if (awaitingInitial) {
      setIsLoading(true)
      return
    }

    let cancelled = false
    void load().then(() => {
      if (cancelled) return
    })
    return () => {
      cancelled = true
      requestGen.current += 1
    }
  }, [load, matchedInitial, initial?.data, initial?.error, awaitingInitial])

  return { shop, isLoading, error, refresh: load }
}
