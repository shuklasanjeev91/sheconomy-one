import { afterEach, describe, expect, it } from 'vitest'

import {
  developerErrorText,
  isDeveloperErrorVisible,
  isTransientBlobTransportError,
  toUserFacingError,
} from '~/lib/errors/user-facing'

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

describe('isDeveloperErrorVisible', () => {
  it('is true only when __DEV__ is true', () => {
    setDev(true)
    expect(isDeveloperErrorVisible()).toBe(true)
    setDev(false)
    expect(isDeveloperErrorVisible()).toBe(false)
    setDev(undefined)
    expect(isDeveloperErrorVisible()).toBe(false)
  })
})

describe('toUserFacingError', () => {
  it('never returns blob / UUID transport text in production', () => {
    setDev(false)
    const message = toUserFacingError(
      new Error('Unable to resolve data for blob: a1b2c3d4-e5f6-7890-abcd-ef1234567890'),
    )
    expect(message).not.toMatch(/blob/i)
    expect(message).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/i)
    expect(message.length).toBeGreaterThan(0)
  })

  it('appends raw detail underneath the friendly line in __DEV__', () => {
    setDev(true)
    const raw = 'Unable to resolve data for blob: a1b2c3d4-e5f6-7890-abcd-ef1234567890'
    const message = toUserFacingError(new Error(raw))
    expect(message).toContain(raw)
    expect(message.split('\n\n')[0]).not.toMatch(/blob/i)
  })

  it('passes through non-technical copy', () => {
    setDev(false)
    expect(toUserFacingError('Please pick a delivery address')).toBe(
      'Please pick a delivery address',
    )
  })

  it('hides postgres uuid syntax errors in production', () => {
    setDev(false)
    expect(toUserFacingError('invalid input syntax for type uuid: \"artissans-craft\"')).toBe(
      'Something went wrong. Please try again shortly.',
    )
  })

  it('hides postgres constraint text in production', () => {
    setDev(false)
    expect(
      toUserFacingError(
        'new row for relation "listings" violates check constraint "listings_price_check"',
      ),
    ).toBe('Something went wrong. Please try again shortly.')
  })
})

describe('developerErrorText', () => {
  it('returns friendly copy in production', () => {
    setDev(false)
    expect(developerErrorText(new Error('boom'))).toBe(
      'Something went wrong. Please try again shortly.',
    )
    expect(developerErrorText('network failed')).toBe(
      'Something went wrong. Please try again shortly.',
    )
    expect(developerErrorText(null)).toBeNull()
  })

  it('returns the raw message in __DEV__', () => {
    setDev(true)
    expect(developerErrorText(new Error('boom'))).toBe('boom')
    expect(developerErrorText('  network failed  ')).toBe('network failed')
  })
})

describe('isTransientBlobTransportError', () => {
  it('detects the RN FileReader blob race', () => {
    expect(
      isTransientBlobTransportError(
        new Error('Unable to resolve data for blob: a1b2c3d4-e5f6-7890-abcd-ef1234567890'),
      ),
    ).toBe(true)
    expect(isTransientBlobTransportError(new Error('Not enough stock'))).toBe(false)
  })
})
