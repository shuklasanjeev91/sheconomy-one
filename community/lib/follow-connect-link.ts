/**
 * Keep community Follow and Connect in sync:
 * - Following someone also sends a connection request (or accepts theirs).
 * - Sending / accepting a connection also follows them.
 *
 * Unfollow / disconnect stay independent (user did not ask to couple removals).
 */

import {
  fetchProfileFollowState,
  followProfileOnly,
} from '~/community/lib/profile-follows'
import {
  fetchConnectionState,
  respondToConnection,
  sendConnectionRequestOnly,
} from '~/community/lib/network'

/** Ensure viewer follows target (no connection side-effect). */
export async function ensureFollowing(
  viewerId: string,
  targetUserId: string,
): Promise<{ error: string | null }> {
  if (!viewerId || !targetUserId || viewerId === targetUserId) return { error: null }
  const state = await fetchProfileFollowState(viewerId, targetUserId)
  if (state.isFollowing) return { error: null }
  return followProfileOnly(viewerId, targetUserId)
}

/**
 * Ensure an outgoing connection exists toward target:
 * - none → send pending request
 * - pending_received → accept
 * - already pending_sent / connected → no-op
 */
export async function ensureConnectionWith(
  viewerId: string,
  targetUserId: string,
): Promise<{ error: string | null }> {
  if (!viewerId || !targetUserId || viewerId === targetUserId) return { error: null }

  const state = await fetchConnectionState(viewerId, targetUserId)
  if (state.status === 'connected' || state.status === 'pending_sent' || state.status === 'self') {
    return { error: null }
  }
  if (state.status === 'pending_received' && state.connectionId) {
    return respondToConnection(state.connectionId, 'accepted')
  }
  const result = await sendConnectionRequestOnly(viewerId, targetUserId)
  return { error: result.error }
}
