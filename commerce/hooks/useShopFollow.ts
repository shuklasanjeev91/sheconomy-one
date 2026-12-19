import { useCallback, useEffect, useState } from 'react'

import {
  ensureShopFollowState,
  getShopFollowSnapshot,
  hasShopFollowState,
  resetShopFollowStatusStore,
  setShopFollowState,
  subscribeShopFollowState,
  type ShopFollowStatus,
} from '~/commerce/lib/shop-follow-status-store'
import { followShop, unfollowShop } from '~/commerce/lib/shop-follows'
import { useSupabase } from '~/providers/SupabaseProvider'

const EMPTY: ShopFollowStatus = { isFollowing: false, error: null }

export function useShopFollow(shopId?: string | null) {
  const { user, isLoading: authLoading } = useSupabase()
  const userId = user?.id ?? null
  const [state, setState] = useState<ShopFollowStatus>(() => getShopFollowSnapshot(shopId))
  const [isLoading, setIsLoading] = useState(() => !hasShopFollowState(shopId))
  const [isToggling, setIsToggling] = useState(false)

  useEffect(() => {
    return subscribeShopFollowState(shopId, () => {
      setState(getShopFollowSnapshot(shopId))
    })
  }, [shopId])

  const reload = useCallback(
    async (options?: { force?: boolean; showLoading?: boolean }) => {
      if (!shopId || !userId) {
        if (!userId) resetShopFollowStatusStore()
        setState(EMPTY)
        setIsLoading(false)
        return
      }

      const soft = hasShopFollowState(shopId) && !options?.force
      if (!soft && options?.showLoading !== false) setIsLoading(true)
      try {
        const next = await ensureShopFollowState(userId, shopId, { force: options?.force })
        setState(next)
      } catch {
        setState(EMPTY)
      } finally {
        setIsLoading(false)
      }
    },
    [shopId, userId],
  )

  useEffect(() => {
    if (authLoading) return
    void reload()
  }, [authLoading, reload])

  const toggleFollow = useCallback(async () => {
    if (!userId || !shopId) return { error: 'Sign in to follow shops' }

    setIsToggling(true)
    const wasFollowing = state.isFollowing
    // Optimistic flip so every sibling card updates immediately.
    setShopFollowState(shopId, { isFollowing: !wasFollowing, error: null })

    try {
      const result = wasFollowing
        ? await unfollowShop(userId, shopId)
        : await followShop(userId, shopId)

      if (result.error) {
        setShopFollowState(shopId, { isFollowing: wasFollowing, error: result.error })
        return result
      }

      await reload({ force: true, showLoading: false })
      return result
    } catch {
      setShopFollowState(shopId, { isFollowing: wasFollowing, error: 'Could not update follow' })
      return { error: 'Could not update follow' }
    } finally {
      setIsToggling(false)
    }
  }, [reload, shopId, state.isFollowing, userId])

  return {
    user,
    isAuthenticated: !!userId,
    isFollowing: state.isFollowing,
    isLoading: authLoading || isLoading,
    isToggling,
    error: state.error,
    toggleFollow,
    reload: () => reload({ force: true }),
  }
}
