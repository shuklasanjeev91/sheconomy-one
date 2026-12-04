import { createKeyedStatusStore } from '~/lib/create-keyed-status-store'
import { fetchProfileFollowState } from '~/community/lib/profile-follows'

export type ProfileFollowStatus = {
  isFollowing: boolean
  followId: string | null
}

const EMPTY: ProfileFollowStatus = { isFollowing: false, followId: null }

const store = createKeyedStatusStore<ProfileFollowStatus>(EMPTY)

export const getProfileFollowSnapshot = store.getSnapshot
export const hasProfileFollowState = store.has
export const setProfileFollowState = store.set
export const subscribeProfileFollowState = store.subscribe
export const resetProfileFollowStatusStore = store.reset

export async function ensureProfileFollowState(
  viewerId: string | null | undefined,
  targetUserId: string | null | undefined,
  options?: { force?: boolean },
): Promise<ProfileFollowStatus> {
  if (!targetUserId) return EMPTY
  if (viewerId && viewerId === targetUserId) {
    store.set(targetUserId, EMPTY)
    return EMPTY
  }
  return store.ensure(viewerId, targetUserId, fetchProfileFollowState, options)
}
