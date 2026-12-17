import { describe, expect, it, vi } from 'vitest'
import { RequestDeadlineError, withDeadline } from '~/lib/async/with-deadline'

describe('withDeadline', () => {
  it('resolves successful data and clears its timer', async () => {
    vi.useFakeTimers()
    try {
      await expect(withDeadline(() => Promise.resolve('shops'))).resolves.toBe('shops')
      expect(vi.getTimerCount()).toBe(0)
    } finally { vi.useRealTimers() }
  })
  it('rejects a hung request and clears its timer', async () => {
    vi.useFakeTimers()
    try {
      const pending = withDeadline(() => new Promise<never>(() => {}), 100)
      const assertion = expect(pending).rejects.toBeInstanceOf(RequestDeadlineError)
      await vi.advanceTimersByTimeAsync(100)
      await assertion
      expect(vi.getTimerCount()).toBe(0)
    } finally { vi.useRealTimers() }
  })
  it('propagates synchronous and asynchronous errors', async () => {
    await expect(withDeadline(() => { throw new Error('sync') })).rejects.toThrow('sync')
    await expect(withDeadline(() => Promise.reject(new Error('async')))).rejects.toThrow('async')
  })
})
