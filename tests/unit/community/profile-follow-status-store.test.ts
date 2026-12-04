import { beforeEach, describe, expect, it, vi } from 'vitest'

const fetchProfileFollowState = vi.fn()

vi.mock('~/community/lib/profile-follows', () => ({
  fetchProfileFollowState: (...args: unknown[]) => fetchProfileFollowState(...args),
}))

describe('profile-follow-status-store', () => {
  beforeEach(() => {
    vi.resetModules()
    fetchProfileFollowState.mockReset()
  })

  it('keeps sibling subscribers aligned after setProfileFollowState', async () => {
    const store = await import('~/community/lib/profile-follow-status-store')
    const seenA: boolean[] = []
    const seenB: boolean[] = []

    const unsubA = store.subscribeProfileFollowState('user-1', () => {
      seenA.push(store.getProfileFollowSnapshot('user-1').isFollowing)
    })
    const unsubB = store.subscribeProfileFollowState('user-1', () => {
      seenB.push(store.getProfileFollowSnapshot('user-1').isFollowing)
    })

    store.setProfileFollowState('user-1', { isFollowing: true, followId: 'f1' })

    expect(seenA.at(-1)).toBe(true)
    expect(seenB.at(-1)).toBe(true)

    unsubA()
    unsubB()
  })

  it('coalesces parallel ensureProfileFollowState calls', async () => {
    let resolveFetch!: (value: { isFollowing: boolean; followId: string | null }) => void
    fetchProfileFollowState.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve
      }),
    )

    const store = await import('~/community/lib/profile-follow-status-store')
    const a = store.ensureProfileFollowState('viewer', 'user-2')
    const b = store.ensureProfileFollowState('viewer', 'user-2')

    expect(fetchProfileFollowState).toHaveBeenCalledTimes(1)
    resolveFetch({ isFollowing: true, followId: 'f2' })

    await expect(a).resolves.toEqual({ isFollowing: true, followId: 'f2' })
    await expect(b).resolves.toEqual({ isFollowing: true, followId: 'f2' })
  })
})
