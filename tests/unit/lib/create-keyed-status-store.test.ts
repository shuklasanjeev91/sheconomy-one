import { describe, expect, it, vi } from 'vitest'

import { createKeyedStatusStore } from '~/lib/create-keyed-status-store'

describe('createKeyedStatusStore', () => {
  it('coalesces parallel ensures and notifies all subscribers on set', async () => {
    const store = createKeyedStatusStore({ on: false })
    let resolveFetch!: (value: { on: boolean }) => void
    const fetch = vi.fn(
      () =>
        new Promise<{ on: boolean }>((resolve) => {
          resolveFetch = resolve
        }),
    )

    const seenA: boolean[] = []
    const seenB: boolean[] = []
    const unsubA = store.subscribe('entity-1', () => {
      seenA.push(store.getSnapshot('entity-1').on)
    })
    const unsubB = store.subscribe('entity-1', () => {
      seenB.push(store.getSnapshot('entity-1').on)
    })

    const a = store.ensure('viewer', 'entity-1', fetch)
    const b = store.ensure('viewer', 'entity-1', fetch)
    expect(fetch).toHaveBeenCalledTimes(1)

    resolveFetch({ on: true })
    await expect(a).resolves.toEqual({ on: true })
    await expect(b).resolves.toEqual({ on: true })

    store.set('entity-1', { on: false })
    expect(seenA.at(-1)).toBe(false)
    expect(seenB.at(-1)).toBe(false)

    unsubA()
    unsubB()
  })

  it('returns the cached snapshot for sibling ensures without refetching', async () => {
    const store = createKeyedStatusStore({ on: false })
    const fetch = vi.fn(async () => ({ on: true }))

    await store.ensure('viewer', 'entity-2', fetch)
    await store.ensure('viewer', 'entity-2', fetch)

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot('entity-2')).toEqual({ on: true })
  })
})
