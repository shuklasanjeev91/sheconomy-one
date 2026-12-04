import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ProfileConnectionState } from '~/community/lib/network'

const fetchConnectionState = vi.fn()

vi.mock('~/community/lib/network', () => ({
  fetchConnectionState: (...args: unknown[]) => fetchConnectionState(...args),
}))

describe('connection-status-store', () => {
  beforeEach(async () => {
    vi.resetModules()
    fetchConnectionState.mockReset()
  })

  async function loadStore() {
    return import('~/community/lib/connection-status-store')
  }

  it('coalesces parallel ensureConnectionState calls into one fetch', async () => {
    let resolveFetch!: (value: ProfileConnectionState) => void
    fetchConnectionState.mockReturnValue(
      new Promise<ProfileConnectionState>((resolve) => {
        resolveFetch = resolve
      }),
    )

    const store = await loadStore()
    const a = store.ensureConnectionState('viewer-1', 'author-1')
    const b = store.ensureConnectionState('viewer-1', 'author-1')

    expect(fetchConnectionState).toHaveBeenCalledTimes(1)

    resolveFetch({
      status: 'connected',
      connectionId: 'conn-1',
      isSender: false,
    })

    await expect(a).resolves.toEqual({
      status: 'connected',
      connectionId: 'conn-1',
      isSender: false,
    })
    await expect(b).resolves.toEqual({
      status: 'connected',
      connectionId: 'conn-1',
      isSender: false,
    })
  })

  it('keeps sibling subscribers aligned after setConnectionState', async () => {
    const store = await loadStore()
    const seenA: ProfileConnectionState[] = []
    const seenB: ProfileConnectionState[] = []

    const unsubA = store.subscribeConnectionState('author-1', () => {
      seenA.push(store.getConnectionStateSnapshot('author-1'))
    })
    const unsubB = store.subscribeConnectionState('author-1', () => {
      seenB.push(store.getConnectionStateSnapshot('author-1'))
    })

    store.setConnectionState('author-1', {
      status: 'pending_received',
      connectionId: 'conn-1',
      isSender: false,
    })
    store.setConnectionState('author-1', {
      status: 'connected',
      connectionId: 'conn-1',
      isSender: false,
    })

    expect(seenA.at(-1)?.status).toBe('connected')
    expect(seenB.at(-1)?.status).toBe('connected')
    expect(store.getConnectionStateSnapshot('author-1').status).toBe('connected')

    unsubA()
    unsubB()
  })

  it('patchConnectionById updates every author row for that connection', async () => {
    const store = await loadStore()
    store.setConnectionState('author-1', {
      status: 'pending_received',
      connectionId: 'conn-9',
      isSender: false,
    })

    store.patchConnectionById('conn-9', {
      status: 'connected',
      connectionId: 'conn-9',
      isSender: false,
    })

    expect(store.getConnectionStateSnapshot('author-1')).toEqual({
      status: 'connected',
      connectionId: 'conn-9',
      isSender: false,
    })

    store.patchConnectionById('conn-9', 'clear')
    expect(store.getConnectionStateSnapshot('author-1').status).toBe('none')
  })

  it('returns the cached snapshot for sibling ensures without refetching', async () => {
    fetchConnectionState.mockResolvedValue({
      status: 'connected',
      connectionId: 'conn-2',
      isSender: false,
    })

    const store = await loadStore()
    await store.ensureConnectionState('viewer-1', 'author-2')
    await store.ensureConnectionState('viewer-1', 'author-2')

    expect(fetchConnectionState).toHaveBeenCalledTimes(1)
  })
})
