import { useCallback, useEffect, useState } from 'react'

import {
  ensureGroupMembershipState,
  getGroupMembershipSnapshot,
  hasGroupMembershipState,
  resetGroupMembershipStatusStore,
  setGroupMembershipState,
  subscribeGroupMembershipState,
  type GroupMembershipStatus,
} from '~/community/lib/group-membership-status-store'
import { joinGroup, leaveGroup } from '~/community/lib/groups'
import { useSupabase } from '~/providers/SupabaseProvider'

const EMPTY: GroupMembershipStatus = {
  isMember: false,
  isPending: false,
  role: null,
}

/** Join / request-to-join state for a group, usable outside the group screen. */
export function useGroupMembership(groupId?: string | null, groupType?: string | null) {
  const { user, isLoading: authLoading } = useSupabase()
  const [state, setState] = useState<GroupMembershipStatus>(() =>
    getGroupMembershipSnapshot(groupId),
  )
  const [isLoading, setIsLoading] = useState(() => !hasGroupMembershipState(groupId))
  const [isToggling, setIsToggling] = useState(false)

  useEffect(() => {
    return subscribeGroupMembershipState(groupId, () => {
      setState(getGroupMembershipSnapshot(groupId))
    })
  }, [groupId])

  const load = useCallback(
    async (options?: { force?: boolean }): Promise<GroupMembershipStatus> => {
      if (!user || !groupId) {
        if (!user) resetGroupMembershipStatusStore()
        setState(EMPTY)
        setIsLoading(false)
        return EMPTY
      }

      const soft = hasGroupMembershipState(groupId) && !options?.force
      if (!soft) setIsLoading(true)
      try {
        const next = await ensureGroupMembershipState(user.id, groupId, {
          force: options?.force,
        })
        setState(next)
        return next
      } catch {
        setState(EMPTY)
        return EMPTY
      } finally {
        setIsLoading(false)
      }
    },
    [groupId, user],
  )

  useEffect(() => {
    if (authLoading) return
    void load()
  }, [authLoading, load])

  const join = useCallback(async () => {
    if (!user || !groupId) return { error: 'Sign in to join groups' }
    setIsToggling(true)
    const result = await joinGroup(groupId, user.id, groupType ?? 'public')
    if (!result.error) {
      const next: GroupMembershipStatus = result.pending
        ? { isMember: false, isPending: true, role: null }
        : { isMember: true, isPending: false, role: 'member' }
      setGroupMembershipState(groupId, next)
      setState(next)
    }
    setIsToggling(false)
    return result
  }, [groupId, groupType, user])

  const leave = useCallback(async () => {
    if (!user || !groupId) return { error: 'Sign in to manage groups' }
    setIsToggling(true)
    const result = await leaveGroup(groupId, user.id)
    if (!result.error) {
      setGroupMembershipState(groupId, EMPTY)
      setState(EMPTY)
    }
    setIsToggling(false)
    return result
  }, [groupId, user])

  const refresh = useCallback(() => load({ force: true }), [load])

  return {
    isAuthenticated: !!user,
    isMember: state.isMember,
    isPending: state.isPending,
    role: state.role,
    isLoading: authLoading || isLoading,
    isToggling,
    join,
    leave,
    refresh,
  }
}
