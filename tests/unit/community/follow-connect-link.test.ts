import { beforeEach, describe, expect, it, vi } from 'vitest'

const fetchProfileFollowState = vi.fn()
const followProfileOnly = vi.fn()
const fetchConnectionState = vi.fn()
const respondToConnection = vi.fn()
const sendConnectionRequestOnly = vi.fn()

vi.mock('~/community/lib/profile-follows', () => ({
  fetchProfileFollowState: (...args: unknown[]) => fetchProfileFollowState(...args),
  followProfileOnly: (...args: unknown[]) => followProfileOnly(...args),
}))

vi.mock('~/community/lib/network', () => ({
  fetchConnectionState: (...args: unknown[]) => fetchConnectionState(...args),
  respondToConnection: (...args: unknown[]) => respondToConnection(...args),
  sendConnectionRequestOnly: (...args: unknown[]) => sendConnectionRequestOnly(...args),
}))

describe('follow-connect-link', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('ensureFollowing no-ops when already following', async () => {
    fetchProfileFollowState.mockResolvedValue({ isFollowing: true, followId: 'f1' })
    const { ensureFollowing } = await import('~/community/lib/follow-connect-link')
    await expect(ensureFollowing('a', 'b')).resolves.toEqual({ error: null })
    expect(followProfileOnly).not.toHaveBeenCalled()
  })

  it('ensureFollowing inserts when not following', async () => {
    fetchProfileFollowState.mockResolvedValue({ isFollowing: false, followId: null })
    followProfileOnly.mockResolvedValue({ error: null })
    const { ensureFollowing } = await import('~/community/lib/follow-connect-link')
    await ensureFollowing('a', 'b')
    expect(followProfileOnly).toHaveBeenCalledWith('a', 'b')
  })

  it('ensureConnectionWith sends request when none', async () => {
    fetchConnectionState.mockResolvedValue({ status: 'none', connectionId: null, isSender: false })
    sendConnectionRequestOnly.mockResolvedValue({ connectionId: 'c1', error: null })
    const { ensureConnectionWith } = await import('~/community/lib/follow-connect-link')
    await ensureConnectionWith('a', 'b')
    expect(sendConnectionRequestOnly).toHaveBeenCalledWith('a', 'b')
  })

  it('ensureConnectionWith accepts when pending_received', async () => {
    fetchConnectionState.mockResolvedValue({
      status: 'pending_received',
      connectionId: 'c2',
      isSender: false,
    })
    respondToConnection.mockResolvedValue({ error: null })
    const { ensureConnectionWith } = await import('~/community/lib/follow-connect-link')
    await ensureConnectionWith('a', 'b')
    expect(respondToConnection).toHaveBeenCalledWith('c2', 'accepted')
    expect(sendConnectionRequestOnly).not.toHaveBeenCalled()
  })

  it('ensureConnectionWith skips when already connected or pending_sent', async () => {
    fetchConnectionState.mockResolvedValue({
      status: 'connected',
      connectionId: 'c3',
      isSender: true,
    })
    const { ensureConnectionWith } = await import('~/community/lib/follow-connect-link')
    await ensureConnectionWith('a', 'b')
    expect(sendConnectionRequestOnly).not.toHaveBeenCalled()
    expect(respondToConnection).not.toHaveBeenCalled()
  })
})
