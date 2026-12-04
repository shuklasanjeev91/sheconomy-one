import { createKeyedStatusStore } from '~/lib/create-keyed-status-store'
import { fetchGroupMembership } from '~/community/lib/groups'

export type GroupMembershipStatus = {
  isMember: boolean
  isPending: boolean
  role: string | null
}

const EMPTY: GroupMembershipStatus = {
  isMember: false,
  isPending: false,
  role: null,
}

const store = createKeyedStatusStore<GroupMembershipStatus>(EMPTY)

export const getGroupMembershipSnapshot = store.getSnapshot
export const hasGroupMembershipState = store.has
export const setGroupMembershipState = store.set
export const subscribeGroupMembershipState = store.subscribe
export const resetGroupMembershipStatusStore = store.reset

export async function ensureGroupMembershipState(
  viewerId: string | null | undefined,
  groupId: string | null | undefined,
  options?: { force?: boolean },
): Promise<GroupMembershipStatus> {
  return store.ensure(
    viewerId,
    groupId,
    (userId, entityId) => fetchGroupMembership(entityId, userId),
    options,
  )
}
