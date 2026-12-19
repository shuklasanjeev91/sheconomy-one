import { supabase } from '~/lib/supabase/client'

export async function fetchProfileFollowState(
  followerId: string,
  followingId: string,
): Promise<{ isFollowing: boolean; followId: string | null }> {
  // limit(1) keeps a stray duplicate row from erroring into a false "not following".
  const { data } = await supabase
    .from('follows')
    .select('id')
    .eq('follower_id', followerId)
    .eq('following_id', followingId)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle()

  return { isFollowing: !!data, followId: data?.id ?? null }
}

function isDuplicateFollowError(message: string | null | undefined): boolean {
  if (!message) return false
  const lower = message.toLowerCase()
  return lower.includes('duplicate') || lower.includes('unique') || lower.includes('23505')
}

/** Insert a follow row only — no connection side-effect. */
export async function followProfileOnly(
  followerId: string,
  followingId: string,
): Promise<{ error: string | null }> {
  if (!followerId || !followingId || followerId === followingId) {
    return { error: 'Invalid follow' }
  }

  const existing = await fetchProfileFollowState(followerId, followingId)
  if (existing.isFollowing) return { error: null }

  const { error } = await supabase.from('follows').insert({
    follower_id: followerId,
    following_id: followingId,
    status: 'active',
  })

  if (error && !isDuplicateFollowError(error.message)) {
    return { error: error.message ?? null }
  }

  void import('~/community/lib/profile-follow-status-store').then(
    async ({ setProfileFollowState }) => {
      const state = await fetchProfileFollowState(followerId, followingId)
      setProfileFollowState(followingId, state)
    },
  )

  return { error: null }
}

/**
 * Follow a profile. Also sends a connection request (or accepts theirs)
 * so Follow and Connect stay aligned in community.
 */
export async function followProfile(
  followerId: string,
  followingId: string,
): Promise<{ error: string | null }> {
  const result = await followProfileOnly(followerId, followingId)
  if (result.error) return result

  try {
    const { ensureConnectionWith } = await import('~/community/lib/follow-connect-link')
    await ensureConnectionWith(followerId, followingId)
  } catch {
    // Follow succeeded; connection sync is best-effort.
  }

  return { error: null }
}

export async function unfollowProfile(
  followerId: string,
  followingId: string,
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('following_id', followingId)

  if (!error) {
    void import('~/community/lib/profile-follow-status-store').then(({ setProfileFollowState }) => {
      setProfileFollowState(followingId, { isFollowing: false, followId: null })
    })
  }

  return { error: error?.message ?? null }
}
