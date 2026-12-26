import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Platform } from 'react-native'

import {
  clearStaleChunkReloadGuard,
  installStaleChunkRecovery,
  isStaleChunkError,
  recoverStaleChunk,
} from '~/lib/platform/recover-stale-chunk'

describe('stale chunk recovery', () => {
  const reload = vi.fn()
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    reload.mockReset()
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    })
    vi.stubGlobal('window', {
      location: { reload },
      addEventListener: vi.fn(),
    })
  })

  afterEach(() => {
    Platform.OS = 'web'
    vi.unstubAllGlobals()
  })

  it('recognizes missing deploy chunks', () => {
    expect(
      isStaleChunkError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://www.sheconomy.in/assets/index_ssr-CUT5FPCa.js',
        ),
      ),
    ).toBe(true)
    expect(isStaleChunkError(new Error('network down'))).toBe(false)
  })

  it('reloads once, then waits before trying again', () => {
    const error = new TypeError('Failed to fetch dynamically imported module: /assets/route.js')
    expect(recoverStaleChunk(error)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(recoverStaleChunk(error)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('clears the guard after a healthy paint', () => {
    const error = new TypeError('Failed to fetch dynamically imported module: /assets/route.js')
    expect(recoverStaleChunk(error)).toBe(true)
    clearStaleChunkReloadGuard()
    expect(recoverStaleChunk(error)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('does not install browser listeners on native', async () => {
    const nativeSafe = await import('~/lib/platform/recover-stale-chunk.native')
    expect(() => nativeSafe.installStaleChunkRecovery()).not.toThrow()
    expect(
      nativeSafe.recoverStaleChunk(new TypeError('Failed to fetch dynamically imported module')),
    ).toBe(false)
  })

  it('boots when a native window has no addEventListener', async () => {
    vi.resetModules()
    Platform.OS = 'android'
    vi.stubGlobal('window', {
      location: { reload },
    })

    const nativeBundle = await import('~/lib/platform/recover-stale-chunk')
    expect(() => nativeBundle.installStaleChunkRecovery()).not.toThrow()
    expect(
      nativeBundle.recoverStaleChunk(new TypeError('Failed to fetch dynamically imported module')),
    ).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
