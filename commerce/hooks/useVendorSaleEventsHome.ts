import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  fetchVendorSaleEventHomeCards,
  type VendorSaleEventHomeCard,
} from '~/commerce/lib/vendor-sale-events-home'
import { useVendorShops } from '~/hooks/useVendorShops'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'

export function useVendorSaleEventsHome(limit = 5) {
  const { primaryShopId, isLoading: shopsLoading } = useVendorShops()
  const [cards, setCards] = useState<VendorSaleEventHomeCard[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!primaryShopId) {
      setCards([])
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      const result = await fetchVendorSaleEventHomeCards(primaryShopId, limit)
      setCards(result.cards)
    } catch {
      // Keep the rail usable if the fetch throws.
    } finally {
      setLoading(false)
    }
  }, [limit, primaryShopId])

  useEffect(() => {
    if (shopsLoading) return
    void reload()
  }, [reload, shopsLoading])

  useAutoRefresh([INVALIDATION_TOPICS.commerceSaleEvents], () => {
    if (shopsLoading) return
    void reload()
  })

  return useMemo(
    () => ({
      cards,
      loading: shopsLoading || loading,
      hasCards: cards.length > 0,
      refresh: reload,
    }),
    [cards, loading, reload, shopsLoading],
  )
}

export type { VendorSaleEventHomeCard }
