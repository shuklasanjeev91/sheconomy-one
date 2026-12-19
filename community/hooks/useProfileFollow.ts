import { useCallback, useEffect, useState } from 'react'

import {
  ensureProfileFollowState,
  getProfileFollowSnapshot,
  hasProfileFollowState,
  resetProfileFollowStatusStore,
  setProfileFollowState,
  subscribeProfileFollowState,
  type ProfileFollowStatus,
} from '~/community/lib/profile-follow-status-store'
import {
  followProfile,
  fetchProfileFollowState,
  unfollowProfile,
} from '~/community/lib/profile-follows'
import { useSupabase } from '~/providers/SupabaseProvider'

const EMPTY: ProfileFollowStatus = { isFollowing: false, followId: null }

export function useProfileFollow(targetUserId?: string | null) {
  const { user, isLoading: authLoading } = useSupabase()
  const [state, setState] = useState<ProfileFollowStatus>(() =>
    getProfileFollowSnapshot(targetUserId),
  )
  const [isLoading, setIsLoading] = useState(() => !hasProfileFollowState(targetUserId))
  const [isToggling, setIsToggling] = useState(false)

  useEffect(() => {
    return subscribeProfileFollowState(targetUserId, () => {
      setState(getProfileFollowSnapshot(targetUserId))
    })
  }, [targetUserId])

  const load = useCallback(
    async (options?: { force?: boolean }) => {
      if (!targetUserId || !user || user.id === targetUserId) {
        if (!user) resetProfileFollowStatusStore()
        setState(EMPTY)
        setIsLoading(false)
        return
      }

      const soft = hasProfileFollowState(targetUserId) && !options?.force
      if (!soft) setIsLoading(true)
      try {
        const next = await ensureProfileFollowState(user.id, targetUserId, {
          force: options?.force,
        })
        setState(next)
      } catch {
        setState(EMPTY)
      } finally {
        setIsLoading(false)
      }
    },
    [targetUserId, user],
  )

  useEffect(() => {
    if (authLoading) return
    void load()
  }, [authLoading, load])

  const toggleFollow = useCallback(async () => {
    if (!user || !targetUserId) return { error: 'Sign in to follow' }
    if (user.id === targetUserId) return { error: 'Cannot follow yourself' }

    setIsToggling(true)
    const wasFollowing = state.isFollowing
    const result = wasFollowing
      ? await unfollowProfile(user.id, targetUserId)
      : await followProfile(user.id, targetUserId)
    setIsToggling(false)

    if (!result.error) {
      if (wasFollowing) {
        const next = EMPTY
        setProfileFollowState(targetUserId, next)
        setState(next)
      } else {
        const fetched = await fetchProfileFollowState(user.id, targetUserId)
        setProfileFollowState(targetUserId, fetched)
        setState(fetched)
      }
    }

    return result
  }, [state.isFollowing, targetUserId, user])

  return {
    user,
    isAuthenticated: !!user,
    isSelf: !!user && !!targetUserId && user.id === targetUserId,
    isFollowing: state.isFollowing,
    followId: state.followId,
    isLoading: authLoading || isLoading,
    isToggling,
    toggleFollow,
    reload: () => load({ force: true }),
  }
}
