import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  buildIntroductionSentRevisitCards,
  fetchIntroductionSent,
  type IntroductionSentRevisitCard,
} from '~/community/lib/introductions'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'
import { useSupabase } from '~/providers/SupabaseProvider'

export function useIntroductionSentRevisit(limit = 4) {
  const { user, isLoading: authLoading } = useSupabase()
  const [cards, setCards] = useState<IntroductionSentRevisitCard[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!user?.id) {
      setCards([])
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      const result = await fetchIntroductionSent(user.id)
      setCards(buildIntroductionSentRevisitCards(result.items, limit))
    } catch {
      // Keep the rail usable if the fetch throws.
    } finally {
      setLoading(false)
    }
  }, [limit, user?.id])

  useEffect(() => {
    if (authLoading) return
    void reload()
  }, [authLoading, reload])

  useAutoRefresh([INVALIDATION_TOPICS.communityNetwork], () => {
    if (authLoading) return
    void reload()
  })

  return useMemo(
    () => ({
      cards,
      loading: authLoading || loading,
      hasCards: cards.length > 0,
      refresh: reload,
    }),
    [authLoading, cards, loading, reload],
  )
}

export type { IntroductionSentRevisitCard }
