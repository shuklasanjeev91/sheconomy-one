import { afterEach, describe, expect, it } from 'vitest'

import { resolveToastText } from '~/lib/ux/toast-text'

/**
 * Several call sites hand a server string straight to `toast.show(...)`
 * (`toast.show(result.error)`), so the title can arrive undefined or blank.
 * When that happened the card still mounted and painted as an empty white box
 * over the app header, so an unreadable toast must resolve to nothing.
 *
 * Production customers never see failure-looking toasts; success stays.
 */
const ORIGINAL_DEV = (globalThis as { __DEV__?: boolean }).__DEV__

function setDev(value: boolean | undefined) {
  if (value === undefined) {
    delete (globalThis as { __DEV__?: boolean }).__DEV__
  } else {
    ;(globalThis as { __DEV__?: boolean }).__DEV__ = value
  }
}

afterEach(() => {
  setDev(ORIGINAL_DEV)
})

describe('toast text resolution', () => {
  it('keeps a title and message pair for success copy', () => {
    setDev(false)
    expect(resolveToastText('Saved to wishlist', 'Find it under Saved')).toEqual({
      title: 'Saved to wishlist',
      message: 'Find it under Saved',
    })
  })

  it('trims whitespace-only values away', () => {
    setDev(false)
    expect(resolveToastText('  Saved  ', '   ')).toEqual({ title: 'Saved' })
  })

  it('promotes the message when the title is missing (success path)', () => {
    setDev(false)
    expect(resolveToastText(undefined, 'Find it under Saved')).toEqual({
      title: 'Find it under Saved',
    })
  })

  it('resolves to nothing when there is no readable text', () => {
    setDev(false)
    expect(resolveToastText(undefined, undefined)).toBeNull()
    expect(resolveToastText('', '')).toBeNull()
    expect(resolveToastText('   ')).toBeNull()
  })

  it('drops failure-looking toasts in production', () => {
    setDev(false)
    expect(resolveToastText('Could not reach the server')).toBeNull()
    expect(resolveToastText('Unable to resolve data for blob: abc')).toBeNull()
    expect(resolveToastText('Checkout failed', 'PGRST116')).toBeNull()
    expect(resolveToastText(undefined, 'Something went wrong')).toBeNull()
  })

  it('keeps failure-looking toasts in __DEV__', () => {
    setDev(true)
    expect(resolveToastText('Could not reach the server')).toEqual({
      title: 'Could not reach the server',
    })
    expect(resolveToastText('Checkout failed', 'stock check failed')).toEqual({
      title: 'Checkout failed',
      message: 'stock check failed',
    })
  })
})
